// bin/publish-smart-site/scripts.cjs — generators: start/stop/status/self-test/service .bat scripts (UTF-8 BOM + CRLF)
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, cp, os, opt,
    C,
    info,
    writeBat,
    writeSh,
    LAUNCHER_SOURCE,
    LAUNCHER_BUILD_SCRIPT,
    SS_NODE,
    run } = ctx;
  const platformLib = require('./platform.cjs');

  // ─────────────────────────── Implementation ───────────────────────────

/**
 * start.bat: one-click start.
 *
 * Order: verify artifacts → (Standard tier) start bundled redis/influxd and wait for their ports → start the backend in the foreground
 * (the backend serves the frontend SPA, so Web + API + WS share one port).
 *
 * Note: does not rely on `AUTO_START_BASE_SERVICES` (no consumer for that key yet, see file header 6));
 *     prefers the bundled node\node.exe (when packaged), otherwise the node on PATH.
 */
function writeStartBat(pkg, fileName = 'start.bat') {
  const port = pkg.port;
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'REM ============================================================',
    'REM  Smart Site - single-process launcher (S1, no Nginx)',
    `REM  Port: ${port}   Web+API: http://localhost:${port}/`,
    `REM  Mode: ${pkg.mode}   Tier: ${pkg.tier}   Self-contained: ${pkg.internalPaths ? 'yes' : 'no'}`,
    'REM ============================================================',
    'set "NODE_ENV=production"',
    'set "UV_THREADPOOL_SIZE=8"',
    'cd /d "%~dp0"',
    '',
    'if not exist "dist\\main.js" (',
    '    echo [ERROR] dist\\main.js not found. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "node_modules" (',
    '    echo [ERROR] node_modules not found. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist ".env" (',
    '    echo [ERROR] .env not found. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "web\\index.html" (',
    '    echo [ERROR] web\\index.html not found - WEB_DIST_DIR hosting needs it. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'REM ---- node binary: prefer the one bundled in node\\ ----',
    'set "SS_NODE=node"',
    'if exist "%~dp0node\\node.exe" set "SS_NODE=%~dp0node\\node.exe"',
  ];

  if (pkg.withServices) {
    writeStartServicesBat(pkg);
    // One-time InfluxDB initialization (idempotent): setup creates the org/bucket and writes the token back to .env (same template as v7)
    const tplDir = path.join(__dirname, 'templates');
    for (const f of ['init-influxdb.bat', 'init-influxdb.cjs']) {
      const src = path.join(tplDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(pkg.dir, f));
      else info(C.warn(`! Template ${f} missing, InfluxDB init script not generated`));
    }
    lines.push(
      '',
      'REM ---- bundled base services (redis :6379 / influxdb :8086 / nanomq :1883) ----',
      'if exist "%~dp0_start-services.bat" call "%~dp0_start-services.bat"',
      'REM ---- one-time InfluxDB initialization (skipped automatically when already initialized) ----',
      'if exist "%~dp0init-influxdb.bat" call "%~dp0init-influxdb.bat" auto',
    );
  }

  lines.push(
    '',
    'echo ============================================================',
    'echo   Smart Site (single-process, no Nginx)',
    'echo ============================================================',
    `echo   Web / API : http://localhost:${port}/`,
    `echo   Health    : http://localhost:${port}/api/v1/system/health`,
    pkg.internalPaths
      ? 'echo   Data dir  : .\\data   (bundled with this package)'
      : `echo   Data dir  : ${String(pkg.dataDir).replace(/\//g, '\\')}   (shared, do NOT run together with :4000)`,
    pkg.withServices
      ? 'echo   Services  : bundled (redis :6379 / influxdb :8086)'
      : `echo   Services  : external / tier=${pkg.tier}`,
    'echo ============================================================',
    'echo.',
    '"%SS_NODE%" --version',
    'echo.',
    'REM pass the ABSOLUTE entry path: stop.bat matches processes by command line containing this package root',
    '"%SS_NODE%" "%~dp0dist\\main.js"',
    'echo.',
    'echo [EXIT] service stopped',
    'pause',
    '',
  );
  writeBat(path.join(pkg.dir, fileName), lines);
}

/**
 * start.bat (--exe form): one-click start = invoke the thin launcher SmartSite.exe.
 *
 * The only difference from the node form: **the entry point becomes the exe** (no console window, logs go to data/logs/launcher.log).
 * Base services are still started by the launcher itself through _start-services.bat; the backend behaves exactly as in the node form.
 * For troubleshooting use start-node.bat instead (classic node start with visible logs).
 */
function writeStartBatExeLauncher(pkg) {
  const port = pkg.port;
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'REM ============================================================',
    'REM  Smart Site - mode 5 thin exe launcher (plan A, zero backend changes)',
    `REM  Port: ${port}   Web+API: http://localhost:${port}/`,
    `REM  Mode: ${pkg.mode}   Tier: ${pkg.tier}   Launcher: exe`,
    'REM  SmartSite.exe only hides the console and starts node\\node.exe with',
    'REM  dist\\main.js. Troubleshooting with visible logs: start-node.bat',
    'REM ============================================================',
    'cd /d "%~dp0"',
    '',
    'if not exist "SmartSite.exe" (',
    '    echo [ERROR] SmartSite.exe not found. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "dist\\main.js" (',
    '    echo [ERROR] dist\\main.js not found. Re-run publish-smart-site.bat',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "node\\node.exe" (',
    '    echo [ERROR] node\\node.exe not found - the thin launcher does not embed a Node runtime.',
    '    echo         Re-run publish-smart-site.bat with --with-node --exe',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'echo ============================================================',
    'echo   Smart Site (single-process, no Nginx, thin exe launcher)',
    'echo ============================================================',
    `echo   Web / API : http://localhost:${port}/`,
    `echo   Health    : http://localhost:${port}/api/v1/system/health`,
    'echo   Logs      : .\\data\\logs\\launcher.log',
    'echo ============================================================',
    'echo.',
    '',
    'REM detach so this cmd window closes immediately; the launcher keeps running',
    'start "" "%~dp0SmartSite.exe"',
    'exit /b 0',
    '',
  ];
  writeBat(path.join(pkg.dir, 'start.bat'), lines);
}

