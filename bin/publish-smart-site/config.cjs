// bin/publish-smart-site/config.cjs — base paths and packaging rule constants (split from publish-smart-site.cjs)

'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const os = require('os');

// ─────────────────────────── Base paths ───────────────────────────
const ROOT = path.resolve(__dirname, '..', '..'); // module lives in bin/publish-smart-site/, so the repo root is two levels up
const SS_NODE = path.join(ROOT, 'ss-services', 'ss-node');
const SS_EDITOR = path.join(ROOT, 'ss-editor');
const RUN_SS = path.join(ROOT, 'ss-run', 'ss');
/** Windows release staging area: one subdirectory per release form (see ss-run/ss-win/README.md) */
const RUN_WIN = path.join(ROOT, 'ss-run', 'ss-win');
/** Linux release staging area (dual-platform releases: Windows uses ss-run/ss-win, Linux uses ss-run/ss-linux) */
const RUN_LINUX = path.join(ROOT, 'ss-run', 'ss-linux');
/** Target platform → staging root */
const PLATFORM_ROOTS = { win: RUN_WIN, linux: RUN_LINUX };
/** Target platform → release-form subdirectory (Linux only has the node form; the exe launcher is Windows-only) */
const PLATFORM_MODE_DIRS = {
  win: { node: '04-win-node', exe: '05-win-exe' },
  linux: { node: 'node' },
};
/** Release form → staging subdirectory: form 4 (direct node) and form 5 (thin exe launcher) */
const RUN_WIN_MODE_DIRS = PLATFORM_MODE_DIRS.win;
/** Bundled Node runtime executable inside the package (relative to the package root) */
const NODE_RUNTIME_BIN = { win: 'node/node.exe', linux: 'node/bin/node' };
/** Base service executables (relative to base_services/): same directory names on both platforms, different binary names */
const BASE_SERVICE_BINARIES = {
  win: {
    redis: 'redis/redis-server.exe',
    influxd: 'influxdb2-2.7.8/influxd.exe',
    nanomq: 'nanomq/bin/nanomq.exe',
  },
  linux: {
    redis: 'redis/redis-server',
    influxd: 'influxdb2-2.7.8/influxd',
    nanomq: 'nanomq/bin/nanomq',
  },
};
/** Native module bindings: package-relative paths (also backed up to runtime/native/<platform>-<arch>/ while packaging) */
const NATIVE_BINDINGS = ['node_modules/sqlite3/build/Release/node_sqlite3.node'];
/** Thin launcher source and build script (used with --exe) */
const LAUNCHER_SOURCE = path.join(__dirname, '..', 'launcher', 'SmartSiteLauncher.cs');
const LAUNCHER_BUILD_SCRIPT = path.join(__dirname, '..', 'build-launcher-exe.ps1');

const SERVER_DIST_SRC = path.join(SS_NODE, 'apps', 'ss-node-server', 'dist');
const WEB_DIST_SRC = path.join(SS_EDITOR, 'apps', 'web', 'dist');
const PLUGINS_DIST_SRC = path.join(SS_EDITOR, 'packages', 'plugins', 'dist-plugins');

/** Production dependency baseline (verified runnable; carries native modules such as sqlite3 / node-opcua) */
const PROD_DEPS_SRC = path.join(RUN_SS, 'services', 'ss-node', 'node_modules');
/** Reference .env: inherits JWT / Redis / InfluxDB keys so the package stays compatible with the existing deployment */
const REF_ENV = path.join(RUN_SS, 'services', 'ss-node', '.env');

/** i18n source: workspace source (ss-sdk) first, then the deployed artifacts */
const I18N_SOURCES = [
  path.join(SS_NODE, 'packages', 'ss-sdk', 'src', 'i18n'),
  path.join(RUN_SS, 'services', 'ss-node', 'i18n'),
];

// ───────── Data / base service packaging rules (see file header 5)), used by copyDataDir / copyBaseServices ─────────
/** Runtime directories: never packaged (recreated on the target machine at startup) */
const DATA_EXCLUDE_DIRS = [
  'logs',
  'logs-data',
  '_bak',
  '_tmp',
  'realtime',
  'rtdb',
  'offline_data',
  'ai-workspace',
  'exports',
];
/** User data directories: additionally excluded with --no-user-data (suitable for a "first install" delivery) */
const DATA_USER_DIRS = ['db', 'projects', 'plugin-configs', 'graphic-plugins'];
/** Runtime files: WAL / logs / RDB are never packaged (the target rebuilds WAL frames, avoiding cross-machine SQLite state) */
const DATA_EXCLUDE_FILES = ['*.db-wal', '*.db-shm', '*.db-journal', '*.log', 'dump.rdb', '.ss-instance.lock'];

// ───────── A05 compliance hard exclusions (v7 "SCADA screen replica risk list and handling ledger" §3) ─────────
// Replica evidence paths/files never enter a release package; matched by NAME at any depth (no robocopy /XD path semantics).
// data.cjs pruneRiskPaths prunes them deterministically after copying; compliance.cjs rescans as a fallback (a hit blocks the release).
const A05_EXCLUDE_DIR_PATTERNS = [
  '*复刻*', '*1to1*', '*高清对照*', '_replica-tmp', '_import-staging',
  '_replica-archive', '参考图', '*参考图*',
];
// Note: no broad *replica* pattern — pageclone/canvas-replication.md, lib-replicate.cjs, etc.
// are technical contract files listed under v7 ledger A10 "English term pending decision"; pruning them would break KB capability docs.
const A05_EXCLUDE_FILE_PATTERNS = [
  'page.backup-*', 'page-copy-tmp.json', 'page.copy.json',
  '*复刻*', '*1to1*', '*高清对照*', '*参考图*',
];
/** Bundled base services: influxdb3 / TDengine / nanomq are large and optional => excluded by default */
const BASE_SERVICE_ITEMS = ['redis', 'influxdb2-2.7.8', 'nanomq'];
const BASE_SERVICE_EXCLUDE_DIRS = ['logs', 'data'];
const BASE_SERVICE_EXCLUDE_FILES = ['*.log', '*.rdb', '*.aof'];


module.exports = {
  ROOT, SS_NODE, SS_EDITOR, RUN_SS, RUN_WIN, RUN_LINUX, RUN_WIN_MODE_DIRS,
  PLATFORM_ROOTS, PLATFORM_MODE_DIRS, NODE_RUNTIME_BIN, BASE_SERVICE_BINARIES, NATIVE_BINDINGS,
  LAUNCHER_SOURCE, LAUNCHER_BUILD_SCRIPT, SERVER_DIST_SRC, WEB_DIST_SRC, PLUGINS_DIST_SRC,
  PROD_DEPS_SRC, REF_ENV, I18N_SOURCES,
  DATA_EXCLUDE_DIRS, DATA_USER_DIRS, DATA_EXCLUDE_FILES,
  A05_EXCLUDE_DIR_PATTERNS, A05_EXCLUDE_FILE_PATTERNS,
  BASE_SERVICE_ITEMS, BASE_SERVICE_EXCLUDE_DIRS, BASE_SERVICE_EXCLUDE_FILES,
};
