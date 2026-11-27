#!/usr/bin/env node
// Copyright (c) 2025 Smart Site Team
// SPDX-License-Identifier: Apache-2.0
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

/**
 * Self-check for the release packer's --platform=win|linux capability.
 * ---------------------------------------------------------------------------
 * Run: node bin/pack-release.test.cjs        (Windows or Linux, no dependencies)
 *
 * Coverage
 *   T1  platform primitives (naming, archive type, native tag, ELF/PE detection)
 *   T2  asset naming for both platforms (win-ss-<tag>.zip / linux-ss-<tag>.tar.gz)
 *   T3  release notes follow the target platform (start.sh vs start.bat)
 *   T4  packager, linux target: .sh/systemd/.env(LF)/VERSION.json, no .bat
 *   T5  packager, win target:   .bat/.env(CRLF)/VERSION.json, no .sh   (regression)
 *   T6  pack-release, linux: tar.gz + LF sha256 + manifest + notes
 *   T7  pack-release, win:   zip + CRLF sha256 + manifest + notes     (regression)
 *   T8  guards: cross-pack without --no-deps, --exe on linux, unknown platform, drift
 *   T9  archive builder: relative path handling, per-platform container format
 *
 * Artifacts are written to temp/pack-release-test/ (git-ignored) and kept on failure.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, 'temp', 'pack-release-test');
const TAG = 'v0.0.0-test';
const HOST = process.platform === 'win32' ? 'win' : 'linux';

const platformLib = require('./publish-smart-site/platform.cjs');
const plan = require('./publish-release/plan.cjs');

const results = [];
let failures = 0;

function test(name, fn) {
  const t0 = Date.now();
  try {
    fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ok   ${name}  (${Date.now() - t0} ms)`);
  } catch (e) {
    failures++;
    results.push({ name, ok: false, ms: Date.now() - t0, error: e });
    console.log(`  FAIL ${name}  (${Date.now() - t0} ms)`);
    console.log(`       ${e && e.message ? e.message.split('\n').join('\n       ') : e}`);
  }
}

const read = (file) => fs.readFileSync(file, 'utf8');
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hasCrlf = (file) => read(file).includes('\r\n');
const dirFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

/** Run a node script, returning { status, out } without throwing */
function runNode(script, args) {
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'bin', script), ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