/**
 * Build the thin launcher (--exe): calls bin\build-launcher-exe.ps1 and puts SmartSite.exe in the package root.
 *
 * csc is not inlined here so the "command line build" and the "packaging build" share the SAME arguments (no drift between the two).
 */
function writeLauncherExe(pkg) {
  if (!fs.existsSync(LAUNCHER_BUILD_SCRIPT)) {
    console.error(`[ERROR] Thin launcher build script missing: ${LAUNCHER_BUILD_SCRIPT}`);
    process.exit(1);
  }
  if (!fs.existsSync(LAUNCHER_SOURCE)) {
    console.error(`[ERROR] Thin launcher source missing: ${LAUNCHER_SOURCE}`);
    process.exit(1);
  }

  const outputPath = path.join(pkg.dir, 'SmartSite.exe');
  const r = cp.spawnSync(
    'powershell',
    ['-ExecutionPolicy', 'Bypass', '-NoProfile', '-File', LAUNCHER_BUILD_SCRIPT, '-OutputPath', outputPath],
    { stdio: 'inherit', cwd: ROOT },
  );
  if (r.status !== 0 || !fs.existsSync(outputPath)) {
    console.error('[ERROR] Thin launcher compilation failed (see csc output above)');
    process.exit(1);
  }
  info(`SmartSite.exe generated (thin launcher, ${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB)`);
}

/**
 * _start-services.bat: start the BUNDLED base services according to the .env tier (shared by start.bat and service-run.bat).
 *
 * - `REDIS_HOST=localhost` → start base_services\redis\redis-server.exe (cwd must be the redis directory: redis.conf uses `dir ./`)
 * - `HISTORICAL_DATA_BACKEND=influxdb` → start base_services\influxdb2-2.7.8\influxd.exe (its config.yaml uses ../../rtdb relative to the exe)
 * - skip when the port is already listening (avoids conflicts with external or already running instances)
 * - note: does not rely on `AUTO_START_BASE_SERVICES` (no consumer for that key, see file header 6))
 */
function writeStartServicesBat(pkg) {
  const lines = [
    '@echo off',
    'REM  Started by start.bat / service-run.bat - do not run directly',
    'setlocal',
    'cd /d "%~dp0"',
    '',
    'if not exist "base_services\\redis\\redis-server.exe" goto :ss_skip_redis',
    'findstr /r /c:"^REDIS_HOST=localhost" ".env" >nul 2>&1',
    'if errorlevel 1 goto :ss_skip_redis',
    'netstat -ano | findstr ":6379 " | findstr LISTENING >nul 2>&1',
    'if not errorlevel 1 goto :ss_skip_redis',
    'echo [INFO] starting Redis (:6379) from base_services\\redis ...',
    'pushd "base_services\\redis"',
    'start "ss-redis" /min redis-server.exe redis.conf',
    'popd',
    'call :ss_wait_port 6379 30',
    ':ss_skip_redis',
    '',
    'if not exist "base_services\\influxdb2-2.7.8\\influxd.exe" goto :ss_skip_influx',
    'findstr /r /c:"^HISTORICAL_DATA_BACKEND=influxdb" ".env" >nul 2>&1',
    'if errorlevel 1 goto :ss_skip_influx',
    'netstat -ano | findstr ":8086 " | findstr LISTENING >nul 2>&1',
    'if not errorlevel 1 goto :ss_skip_influx',
    'echo [INFO] starting InfluxDB (:8086) from base_services\\influxdb2-2.7.8 ...',
    'pushd "base_services\\influxdb2-2.7.8"',
    'start "ss-influxd" /min influxd.exe',
    'popd',
    'call :ss_wait_port 8086 60',
    ':ss_skip_influx',
    '',
    'if not exist "base_services\\nanomq\\bin\\nanomq.exe" goto :ss_skip_nanomq',
    'findstr /r /c:"^NANOMQ_PORT=1883" ".env" >nul 2>&1',
    'if errorlevel 1 goto :ss_skip_nanomq',
    'netstat -ano | findstr ":1883 " | findstr LISTENING >nul 2>&1',
    'if not errorlevel 1 goto :ss_skip_nanomq',
    'echo [INFO] starting NanoMQ (:1883) from base_services\\nanomq ...',
    'pushd "base_services\\nanomq\\bin"',
    'start "ss-nanomq" /min nanomq.exe start --conf ..\\config\\nanomq.conf',
    'popd',
    'call :ss_wait_port 1883 30',
    ':ss_skip_nanomq',
    'exit /b 0',
    '',
    'REM ---- helper: wait for a listening port (%%1=port, %%2=max seconds) ----',
    ':ss_wait_port',
    'set /a "SS_WAIT=0"',
    ':ss_wait_port_loop',
    'netstat -ano | findstr ":%~1 " | findstr LISTENING >nul 2>&1',
    'if not errorlevel 1 exit /b 0',
    'set /a "SS_WAIT+=1"',
    'if %SS_WAIT% GEQ %~2 exit /b 0',
    'REM use ping instead of timeout: timeout.exe needs a console (fails under a service/task)',
    'ping -n 2 127.0.0.1 >nul',
    'goto :ss_wait_port_loop',
    '',
  ];
  writeBat(path.join(pkg.dir, '_start-services.bat'), lines);
}

