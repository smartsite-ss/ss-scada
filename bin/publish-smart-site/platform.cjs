// bin/publish-smart-site/platform.cjs — Cross-platform primitives (target platform + host)
//
// Why this file exists:
//   The packaging pipeline used to assume Windows everywhere (tar -a, powershell,
//   netstat, taskkill, mklink). Every one of those assumptions now lives here so the
//   rest of the modules stay platform-agnostic and there is a single place to audit.
//
// Two distinct concepts:
//   - target platform (`win` | `linux`): the OS the produced package runs on
//   - host platform (the machine running the packer)
// They must match whenever native modules or a Node runtime are bundled, because a
// native binding belongs to exactly one OS/arch pair.

'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

/** Target platform of the package being produced ('win' | 'linux') */
function hostPlatform() {
  return process.platform === 'win32' ? 'win' : 'linux';
}

/** Normalize a user supplied --platform value; returns null when unsupported */
function normalizePlatform(value) {
  const v = String(value || '').trim().toLowerCase();
  if (['win', 'win32', 'windows'].includes(v)) return 'win';
  if (['linux', 'gnu/linux'].includes(v)) return 'linux';
  return null;
}

/** Node/native tag of the HOST, e.g. win32-x64 / linux-x64 */
function hostNativeTag() {
  return `${process.platform}-${process.arch}`;
}

/**
 * Node/native tag of the TARGET package, e.g. win32-x64 / linux-x64.
 *
 * `runtime/native/<tag>/` is consumed on the target machine by
 * `runtime/restore-native.cjs`, which looks the tag up with `process.platform` there —
 * so the directory must be named after the TARGET, never after the packer host
 * (cross-pack: a Windows host staging a Linux package would otherwise write
 * `win32-x64/` that no Linux target ever reads).
 */
function targetNativeTag(platform = hostPlatform(), arch = process.arch) {
  return `${platform === 'linux' ? 'linux' : 'win32'}-${arch}`;
}

/** Container format expected for an executable of the target platform */
function expectedBinaryFormat(platform) {
  return platform === 'linux' ? 'elf' : 'pe';
}

const ELF_MAGIC = [0x7f, 0x45, 0x4c, 0x46]; // \x7fELF
const PE_MAGIC = [0x4d, 0x5a]; // MZ

/**
 * Classify an executable by its first bytes.
 *
 * Returns 'pe' (MZ, Windows), 'elf' (Linux), 'script' (#! shebang wrapper),
 * a marker for an empty/unknown file, or null when the file is unreadable.
 */
function binaryFormat(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(4);
    const n = fs.readSync(fd, buf, 0, 4, 0);
    if (n === 0) return 'empty';
    if (n >= 4 && ELF_MAGIC.every((b, i) => buf[i] === b)) return 'elf';
    if (n >= 2 && PE_MAGIC.every((b, i) => buf[i] === b)) return 'pe';
    if (n >= 2 && buf[0] === 0x23 && buf[1] === 0x21) return 'script';
    return 'unknown';
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * Check that an executable belongs to the target platform.
 *
 * Only a *definite* mismatch fails (PE binary in a Linux package or vice versa);
 * shebang wrappers and unrecognized files are reported as `unknown` and left to the
 * caller, because a shell wrapper (`#!/bin/sh` + real binary) is legitimate.
 *
 * Returns { ok, actual, expected } where ok is true / false / null (unverifiable).
 */
function checkBinaryPlatform(file, platform) {
  const expected = expectedBinaryFormat(platform);
  const actual = binaryFormat(file);
  if (actual === null) return { ok: false, actual: 'unreadable', expected };
  if (actual === 'script' || actual === 'unknown' || actual === 'empty') return { ok: null, actual, expected };
  return { ok: actual === expected, actual, expected };
}

/** Archive extension per target platform */
function archiveExt(platform) {
  return platform === 'linux' ? '.tar.gz' : '.zip';
}

/** Default archive format name, for logs */
function archiveLabel(platform) {
  return platform === 'linux' ? 'tar.gz' : 'zip';
}

/**
 * Synchronous TCP probe (works without netstat/ss/lsof).
 *
 * Spawns a short-lived child because the packaging flow is synchronous; the child uses
 * node's own `net` module, so it behaves identically on Windows and Linux.
 */
function isPortListening(port, timeoutMs = 1500) {
  const script = [
    'const net=require("net");',
    'const s=net.connect(+process.argv[1],"127.0.0.1");',
    's.setTimeout(1000);',
    's.on("connect",()=>{s.destroy();process.exit(0)});',
    's.on("timeout",()=>{s.destroy();process.exit(1)});',
    's.on("error",()=>process.exit(1));',
  ].join('');
  const r = cp.spawnSync(process.execPath, ['-e', script, String(port)], {
    stdio: 'ignore',
    windowsHide: true,
    timeout: timeoutMs + 3000,
  });
  return r.status === 0;
}

/**
 * Kill a process tree.
 *
 * POSIX: signal the whole process group (the child must be spawned with detached:true,
 * otherwise -pid refers to a group the process does not lead); falls back to a direct kill.
 */
function killTree(pid) {
  if (!pid) return false;
  if (process.platform === 'win32') {
    const r = cp.spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return r.status === 0;
  }
  try {
    process.kill(-pid, 'SIGKILL');
    return true;
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
      return true;
    } catch {
      return false;
    }
  }
}

