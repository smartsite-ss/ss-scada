// bin/publish-smart-site/build.cjs — [1] Build step (backend pnpm build / frontend build:web + best-effort plugins)
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, cp, os, SS_NODE, SS_EDITOR, opt, BUILD_HEAP, BUILD_ENV, TOTAL, C, step, info, fail, run, runAllowFail } = ctx;

  // ─────────────────────────── Implementation ───────────────────────────


  function runBuildStep() {
// ── [1] Build ──────────────────────────────────────────────────
step(1, TOTAL, 'Building (backend / frontend)');
let tempWebEnv = null;
if (opt.build) {
  info(
    `Build heap limit: ${BUILD_HEAP.mb} MB (free physical memory ${BUILD_HEAP.freeMb} MB / total ${BUILD_HEAP.totalMb} MB; source: ${BUILD_HEAP.source})`,
  );
  if (BUILD_HEAP.freeMb < 6144) {
    info(
      C.warn(
        `⚠️ Low free physical memory (${BUILD_HEAP.freeMb} MB): the frontend build may OOM. Close other memory-heavy programs, use --no-build to reuse existing dist, or set --build-heap=<MB> explicitly.`,
      ),
    );
  }
  if (opt.server) {
    info('Backend: pnpm build (ss-services/ss-node -> apps/ss-node-server/dist)');
    run('pnpm', ['build'], SS_NODE, BUILD_ENV);
  }
  if (opt.web) {
    // The frontend must be built same-origin (relative URLs), otherwise an absolute API base gets baked in (see header note 3)
    const envLocal = path.join(SS_EDITOR, 'apps', 'web', '.env.production.local');
    tempWebEnv = envLocal;
    fs.writeFileSync(
      envLocal,
      [
        '# 由 bin/publish-smart-site.cjs 临时生成（构建后自动删除）',
        '# 单包 S1 同源部署：API/WS 走相对地址，避免烤入 http://localhost:4000',
        'VITE_API_BASE_URL=',
        'VITE_WS_URL=',
        'VITE_DEPLOY_BASE=/',
        '',
      ].join('\r\n'),
      'utf8',
    );
    info(C.warn(`Temporarily writing ${path.relative(ROOT, envLocal)} (VITE_API_BASE_URL cleared -> same origin)`));
    try {
      // ss-scada adaptation: standalone ESM artifacts of directory plugins (dist-plugins) rely on
      // the importmap singleton, while several plugins in this repo import @scada-editor/system directly
      // (v7 plugins do not, and system/shared has no importmap singleton artifact yet) => build:plugins
      // always fails. App-bundled plugins (build:web via vite-plugin-bundled-plugins) are what runs
      // in a single-package release, so this step is best effort: warn only, never block a release (standalone plugin publishing is a known TODO).
      info('Frontend: pnpm build:plugins (standalone plugin artifacts; best effort, failures do not block)');
      // Cross-platform: `cmd /c pnpm` only exists on Windows; runAllowFail handles both shells
      const r = runAllowFail('pnpm', ['build:plugins'], SS_EDITOR, { VITE_DEPLOY_BASE: '/', ...BUILD_ENV });
      if (r.status !== 0) {
        info(
          C.warn(
            '! build:plugins failed (skipped): dist-plugins standalone plugin artifacts missing. ' +
              'The package still contains all in-app plugins (build:web); only the standalone hot-update flow is affected.',
          ),
        );
      }
      info(`Frontend: pnpm build:web:${opt.mode} (Vite mode=production|scada|data)`);
      const webCmd = opt.mode === 'full' ? 'build:web' : `build:web:${opt.mode}`;
      run('pnpm', [webCmd], SS_EDITOR, BUILD_ENV);
    } finally {
      if (tempWebEnv && fs.existsSync(tempWebEnv)) {
        fs.rmSync(tempWebEnv, { force: true });
        info(C.dim('Removed temporary .env.production.local'));
      }
    }
  }
} else {
  info(C.dim('Skipping build, using existing dist artifacts'));
}

  }


  return {
    runBuildStep,
  };
};
