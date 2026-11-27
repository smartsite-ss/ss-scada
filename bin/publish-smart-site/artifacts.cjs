// bin/publish-smart-site/artifacts.cjs — [2][3] step: copy backend dist / i18n and frontend web / web/plugins artifacts
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, cp, os, mirror, cpSyncFiltered, ensureDir, SERVER_DIST_SRC, I18N_SOURCES, WEB_DIST_SRC, PLUGINS_DIST_SRC, opt, TOTAL, C, step, info, fail } = ctx;

  // ─────────────────────────── Implementation ───────────────────────────


  function runArtifactsStep() {
    const { T } = ctx;
// ── [2] Backend artifacts ──────────────────────────────────────────────
step(2, TOTAL, 'Copying backend artifacts (dist / i18n)');
if (opt.server) {
  mirror(SERVER_DIST_SRC, path.join(T, 'dist'));
  info(`dist ← ${path.relative(ROOT, SERVER_DIST_SRC)}`);
  const i18nSrc = I18N_SOURCES.find((p) => fs.existsSync(p));
  if (!i18nSrc) fail('i18n assets not found (packages/ss-sdk/src/i18n or deployed i18n/)');
  mirror(i18nSrc, path.join(T, 'i18n'));
  info(`i18n ← ${path.relative(ROOT, i18nSrc)}`);
} else {
  info(C.dim('Skipped (--no-server)'));
}

// ── [3] Frontend artifacts ─────────────────────────────────────────────
step(3, TOTAL, 'Copying frontend artifacts (web / web/plugins)');
if (opt.web) {
  if (!fs.existsSync(path.join(WEB_DIST_SRC, 'index.html'))) {
    fail(`Frontend artifact missing: ${path.join(WEB_DIST_SRC, 'index.html')} (build first, or drop --no-build)`);
  }
  mirror(WEB_DIST_SRC, path.join(T, 'web'));
  info(`web ← ${path.relative(ROOT, WEB_DIST_SRC)}`);
  // Drop the dev-time importmap: apps/web/public/import-map.json is the Vite dev server @fs
  // mapping (contains packer absolute paths); the production importmap is inlined into index.html by the shared-deps plugin.
  const devImportMap = path.join(T, 'web', 'import-map.json');
  if (fs.existsSync(devImportMap)) {
    fs.rmSync(devImportMap, { force: true });
    info('Removed web/import-map.json (dev @fs mapping; production uses an inline importmap)');
  }
  if (fs.existsSync(PLUGINS_DIST_SRC)) {
    // ⚠️ purge:false — overlay instead of mirror: web/dist/plugins also carries capability.json / plugin-overrides.json
    // (capability snapshots for AI page generation and MCP component_*), and a /MIR would delete them.
    mirror(PLUGINS_DIST_SRC, path.join(T, 'web', 'plugins'), { purge: false });
    info(`web/plugins ← ${path.relative(ROOT, PLUGINS_DIST_SRC)} (overlay mode, capability.json preserved)`);
    const capabilityJson = path.join(T, 'web', 'plugins', 'capability.json');
    if (!fs.existsSync(capabilityJson)) {
      info(
        C.dim(
          '- web/plugins/capability.json missing: this product line does not generate the snapshot (AI page generator component capability table); add a generation step if AI page generation is needed',
        ),
      );
    }
  } else {
    info(C.warn(`${path.relative(ROOT, PLUGINS_DIST_SRC)} not found, skipping plugin artifacts`));
  }
} else {
  info(C.dim('Skipped (--no-web)'));
}

  }


  return {
    runArtifactsStep,
  };
};
