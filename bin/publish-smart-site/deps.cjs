// bin/publish-smart-site/deps.cjs — production dependencies: workspace package scan, baseline bootstrap, target node_modules fill ([5] step)
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { fs, path, cp, os, ROOT, SS_NODE,
    SS_EDITOR,
    RUN_SS,
    PROD_DEPS_SRC,
    opt,
    C,
    step,
    info,
    fail,
    mirror,
    run,
    ensureDir,
    readJson,
    rmDirWithRetry } = ctx;

  // ─────────────────────────── Implementation ───────────────────────────

/**
 * Scan workspace packages that can be overlaid into node_modules (@ss-node/* with an existing dist).
 *
 * ⚠️ Note: `packages/ss-storage/` is itself a package while its subdirectories
 * (ss-storage-influx / -influx3 / -tdengine) are packages too => **always keep descending after a hit**,
 * otherwise nested workspace packages are missed and the runtime fails with MODULE_NOT_FOUND.
 */
function scanWorkspacePackages() {
  const out = [];
  const seen = new Set();
  const SKIP = new Set([
    'node_modules',
    'dist',
    'dist_test',
    'src',
    'coverage',
    'scripts',
    'test',
    'tests',
    '__tests__',
  ]);
  const walk = (dir, depth) => {
    if (depth > 2 || !fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || SKIP.has(e.name) || e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      const pjPath = path.join(full, 'package.json');
      if (fs.existsSync(pjPath)) {
        const pj = readJson(pjPath);
        if (
          pj &&
          typeof pj.name === 'string' &&
          pj.name.startsWith('@ss-node/') &&
          fs.existsSync(path.join(full, 'dist'))
        ) {
          if (!seen.has(pj.name)) {
            seen.add(pj.name);
            out.push({ name: pj.name, dir: full });
          }
        }
      }
      walk(full, depth + 1); // keep descending: nested workspace packages (e.g. packages/ss-storage/*)
    }
  };
  walk(path.join(SS_NODE, 'packages'), 0);
  return out;
}

/**
 * Production dependency baseline bootstrap (ss-scada adaptation).
 *
 * The v7 packer reuses the deployed artifacts ss-run/ss/services/ss-node/node_modules as a flat production baseline;
 * ss-scada has no such baseline yet => build one on first run from the workspace manifests + lockfile:
 *   1) the staging directory holds manifests only (root package.json / pnpm-workspace.yaml / .npmrc / pnpm-lock.yaml
 *      + each workspace package.json, no sources);
 *   2) pnpm install --frozen-lockfile --prod --ignore-scripts --config.node-linker=hoisted
 *      => flat (hoisted) production node_modules; workspace packages are manifest directories whose dist is overlaid in step [6];
 *   3) native modules (sqlite3) are not build artifacts => copy the compiled binding from the workspace node_modules/.pnpm;
 *   4) move node_modules into RUN_SS/services/ss-node (i.e. PROD_DEPS_SRC) and clean up the staging directory.
 * Idempotent: returns immediately when the baseline exists. The packer then copies it as usual, unaware of the difference.
 */