/**
 * self-test.bat / _selftest-run.bat: a self test that runs ON THE TARGET machine.
 *
 * Runs in place (not on a staged copy): start the backend once with Lite overrides → probe health / index / SPA deep route →
 * finish with stop.bat. It writes `data\logs\selftest-stdout.log` and a little runtime data, which is expected.
 */
function writeSelfTestBat(pkg) {
  const port = pkg.port;
  writeBat(path.join(pkg.dir, '_selftest-run.bat'), [
    '@echo off',
    'chcp 65001 >nul',
    'REM  Launched by self-test.bat - do not run directly',
    'cd /d "%~dp0"',
    'set "NODE_ENV=production"',
    'set "UV_THREADPOOL_SIZE=8"',
    'set "REDIS_HOST="',
    'set "HISTORICAL_DATA_BACKEND=sqlite"',
    'set "SS_NODE=node"',
    'if exist "%~dp0node\\node.exe" set "SS_NODE=%~dp0node\\node.exe"',
    'if not exist "data\\logs" mkdir "data\\logs"',
    '"%SS_NODE%" "%~dp0dist\\main.js" >> "%~dp0data\\logs\\selftest-stdout.log" 2>&1',
    'exit /b %ERRORLEVEL%',
    '',
  ]);

  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal enabledelayedexpansion',
    'REM ============================================================',
    `REM  Self test for the deployed package (port ${port})`,
    'REM  Starts the backend with Lite overrides (no Redis/InfluxDB),',
    'REM  probes health / index / SPA deep route, then stops it again.',
    'REM ============================================================',
    'cd /d "%~dp0"',
    'if not exist "dist\\main.js" (echo [ERROR] dist\\main.js missing & pause & exit /b 1)',
    '',
    `netstat -ano | findstr ":${port} " | findstr LISTENING >nul 2>&1`,
    'if not errorlevel 1 (',
    `    echo [WARN] port ${port} is already listening - run stop.bat first, then retry.`,
    '    pause',
    '    exit /b 2',
    ')',
    '',
    'echo [INFO] starting backend for self test ...',
    'start "ss-selftest" /min cmd /c "%~dp0_selftest-run.bat"',
    '',
    'set "SS_OK=0"',
    'set /a "SS_I=0"',
    ':ss_wait',
    'set /a "SS_I+=1"',
    `for /f "delims=" %%c in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 4 \'http://127.0.0.1:${port}/api/v1/system/health\').StatusCode } catch { 0 }"') do set "SS_HEALTH=%%c"`,
    'if "!SS_HEALTH!"=="200" goto :ss_ready',
    'if !SS_I! GEQ 90 goto :ss_timeout',
    'REM use ping instead of timeout: timeout.exe needs a console (fails with redirected stdin)',
    'ping -n 3 127.0.0.1 >nul',
    'goto :ss_wait',
    '',
    ':ss_timeout',
    'echo [FAIL] backend did not become healthy in 180s (health=!SS_HEALTH!)',
    'echo        see data\\logs\\selftest-stdout.log',
    'goto :ss_stop',
    '',
    ':ss_ready',
    `for /f "delims=" %%c in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 \'http://127.0.0.1:${port}/\').StatusCode } catch { 0 }"') do set "SS_INDEX=%%c"`,
    `for /f "delims=" %%c in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 \'http://127.0.0.1:${port}/system/device\').StatusCode } catch { 0 }"') do set "SS_SPA=%%c"`,
    'echo [OK]   health     = !SS_HEALTH!  (waited !SS_I! s)',
    'echo [OK]   index      = !SS_INDEX!',
    'echo [OK]   SPA route  = !SS_SPA!',
    'if "!SS_INDEX!"=="200" if "!SS_SPA!"=="200" set "SS_OK=1"',
    '',
    ':ss_stop',
    'echo [INFO] stopping test instance ...',
    'call "%~dp0stop.bat"',
    'echo.',
    'if "!SS_OK!"=="1" (',
    '    echo ============================================================',
    '    echo   SELF TEST PASSED',
    '    echo ============================================================',
    ') else (',
    '    echo ============================================================',
    '    echo   SELF TEST FAILED - see data\\logs\\selftest-stdout.log',
    '    echo ============================================================',
    ')',
    'pause',
    '',
  ];
  writeBat(path.join(pkg.dir, 'self-test.bat'), lines);
}

/** service-run.bat: background runner (called by the Windows service / scheduled task; starts base services, then runs the backend in the foreground) */
function writeServiceRunBat(pkg) {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'REM  Background runner for the Windows service / scheduled task (see install-service.bat)',
    'cd /d "%~dp0"',
    'set "NODE_ENV=production"',
    'set "UV_THREADPOOL_SIZE=8"',
    'if not exist "data\\logs" mkdir "data\\logs"',
    'set "SS_NODE=node"',
    'if exist "%~dp0node\\node.exe" set "SS_NODE=%~dp0node\\node.exe"',
  ];
  if (pkg.withServices) {
    lines.push('if exist "%~dp0_start-services.bat" call "%~dp0_start-services.bat"');
  }
  lines.push(
    'REM console output -> data\\logs\\service-stdout.log (winston keeps writing data\\logs too)',
    '"%SS_NODE%" "%~dp0dist\\main.js" >> "%~dp0data\\logs\\service-stdout.log" 2>&1',
    'exit /b %ERRORLEVEL%',
    '',
  );
  writeBat(path.join(pkg.dir, 'service-run.bat'), lines);
}

/**
 * install-service.bat / uninstall-service.bat: register the package for auto-start on boot.
 *
 * NSSM is preferred (auto restart on crash + log redirection + rotation); when nssm.exe is missing it falls back to
 * "scheduled task ONSTART + SYSTEM" — neither requires third-party software on the target.
 */
