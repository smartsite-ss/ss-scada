// bin/publish-smart-site/data.cjs — data packaging: copyDataDir / DB slimming / reset-admin / base_services / node runtime
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, cp, os, RUN_SS,
    SS_NODE,
    opt,
    C,
    info,
    fail,
    mirror,
    ensureDir,
    rmDirWithRetry,
    DATA_EXCLUDE_DIRS,
    DATA_USER_DIRS,
    DATA_EXCLUDE_FILES,
    wildcardToRegExp,
    A05_EXCLUDE_DIR_PATTERNS,
    A05_EXCLUDE_FILE_PATTERNS,
    BASE_SERVICE_ITEMS,
    BASE_SERVICE_EXCLUDE_DIRS,
    BASE_SERVICE_EXCLUDE_FILES,
    BASE_SERVICE_BINARIES,
    NODE_RUNTIME_BIN,
    NATIVE_BINDINGS,
    platform,
    run } = ctx;
  const platformLib = require('./platform.cjs');

  // ─────────────────────────── Implementation ───────────────────────────

/**
 * A05 pruning: delete directories/files under the packaged data/ that match replica evidence patterns (any depth, matched by name).
 * Complements /XD /XF — robocopy is unreliable with CJK globs / nested paths, so this is the deterministic fallback.
 * Only touches the release copy; the source ss-run/ss/data is never modified.
 */
function pruneRiskPaths(rootDir) {
  const dirMatchers = A05_EXCLUDE_DIR_PATTERNS.map(wildcardToRegExp);
  const fileMatchers = A05_EXCLUDE_FILE_PATTERNS.map(wildcardToRegExp);
  let removedDirs = 0;
  let removedFiles = 0;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (dirMatchers.some((re) => re.test(e.name))) {
          if (rmDirWithRetry(full, 2)) removedDirs++;
          continue;
        }
        walk(full);
      } else if (e.isFile() && fileMatchers.some((re) => re.test(e.name))) {
        try { fs.unlinkSync(full); removedFiles++; } catch { /* 交由合规扫描兜底 */ }
      }
    }
  };
  walk(rootDir);
  info(C.dim(`A05 pruning: removed ${removedDirs} dirs / ${removedFiles} files (replica evidence paths)`));
}

/**
 * Copy ss-run/ss/data into the package (--with-data).
 *
 * Copy rules: mirror the whole directory, excluding runtime dirs and WAL/logs (see file header 5));
 * --no-user-data additionally excludes db/ projects/ plugin-configs/ graphic-plugins/.
 */
function copyDataDir(dst) {
  const src = path.join(RUN_SS, 'data');
  if (!fs.existsSync(src)) fail(`Data directory does not exist: ${src}`);
  const excludeDirs = [...DATA_EXCLUDE_DIRS];
  if (!opt.userData) excludeDirs.push(...DATA_USER_DIRS);
  // --data-exclude=<a,b>: extra exclusions (typical use: images,images-lg,projects for a slim delivery)
  for (const name of opt.dataExclude) {
    if (!excludeDirs.includes(name)) excludeDirs.push(name);
    const probe = path.join(src, name);
    if (!fs.existsSync(probe)) {
      info(C.warn(`--data-exclude ${name}/ not found in source data directory (check spelling)`));
    }
  }
  if (fs.existsSync(dst)) {
    // Clear before mirroring: drop leftovers from a previous run (especially with --no-user-data / --data-exclude;
    // ⚠️ robocopy /MIR does not delete old directories excluded by /XD, so this step cannot be skipped)
    info(C.dim('Clearing target data/ before copying (avoid leftovers from previous packaging)'));
    if (!rmDirWithRetry(dst)) {
      fail(
        `Cannot clear target data directory (in use or insufficient permissions): ${dst}\n  Action: stop the process using it (${
          platform === 'linux' ? './stop.sh / kill' : 'stop.bat / Task Manager'
        }), or repackage with --clean.`,
      );
    }
  }
  const t0 = Date.now();
  mirror(src, dst, { excludeDirs, excludeFiles: DATA_EXCLUDE_FILES });
  pruneRiskPaths(dst); // A05: deterministic pruning (matched by name at any depth, no robocopy glob)
  info(
    `data ← ${path.relative(ROOT, src)} (${opt.userData ? 'including user data db/ projects/ etc.' : 'code assets only'}, ` +
      `elapsed ${((Date.now() - t0) / 1000).toFixed(1)}s)`,
  );
  info(C.dim(`Excluded dirs: ${excludeDirs.join(' / ')}; excluded files: ${DATA_EXCLUDE_FILES.join(' / ')}`));
  const seedDb = path.join(dst, 'db', 'ss-node.db');
  if (fs.existsSync(seedDb)) {
    info(C.ok('✓ Global DB data/db/ss-node.db included (live data)'));
  } else {
    info(C.warn('! data/db/ss-node.db not included => target will create the DB and run migrations on first start'));
  }
  if (!fs.existsSync(path.join(dst, 'init'))) {
    info(C.warn('! data/init (SQL init scripts) missing => project DB init may fail, check the data source'));
  }
}