function ensureProdDepsBaseline() {
  if (fs.existsSync(PROD_DEPS_SRC)) return;
  info(C.warn(`Production dependency baseline missing, bootstrapping: ${path.relative(ROOT, PROD_DEPS_SRC)}`));

  const stage = path.join(RUN_SS, 'services', `.stage-baseline-${Date.now()}`);
  const stageModules = path.join(stage, 'node_modules');
  try {
    ensureDir(stage);
    // 1) Root manifests
    for (const f of ['package.json', 'pnpm-workspace.yaml', '.npmrc', 'pnpm-lock.yaml']) {
      const src = path.join(SS_NODE, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(stage, f));
    }
    // 2) package.json of every workspace package (relative paths kept; node_modules/dist etc. skipped)
    const SKIP = new Set(['node_modules', 'dist', 'dist_test', 'coverage', 'scripts', '__tests__']);
    const collectManifests = (dir, rel, depth) => {
      if (depth > 4 || !fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!e.isDirectory() || e.name.startsWith('.') || SKIP.has(e.name)) continue;
        const full = path.join(dir, e.name);
        const relNext = rel ? path.join(rel, e.name) : e.name;
        const pj = path.join(full, 'package.json');
        if (fs.existsSync(pj)) {
          const dstRel = path.join(stage, relNext);
          ensureDir(dstRel);
          fs.copyFileSync(pj, path.join(dstRel, 'package.json'));
        }
        collectManifests(full, relNext, depth + 1);
      }
    };
    collectManifests(path.join(SS_NODE, 'packages'), 'packages', 0);
    collectManifests(path.join(SS_NODE, 'apps'), 'apps', 0);

    // 3) Flat production install (skip native builds; bindings are copied from the workspace afterwards)
    run('pnpm', ['install', '--frozen-lockfile', '--prod', '--ignore-scripts', '--config.node-linker=hoisted'], stage);
    if (!fs.existsSync(stageModules)) fail('Baseline bootstrap: pnpm install produced no node_modules');

    // 4) Copy the compiled sqlite3 binding (available in the workspace .pnpm; a hoisted layout has no .pnpm, fill per version)
    const pnpmStore = path.join(SS_NODE, 'node_modules', '.pnpm');
    if (fs.existsSync(pnpmStore)) {
      const sqlite3Dirs = [];
      const walkSqlite3 = (dir, depth) => {
        if (depth > 6 || !fs.existsSync(dir)) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!e.isDirectory()) continue;
          if (e.name === 'sqlite3') {
            const pj = readJson(path.join(dir, e.name, 'package.json'));
            if (pj) sqlite3Dirs.push({ dir: path.join(dir, e.name), version: pj.version });
            continue;
          }
          walkSqlite3(path.join(dir, e.name), depth + 1);
        }
      };
      walkSqlite3(stageModules, 0);
      for (const { dir, version } of sqlite3Dirs) {
        const variantDir = fs
          .readdirSync(pnpmStore)
          .find((n) => n === `sqlite3@${version}` || n.startsWith(`sqlite3@${version}@`));
        const bindingSrc = variantDir
          ? path.join(
              pnpmStore,
              variantDir,
              'node_modules',
              'sqlite3',
              'build',
              'Release',
              'node_sqlite3.node',
            )
          : null;
        if (!bindingSrc || !fs.existsSync(bindingSrc)) {
          info(C.warn(`  ! Compiled binding for sqlite3@${version} not found (${path.relative(ROOT, dir)}); runtime will fall back to bindings lookup`));
          continue;
        }
        ensureDir(path.join(dir, 'build', 'Release'));
        fs.copyFileSync(bindingSrc, path.join(dir, 'build', 'Release', 'node_sqlite3.node'));
        info(`  sqlite3@${version} binding ← ${path.relative(ROOT, bindingSrc)}`);
      }
    }

    // 5) Move node_modules into the official baseline location
    ensureDir(path.dirname(PROD_DEPS_SRC));
    if (fs.existsSync(PROD_DEPS_SRC)) fs.rmSync(PROD_DEPS_SRC, { recursive: true, force: true });
    fs.renameSync(stageModules, PROD_DEPS_SRC);
    info(C.ok(`Production dependency baseline ready: ${path.relative(ROOT, PROD_DEPS_SRC)}`));
  } finally {
    if (fs.existsSync(stage)) {
      try {
        fs.rmSync(stage, { recursive: true, force: true });
      } catch {
        info(C.warn(`Failed to clean staging directory (can be removed manually): ${stage}`));
      }
    }
  }
}

/**
 * Collect "third-party dependencies needed at runtime" = main app deps ∪ workspace package deps.
 * Used to detect whether the reused baseline lacks dependencies introduced by newer code.
 */