function writeServiceScripts(pkg) {
  const ssh = `SmartSite-${pkg.port}`;
  const nodeLine = pkg.withNode
    ? 'set "SS_NODE=%~dp0node\\node.exe"'
    : 'set "SS_NODE=node"';
  const install = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal enabledelayedexpansion',
    'REM ============================================================',
    'REM  Register Smart Site as an auto-start Windows service',
    `REM  Service name: ${ssh}   (NSSM preferred, Scheduled Task fallback)`,
    'REM ============================================================',
    'cd /d "%~dp0"',
    `set "SERVICE_NAME=${ssh}"`,
    'set "PKG_DIR=%~dp0"',
    nodeLine,
    'if not exist "%SS_NODE%" (',
    '    echo [ERROR] node not found: %SS_NODE%',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "dist\\main.js" (',
    '    echo [ERROR] dist\\main.js not found - run this inside the released package',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'set "NSSM="',
    'if exist "%~dp0nssm.exe" set "NSSM=%~dp0nssm.exe"',
    'if not defined NSSM for %%I in (nssm.exe) do if not "%%~$PATH:I"=="" set "NSSM=%%~$PATH:I"',
    'if defined NSSM goto :use_nssm',
    '',
    'REM ---- fallback: Scheduled Task (no third-party tool needed) ----',
    'echo [INFO] nssm.exe not found - using a Scheduled Task instead (onstart, SYSTEM).',
    'schtasks /Create /TN "%SERVICE_NAME%" /TR "\\"%PKG_DIR%service-run.bat\\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F',
    'if errorlevel 1 ( echo [ERROR] schtasks failed & pause & exit /b 1 )',
    'echo [OK] Scheduled task "%SERVICE_NAME%" created (auto-start at boot).',
    'echo      start now : schtasks /Run /TN "%SERVICE_NAME%"',
    'echo      remove    : uninstall-service.bat',
    'echo      logs      : data\\logs\\service-stdout.log',
    'goto :done',
    '',
    ':use_nssm',
    'echo [INFO] using NSSM: %NSSM%',
    '"%NSSM%" install "%SERVICE_NAME%" "%SS_NODE%" "%PKG_DIR%dist\\main.js"',
    '"%NSSM%" set "%SERVICE_NAME%" AppDirectory "%PKG_DIR%"',
    '"%NSSM%" set "%SERVICE_NAME%" AppEnvironmentExtra NODE_ENV=production UV_THREADPOOL_SIZE=8',
    '"%NSSM%" set "%SERVICE_NAME%" AppStdout "%PKG_DIR%data\\logs\\service-stdout.log"',
    '"%NSSM%" set "%SERVICE_NAME%" AppStderr "%PKG_DIR%data\\logs\\service-stderr.log"',
    '"%NSSM%" set "%SERVICE_NAME%" AppRotateFiles 1',
    '"%NSSM%" set "%SERVICE_NAME%" Start SERVICE_AUTO_START',
    '"%NSSM%" start "%SERVICE_NAME%"',
    'echo [OK] Windows service "%SERVICE_NAME%" installed and started.',
    '',
    ':done',
    'REM NOTE: bundled redis/influxd are started by service-run.bat (and by start.bat).',
    'pause',
    '',
  ];
  writeBat(path.join(pkg.dir, 'install-service.bat'), install);

  const uninstall = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    `REM  Remove the "${ssh}" service / scheduled task`,
    'cd /d "%~dp0"',
    `set "SERVICE_NAME=${ssh}"`,
    'set "NSSM="',
    'if exist "%~dp0nssm.exe" set "NSSM=%~dp0nssm.exe"',
    'if not defined NSSM for %%I in (nssm.exe) do if not "%%~$PATH:I"=="" set "NSSM=%%~$PATH:I"',
    'if defined NSSM goto :use_nssm',
    'schtasks /End /TN "%SERVICE_NAME%" 2>nul',
    'schtasks /Delete /TN "%SERVICE_NAME%" /F',
    'echo [INFO] scheduled task removed (if it existed).',
    'goto :done',
    '',
    ':use_nssm',
    '"%NSSM%" stop "%SERVICE_NAME%"',
    '"%NSSM%" remove "%SERVICE_NAME%" confirm',
    'echo [INFO] Windows service removed.',
    '',
    ':done',
    'echo [INFO] leftover processes (if any) can be stopped with stop.bat',
    'pause',
    '',
  ];
  writeBat(path.join(pkg.dir, 'uninstall-service.bat'), uninstall);
}

/** stop.bat: stop only THIS package's node/redis/influxd (matched by the executable directory, so other instances are not killed) */
function writeStopBat(pkg) {
  const names = pkg.withServices
    ? "@('node.exe','redis-server.exe','influxd.exe','nanomq.exe')"
    : "@('node.exe')";
  const psCmd = [
    "$root='%~dp0';",
    `$names=${names};`,
    '$p=Get-CimInstance Win32_Process | Where-Object { $names -contains $_.Name -and (($_.Name -eq \'node.exe\' -and $_.CommandLine -like (\'*\'+$root+\'*\')) -or ($_.Name -ne \'node.exe\' -and $_.ExecutablePath -like ($root+\'*\'))) };',
    "if ($p) { $p | ForEach-Object { Write-Host ('[OK] kill ' + $_.Name + ' PID ' + $_.ProcessId); Stop-Process -Id $_.ProcessId -Force } } else { Write-Host '[INFO] no smart-site process found' }",
  ].join(' ');
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'REM  Stop processes owned by THIS package only (matched by executable/image path)',
    'cd /d "%~dp0"',
    'echo [INFO] Stopping smart-site processes ...',
    `powershell -NoProfile -Command "${psCmd}"`,
    'echo [INFO] done.',
    'echo [INFO] NOTE: SQLite WAL is crash-safe; next start will replay/checkpoint it.',
    'endlocal',
    '',
  ];
  writeBat(path.join(pkg.dir, 'stop.bat'), lines);
}

