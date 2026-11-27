// bin/publish-smart-site/selftest.cjs — self test (--self-test): start a staged copy, probe health/index/SPA, clean up, write the result back to VERSION.json
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const platformLib = require('./platform.cjs');
  const { fs, path, cp, os, ROOT, opt,
    C,
    info,
    fail,
    sleepSync,
    rmDirWithRetry,
    httpStatusSync,
    portListeningSync,
    readJson,
    mirror } = ctx;

  // ─────────────────────────── Implementation ───────────────────────────

/**
 * Self test (--self-test): copy the artifacts into a sibling staging directory and actually start it once.
 *
 * Why a staging copy: it keeps the delivery package clean (no data/logs, WAL or test data) and never touches
 * an instance already running on the packer; Lite overrides (empty REDIS_HOST + sqlite) avoid writing to
 * shared Redis/InfluxDB.
 *
 * Pass criteria: /api/v1/system/health 200 + index 200 + SPA deep route 200; overall timeout 180s.
 */
function selfTestPackage(pkg) {
  const port = Number(pkg.port);
  const startedAt = new Date().toISOString();
  const result = { runAt: startedAt, mode: 'lite-staged', port, pass: false, checks: {} };

  if (portListeningSync(port)) {
    info(C.warn(`Port ${port} already in use => skipping self test (avoid conflict with a running instance)`));
    result.skipped = `port ${port} already listening`;
    return result;
  }

  const staging = path.join(path.dirname(pkg.dir), `_selftest_${path.basename(pkg.dir)}`);
  try {
    if (fs.existsSync(staging)) rmDirWithRetry(staging);
    info(`Staged copy: ${path.relative(ROOT, staging)} (excluding base_services / rtdb)`);
    mirror(pkg.dir, staging, { excludeDirs: ['base_services', 'rtdb'] });

    const nodeExe = pkg.withNode
      ? path.join(staging, ...(pkg.platform === 'linux' ? ['node', 'bin', 'node'] : ['node', 'node.exe']))
      : process.execPath;
    if (!fs.existsSync(nodeExe)) fail(`Self test: node executable not found ${nodeExe}`);
    const logFile = path.join(staging, 'selftest-stdout.log');
    const out = fs.openSync(logFile, 'w');

    info('Starting: node dist/main.js (Lite overrides: REDIS_HOST= + HISTORICAL_DATA_BACKEND=sqlite)');
    const child = cp.spawn(nodeExe, [path.join(staging, 'dist', 'main.js')], {
      cwd: staging,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
        UV_THREADPOOL_SIZE: '8',
        REDIS_HOST: '',
        HISTORICAL_DATA_BACKEND: 'sqlite',
      },
      stdio: ['ignore', out, out],
      windowsHide: true,
      // POSIX: own process group so killTree(-pid) reaps the collector children too
      detached: process.platform !== 'win32',
    });

    const deadline = Date.now() + 180000;
    let health = 0;
    let waited = 0;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      health = httpStatusSync(`http://127.0.0.1:${port}/api/v1/system/health`, 4);
      if (health === 200) break;
      sleepSync(2000);
      waited += 2;
    }
    result.checks.health = health;
    result.checks.healthWaitSeconds = waited;

    if (health === 200) {
      result.checks.index = httpStatusSync(`http://127.0.0.1:${port}/`, 6);
      result.checks.spaDeepRoute = httpStatusSync(`http://127.0.0.1:${port}/system/device`, 6);
      result.pass = result.checks.index === 200 && result.checks.spaDeepRoute === 200;
    }

    // Kill the process tree (Windows: taskkill /T; POSIX: SIGKILL to the process group — the child must be started detached)
    if (child.exitCode === null) {
      platformLib.killTree(child.pid);
    }
    fs.closeSync(out);
    // Handles are released with a delay, so allow a grace period before clearing the staging directory (avoids EPERM)
    sleepSync(2500);

    if (result.pass) {
      info(
        C.ok(
          `✓ Self test passed: health=200 (${waited}s) - index=${result.checks.index} - SPA deep route=${result.checks.spaDeepRoute}`,
        ),
      );
    } else {
      info(C.err(`✗ Self test failed: ${JSON.stringify(result.checks)}`));
      info(`  Startup log (last 30 lines, ${path.relative(ROOT, logFile)}):`);
      const tail = fs.readFileSync(logFile, 'utf8').split(/\r?\n/).slice(-30);
      for (const line of tail) if (line.trim()) info(`    ${line}`);
    }
  } finally {
    if (fs.existsSync(staging)) {
      if (rmDirWithRetry(staging)) info(C.dim('Staged copy cleaned up'));
    }
  }
  result.finishedAt = new Date().toISOString();
  return result;
}


  return {
    selfTestPackage,
  };
};
