// bin/publish-smart-site/zip.cjs — distribution archive (--zip): zip for Windows targets, tar.gz for Linux + sha256
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.
//
// Platform differences are centralized in platform.cjs:
//   - Windows target: zip (bsdtar -a → Info-ZIP zip → 7z → Compress-Archive fallback)
//   - Linux target:   tar.gz (GNU tar has no -a, and exec bits + UTF-8 names must be preserved)
// zip does not keep exec bits, so using zip for Linux would leave start.sh / node non-executable;
// hence Linux always uses tar.gz (see the "dual-platform release" notes in docs).

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, C, info, fail, sha256FileSync, platform: targetPlatform } = ctx;
  const platformLib = require('./platform.cjs');
  const target = targetPlatform || platformLib.hostPlatform();

  // ─────────────────────────── Implementation ───────────────────────────

/** Distribution archive (--zip): produce <package>.zip|.tar.gz + .sha256 */
function zipPackage(dir) {
  const parent = path.dirname(dir);
  const base = path.basename(dir);
  const ext = platformLib.archiveExt(target);
  const archivePath = path.join(parent, `${base}${ext}`);
  const t0 = Date.now();
  info(`Compressing: ${base}/ -> ${path.basename(archivePath)} (${platformLib.archiveLabel(target)}; large packages may take several minutes)`);

  const res = platformLib.makeArchive(dir, target, (line) => info(C.dim(line)));
  if (!res.ok || !fs.existsSync(archivePath)) {
    info(
      C.err(
        target === 'linux'
          ? '✗ Compression failed (tar missing?) — install tar/gzip, no sha256 generated'
          : '✗ Compression failed (no sha256 generated)',
      ),
    );
    return null;
  }

  const sizeMb = (fs.statSync(archivePath).size / 1048576).toFixed(1);
  const hash = sha256FileSync(archivePath);
  // Linux verifies with sha256sum -c, so line endings must be LF (CRLF makes sha256sum -c report a format error)
  const eol = target === 'linux' ? '\n' : '\r\n';
  fs.writeFileSync(`${archivePath}.sha256`, `${hash}  ${path.basename(archivePath)}${eol}`, 'utf8');
  info(C.ok(`✓ ${path.basename(archivePath)}  ${sizeMb} MB  in ${((Date.now() - t0) / 60000).toFixed(1)} min`));
  info(`sha256 = ${hash}`);
  info(`Checksum file: ${path.relative(ROOT, `${archivePath}.sha256`)}`);
  if (target === 'linux') {
    info(C.dim(`Verify on target: sha256sum -c ${path.basename(archivePath)}.sha256`));
    info(C.dim(`Extract on target: tar -xzf ${path.basename(archivePath)}  (exec bits preserved)`));
  } else {
    info(C.dim(`Verify on target: certutil -hashfile ${path.basename(archivePath)} SHA256`));
  }
  return { file: archivePath, sha256: hash, size: fs.statSync(archivePath).size };
}


  return {
    zipPackage,
  };
};