function writeStatusBat(pkg) {
  const port = pkg.port;
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    `REM  Status of smart-site (port ${port})`,
    'cd /d "%~dp0"',
    'echo ============================================================',
    'echo   Smart Site status',
    'echo ============================================================',
    'echo [1] processes owned by this package:',
    `powershell -NoProfile -Command "$root='%~dp0'; $names=@('node.exe'${pkg.withServices ? ",'redis-server.exe','influxd.exe','nanomq.exe'" : ''}); Get-CimInstance Win32_Process | Where-Object { $names -contains $_.Name -and (($_.Name -eq 'node.exe' -and $_.CommandLine -like ('*'+$root+'*')) -or ($_.Name -ne 'node.exe' -and $_.ExecutablePath -like ($root+'*'))) } | ForEach-Object { Write-Host ('    PID ' + $_.ProcessId + '  ' + $_.Name) }"`,
    `echo [2] port ${port}:`,
    `netstat -ano | findstr ":${port} " | findstr LISTENING`,
  ];
  if (pkg.withServices) {
    lines.push(
      'echo [2b] base service ports 6379 / 8086 / 1883:',
      'netstat -ano | findstr ":6379 " | findstr LISTENING',
      'netstat -ano | findstr ":8086 " | findstr LISTENING',
      'netstat -ano | findstr ":1883 " | findstr LISTENING',
    );
  }
  lines.push(
    `echo [3] health http://localhost:${port}/api/v1/system/health :`,
    `powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 \'http://localhost:${port}/api/v1/system/health\'; Write-Host (\'    HTTP \' + $r.StatusCode + \' \' + $r.Content) } catch { Write-Host \'    unreachable\' }"`,
    `echo [3b] page http://localhost:${port}/ (SPA hosting) :`,
    `powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 \'http://localhost:${port}/\'; Write-Host (\'    HTTP \' + $r.StatusCode + \'  bytes=\' + $r.RawContentLength) } catch { Write-Host \'    unreachable\' }"`,
    `echo [3c] SPA fallback (deep route) :`,
    `powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 \'http://localhost:${port}/system/device\'; Write-Host (\'    HTTP \' + $r.StatusCode) } catch { Write-Host \'    unreachable\' }"`,
    'echo [4] version:',
    'if exist "VERSION.json" (type VERSION.json) else (echo     VERSION.json missing)',
    'echo.',
    'endlocal',
    '',
  );
  writeBat(path.join(pkg.dir, 'status.bat'), lines);
}

// ═══════════════════════ Linux (.sh) generators ═══════════════════════
//
// Design notes:
//   - LF only, no BOM (a CRLF shebang fails with `bad interpreter`).
//   - Port probing uses bash /dev/tcp, so neither netstat nor ss is required.
//   - Process ownership is matched by the absolute package path in the command line
//     (`pkill -f "$PKG_DIR/dist/main.js"`), the POSIX counterpart of stop.bat's
//     "CommandLine contains package root" rule; bundled services match by their
//     executable path under base_services/.
//   - start.sh stays in the foreground (systemd Type=simple / docker friendly);
//     bundled services are backgrounded by _start-services.sh.

/** Generate the init-influxdb.sh wrapper (reuses templates/init-influxdb.cjs, same logic as Windows) */
function writeInitInfluxSh(pkg) {
  writeSh(path.join(pkg.dir, 'init-influxdb.sh'), [
    '#!/usr/bin/env bash',
    '# One-time InfluxDB initialization (idempotent) - wraps init-influxdb.cjs',
    'set -euo pipefail',
    'cd "$(dirname "${BASH_SOURCE[0]}")"',
    'SS_NODE="${SS_NODE:-node}"',
    '[ -x ./node/bin/node ] && SS_NODE=./node/bin/node',
    'exec "$SS_NODE" ./init-influxdb.cjs "$@"',
  ]);
}

