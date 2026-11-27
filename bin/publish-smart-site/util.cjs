// bin/publish-smart-site/util.cjs — shared utilities (colors / logging / mirror copy / command execution / HTTP probing, etc.)
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { fs, path, cp, os, ROOT } = ctx;
  const platform = require('./platform.cjs');

  // ─────────────────────────── Implementation ───────────────────────────

// ─────────────────────────── Shared utilities ───────────────────────────
const C = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  warn: (s) => `\x1b[33m${s}\x1b[0m`,
  err: (s) => `\x1b[31m${s}\x1b[0m`,
  dim: (s) => `\x1b[90m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};
function step(n, total, msg) {
  console.log(`\n${C.bold(`[${n}/${total}]`)} ${msg}`);
}
function info(msg) {
  console.log(`      ${msg}`);
}
function fail(msg) {
  console.error(`\n${C.err('[ERROR]')} ${msg}`);
  process.exit(1);
}

/**
 * robocopy copy (Windows, fast); falls back to fs.cpSync on non-Windows hosts or on failure.
 *
 * purge=true (default): /MIR — extra entries in the target are deleted;
 * purge=false: /E — incremental copy only, **never deletes** existing target files (used to overlay onto an existing directory,
 *   e.g. overlaying dist-plugins into the web/plugins that web/dist already ships, so a /MIR cannot delete capability.json).
 */
function mirror(src, dst, { excludeDirs = [], excludeFiles = [], purge = true } = {}) {
  if (!fs.existsSync(src)) fail(`Source directory does not exist: ${src}`);
  fs.mkdirSync(dst, { recursive: true });

  if (process.platform === 'win32') {
    const args = [
      src,
      dst,
      purge ? '/MIR' : '/E',
      '/MT:16',
      '/NFL',
      '/NDL',
      '/NJH',
      '/NJS',
      '/NP',
      '/R:1',
      '/W:1',
    ];
    if (excludeDirs.length) {
      args.push('/XD', ...excludeDirs.map((d) => path.join(src, d)));
    }
    if (excludeFiles.length) {
      args.push('/XF', ...excludeFiles);
    }
    const r = cp.spawnSync('robocopy', args, { stdio: 'inherit', windowsHide: true });
    // robocopy exit codes 0-7 all mean success
    if (r.status === null || r.status > 7) {
      info(C.warn(`robocopy exit code ${r.status}, falling back to fs.cpSync (with exclusions)`));
      cpSyncFiltered(src, dst, { excludeDirs, excludeFiles });
    }
    return;
  }
  cpSyncFiltered(src, dst, { excludeDirs, excludeFiles });
}

/** Convert a wildcard (only * is supported) to a RegExp, for the fs.cpSync filter */
function wildcardToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + escaped.replace(/\*/g, '.*') + '$', 'i');
}

/**
 * fs.cpSync fallback copy: it MUST apply the same exclusion rules as robocopy.
 * ⚠️ cpSync without exclusions would copy data/logs, _bak, rtdb and *.db-wal into the package (violating the packaging rules).
 */
function cpSyncFiltered(src, dst, { excludeDirs = [], excludeFiles = [] } = {}) {
  const dirSet = new Set(excludeDirs.map((d) => path.basename(d)));
  const fileMatchers = excludeFiles.map(wildcardToRegExp);
  fs.cpSync(src, dst, {
    recursive: true,
    dereference: true,
    force: true,
    filter: (s) => {
      const base = path.basename(s);
      if (dirSet.has(base)) return false;
      if (fileMatchers.some((re) => re.test(base))) return false;
      return true;
    },
  });
}

/**
 * Run an external command (on Windows pnpm/npm are .cmd shims and must be launched through cmd.exe).
 *
 * Do not use `shell: true` with an args array: Node emits DEP0190 (unescaped arguments, injection risk).
 * Instead use an explicit `cmd.exe /d /s /c "<fully quoted command>"`.
 */
function run(cmd, args, cwd, env) {
  info(C.dim(`$ ${cmd} ${args.join(' ')}`));
  const isWin = process.platform === 'win32';
  const quote = (s) => (/[\s"]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
  const r = isWin
    ? cp.spawnSync(
        process.env.ComSpec || 'cmd.exe',
        ['/d', '/s', '/c', [cmd, ...args].map(quote).join(' ')],
        { cwd, stdio: 'inherit', env: { ...process.env, ...(env || {}) } },
      )
    : cp.spawnSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...(env || {}) } });
  if (r.status !== 0) {
    // Signals such as 134 / 0xC0000409 mean a V8 heap OOM (most common in frontend builds); print an actionable hint
    if (r.status === 134 || r.status === 3221225477 || r.status === -1073740791) {
      console.error('');
      console.error(
        C.err(`[ERROR] Command terminated abnormally (exit ${r.status}, usually V8 heap OOM): ${cmd} ${args.join(' ')}`),
      );
      console.error(
        C.warn(
          `  Fix: (1) close memory-heavy programs and retry; (2) set a larger heap with --build-heap=<MB> (must be below free physical memory, currently ${Math.floor(
            os.freemem() / 1048576,
          )} MB free); (3) add --no-build to reuse existing dist and skip the build.`,
        ),
      );
      process.exit(1);
    }
    fail(`Command failed (exit ${r.status}): ${cmd} ${args.join(' ')}`);
  }
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

/** Parse key/value pairs from .env text (comments and blank lines ignored) */
function parseEnvFile(p) {
  const map = new Map();
  if (!fs.existsSync(p)) return map;
  for (const raw of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i <= 0) continue;
    map.set(line.slice(0, i).trim(), line.slice(i + 1).trim());
  }
  return map;
}

function gitCommit() {
  try {
    const r = cp.spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
    return (r.stdout || '').trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * "Weak secret" heuristic aligned with validateJwtSecret() in apps/ss-node-server/src/main.ts.
 * In production a weak secret makes startup call process.exit(1), so it must be filtered before inheritance.
 */
function isWeakSecret(v) {
  const WEAK_SECRET_HINTS = [
    'change-this',
    'change_this',
    'changeme',
    'your-',
    'replace-',
    'placeholder',
    'default-secret',
    'todo-replace',
  ];
  const s = String(v || '').toLowerCase();
  if (s.length < 32) return true;
  return WEAK_SECRET_HINTS.some((h) => s.includes(h));
}

/**
 * Generate a random secret.
 *
 * ⚠️ The charset MUST be `A-Za-z0-9-_` only: in `.env` a `$` is expanded by dotenv-expand (`$F6` → empty)
 * and `#` may start an inline comment => the value gets truncated. Measured incident (2026-10-14): a random secret containing `$`/`#`
 * was parsed as 25 of 48 chars and production startup aborted with a "JWT_SECRET too short" FATAL (the runtime message is localized).
 */