/**
 * Resolve require-able absolute paths of native/runtime modules (each module resolved independently).
 * Local pnpm isolated layout: node_modules/.pnpm/<pkg>@<v>/node_modules/<pkg>,
 * bcryptjs and sqlite3 live in different .pnpm directories => return { moduleName: absolutePath }, not a single directory.
 * Returns the map only when every module resolves; null otherwise.
 */
function resolveModulePaths(needs) {
  const candidates = [
    path.join(SS_NODE, 'apps', 'ss-node-server', 'node_modules'),
    path.join(SS_NODE, 'node_modules'),
  ];
  const pnpmDir = path.join(SS_NODE, 'node_modules', '.pnpm');
  const out = {};
  for (const m of needs) {
    let found = null;
    for (const c of candidates) {
      if (fs.existsSync(path.join(c, m))) { found = path.join(c, m); break; }
    }
    if (!found && fs.existsSync(pnpmDir)) {
      const dir = fs
        .readdirSync(pnpmDir)
        .filter((d) => d.startsWith(m + '@'))
        .sort()
        .pop();
      const p = dir && path.join(pnpmDir, dir, 'node_modules', m);
      if (p && fs.existsSync(p)) found = p;
    }
    if (!found) return null;
    out[m] = found;
  }
  return out;
}

/** Recursively collect .db/.sqlite files under data (depth 4, skipping -wal/-shm) */
function collectDbFiles(rootDir, maxDepth = 4) {
  const files = [];
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (/\.(db|sqlite|sqlite3)$/i.test(e.name)) files.push(p);
    }
  };
  walk(rootDir, 0);
  return files;
}

/**
 * Database slimming (on by default with --with-data, disabled by --no-db-clean): operates on the PACKAGED data copy,
 * truncates the tables in DB_PURGE_TABLES (only when present), resets the sqlite_sequence high-water marks,
 * runs a WAL checkpoint + VACUUM to shrink the files and removes leftover WAL/SHM. The ss-run source DB is untouched.
 * A per-database failure only warns and never aborts the release.
 */
