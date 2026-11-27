// bin/publish-smart-site/verify.cjs — [9] step: artifact completeness check (required files / module graph gate), returns the failure count
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, cp, opt, TOTAL, C, step, info, fail,
    run, platform, BASE_SERVICE_BINARIES, NODE_RUNTIME_BIN
  } = ctx;
  const platformLib = require('./platform.cjs');

  // ─────────────────────────── Implementation ───────────────────────────


  function runVerifyStep() {
    const { T, pkg, builtAt, inherited } = ctx;
// ── [9] Verification and summary ────────────────────────────────────────────
step(9, TOTAL, 'Verifying artifacts');
const isLinux = platform === 'linux';
const bins = BASE_SERVICE_BINARIES[platform];
// Fail when the platform map is missing: the old fallback to win reported "linux package only lacks binaries" as a pass
if (!bins) fail(`Verification: no base service binary map for platform "${platform}" (expected win | linux)`);
const checks = [
  ['dist/main.js', '后端入口'],
  ['node_modules', '生产依赖'],
  ['i18n', '国际化资源'],
  ['web/index.html', '前端入口'],
  ['.env', '运行时配置'],
];
if (isLinux) {
  checks.push(['start.sh', '启动脚本（Linux）']);
  checks.push(['stop.sh', '停止脚本']);
  checks.push(['status.sh', '状态脚本']);
  checks.push(['self-test.sh', '目标机自检脚本']);
} else {
  checks.push(
    opt.launcher === 'exe'
      ? ['start.bat', '启动脚本（薄启动器 exe）']
      : ['start.bat', '启动脚本'],
  );
  checks.push(['self-test.bat', '目标机自检脚本']);
}
if (!isLinux && opt.launcher === 'exe') {
  checks.push(['SmartSite.exe', '薄启动器可执行文件']);
  checks.push(['start-node.bat', 'node 形态启动脚本（排障用）']);
}
if (opt.withData) {
  checks.push(['data/init', '数据资产（init SQL）']);
  checks.push(['data/dicts', '数据资产（字典）']);
  if (opt.userData) checks.push(['data/db/ss-node.db', '全局库（含现网数据）']);
}
if (opt.withServices) {
  checks.push([`base_services/${bins.redis}`, 'Redis 二进制']);
  checks.push([`base_services/${bins.influxd}`, 'InfluxDB 二进制']);
  checks.push(['base_services/influxdb2-2.7.8/config.yaml', 'InfluxDB 配置（engine-path → ../../rtdb）']);
  checks.push([`base_services/${bins.nanomq}`, 'NanoMQ 二进制']);
  checks.push(['base_services/nanomq/config/nanomq.conf', 'NanoMQ 配置']);
  checks.push(['rtdb/influxdb2', '时序数据落点（空目录）']);
  checks.push([isLinux ? '_start-services.sh' : '_start-services.bat', '基础服务引导脚本']);
  checks.push([isLinux ? 'init-influxdb.sh' : 'init-influxdb.bat', 'InfluxDB 一次性初始化脚本']);
}
if (opt.withNode) checks.push([NODE_RUNTIME_BIN[platform], `随包 Node（${process.version}）`]);
if (opt.service) {
  if (isLinux) {
    checks.push([`systemd/smart-site-${opt.port}.service`, 'systemd 单元文件']);
    checks.push(['install-service.sh', '服务安装脚本']);
    checks.push(['uninstall-service.sh', '服务卸载脚本']);
  } else {
    checks.push(['install-service.bat', '服务安装脚本']);
    checks.push(['uninstall-service.bat', '服务卸载脚本']);
    checks.push(['service-run.bat', '服务后台运行器']);
  }
}
let bad = 0;
for (const [rel, desc] of checks) {
  const ok = fs.existsSync(path.join(T, rel));
  if (!ok) bad++;
  info(`${ok ? C.ok('✓') : C.err('✗')} ${rel.padEnd(34)} ${desc}`);
}

// ── Platform consistency gate (linux): executable bits ──────────────────────
// Existence alone would accept a package whose start.sh lacks 0755 inside the tar.gz: users then hit Permission denied on ./start.sh.
// NTFS has no POSIX exec bits, so cross-platform packaging cannot be judged; only a note is printed, no failure counted.
if (isLinux) {
  const execFiles = ['start.sh', 'stop.sh', 'status.sh', 'self-test.sh'];
  if (opt.withServices) execFiles.push('_start-services.sh', 'init-influxdb.sh');
  if (opt.service) execFiles.push('install-service.sh', 'uninstall-service.sh');
  if (opt.withNode) execFiles.push(NODE_RUNTIME_BIN.linux);
  if (process.platform === 'win32') {
    info(
      C.dim(
        `- exec bits not verifiable on a ${process.platform} host (NTFS has no POSIX mode): ` +
          `${execFiles.length} script(s) rely on writeSh() 0755 + tar.gz extraction; verify on Linux with \`ls -l start.sh\``,
      ),
    );
  } else {
    const notExec = execFiles.filter((rel) => {
      const full = path.join(T, rel);
      if (!fs.existsSync(full)) return false;
      try {
        fs.accessSync(full, fs.constants.X_OK);
        return false;
      } catch {
        return true;
      }
    });
    if (notExec.length) bad++;
    info(
      `${notExec.length ? C.err('✗') : C.ok('✓')} ${'executable bits (Linux)'.padEnd(34)} ${
        notExec.length ? `not executable: ${notExec.join(', ')}` : `${execFiles.length} script(s)/binaries +x`
      }`,
    );
  }
}

// ── Platform consistency gate: binary container format (ELF / PE) ───────────
// Historical gap: base_services had a single source directory, so .exe files built on Windows slipped into a linux package and
// the target got only "Exec format error" when ./start.sh tried to start base services (it looks like the service never started).
const binTargets = [];
if (opt.withServices) {
  for (const rel of Object.values(bins)) binTargets.push(`base_services/${rel}`);
}
if (opt.withNode) binTargets.push(NODE_RUNTIME_BIN[platform]);
let binChecked = 0;
const binMismatch = [];
for (const rel of binTargets) {
  const full = path.join(T, rel);
  if (!fs.existsSync(full)) continue;
  const res = platformLib.checkBinaryPlatform(full, platform);
  if (res.ok === false) binMismatch.push(`${rel} (found ${res.actual}, expected ${res.expected})`);
  else if (res.ok === true) binChecked++;
}
if (binMismatch.length) {
  bad++;
  info(C.err(`✗ ${'binary platform (ELF/PE)'.padEnd(34)} ${binMismatch.join('; ')}`));
  info(
    C.warn(
      `  Action: put ${platform} builds under ss-run/${platform === 'linux' ? 'ss-linux' : 'ss-win'}/base_services/, ` +
        'or pack on a matching host.',
    ),
  );
} else if (binTargets.length) {
  info(
    C.ok(
      `✓ ${'binary platform (ELF/PE)'.padEnd(34)} ${binChecked} verified as ${platformLib.expectedBinaryFormat(platform)}`,
    ),
  );
}
const webPluginsOk = fs.existsSync(path.join(T, 'web', 'plugins'));
info(`${webPluginsOk ? C.ok('✓') : C.warn('!')} ${'web/plugins'.padEnd(34)} plugin artifacts`);
// --data-exclude assertion: the excluded directories must NOT be inside the package
for (const name of opt.dataExclude) {
  const leaked = fs.existsSync(path.join(T, 'data', name));
  if (leaked) bad++;
  info(
    `${leaked ? C.err('✗') : C.ok('✓')} ${('data/' + name + ' (excluded)').padEnd(34)} should be excluded`,
  );
}
if (!opt.withData && !fs.existsSync(path.join(T, 'data'))) {
  info(C.dim('- data/ absence is expected: this package reuses ss-run/ss/data'));
}
if (opt.withData && !opt.userData && !fs.existsSync(path.join(T, 'data', 'db', 'ss-node.db'))) {
  info(C.dim('- Global DB db/ss-node.db not included (--no-user-data): target creates it and runs migrations on first start'));
}

// ── Reuse form: DATA_DIR in .env must really point at the existing data directory ──
// Historical incident: DATA_DIR was hardcoded to '../data' while the default target ss-run/ss-win/04-win-node is one level deeper than
// ss-run/ss/<pkg> => the package started against the empty DB under ss-run/ss-win/data (login always 401).
if (!opt.withData) {
  const dataDirResolved = path.resolve(T, ctx.ENV_DATA_DIR);
  const dbResolved = path.join(dataDirResolved, 'db', 'ss-node.db');
  const dirOk = fs.existsSync(dataDirResolved);
  const dbOk = fs.existsSync(dbResolved);
  if (!dirOk) bad++;
  info(
    `${dirOk ? C.ok('✓') : C.err('✗')} ${'DATA_DIR'.padEnd(34)} ${ctx.ENV_DATA_DIR} → ${dataDirResolved}`,
  );
  info(
    `${dbOk ? C.ok('✓') : C.warn('!')} ${'DATA_DIR/db/ss-node.db'.padEnd(34)} ${
      dbOk ? 'Global DB present' : 'Global DB missing (target creates an empty DB on first start: no accounts, no projects)'
    }`,
  );
}

// ── Directory plugin manifests must match their artifacts ──
// Historical incident: after a partial build:plugins failure the old manifest stayed in public/plugins and the runtime imported
// a batch of .mjs files that do not exist (and the SPA fallback returned index.html as a module).
const pluginsRoot = path.join(T, 'web', 'plugins');
if (fs.existsSync(pluginsRoot)) {
  const missing = [];
  const categories = fs
    .readdirSync(pluginsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  for (const category of categories) {
    const manifestPath = path.join(pluginsRoot, category, 'plugin-manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    let manifest = null;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (_e) {
      continue;
    }
    for (const entry of manifest.entries || []) {
      if (!entry || !entry.url) continue;
      const rel = String(entry.url).replace(/^\/plugins\//, '').replace(/^\//, '');
      const filePath = path.join(pluginsRoot, rel.replace(/\//g, path.sep));
      if (!fs.existsSync(filePath)) missing.push(`${category}/${entry.type}`);
    }
  }
  if (missing.length) {
    bad++;
    info(
      C.err(
        `✗ ${'web/plugins manifest'.padEnd(34)} ${missing.length} entries missing artifacts (first 5: ${missing.slice(0, 5).join(', ')})`,
      ),
    );
    info(C.warn('  Action: re-run pnpm build:plugins before packaging (or fix the plugin dependencies for that category).'));
  } else {
    info(C.ok(`✓ ${'web/plugins manifest'.padEnd(34)} manifest matches artifacts`));
  }

  // Source plugin count vs manifest entries: prevents a "silent slim-down" after a partial build:plugins failure
  // (array misalignment, a whole category failing, etc.: the manifest looks self-consistent while components vanish).
  const categoriesJson = path.join(ROOT, 'ss-editor', 'packages', 'plugins', 'categories.json');
  if (fs.existsSync(categoriesJson)) {
    let directoryCategories = [];
    try {
      directoryCategories = JSON.parse(fs.readFileSync(categoriesJson, 'utf8'))
        .filter((c) => c.deployMode === 'directory')
        .map((c) => c.id);
    } catch (_e) {
      directoryCategories = [];
    }
    for (const category of directoryCategories) {
      const sourceCategoryDir = path.join(ROOT, 'ss-editor', 'packages', 'plugins', category);
      if (!fs.existsSync(sourceCategoryDir)) continue;
      const sourceCount = fs
        .readdirSync(sourceCategoryDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && fs.existsSync(path.join(sourceCategoryDir, d.name, 'index.ts')))
        .length;
      const manifestPath = path.join(pluginsRoot, category, 'plugin-manifest.json');
      let shippedCount = null;
      if (fs.existsSync(manifestPath)) {
        try {
          shippedCount = (JSON.parse(fs.readFileSync(manifestPath, 'utf8')).entries || []).length;
        } catch (_e) {
          shippedCount = null;
        }
      }
      const countOk = shippedCount === sourceCount;
      if (!countOk) bad++;
      info(
        `${countOk ? C.ok('✓') : C.err('✗')} ${('plugins/' + category).padEnd(34)} source ${sourceCount} / manifest ${
          shippedCount === null ? 'missing' : shippedCount
        } entries`,
      );
    }
  }
}

// ── The dev importmap must not be packaged ──
// apps/web/public/import-map.json is the Vite dev server @fs mapping (contains packer absolute paths);
// production uses the importmap inlined in index.html, so shipping this file leaks paths and can mislead troubleshooting.
if (fs.existsSync(path.join(T, 'web', 'import-map.json'))) {
  bad++;
  info(C.err(`✗ ${'web/import-map.json'.padEnd(34)} dev @fs mapping must not be bundled`));
}

// Module graph gate: really load the backend module graph once to prove the dependencies are complete.
// This proves "it can start" far better than listing directories — it catches MODULE_NOT_FOUND (missing dependency) incidents.
if (fs.existsSync(path.join(T, 'dist', 'main.js')) && fs.existsSync(path.join(T, 'node_modules'))) {
  info('Module graph gate: loading dist/app.module.js (child process, does not pollute this process environment)...');
  const gate = cp.spawnSync(
    process.execPath,
    ['-e', "require('./dist/app.module.js'); console.log('[gate] module graph OK');"],
    {
      cwd: T,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: 'inherit',
    },
  );
  if (gate.status === 0) {
    info(C.ok('✓ Module graph loadable (dependencies complete)'));
  } else {
    info(C.err('✗ Module graph check failed: incomplete dependencies (see MODULE_NOT_FOUND above)'));
    info(
      C.warn(
        '  Action: do not repackage with --no-install-missing; or run pnpm build in the workspace first to generate all dist artifacts.',
      ),
    );
    bad++;
  }
}

    return bad;
  }


  return {
    runVerifyStep,
  };
};