function randomSecret(len) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_';
  let s = '';
  const bytes = require('crypto').randomBytes(len);
  for (let i = 0; i < len; i++) s += chars[bytes[i] % chars.length];
  return s;
}

/** Write a .bat file: UTF-8 BOM + CRLF (project rule: .bat must be UTF-8 BOM + chcp 65001) */
function writeBat(file, lines) {
  fs.writeFileSync(file, '\ufeff' + lines.join('\r\n'), 'utf8');
}

/**
 * Write a .sh file: LF + no BOM (CRLF causes `bad interpreter` / `$'\r': command not found`),
 * and set the executable bit where possible (zip drops it, tar.gz keeps it).
 */
function writeSh(file, lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o755 });
  platform.chmodExec(file);
}

/** Streaming sha256 (avoids reading the whole zip into memory) */
function sha256FileSync(file) {
  const hash = require('crypto').createHash('sha256');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let read = 0;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/** Synchronous sleep (the top-level CJS flow cannot await; implemented with Atomics.wait) */
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Remove a directory with retries: on Windows the handles of a just-killed process are released late,
 * so a plain rmSync can hit EPERM (measured: cleaning the staging directory after a successful self test failed).
 * Fallback: PowerShell [IO.Directory]::Delete (bypasses the recycle bin; in some environments node's fs.rmSync
 * is forced to the recycle bin by an outer hook, which always fails on drives that do not support it).
 * Non-Windows platforms have no such fallback; once the retries are exhausted the failure is reported directly.
 */
function rmDirWithRetry(dir, attempts = 10) {
  for (let i = 1; i <= attempts; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
      return true;
    } catch (e) {
      if (i === attempts) {
        if (process.platform !== 'win32') {
          info(C.warn(`rmSync cleanup failed (${e.code}) after ${attempts} attempts: ${dir}`));
          return false;
        }
        info(C.warn(`rmSync cleanup failed (${e.code}), trying PowerShell .NET forced delete: ${dir}`));
        break;
      }
      sleepSync(800);
    }
  }
  const escaped = dir.replace(/'/g, "''");
  const r = cp.spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `[System.IO.Directory]::Delete('${escaped}', $true); if (Test-Path -LiteralPath '${escaped}') { exit 1 } else { exit 0 }`,
    ],
    { stdio: 'ignore', windowsHide: true, timeout: 120000 },
  );
  if (r.status === 0 && !fs.existsSync(dir)) {
    info(C.ok('PowerShell .NET delete succeeded'));
    return true;
  }
  info(C.warn(`Failed to clean directory (in use or insufficient permissions): ${dir} - can be removed manually`));
  return false;
}