/** Minimal package dir so pack-release --skip-pack/--rezip can be exercised */
function stageFakePackage(workRoot, platform, assetBase) {
  const dir = path.join(workRoot, TAG, assetBase);
  fs.mkdirSync(path.join(dir, 'systemd'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'VERSION.json'),
    `${JSON.stringify(
      {
        product: 'smart-site',
        platform,
        form: 'single-process (S1, no nginx)',
        launcher: 'node',
        productMode: 'full',
        port: 4399,
        builtAt: new Date().toISOString(),
        standalone: true,
        packaging: { tier: 'standard', dataIncluded: true, userDataIncluded: false, nodeIncluded: false },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  const startName = platform === 'linux' ? 'start.sh' : 'start.bat';
  fs.writeFileSync(path.join(dir, startName), platform === 'linux' ? '#!/usr/bin/env bash\necho ok\n' : '@echo off\r\necho ok\r\n');
  return dir;
}

// ─────────────────────────── T1 platform primitives ───────────────────────────
function t1() {
  assert.strictEqual(platformLib.normalizePlatform('WIN'), 'win');
  assert.strictEqual(platformLib.normalizePlatform('Windows'), 'win');
  assert.strictEqual(platformLib.normalizePlatform('linux'), 'linux');
  assert.strictEqual(platformLib.normalizePlatform('darwin'), null);
  assert.strictEqual(platformLib.normalizePlatform(''), null);

  assert.strictEqual(platformLib.archiveExt('win'), '.zip');
  assert.strictEqual(platformLib.archiveExt('linux'), '.tar.gz');
  assert.strictEqual(platformLib.archiveLabel('linux'), 'tar.gz');

  // runtime/native/<tag> is read on the target machine: the tag must follow the TARGET platform
  const winTag = platformLib.targetNativeTag('win', 'x64');
  const linuxTag = platformLib.targetNativeTag('linux', 'x64');
  assert.strictEqual(winTag, 'win32-x64');
  assert.strictEqual(linuxTag, 'linux-x64');
  assert.notStrictEqual(winTag, linuxTag);

  const dir = path.join(TMP, 't1');
  fs.mkdirSync(dir, { recursive: true });
  const elf = path.join(dir, 'fake.elf');
  const pe = path.join(dir, 'fake.exe');
  const sh = path.join(dir, 'fake.sh');
  const empty = path.join(dir, 'empty.bin');
  fs.writeFileSync(elf, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]));
  fs.writeFileSync(pe, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]));
  fs.writeFileSync(sh, '#!/bin/sh\necho hi\n');
  fs.writeFileSync(empty, Buffer.alloc(0));

  assert.strictEqual(platformLib.binaryFormat(elf), 'elf');
  assert.strictEqual(platformLib.binaryFormat(pe), 'pe');
  assert.strictEqual(platformLib.binaryFormat(sh), 'script');
  assert.strictEqual(platformLib.binaryFormat(empty), 'empty');
  assert.strictEqual(platformLib.binaryFormat(path.join(dir, 'nope')), null);

  // linux target must reject a PE binary, accept an ELF one, and not judge a wrapper script
  assert.deepStrictEqual(platformLib.checkBinaryPlatform(pe, 'linux'), { ok: false, actual: 'pe', expected: 'elf' });
  assert.deepStrictEqual(platformLib.checkBinaryPlatform(elf, 'linux'), { ok: true, actual: 'elf', expected: 'elf' });
  assert.strictEqual(platformLib.checkBinaryPlatform(sh, 'linux').ok, null);
  // and the mirror case for a win target
  assert.strictEqual(platformLib.checkBinaryPlatform(pe, 'win').ok, true);
  assert.strictEqual(platformLib.checkBinaryPlatform(elf, 'win').ok, false);
}

// ─────────────────────────── T2 asset naming ───────────────────────────
function t2() {
  const winVersion = { platform: 'win', standalone: true, launcher: 'node' };
  const linuxVersion = { platform: 'linux', standalone: true, launcher: 'node' };

  assert.strictEqual(plan.buildAssetBaseName(TAG, winVersion, { platform: 'win' }), `win-ss-${TAG}`);
  assert.strictEqual(plan.buildAssetBaseName(TAG, linuxVersion, { platform: 'linux' }), `linux-ss-${TAG}`);
  // pre-pack planning (no VERSION.json yet) must still follow the requested platform
  assert.strictEqual(plan.buildAssetBaseName(TAG, null, { platform: 'linux' }), `linux-ss-${TAG}`);
  assert.strictEqual(plan.buildAssetBaseName(TAG, null, { platform: 'win' }), `win-ss-${TAG}`);
  // legacy variant suffix
  assert.strictEqual(
    plan.buildAssetBaseName(TAG, winVersion, { platform: 'win', includeVariant: true }),
    `win-ss-${TAG}-standalone`,
  );
  assert.strictEqual(
    plan.buildAssetBaseName(TAG, linuxVersion, { platform: 'linux', includeVariant: true }),
    `linux-ss-${TAG}-standalone`,
  );
}

// ─────────────────────────── T3 notes follow the platform ───────────────────────────
function t3() {
  const tagInfo = { tag: TAG, headShort: 'abc1234', tagExists: false, previousTag: null };
  const ctx = { root: ROOT, hashes: new Map(), workDir: TMP, downloadBase: 'https://example.test/dl' };

  const linuxAssets = [{ name: `linux-ss-${TAG}.tar.gz`, size: 2048, sha256: 'a'.repeat(64) }];
  const linuxEn = plan.generateNotes(ctx, tagInfo, linuxAssets, { platform: 'linux', port: 4399 });
  assert.ok(linuxEn.includes('Linux single package'), 'en notes title should say Linux');
  assert.ok(linuxEn.includes('start.sh'), 'en linux notes must reference start.sh');
  assert.ok(linuxEn.includes('tar -xzf'), 'en linux notes must explain tar extraction');
  assert.ok(!linuxEn.includes('start.bat'), 'en linux notes must not mention start.bat');
  const linuxZh = plan.generateNotesZh(ctx, tagInfo, linuxAssets, { platform: 'linux', port: 4399 });
  assert.ok(linuxZh.includes('Linux 单机包'));
  assert.ok(linuxZh.includes('start.sh'));
  assert.ok(linuxZh.includes('sha256sum -c'));
  assert.ok(!linuxZh.includes('start.bat'));
  assert.ok(!linuxZh.includes('Windows 校验'));

  const winAssets = [{ name: `win-ss-${TAG}.zip`, size: 1024, sha256: 'b'.repeat(64) }];
  const winEn = plan.generateNotes(ctx, tagInfo, winAssets, { platform: 'win', port: 4399 });
  assert.ok(winEn.includes('Windows single package'));
  assert.ok(winEn.includes('start.bat'));
  assert.ok(!winEn.includes('start.sh'));

  // A linux archive staged on Windows loses the exec bits: notes must ask for chmod +x
  const winHostCtx = { ...ctx, hostPlatform: 'win' };
  const crossEn = plan.generateNotes(winHostCtx, tagInfo, linuxAssets, { platform: 'linux', port: 4399 });
  assert.ok(crossEn.includes('chmod +x *.sh'), 'cross-packed notes must ask for chmod +x');
  const crossZh = plan.generateNotesZh(winHostCtx, tagInfo, linuxAssets, { platform: 'linux', port: 4399 });
  assert.ok(crossZh.includes('chmod +x *.sh'), 'cross-packed zh notes must ask for chmod +x');
  const linuxHostCtx = { ...ctx, hostPlatform: 'linux' };
  assert.ok(
    !plan.generateNotes(linuxHostCtx, tagInfo, linuxAssets, { platform: 'linux', port: 4399 }).includes('chmod +x *.sh'),
    'native linux builds keep 0755, no chmod needed',
  );
}

// ─────────────────────────── T4 packager: linux target ───────────────────────────
function t4() {
  const target = path.join(TMP, 'pack-linux', `linux-ss-${TAG}`);
  const r = runNode('publish-smart-site.cjs', [
    '--platform=linux',
    '--no-deps',
    '--no-build',
    '--no-web',
    '--no-server',
    '--service',
    '--port=4399',
    `--target=${target}`,
  ]);
  assert.strictEqual(r.status, 0, `packager should exit 0 (got ${r.status})\n${r.out.slice(-1500)}`);

  const version = JSON.parse(read(path.join(target, 'VERSION.json')));
  assert.strictEqual(version.platform, 'linux');
  assert.strictEqual(version.runtime.nativeTag, platformLib.targetNativeTag('linux'), 'nativeTag must be the target tag');
  assert.ok(version.runtime.nativeTag.startsWith('linux-'), `nativeTag must not leak the host OS (${version.runtime.nativeTag})`);

  for (const f of ['start.sh', 'stop.sh', 'status.sh', 'self-test.sh', 'install-service.sh', 'uninstall-service.sh']) {
    const full = path.join(target, f);
    assert.ok(fs.existsSync(full), `${f} missing`);
    assert.ok(read(full).startsWith('#!/usr/bin/env bash'), `${f} must start with a bash shebang`);
    assert.ok(!hasCrlf(full), `${f} must use LF endings (CRLF breaks the interpreter)`);
  }
  assert.ok(fs.existsSync(path.join(target, 'systemd', 'smart-site-4399.service')), 'systemd unit missing');
  assert.ok(fs.existsSync(path.join(target, '_start-services.sh')) === false, 'no services => no _start-services.sh');

  const env = path.join(target, '.env');
  assert.ok(fs.existsSync(env), '.env missing');
  assert.ok(!hasCrlf(env), '.env must use LF on a linux target');

  const winLeftovers = dirFiles(target).filter((f) => /\.(bat|exe)$/i.test(f));
  assert.deepStrictEqual(winLeftovers, [], `linux package must not contain Windows scripts: ${winLeftovers.join(', ')}`);

  const readme = read(path.join(target, 'README.md'));
  assert.ok(!readme.includes('start.bat'), 'linux README must not reference start.bat');
  assert.ok(readme.includes('start.sh'), 'linux README must reference start.sh');
}

// ─────────────────────────── T5 packager: win target (regression) ───────────────────────────
function t5() {
  const target = path.join(TMP, 'pack-win', `win-ss-${TAG}`);
  const r = runNode('publish-smart-site.cjs', [
    '--platform=win',
    '--no-deps',
    '--no-build',
    '--no-web',
    '--no-server',
    '--port=4399',
    `--target=${target}`,
  ]);
  assert.strictEqual(r.status, 0, `packager should exit 0 (got ${r.status})\n${r.out.slice(-1500)}`);

  const version = JSON.parse(read(path.join(target, 'VERSION.json')));
  assert.strictEqual(version.platform, 'win');
  assert.strictEqual(version.runtime.nativeTag, platformLib.targetNativeTag('win'));
  assert.ok(version.runtime.nativeTag.startsWith('win32-'), `win nativeTag expected win32-*, got ${version.runtime.nativeTag}`);

  for (const f of ['start.bat', 'stop.bat', 'status.bat', 'self-test.bat']) {
    assert.ok(fs.existsSync(path.join(target, f)), `${f} missing`);
    assert.ok(read(path.join(target, f)).includes('\r\n'), `${f} must keep CRLF`);
  }
  assert.ok(hasCrlf(path.join(target, '.env')), '.env must keep CRLF on a win target');
  assert.ok(!fs.existsSync(path.join(target, 'start.sh')), 'win package must not ship start.sh');
}

// ─────────────────────────── T6 pack-release: linux staging ───────────────────────────
function t6() {
  const workRoot = path.join(TMP, 'release-linux');
  const assetBase = `linux-ss-${TAG}`;
  stageFakePackage(workRoot, 'linux', assetBase);

  const r = runNode('pack-release.cjs', [
    TAG,
    '--platform=linux',
    '--skip-pack',
    '--rezip',
    `--work-root=${workRoot}`,
  ]);
  assert.strictEqual(r.status, 0, `pack-release should exit 0 (got ${r.status})\n${r.out.slice(-1500)}`);

  const stageDir = path.join(workRoot, TAG);
  const archive = path.join(stageDir, `${assetBase}.tar.gz`);
  assert.ok(fs.existsSync(archive), 'linux archive (.tar.gz) missing');

  const sidecar = `${archive}.sha256`;
  assert.ok(fs.existsSync(sidecar), 'sha256 sidecar missing');
  const sidecarText = read(sidecar);
  assert.ok(!sidecarText.includes('\r'), 'linux sha256 sidecar must use LF (sha256sum -c rejects CRLF)');
  assert.ok(sidecarText.startsWith(sha256(archive)), 'sidecar hash does not match the archive');
  assert.ok(sidecarText.includes(`${assetBase}.tar.gz`), 'sidecar must reference the published file name');

  const manifest = JSON.parse(read(path.join(stageDir, 'release-manifest.json')));
  assert.strictEqual(manifest.platform, 'linux');
  assert.strictEqual(manifest.assets[0].name, `${assetBase}.tar.gz`);

  const en = read(path.join(stageDir, 'RELEASE-NOTES-en.md'));
  assert.ok(en.includes('Linux single package'));
  assert.ok(en.includes('start.sh'));
  const zh = read(path.join(stageDir, 'RELEASE-NOTES-zh-CN.md'));
  assert.ok(zh.includes('start.sh'));
  assert.ok(!zh.includes('start.bat'));

  const winLeftovers = dirFiles(stageDir).filter((f) => /^(win)-ss-/i.test(f));
  assert.deepStrictEqual(winLeftovers, [], `linux stage dir must not contain win-ss-* assets: ${winLeftovers.join(', ')}`);
}

// ─────────────────────────── T7 pack-release: win staging (regression) ───────────────────────────
function t7() {
  const workRoot = path.join(TMP, 'release-win');
  const assetBase = `win-ss-${TAG}`;
  stageFakePackage(workRoot, 'win', assetBase);

  const r = runNode('pack-release.cjs', [TAG, '--platform=win', '--skip-pack', '--rezip', `--work-root=${workRoot}`]);
  assert.strictEqual(r.status, 0, `pack-release should exit 0 (got ${r.status})\n${r.out.slice(-1500)}`);

  const stageDir = path.join(workRoot, TAG);
  const archive = path.join(stageDir, `${assetBase}.zip`);
  assert.ok(fs.existsSync(archive), 'win archive (.zip) missing');
  const sidecar = read(`${archive}.sha256`);
  assert.ok(sidecar.includes('\r\n'), 'win sha256 sidecar must keep CRLF');
  assert.ok(sidecar.startsWith(sha256(archive)), 'sidecar hash does not match the archive');

  const manifest = JSON.parse(read(path.join(stageDir, 'release-manifest.json')));
  assert.strictEqual(manifest.platform, 'win');
  assert.strictEqual(manifest.assets[0].name, `${assetBase}.zip`);
  assert.ok(read(path.join(stageDir, 'RELEASE-NOTES-en.md')).includes('start.bat'));
}

// ─────────────────────────── T8 guards ───────────────────────────
function t8() {
  // 1) cross-pack with dependencies is refused by the packager ...
  const cross = HOST === 'win' ? 'linux' : 'win';
  const r1 = runNode('publish-smart-site.cjs', [
    `--platform=${cross}`,
    '--no-build',
    '--no-web',
    '--no-server',
    `--target=${path.join(TMP, 'guard-cross')}`,
  ]);
  assert.strictEqual(r1.status, 1, 'cross-platform packaging with deps must fail');
  assert.ok(r1.out.includes('cannot be packaged'), `expected the cross-pack explanation, got:\n${r1.out.slice(-800)}`);

  // 2) --exe is Windows-only
  const r2 = runNode('publish-smart-site.cjs', [
    '--platform=linux',
    '--exe',
    '--no-deps',
    '--no-build',
    '--no-web',
    '--no-server',
    `--target=${path.join(TMP, 'guard-exe')}`,
  ]);
  assert.strictEqual(r2.status, 1, '--exe on a linux target must fail');
  assert.ok(r2.out.includes('Windows-only'), `expected the Windows-only message, got:\n${r2.out.slice(-800)}`);

  // 3) unsupported platform
  const r3 = runNode('publish-smart-site.cjs', ['--platform=darwin', '--no-build', `--target=${path.join(TMP, 'guard-os')}`]);
  assert.strictEqual(r3.status, 1, 'unsupported platform must fail');
  assert.ok(r3.out.includes('win | linux'), `expected the win|linux hint, got:\n${r3.out.slice(-800)}`);

  // 4) pack-release fails fast (before packaging) on a cross target without --no-deps
  const r4 = runNode('pack-release.cjs', [TAG, `--platform=${cross}`, '--no-build', `--work-root=${path.join(TMP, 'guard-pr')}`]);
  assert.strictEqual(r4.status, 1, 'pack-release must refuse a cross-pack with deps');
  assert.ok(r4.out.includes('--no-deps'), `expected the --no-deps escape hatch, got:\n${r4.out.slice(-800)}`);

  // 5) pack-release rejects a staged package whose VERSION.json belongs to the other platform
  const workRoot = path.join(TMP, 'guard-mismatch');
  const wrongBase = `${cross === 'linux' ? 'win' : 'linux'}-ss-${TAG}`;
  stageFakePackage(workRoot, cross, wrongBase);
  const r5 = runNode('pack-release.cjs', [TAG, `--platform=${HOST}`, '--skip-pack', '--rezip', `--work-root=${workRoot}`]);
  assert.strictEqual(r5.status, 1, 'platform drift in VERSION.json must fail');
  assert.ok(r5.out.includes('platform='), `expected a platform drift message, got:\n${r5.out.slice(-800)}`);
}

// ─────────────────────────── T9 archive builder ───────────────────────────
function t9() {
  // makeArchive runs the archiver with cwd=parent: a relative dir used to be resolved twice
  // and tar failed with "Failed to open <archive>" (no file, exit 1).
  for (const platform of ['linux', 'win']) {
    const absDir = path.join(TMP, 't9', platform, `test-ss-${platform}`);
    fs.mkdirSync(absDir, { recursive: true });
    fs.writeFileSync(path.join(absDir, 'start' + (platform === 'linux' ? '.sh' : '.bat')), 'echo ok\n');
    const relDir = path.relative(process.cwd(), absDir);
    const res = platformLib.makeArchive(relDir, platform, () => {});
    assert.ok(res.ok, `${platform}: archiving a relative path must succeed`);
    assert.ok(fs.existsSync(res.file), `${platform}: archive missing at ${res.file}`);
    assert.ok(fs.statSync(res.file).size > 0, `${platform}: archive is empty`);
    assert.ok(res.file.endsWith(platformLib.archiveExt(platform)), `${platform}: wrong archive extension`);
  }
}

// ─────────────────────────── main ───────────────────────────
console.log('');
console.log('='.repeat(78));
console.log(`  pack-release --platform self-check  (host=${HOST}, node ${process.version})`);
console.log(`  artifacts: ${path.relative(ROOT, TMP)}`);
console.log('='.repeat(78));

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

test('T1 platform primitives (naming / archive / native tag / ELF-PE)', t1);
test('T2 asset naming per platform', t2);
test('T3 release notes follow the target platform', t3);
test('T4 packager --platform=linux produces .sh + LF .env', t4);
test('T5 packager --platform=win keeps .bat + CRLF .env', t5);
test('T6 pack-release --platform=linux: tar.gz + LF sha256 + manifest', t6);
test('T7 pack-release --platform=win: zip + CRLF sha256 + manifest', t7);
test('T8 guards (cross-pack / --exe / unknown platform / drift)', t8);
test('T9 archive builder (relative path, per-platform format)', t9);

console.log('');
console.log('='.repeat(78));
if (failures) {
  console.log(`  ${failures} test(s) FAILED (${results.length - failures}/${results.length} passed)`);
  console.log(`  Artifacts kept for inspection: ${TMP}`);
  console.log('='.repeat(78));
  process.exit(1);
}
console.log(`  All ${results.length} tests passed.`);
console.log('='.repeat(78));
if (!process.env.KEEP_TEST_ARTIFACTS) fs.rmSync(TMP, { recursive: true, force: true });
process.exit(0);