/** Best-effort executable bit (no-op on Windows) */
function chmodExec(file) {
  if (process.platform === 'win32') return;
  try {
    fs.chmodSync(file, 0o755);
  } catch {
    /* non-fatal: target may run `bash start.sh` explicitly */
  }
}

/** Recursively mark every file matching a predicate as executable */
function chmodExecTree(dir, predicate) {
  if (process.platform === 'win32' || !fs.existsSync(dir)) return 0;
  let n = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) n += chmodExecTree(full, predicate);
    else if (predicate(entry.name, full)) {
      chmodExec(full);
      n++;
    }
  }
  return n;
}

/**
 * Create an archive of `dir` (the archive root is the directory name, not its contents).
 *
 * Linux : tar.gz (GNU tar, always present; keeps UTF-8 names + exec bits)
 * Windows: zip (bsdtar `-a`, then Info-ZIP `zip`, then 7-Zip, then Compress-Archive)
 *
 * Returns { ok, file, command } so callers can fail with an actionable message.
 */
function makeArchive(dir, platform = hostPlatform(), log = () => {}) {
  // Resolve first: the archiver runs with cwd=parent, so a relative `dir` would be applied
  // twice and tar would fail with "Failed to open <archive>" (exit code 1, no file).
  dir = path.resolve(dir);
  const parent = path.dirname(dir);
  const base = path.basename(dir);
  const isLinuxTarget = platform === 'linux';
  const out = path.join(parent, `${base}${archiveExt(platform)}`);
  if (fs.existsSync(out)) fs.rmSync(out, { force: true });
  if (isLinuxTarget && process.platform !== 'linux') {
    log(
      '  note: staging a Linux archive on a non-Linux host — file modes may be recorded as 0644; ' +
        'run `chmod +x *.sh` after extraction (or package on Linux where 0755 is preserved)',
    );
  }

  // GNU tar parses a Windows absolute path (F:\...) as "host:path" and fails with
  // "Cannot connect to F: resolve failed". cwd is `parent`, so hand tar a relative
  // archive name on non-Linux hosts; keep the absolute `out` for the existsSync checks.
  const archiveArg = process.platform === 'linux' ? out : path.basename(out);
  const attempts = isLinuxTarget
    ? [['tar', ['-czf', archiveArg, '-C', parent, base]]]
    : [
        // bsdtar shipped with Windows 10+ understands -a (extension decides the format)
        ['tar', ['-a', '-c', '-f', out, '-C', parent, base]],
        ['zip', ['-q', '-r', out, base]],
        ['7z', ['a', '-tzip', out, base]],
      ];

  for (const [cmd, args] of attempts) {
    log(`  $ ${cmd} ${args.join(' ')}`);
    const r = cp.spawnSync(cmd, args, { stdio: 'inherit', cwd: parent, windowsHide: true });
    if (r.status === 0 && fs.existsSync(out)) return { ok: true, file: out, command: cmd };
    if (r.error) log(`  (${cmd} not available: ${r.error.code || r.error.message})`);
  }

  if (!isLinuxTarget) {
    // Last resort on Windows: PowerShell (slow, but always available)
    const ps = `Compress-Archive -Path '${dir}' -DestinationPath '${out}' -Force`;
    log(`  $ powershell ${ps}`);
    const r = cp.spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
      stdio: 'inherit',
      windowsHide: true,
    });
    if (r.status === 0 && fs.existsSync(out)) return { ok: true, file: out, command: 'powershell' };
  }

  return { ok: false, file: out, command: null };
}

module.exports = {
  hostPlatform,
  normalizePlatform,
  hostNativeTag,
  targetNativeTag,
  expectedBinaryFormat,
  binaryFormat,
  checkBinaryPlatform,
  archiveExt,
  archiveLabel,
  isPortListening,
  killTree,
  chmodExec,
  chmodExecTree,
  makeArchive,
};