/** start.sh: one-click start (runs the backend in the foreground, systemd / docker friendly) */
function writeStartSh(pkg) {
  const port = pkg.port;
  const lines = [
    '#!/usr/bin/env bash',
    '# ============================================================',
    '#  Smart Site - single-process launcher (Linux, S1, no Nginx)',
    `#  Port: ${port}   Web+API: http://localhost:${port}/`,
    `#  Mode: ${pkg.mode}   Tier: ${pkg.tier}   Self-contained: ${pkg.internalPaths ? 'yes' : 'no'}`,
    '# ============================================================',
    'set -euo pipefail',
    '',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    'export NODE_ENV=production',
    'export UV_THREADPOOL_SIZE=8',
    '',
    'die() { echo "[ERROR] $*" >&2; exit 1; }',
    '',
    '[ -f dist/main.js ] || die "dist/main.js not found. Re-run bin/publish-smart-site.sh"',
    '[ -d node_modules ] || die "node_modules not found. Re-run bin/publish-smart-site.sh"',
    '[ -f .env ] || die ".env not found. Re-run bin/publish-smart-site.sh"',
    '[ -f web/index.html ] || die "web/index.html not found - WEB_DIST_DIR hosting needs it"',
    '',
    'SS_NODE="${SS_NODE:-node}"',
    'if [ -x "$PKG_DIR/node/bin/node" ]; then SS_NODE="$PKG_DIR/node/bin/node"; fi',
    'if ! command -v "$SS_NODE" >/dev/null 2>&1 && [ ! -x "$SS_NODE" ]; then',
    '    die "node not found: install Node 20+ or repackage with --with-node"',
    'fi',
    '',
    '# self-heal native bindings (sqlite3) from runtime/native/<os>-<arch>/',
    'if [ -f "$PKG_DIR/runtime/restore-native.cjs" ]; then',
    '    "$SS_NODE" "$PKG_DIR/runtime/restore-native.cjs" || true',
    'fi',
  ];

  if (pkg.withServices) {
    writeStartServicesSh(pkg);
    // One-time InfluxDB initialization (same as Windows: the template cjs is reused as is)
    const tplDir = path.join(__dirname, 'templates');
    for (const f of ['init-influxdb.cjs']) {
      const src = path.join(tplDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(pkg.dir, f));
      else info(C.warn(`! Template ${f} missing, InfluxDB init script not generated`));
    }
    writeInitInfluxSh(pkg);
    lines.push(
      '',
      '# ---- bundled base services (redis :6379 / influxdb :8086 / nanomq :1883) ----',
      'if [ -x "$PKG_DIR/_start-services.sh" ]; then',
      '    "$PKG_DIR/_start-services.sh" || true',
      'fi',
      'if [ -x "$PKG_DIR/init-influxdb.sh" ]; then',
      '    "$PKG_DIR/init-influxdb.sh" auto || true',
      'fi',
    );
  }

  lines.push(
    '',
    'echo "============================================================"',
    'echo "  Smart Site (single-process, no Nginx)"',
    'echo "============================================================"',
    `echo "  Web / API : http://localhost:${port}/"`,
    `echo "  Health    : http://localhost:${port}/api/v1/system/health"`,
    pkg.internalPaths
      ? 'echo "  Data dir  : ./data   (bundled with this package)"'
      : `echo "  Data dir  : ${pkg.dataDir}   (shared, do NOT run together with :4000)"`,
    pkg.withServices
      ? 'echo "  Services  : bundled (redis :6379 / influxdb :8086 / nanomq :1883)"'
      : `echo "  Services  : external / tier=${pkg.tier}"`,
    'echo "============================================================"',
    '"$SS_NODE" --version || true',
    'exec "$SS_NODE" "$PKG_DIR/dist/main.js"',
  );
  writeSh(path.join(pkg.dir, 'start.sh'), lines);
}

/** _start-services.sh: start the bundled base services (called by start.sh) */
function writeStartServicesSh(pkg) {
  const lines = [
    '#!/usr/bin/env bash',
    '#  Started by start.sh / systemd unit - do not run directly',
    'set -uo pipefail',
    '',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    'port_open() {',
    '    (exec 3<>"/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1',
    '}',
    '',
    'wait_port() {',
    '    local port="$1" secs="$2" i=0',
    '    while [ "$i" -lt "$secs" ]; do',
    '        port_open "$port" && return 0',
    '        sleep 1',
    '        i=$((i + 1))',
    '    done',
    '    echo "[WARN] port $port not listening after ${secs}s"',
    '    return 0',
    '}',
    '',
    'LOG_DIR="$PKG_DIR/data/logs"',
    'mkdir -p "$LOG_DIR"',
    '[ -f .env ] || exit 0',
    '',
    'if [ -x base_services/redis/redis-server ] && grep -q "^REDIS_HOST=localhost" .env && ! port_open 6379; then',
    '    echo "[INFO] starting Redis (:6379) from base_services/redis ..."',
    '    ( cd base_services/redis && nohup ./redis-server redis.conf >"$LOG_DIR/redis-stdout.log" 2>&1 & )',
    '    wait_port 6379 30',
    'fi',
    '',
    'if [ -x base_services/influxdb2-2.7.8/influxd ] && grep -q "^HISTORICAL_DATA_BACKEND=influxdb" .env && ! port_open 8086; then',
    '    echo "[INFO] starting InfluxDB (:8086) from base_services/influxdb2-2.7.8 ..."',
    '    ( cd base_services/influxdb2-2.7.8 && nohup ./influxd >"$LOG_DIR/influxd-stdout.log" 2>&1 & )',
    '    wait_port 8086 60',
    'fi',
    '',
    'if [ -x base_services/nanomq/bin/nanomq ] && grep -q "^NANOMQ_PORT=1883" .env && ! port_open 1883; then',
    '    echo "[INFO] starting NanoMQ (:1883) from base_services/nanomq ..."',
    '    ( cd base_services/nanomq/bin && nohup ./nanomq start --conf ../config/nanomq.conf >"$LOG_DIR/nanomq-stdout.log" 2>&1 & )',
    '    wait_port 1883 30',
    'fi',
    '',
    'exit 0',
  ];
  writeSh(path.join(pkg.dir, '_start-services.sh'), lines);
}

/** stop.sh: stop only this package's processes (matched by package path in the command line / executable path) */
function writeStopSh(pkg) {
  const lines = [
    '#!/usr/bin/env bash',
    '#  Stop processes owned by THIS package only (matched by absolute package path)',
    'set -uo pipefail',
    '',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    'echo "[INFO] Stopping smart-site processes ..."',
    '',
    'stop_pat() {',
    '    local pat="$1"',
    '    if pgrep -f "$pat" >/dev/null 2>&1; then',
    '        echo "[OK] kill: $pat"',
    '        pkill -TERM -f "$pat" 2>/dev/null || true',
    '        sleep 1',
    '        pkill -KILL -f "$pat" 2>/dev/null || true',
    '    fi',
    '}',
    '',
    'if [ -f runtime/ss-node.pid ]; then',
    '    pid="$(cat runtime/ss-node.pid 2>/dev/null || true)"',
    '    if [ -n "${pid:-}" ] && kill -0 "$pid" 2>/dev/null; then',
    '        echo "[OK] kill: PID $pid (runtime/ss-node.pid)"',
    '        kill -TERM "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true',
    '        sleep 1',
    '        kill -KILL "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true',
    '    fi',
    '    rm -f runtime/ss-node.pid',
    'fi',
    '',
    'stop_pat "$PKG_DIR/dist/main.js"',
  ];
  if (pkg.withServices) {
    lines.push(
      'stop_pat "$PKG_DIR/base_services/"',
      'stop_pat "$PKG_DIR/base_services/redis/"',
      'stop_pat "$PKG_DIR/base_services/influxdb2-2.7.8/"',
      'stop_pat "$PKG_DIR/base_services/nanomq/"',
    );
  }
  lines.push(
    '',
    'echo "[INFO] done."',
    'echo "[INFO] NOTE: SQLite WAL is crash-safe; next start will replay/checkpoint it."',
  );
  writeSh(path.join(pkg.dir, 'stop.sh'), lines);
}