/** Synchronous HTTP status probe (requests with the http module inside a child process; 0 on failure/timeout) */
function httpStatusSync(url, timeoutSec = 5) {
  const script = [
    'const u = process.argv[1];',
    'const req = require("http").get(u, (r) => { process.stdout.write(String(r.statusCode)); req.destroy(); process.exit(0); });',
    `req.setTimeout(${timeoutSec * 1000}, () => { req.destroy(); process.exit(2); });`,
    'req.on("error", () => process.exit(1));',
  ].join('');
  const r = cp.spawnSync(process.execPath, ['-e', script, url], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: (timeoutSec + 2) * 1000,
  });
  const code = String(r.stdout || '').trim();
  return r.status === 0 && /^\d{3}$/.test(code) ? Number(code) : 0;
}

/**
 * Whether a port is already listening (pre-check for the self test, avoiding a clash with a running instance).
 * Uses the net probe from platform.cjs: no dependency on netstat / ss / lsof (netstat is often missing on Linux).
 */
function portListeningSync(port) {
  return platform.isPortListening(port);
}

/** Run an external command but tolerate failure, returning the exit code (for best-effort steps such as build:plugins) */
function runAllowFail(cmd, args, cwd, env) {
  info(C.dim(`$ ${cmd} ${args.join(' ')}`));
  const isWin = process.platform === 'win32';
  const quote = (s) => (/[\s"]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
  const r = isWin
    ? cp.spawnSync(
        process.env.ComSpec || 'cmd.exe',
        ['/d', '/s', '/c', [cmd, ...args].map(quote).join(' ')],
        { cwd, stdio: 'inherit', env: { ...process.env, ...(env || {}) }, windowsHide: true },
      )
    : cp.spawnSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...(env || {}) } });
  return { status: r.status, error: r.error };
}


  return {
    C,
    step,
    info,
    fail,
    mirror,
    wildcardToRegExp,
    cpSyncFiltered,
    run,
    runAllowFail,
    ensureDir,
    readJson,
    parseEnvFile,
    gitCommit,
    isWeakSecret,
    randomSecret,
    writeBat,
    writeSh,
    sha256FileSync,
    sleepSync,
    rmDirWithRetry,
    httpStatusSync,
    portListeningSync,
  };
};