function purgeDataDatabases(pkgDataDir) {
  // Tables targeted by slimming (per v7: runtime-accumulated events/logs/audit/AI sessions/alarm records)
  const DB_PURGE_TABLES = [
    // ── Event / operation / audit logs (global DB) ──
    'evt_event_log',
    'sys_operation_logs',
    'sys_error_logs',
    'sys_audit_logs',
    'sys_permission_audit_logs',
    'sys_backup_logs',
    'sys_ai_messages',
    'sys_ai_conversations',
    'sys_ai_usage_logs',
    'prj_script_audit',
    'prj_script_executions',
    // ── Job records (sibling tables in the global DB) ──
    'dev_device_status_log',
    // ── Alarm records (largest) ──
    'alm_alarm_records',
  ];
  if (!fs.existsSync(pkgDataDir)) {
    info(C.warn('! Skipping database purge: in-package data/ missing'));
    return;
  }
  const modPaths = resolveModulePaths(['sqlite3']);
  if (!modPaths) {
    info(C.warn('! Skipping database purge: sqlite3 module not found (check ss-services/ss-node dependency install)'));
    return;
  }
  const dbFiles = collectDbFiles(pkgDataDir);
  if (!dbFiles.length) {
    info(C.dim('Database purge: no .db files found, skipping'));
    return;
  }
  const childScript = [
    'const path=require("path"), fs=require("fs");',
    'const [sqlite3Path,tablesJson,filesJson]=process.argv.slice(1);',
    'const sqlite3=require(sqlite3Path);',
    'const tables=JSON.parse(tablesJson), files=JSON.parse(filesJson);',
    'const openDb=(f)=>new Promise((res,rej)=>{const db=new sqlite3.Database(f,(e)=>e?rej(e):res(db));});',
    'const all=(db,sql)=>new Promise((res,rej)=>db.all(sql,[],(e,r)=>e?rej(e):res(r)));',
    'const run=(db,sql)=>new Promise((res,rej)=>db.run(sql,function(e){e?rej(e):res(this);}));',
    'const exec=(db,sql)=>new Promise((res,rej)=>db.exec(sql,(e)=>e?rej(e):res()));',
    'const close=(db)=>new Promise((res)=>{try{db.close(()=>res());}catch(e){res();}});',
    '(async()=>{',
    '  const out=[];',
    '  for(const f of files){',
    '    const before=(()=>{try{return fs.statSync(f).size;}catch(e){return 0;}})();',
    '    let db=null;',
    '    try{',
    '      db=await openDb(f);',
    '      await exec(db,"PRAGMA busy_timeout=10000");',
    '      const master=await all(db,"SELECT name FROM sqlite_master WHERE type=\'table\'");',
    '      const exists=new Set(master.map((r)=>r.name));',
    '      const targets=tables.filter((t)=>exists.has(t));',
    '      let deleted=0;',
    '      for(const t of targets){',
    '        const r=await run(db,"DELETE FROM "+t);',
    '        deleted+=r.changes||0;',
    '      }',
    '      if(exists.has("sqlite_sequence")){',
    '        const list=targets.map((t)=>"\'"+t.replace(/\'/g,"\'\'")+"\'").join(",");',
    '        if(list) await exec(db,"DELETE FROM sqlite_sequence WHERE name IN ("+list+")");',
    '      }',
    '      await exec(db,"PRAGMA wal_checkpoint(TRUNCATE)").catch(()=>{});',
    '      await exec(db,"VACUUM");',
    '      await close(db); db=null;',
    '      for(const suf of ["-wal","-shm","-journal"]){try{fs.rmSync(f+suf,{force:true});}catch(e){}}',
    '      const after=(()=>{try{return fs.statSync(f).size;}catch(e){return 0;}})();',
    '      out.push({file:f,purged:targets.length,deleted,before,after});',
    '    }catch(e){',
    '      if(db) await close(db);',
    '      out.push({file:f,error:e.message});',
    '    }',
    '  }',
    '  process.stdout.write(JSON.stringify(out));',
    '  process.exit(0);',
    '})();',
  ].join('\n');
  const r = cp.spawnSync(
    process.execPath,
    ['-e', childScript, modPaths.sqlite3, JSON.stringify(DB_PURGE_TABLES), JSON.stringify(dbFiles)],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  if (r.status !== 0) {
    info(C.warn(`! Database purge failed (exit ${r.status}): ${(r.stderr || r.stdout || '').trim().slice(0, 500)}`));
    return;
  }
  let results;
  try {
    results = JSON.parse(r.stdout);
  } catch {
    info(C.warn(`! Cannot parse database purge output: ${(r.stdout || '').slice(0, 300)}`));
    return;
  }
  const mb = (n) => (n / 1048576).toFixed(2);
  let totalBefore = 0;
  let totalAfter = 0;
  let totalDeleted = 0;
  for (const item of results) {
    const rel = path.relative(path.dirname(pkgDataDir), item.file);
    if (item.error) {
      info(C.warn(`  ✗ ${rel}：${item.error}`));
      continue;
    }
    totalBefore += item.before;
    totalAfter += item.after;
    totalDeleted += item.deleted;
    info(
      `  ✓ ${rel}: purged ${item.purged} tables / deleted ${item.deleted} rows / ` +
        `${mb(item.before)} MB → ${mb(item.after)} MB`,
    );
  }
  if (totalBefore > 0) {
    info(
      C.ok(`Database purge complete: ${totalDeleted} rows deleted, ${mb(totalBefore)} MB -> ${mb(totalAfter)} MB`),
    );
  }
}

/**
 * Reset the default account password in the packaged global DB (--reset-admin[=user:password], default admin:admin).
 *
 * Background: with --with-data the packaged data/db/ss-node.db is a copy of production, so the admin password equals the packer's;
 * a delivery package requires a fixed known default credential (admin/admin), applied on every packaging run.
 * bcryptjs with 10 rounds (same algorithm as ss-system setup.service) + a direct sqlite3 update of sys_users;
 * executed in a child process (the main flow is synchronous, sqlite3 is an async API). A missing user aborts (typo guard).
 */
function resetAdminPassword(pkgDataDir, resetAdminSpec) {
  const [username, password] = String(resetAdminSpec).split(':');
  const dbFile = path.join(pkgDataDir, 'db', 'ss-node.db');
  if (!fs.existsSync(dbFile)) {
    info(C.warn('! Skipping --reset-admin: in-package data/db/ss-node.db missing (a --no-user-data package creates the admin via the setup wizard on first start)'));
    return;
  }
  const modPaths = resolveModulePaths(['bcryptjs', 'sqlite3']);
  if (!modPaths) fail('--reset-admin failed: bcryptjs/sqlite3 modules not found (check ss-services/ss-node dependency install)');
  const childScript = [
    'const [dbFile,username,password,bcryptPath,sqlite3Path]=process.argv.slice(1);',
    'const bcrypt=require(bcryptPath);',
    'const sqlite3=require(sqlite3Path);',
    'const hash=bcrypt.hashSync(password,10);',
    'const db=new sqlite3.Database(dbFile);',
    'db.serialize(()=>{',
    '  db.run("PRAGMA busy_timeout=5000");',
    '  db.run("UPDATE sys_users SET password=?, isActive=1, updatedAt=datetime(\'now\') WHERE username=?",[hash,username],function(err){',
    '    if(err){console.error("[reset-admin] UPDATE failed: "+err.message);process.exit(1);}',
    '    if(this.changes===0){console.error(\'[reset-admin] user "\'+username+\'" not found in sys_users\');process.exit(2);}',
    '    console.log("[reset-admin] ok: "+username+" / password reset ("+this.changes+" row)");',
    '    db.close(()=>process.exit(0));',
    '  });',
    '});',
  ].join('\n');
  const r = cp.spawnSync(
    process.execPath,
    ['-e', childScript, dbFile, username, password, modPaths.bcryptjs, modPaths.sqlite3],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) {
    fail(`--reset-admin failed (exit ${r.status}): ${(r.stderr || r.stdout || '').trim()}`);
  }
  info(r.stdout.trim());
}

/**
 * Copy base_services/{redis,influxdb2-2.7.8} into the package (--with-services).
 *
 * Note: influxd resolves its on-disk paths from config.yaml `engine-path: ../../rtdb/influxdb2/...` (base =
 * the directory of influxd.exe), so inside the package it lands in <pkg>/rtdb/influxdb2 — matching
 * INFLUXDB_DATA_DIR in .env, hence no config change is needed (see the single-package release design doc §6.4).
 */
/**
 * Base service source directory (resolved per target platform).
 *
 * ss-run/ss/base_services is the "local deployment" copy (Windows .exe binaries),
 * while a Linux package needs Linux binaries => prefer ss-run/ss-linux/base_services and
 * fall back to the shared directory when absent (on a Linux packer that directory already holds Linux builds).
 * The ELF/PE check below validates the fallback, so foreign-platform binaries are never mixed in silently.
 */
function baseServicesSourceRoot() {
  const own = path.join(ROOT, 'ss-run', platform === 'linux' ? 'ss-linux' : 'ss-win', 'base_services');
  const shared = path.join(RUN_SS, 'base_services');
  if (platform === 'linux') return fs.existsSync(own) ? own : shared;
  return shared;
}

function copyBaseServices(dstRoot) {
  const srcRoot = baseServicesSourceRoot();
  const missingServices = [];
  if (!fs.existsSync(srcRoot)) fail(`Base services directory does not exist: ${srcRoot}`);
  for (const name of BASE_SERVICE_ITEMS) {
    const src = path.join(srcRoot, name);
    if (!fs.existsSync(src)) {
      info(C.warn(`${path.relative(ROOT, src)} not found, skipping`));
      continue;
    }
    const dst = path.join(dstRoot, name);
    if (fs.existsSync(dst) && !rmDirWithRetry(dst)) {
      fail(
        `Cannot clear ${dst} (in use or insufficient permissions): stop the base service first ` +
          (platform === 'linux' ? '(./stop.sh, or kill the process holding the file)' : '(end redis-server.exe / influxd.exe in Task Manager)'),
      );
    }
    mirror(src, dst, {
      excludeDirs: BASE_SERVICE_EXCLUDE_DIRS,
      excludeFiles: BASE_SERVICE_EXCLUDE_FILES,
    });
    info(`base_services/${name} ← ${path.relative(ROOT, src)}`);
  }

  const bins = BASE_SERVICE_BINARIES[platform];
  if (!bins) fail(`No base service binary map for platform "${platform}" (expected win | linux)`);
  const mismatched = [];
  for (const [label, rel] of Object.entries(bins)) {
    const file = path.join(dstRoot, rel);
    if (!fs.existsSync(file)) {
      info(
        C.warn(
          `! base_services/${rel} missing (${label}): the target platform needs its own binaries. ` +
            `Put the ${platform} build under ss-run/${platform === 'linux' ? 'ss-linux' : 'ss-win'}/base_services/` +
            `${path.dirname(rel).split('/')[0]}/ or use --tier=lite.`,
        ),
      );
      missingServices.push(rel);
      continue;
    }
    platformLib.chmodExec(file);
    const check = platformLib.checkBinaryPlatform(file, platform);
    if (check.ok === false) {
      mismatched.push(`${rel} (found ${check.actual}, expected ${check.expected})`);
    } else if (check.ok === null) {
      info(C.dim(`  ~ base_services/${rel} is a ${check.actual} wrapper, binary format not verified`));
    } else {
      info(C.ok(`✓ base_services/${rel} (${check.actual})`));
    }
  }

  // A foreign-platform binary must fail hard: shipping it silently only yields `Exec format error` on the target,
  // where bundled services appear to "silently not start" — far more expensive to diagnose than a packaging failure.
  if (mismatched.length) {
    fail(
      `base_services binaries do not match the target platform "${platform}":\n` +
        mismatched.map((m) => `        - ${m}`).join('\n') +
        `\n        Source: ${path.relative(ROOT, srcRoot)}` +
        `\n        Put the ${platform} builds under ss-run/${platform === 'linux' ? 'ss-linux' : 'ss-win'}/base_services/ (same layout), ` +
        'package on a matching host, or drop --with-services (tier=lite needs no external services).',
    );
  }

  if (missingServices.length) {
    // Partial staging is legitimate (e.g. nanomq optional); zero runnable services is not:
    // the package would ship a base_services/ folder that can never start anything.
    if (missingServices.length === Object.keys(bins).length) {
      fail(
        `--with-services was requested but no binary for platform "${platform}" was found in ` +
          `${path.relative(ROOT, srcRoot)} (missing: ${missingServices.join(', ')}).\n` +
          `        Put the ${platform} builds under ss-run/${platform === 'linux' ? 'ss-linux' : 'ss-win'}/base_services/ ` +
          'or drop --with-services (--tier=lite needs no external services).',
      );
    }
    info(
      C.warn(
        `  ${missingServices.length} bundled service binar${missingServices.length > 1 ? 'ies are' : 'y is'} missing for platform "${platform}" ` +
          `— the package will still build, but ${platform === 'linux' ? './start.sh' : 'start.bat'} can only start the services that exist.`,
      ),
    );
  }
}

/**
 * Bundled Node (--with-node): copy the node runtime that the PACKER ITSELF is running into the package.
 *
 * process.execPath is used so the packaged node matches the ABI of the produced node_modules native modules (sqlite3)
 * exactly, avoiding ABI mismatches (see §11 pitfall 1).
 * Linux targets get node/bin/node (POSIX convention, callable directly from start.sh).
 */
function copyNodeRuntime(dst) {
  const src = process.execPath;
  if (!fs.existsSync(src)) fail(`node executable not found: ${src}`);
  const isLinux = platform === 'linux';
  if (isLinux && process.platform === 'win32') {
    fail(
      '--with-node on a Linux target requires a Linux Node binary, but the packer runs on Windows. ' +
        'Run the Linux packaging step on a Linux host (or drop --with-node and install Node on the target).',
    );
  }
  if (!isLinux && process.platform !== 'win32') {
    fail(
      '--with-node on a Windows target requires node.exe, but the packer runs on Linux/POSIX. ' +
        'Run the Windows packaging step on a Windows host (or drop --with-node).',
    );
  }
  if (fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
  const relBin = isLinux ? path.join('bin', 'node') : 'node.exe';
  ensureDir(path.dirname(path.join(dst, relBin)));
  fs.copyFileSync(src, path.join(dst, relBin));
  platformLib.chmodExec(path.join(dst, relBin));
  const sizeMb = (fs.statSync(src).size / 1048576).toFixed(1);
  info(`node ← ${src}（${process.version}, ${sizeMb} MB → ${NODE_RUNTIME_BIN[platform]}）`);
  info(
    C.dim(
      isLinux
        ? 'start.sh prefers node/bin/node automatically (no Node install needed on target)'
        : 'start.bat / service-run.bat prefer node\\node.exe automatically (no Node install needed on target)',
    ),
  );
}

/**
 * Back up native module bindings to runtime/native/<target-os>-<arch>/ and generate runtime/restore-native.cjs.
 *
 * Why: packaged node_modules can carry only ONE ABI variant; with a separate copy the target machine can
 * self-heal a .node file lost to copying/antivirus/deletion (the same package also serves a future "one package, two platforms").
 * The directory name must follow the TARGET platform: restore-native.cjs looks it up by process.platform on the target.
 */
function copyNativeBindings(pkgDir) {
  const tag = platformLib.targetNativeTag(platform);
  const dest = path.join(pkgDir, 'runtime', 'native', tag);
  let copied = 0;
  for (const rel of NATIVE_BINDINGS) {
    const src = path.join(pkgDir, ...rel.split('/'));
    if (!fs.existsSync(src)) continue;
    const dst = path.join(dest, ...rel.split('/'));
    ensureDir(path.dirname(dst));
    fs.copyFileSync(src, dst);
    copied++;
  }
  if (!copied) {
    info(C.dim('No native binding to back up (node_modules not packaged or binding missing)'));
    return 0;
  }
  const tpl = path.join(__dirname, 'templates', 'restore-native.cjs');
  if (fs.existsSync(tpl)) {
    ensureDir(path.join(pkgDir, 'runtime'));
    fs.copyFileSync(tpl, path.join(pkgDir, 'runtime', 'restore-native.cjs'));
  }
  info(`runtime/native/${tag}/ ← ${copied} binding(s) (self-heal on first start)`);
  return copied;
}


  return {
    copyDataDir,
    pruneRiskPaths,
    purgeDataDatabases,
    resetAdminPassword,
    copyBaseServices,
    copyNodeRuntime,
    copyNativeBindings,
  };
};