/** status.sh: process / port / health check / version */
function writeStatusSh(pkg) {
  const port = pkg.port;
  const lines = [
    '#!/usr/bin/env bash',
    `#  Status of smart-site (port ${port})`,
    'set -uo pipefail',
    '',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    'SS_NODE="${SS_NODE:-node}"',
    '[ -x ./node/bin/node ] && SS_NODE=./node/bin/node',
    '',
    'http_code() {',
    '    "$SS_NODE" -e \'const http=require("http");const u=process.argv[1];const r=http.get(u,res=>{console.log(res.statusCode);r.destroy();process.exit(0)});r.setTimeout(3000,()=>{r.destroy();console.log(0);process.exit(0)});r.on("error",()=>{console.log(0);process.exit(0)});\' "$1" 2>/dev/null || echo 0',
    '}',
    '',
    'echo "============================================================"',
    'echo "  Smart Site status"',
    'echo "============================================================"',
    'echo "[1] processes owned by this package:"',
    'if pgrep -f "$PKG_DIR/dist/main.js" >/dev/null 2>&1; then',
    '    pgrep -af "$PKG_DIR/dist/main.js" | sed "s/^/    /"',
    'else',
    '    echo "    (not running)"',
    'fi',
    `echo "[2] port ${port}:"`,
    `if (exec 3<>"/dev/tcp/127.0.0.1/${port}") >/dev/null 2>&1; then echo "    listening"; else echo "    not listening"; fi`,
  ];
  if (pkg.withServices) {
    lines.push(
      'echo "[2b] base service ports 6379 / 8086 / 1883:"',
      'for p in 6379 8086 1883; do',
      '    if (exec 3<>"/dev/tcp/127.0.0.1/$p") >/dev/null 2>&1; then echo "    $p listening"; else echo "    $p not listening"; fi',
      'done',
    );
  }
  lines.push(
    `echo "[3] health http://localhost:${port}/api/v1/system/health : $(http_code http://127.0.0.1:${port}/api/v1/system/health)"`,
    `echo "[3b] page http://localhost:${port}/ : $(http_code http://127.0.0.1:${port}/)"`,
    `echo "[3c] SPA fallback (deep route) : $(http_code http://127.0.0.1:${port}/system/device)"`,
    'echo "[4] version:"',
    'if [ -f VERSION.json ]; then cat VERSION.json; else echo "    VERSION.json missing"; fi',
  );
  writeSh(path.join(pkg.dir, 'status.sh'), lines);
}

/** self-test.sh: target-machine self test (start the backend once with Lite overrides → probe → stop) */
function writeSelfTestSh(pkg) {
  const port = pkg.port;
  const lines = [
    '#!/usr/bin/env bash',
    '# ============================================================',
    `#  Self test for the deployed package (port ${port})`,
    '#  Starts the backend with Lite overrides (no Redis/InfluxDB),',
    '#  probes health / index / SPA deep route, then stops it again.',
    '# ============================================================',
    'set -uo pipefail',
    '',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    '[ -f dist/main.js ] || { echo "[ERROR] dist/main.js missing"; exit 1; }',
    '',
    'SS_NODE="${SS_NODE:-node}"',
    '[ -x ./node/bin/node ] && SS_NODE=./node/bin/node',
    '',
    'http_code() {',
    '    "$SS_NODE" -e \'const http=require("http");const u=process.argv[1];const r=http.get(u,res=>{console.log(res.statusCode);r.destroy();process.exit(0)});r.setTimeout(4000,()=>{r.destroy();console.log(0);process.exit(0)});r.on("error",()=>{console.log(0);process.exit(0)});\' "$1" 2>/dev/null || echo 0',
    '}',
    '',
    `if (exec 3<>"/dev/tcp/127.0.0.1/${port}") >/dev/null 2>&1; then`,
    `    echo "[WARN] port ${port} is already listening - run ./stop.sh first, then retry."`,
    '    exit 2',
    'fi',
    '',
    'mkdir -p data/logs',
    'echo "[INFO] starting backend for self test ..."',
    'NODE_ENV=production UV_THREADPOOL_SIZE=8 REDIS_HOST= HISTORICAL_DATA_BACKEND=sqlite \\',
    '    "$SS_NODE" "$PKG_DIR/dist/main.js" >> data/logs/selftest-stdout.log 2>&1 &',
    'PID=$!',
    'cleanup() {',
    '    kill -TERM "$PID" 2>/dev/null || true',
    '    sleep 1',
    '    kill -KILL "$PID" 2>/dev/null || true',
    '    pkill -KILL -f "$PKG_DIR/dist/main.js" 2>/dev/null || true',
    '}',
    'trap cleanup EXIT',
    '',
    'HEALTH=0',
    'for i in $(seq 1 90); do',
    `    HEALTH="$(http_code http://127.0.0.1:${port}/api/v1/system/health)"`,
    '    [ "$HEALTH" = "200" ] && break',
    '    sleep 2',
    'done',
    '',
    'if [ "$HEALTH" != "200" ]; then',
    '    echo "[FAIL] backend did not become healthy in 180s (health=$HEALTH)"',
    '    echo "       see data/logs/selftest-stdout.log"',
    '    exit 1',
    'fi',
    '',
    `INDEX="$(http_code http://127.0.0.1:${port}/)"`,
    `SPA="$(http_code http://127.0.0.1:${port}/system/device)"`,
    'echo "[OK]   health     = $HEALTH"',
    'echo "[OK]   index      = $INDEX"',
    'echo "[OK]   SPA route  = $SPA"',
    '',
    'if [ "$INDEX" = "200" ] && [ "$SPA" = "200" ]; then',
    '    echo "============================================================"',
    '    echo "  SELF TEST PASSED"',
    '    echo "============================================================"',
    '    exit 0',
    'fi',
    'echo "============================================================"',
    'echo "  SELF TEST FAILED - see data/logs/selftest-stdout.log"',
    'echo "============================================================"',
    'exit 1',
  ];
  writeSh(path.join(pkg.dir, 'self-test.sh'), lines);
}