function collectRequiredDeps(workspacePkgs) {
  const req = new Map();
  const add = (deps) => {
    for (const [k, v] of Object.entries(deps || {})) if (!req.has(k)) req.set(k, v);
  };
  const appPkg = readJson(path.join(SS_NODE, 'apps', 'ss-node-server', 'package.json'));
  add(appPkg && appPkg.dependencies);
  for (const p of workspacePkgs) {
    const pj = readJson(path.join(p.dir, 'package.json'));
    add(pj && pj.dependencies);
  }
  return req;
}


  function runDepsStep() {
    const { T, TOTAL } = ctx;

// ── [5] Production dependencies ──────────────────────────────────────────────
step(5, TOTAL, 'Preparing production dependencies node_modules');
ensureProdDepsBaseline();
const targetModules = path.join(T, 'node_modules');
if (opt.server && opt.deps) {
  if (opt.linkDeps) {
    if (fs.existsSync(targetModules)) fs.rmSync(targetModules, { recursive: true, force: true });
    // The guard must consider BOTH the target and the host platform:
    // a junction is a packer-side directory link only (mklink /J is Windows-only); a Linux package needs real files,
    // otherwise the tar.gz would carry a dangling link and node_modules would be unusable after extraction.
    if (opt.platform === 'linux') {
      fail(
        '--link-deps cannot be used for a Linux target: a directory junction is Windows-only and cannot be ' +
          'archived into a tar.gz. Drop --link-deps (copy the baseline instead).',
      );
    }
    if (process.platform !== 'win32') fail('--link-deps is Windows only (mklink /J)');
    const r = cp.spawnSync('cmd', ['/c', 'mklink', '/J', targetModules, PROD_DEPS_SRC], {
      stdio: 'inherit',
    });
    if (r.status !== 0) fail('Failed to create directory junction');
    info(`node_modules junction -> ${path.relative(ROOT, PROD_DEPS_SRC)}`);
  } else {
    if (!fs.existsSync(PROD_DEPS_SRC)) fail(`Production dependency baseline does not exist: ${PROD_DEPS_SRC}`);
    info(`Copying third-party dependency baseline ← ${path.relative(ROOT, PROD_DEPS_SRC)} (may take 1-3 minutes)`);
    mirror(PROD_DEPS_SRC, targetModules);
  }

  // ── [6] Overlay the latest workspace dist into @ss-node/* ──────────────────
  step(6, TOTAL, 'Overlaying workspace packages @ss-node/* (avoid stale published packages)');
  const pkgs = scanWorkspacePackages();
  const isJunction = opt.linkDeps;
  let overlaid = 0;
  for (const p of pkgs) {
    const dst = path.join(targetModules, ...p.name.split('/'));
    if (isJunction) {
      // In junction mode nothing can be written into the link (it would pollute the source), so skip the overlay
      continue;
    }
    ensureDir(dst);
    mirror(path.join(p.dir, 'dist'), path.join(dst, 'dist'));
    fs.copyFileSync(path.join(p.dir, 'package.json'), path.join(dst, 'package.json'));
    const pkgI18n = path.join(p.dir, 'i18n');
    if (fs.existsSync(pkgI18n)) mirror(pkgI18n, path.join(dst, 'i18n'));
    overlaid++;
  }
  if (isJunction) {
    info(
      C.warn(
        `--link-deps mode: skipping overlay of ${pkgs.length} @ss-node/* packages (avoid polluting the baseline directory). ` +
          `If workspace packages in the baseline are outdated, use the default copy mode instead.`,
      ),
    );
  } else {
    info(C.ok(`Overlaid ${overlaid} workspace packages (including new ones such as ss-collector-calc)`));
  }
  // ── [6b] Fill third-party dependency gaps: the reused baseline may lack deps added by newer code ──
  // Typical: @ss-node/ss-core now needs @modelcontextprotocol/sdk while the old baseline lacks it =>
  // runtime MODULE_NOT_FOUND (same class as the 2026-09-04 deployment manifest omission, see ci_ss_backand.bat comments).
  if (!isJunction) {
    const missing = [];
    for (const [name, range] of collectRequiredDeps(pkgs)) {
      const r = String(range);
      if (r.startsWith('workspace:')) continue; // provided by the workspace overlay
      try {
        require.resolve(name, { paths: [targetModules] });
      } catch {
        missing.push(`${name}@${r}`);
      }
    }
    if (!missing.length) {
      info(C.ok('No missing third-party dependencies'));
    } else if (!opt.installMissing) {
      info(
        C.warn(
          `Found ${missing.length} missing dependencies, but auto-install is disabled by --no-install-missing: ${missing.join(', ')}`,
        ),
      );
    } else {
      info(`Found ${missing.length} missing dependencies, installing: ${missing.join(', ')}`);
      const staging = path.join(ROOT, 'temp', 'smart-site-deps');
      fs.rmSync(staging, { recursive: true, force: true });
      ensureDir(staging);
      const depsObj = {};
      for (const m of missing) {
        const i = m.lastIndexOf('@');
        depsObj[m.slice(0, i)] = m.slice(i + 1);
      }
      fs.writeFileSync(
        path.join(staging, 'package.json'),
        JSON.stringify(
          { name: 'smart-site-deps', private: true, version: '0.0.0', dependencies: depsObj },
          null,
          2,
        ),
        'utf8',
      );
      run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], staging);
      // Merge into the target node_modules (keep existing entries to avoid polluting the reused baseline)
      let copied = 0;
      const merge = (src, dst) => {
        for (const e of fs.readdirSync(src, { withFileTypes: true })) {
          const s = path.join(src, e.name);
          const d = path.join(dst, e.name);
          if (e.isDirectory()) {
            if (e.name.startsWith('@')) {
              ensureDir(d);
              merge(s, d);
            } else if (!fs.existsSync(d)) {
              fs.cpSync(s, d, { recursive: true, dereference: true });
              copied++;
            }
          } else if (!fs.existsSync(d)) {
            fs.copyFileSync(s, d);
          }
        }
      };
      merge(path.join(staging, 'node_modules'), targetModules);
      fs.rmSync(staging, { recursive: true, force: true });
      info(C.ok(`Installed ${copied} dependency package directories`));
    }
  }
} else {
  info(C.dim(opt.server ? 'Skipping dependencies (--no-deps)' : 'Skipped (--no-server)'));
  step(6, TOTAL, 'Skipping workspace package overlay');
  info(C.dim('Dependencies not updated'));
}


  }


  return {
    scanWorkspacePackages,
    ensureProdDepsBaseline,
    collectRequiredDeps,
    runDepsStep,
  };
};