/** systemd unit + install/uninstall scripts (--service, Linux target) */
function writeServiceScriptsSh(pkg) {
  const unitName = `smart-site-${pkg.port}.service`;
  writeSh(path.join(pkg.dir, 'systemd', unitName), [
    '[Unit]',
    `Description=Smart Site (single package, port ${pkg.port})`,
    'After=network-online.target',
    'Wants=network-online.target',
    '',
    '[Service]',
    'Type=simple',
    'WorkingDirectory=__PKG_DIR__',
    'Environment=NODE_ENV=production',
    'Environment=UV_THREADPOOL_SIZE=8',
    'ExecStartPre=/bin/mkdir -p __PKG_DIR__/data/logs',
    'ExecStart=__PKG_DIR__/start.sh',
    'Restart=on-failure',
    'RestartSec=3',
    'StandardOutput=append:__PKG_DIR__/data/logs/service-stdout.log',
    'StandardError=append:__PKG_DIR__/data/logs/service-stderr.log',
    '',
    '[Install]',
    'WantedBy=multi-user.target',
  ]);

  writeSh(path.join(pkg.dir, 'install-service.sh'), [
    '#!/usr/bin/env bash',
    `#  Install "${unitName}" (systemd). Requires root / sudo.`,
    'set -euo pipefail',
    'PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'cd "$PKG_DIR"',
    '',
    `UNIT_NAME="${unitName}"`,
    'UNIT_SRC="$PKG_DIR/systemd/$UNIT_NAME"',
    'UNIT_DST="/etc/systemd/system/$UNIT_NAME"',
    '',
    '[ -f "$UNIT_SRC" ] || { echo "[ERROR] $UNIT_SRC missing"; exit 1; }',
    'if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; else SUDO=""; fi',
    '',
    'sed "s|__PKG_DIR__|$PKG_DIR|g" "$UNIT_SRC" | $SUDO tee "$UNIT_DST" >/dev/null',
    '$SUDO systemctl daemon-reload',
    '$SUDO systemctl enable --now "$UNIT_NAME"',
    'echo "[OK] systemd unit installed: $UNIT_DST"',
    'echo "     logs : journalctl -u $UNIT_NAME -f   (and data/logs/service-stdout.log)"',
    'echo "     status: systemctl status $UNIT_NAME"',
  ]);

  writeSh(path.join(pkg.dir, 'uninstall-service.sh'), [
    '#!/usr/bin/env bash',
    `#  Remove "${unitName}"`,
    'set -uo pipefail',
    `UNIT_NAME="${unitName}"`,
    'if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; else SUDO=""; fi',
    '$SUDO systemctl disable --now "$UNIT_NAME" 2>/dev/null || true',
    '$SUDO rm -f "/etc/systemd/system/$UNIT_NAME"',
    '$SUDO systemctl daemon-reload || true',
    'echo "[INFO] systemd unit removed (if it existed). Leftover processes: ./stop.sh"',
  ]);
}

/**
 * Generate the full set of start/stop scripts for the current target platform.
 *
 * Windows: start.bat / start-node.bat (exe form) / stop.bat / status.bat / self-test.bat
 * Linux  : start.sh / stop.sh / status.sh / self-test.sh / _start-services.sh / systemd unit
 */
function writePlatformScripts(pkg) {
  if (pkg.platform === 'linux') {
    writeStartSh(pkg);
    writeStopSh(pkg);
    writeStatusSh(pkg);
    writeSelfTestSh(pkg);
    if (pkg.service) {
      writeServiceScriptsSh(pkg);
      info(`systemd/${`smart-site-${pkg.port}.service`} + install-service.sh / uninstall-service.sh`);
    }
    info('start.sh / stop.sh / status.sh / self-test.sh');
    return;
  }

  if (pkg.launcher === 'exe') {
    writeStartBat(pkg, 'start-node.bat');
    writeStartBatExeLauncher(pkg);
    writeLauncherExe(pkg);
  } else {
    writeStartBat(pkg);
  }
  writeStopBat(pkg);
  writeStatusBat(pkg);
  writeSelfTestBat(pkg);
  if (pkg.service) {
    writeServiceRunBat(pkg);
    writeServiceScripts(pkg);
    info('install-service.bat / uninstall-service.bat / service-run.bat');
  }
}

  return {
    writeStartBat,
    writeStartBatExeLauncher,
    writeLauncherExe,
    writeStartServicesBat,
    writeSelfTestBat,
    writeServiceRunBat,
    writeServiceScripts,
    writeStopBat,
    writeStatusBat,
    writeStartSh,
    writeStartServicesSh,
    writeStopSh,
    writeStatusSh,
    writeSelfTestSh,
    writeServiceScriptsSh,
    writePlatformScripts,
  };
};
