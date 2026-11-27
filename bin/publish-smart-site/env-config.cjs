// bin/publish-smart-site/env-config.cjs — [7] step: generate the runtime .env (--lang=en locale keys, inherited production config, JWT guard)
// Split out of bin/publish-smart-site.cjs (v7 module layout); shared state is injected through ctx.

'use strict';

module.exports = function make(ctx) {
  const { ROOT, fs, path, opt, TOTAL, C, step, info, parseEnvFile, REF_ENV, ENV_DATA_DIR, ENV_RUN_DIR, ENV_BASE_SERVICES_DIR, INTERNAL_PATHS, randomSecret, isWeakSecret,
    run 
  } = ctx;

  // ─────────────────────────── Implementation ───────────────────────────


  function generateEnv() {
    const { T } = ctx;
// ── [7] Generate .env ─────────────────────────────────────────────
step(
  7,
  TOTAL,
  INTERNAL_PATHS
    ? 'Generating runtime config .env (★ self-contained: paths point to in-package ./data and ./base_services)'
    : `Generating runtime config .env (reusing ${ENV_DATA_DIR} and ${ENV_BASE_SERVICES_DIR})`,
);
const ref = parseEnvFile(REF_ENV);
const builtAt = new Date().toISOString();

/** Ordered config items: {key, value, comment?}; a later duplicate key overrides an earlier one */
const items = [];
const index = new Map();
const set = (key, value, comment) => {
  if (index.has(key)) items[index.get(key)].value = value;
  else {
    index.set(key, items.length);
    items.push({ key, value, comment });
  }
};

set('NODE_ENV', 'production', '应用：运行时环境（production ⇒ SS_NODE_ROOT = cwd）');
set('APP_PRODUCT_MODE', opt.mode, '产品模式 full|scada|data（后端模块注册范围）');
set('PORT', String(opt.port));

set('WEB_DIST_DIR', './web', 'S1 单进程：后端托管前端 SPA（免 Nginx）；注释掉则由 Nginx 托管');
set('SS_DEPLOY_MODE', 'pro', '图元插件：pro 模式开放导入/导出/目录重检/发布复制');
set('PLUGIN_PUBLISH_DIR', './web/plugins', '图元插件发布目录（S1：包内 web/plugins）');

set(
  'DATA_DIR',
  ENV_DATA_DIR,
  opt.withData
    ? '数据根目录（★ 自包含：包内 ./data，随包分发）'
    : '数据根目录（复用 ss-run/ss/data，不复制）',
);
set(
  'RUN_DIR',
  ENV_RUN_DIR,
  INTERNAL_PATHS ? '运行目录（★ 包根 = cwd）' : '运行目录（复用 ss-run/ss）',
);
set('BACKUP_DIR', '${RUN_DIR}/data/_bak');
set(
  'BASE_SERVICES_DIR',
  ENV_BASE_SERVICES_DIR,
  INTERNAL_PATHS ? '基础服务根目录（★ 包内 ./base_services）' : '基础服务根目录（复用现有 redis/influxdb，路径按包层级反算）',
);
set(
  'INFLUXDB_DATA_DIR',
  '${RUN_DIR}/rtdb/influxdb2',
  'InfluxDB 数据根目录（按引擎分层：rtdb/influxdb2；⚠️ 必须与 base_services/influxdb2-2.7.8/config.yaml 的 engine-path/bolt-path/sqlite-path 一致）',
);
set(
  'INFLUXDB3_DATA_DIR',
  '${RUN_DIR}/rtdb/influxdb3',
  'InfluxDB 3 Core 数据根目录（可选引擎；实际落盘由 startArgs 的 --data-dir ../../rtdb/influxdb3 控制）',
);
set('DB_TYPE', 'sqlite');
set('DATABASE_PATH', '${DATA_DIR}/db/ss-node.db');
set('PROJECTS_DIR', '${DATA_DIR}/projects');
set('PROJECT_DB_MODE', 'isolated');
set('PROJECT_DB_INIT_DIR', '${DATA_DIR}/init');
set('LOG_DIR', '${DATA_DIR}/logs');
set('LOG_LEVEL', 'info');
set('LOG_MAX_SIZE', '100m');
set('LOG_MAX_FILES', '10');
set('PLUGIN_CONFIG_DIR', '${DATA_DIR}/plugin-configs', '采集插件运行时配置（activated/isolationMode）');
set(
  'DATA_SCOPE_ENFORCE',
  'true',
  '资源级数据权限（项目/设备）开关；false 会关闭校验并打印 WARN，仅排障时临时使用',
);
set('GRAPHIC_PLUGIN_CONFIG_DIR', '${DATA_DIR}/graphic-plugins');
set('REALTIME_DATA_DIR', '${DATA_DIR}/realtime');
set('OFFLINE_CACHE_DIR', '${DATA_DIR}/offline_data');
set('SS_TMP_DIR', '${DATA_DIR}/_tmp');
set('TEMPLATES_DIR', '${DATA_DIR}/templates');
set('DICTS_DIR', '${DATA_DIR}/dicts');
set('LAYOUT_TEMPLATES_DIR', '${DATA_DIR}/canvas-templates');
set('WIDGET_TEMPLATES_DIR', '${DATA_DIR}/canvas-templates');
set('CANVAS_TEMPLATE_MODE', 'reference');
set('IMAGES_DIR', '${DATA_DIR}/images');
set('KB_ROOT', '${DATA_DIR}/faq');
// --lang=en (English release): switch the default and fallback language to en-US (zh keeps the backend default zh-CN, no keys written)
if (opt.lang === 'en') {
  set('KB_DEFAULT_LANG', 'en-US', '英文版发布（--lang=en）');
  set('I18N_FALLBACK_LANGUAGE', 'en-US', '英文版发布（--lang=en）');
  set('I18N_SUPPORTED_LANGUAGES', 'en-US,zh-CN,zh-TW');
} else {
  set('KB_DEFAULT_LANG', 'zh-CN');
  set('KB_SUPPORTED_LANGS', 'zh-CN,en-US');
  set('I18N_FALLBACK_LANGUAGE', 'zh-CN');
  set('I18N_SUPPORTED_LANGUAGES', 'zh-CN,en-US,zh-TW');
}
set('KB_AI_BUILD_ENABLED', 'false');
set('I18N_WATCH', 'false');
set('I18N_RESPONSE_HEADER', 'false');

// Base services: start.bat starts them (one-click start), so keep this false to avoid a "double start" port race.
// ⚠️ Note: this key is currently metadata in config-metadata only (BaseServicesService.autoStartServices()
//    reads the sys_base_services.auto_start column), so true does not actually start the services.
set('AUTO_START_BASE_SERVICES', 'false', '元数据项：是否由后端自动拉起基础服务（当前实现不读取）');
const isLite = opt.tier === 'lite';
set('REDIS_HOST', isLite ? '' : 'localhost', isLite ? 'Lite 档：留空 ⇒ Redis 相关能力整体 no-op' : undefined);
set('REDIS_PORT', '6379');
set('INFLUXDB_URL', 'http://localhost:8086');
set('INFLUXDB_ORG', 'ss-org');
set('INFLUXDB_BUCKET', 'ss_node_data');
set('INFLUXDB_TOKEN', '');
set(
  'HISTORICAL_DATA_BACKEND',
  isLite ? 'sqlite' : 'influxdb',
  'influxdb（默认）| sqlite（Lite 档：免 InfluxDB，历史数据落 SQLite）',
);
set('NANOMQ_PORT', '1883');

set('JWT_SECRET', randomSecret(48));
set('JWT_EXPIRES_IN', '7d');
set('COOKIE_SECURE', 'false');
set('RATE_LIMIT_MAX', '6000');
set('RATE_LIMIT_WINDOW_MS', '60000');
set('CORS_ORIGINS', `http://localhost:${opt.port}`);
set('SYSTEM_CONFIG_ENCRYPTION_KEY', 'ss-v7-default-encryption-key-32b');
set('AI_ENABLED', 'true');
set('OPERATION_LOG_ENABLED', 'true');
set(
  'WECHAT_LOGIN_ENABLED',
  'false',
  '微信扫码登录：单包默认关闭（开启需自行配置 WECHAT_* 与回调域名）',
);
set('MEMORY_WARN_PERCENT', '70');
set('MEMORY_CRITICAL_PERCENT', '85');
set('DISK_WARN_PERCENT', '70');
set('DISK_CRITICAL_PERCENT', '85');

// Inherit the "required for compatibility" secret/connection settings from the existing production .env.
//
// ⚠️ Deliberately NOT inherited (keeps the online environment out of a local/intranet single package):
//   - SCADA_SHELL_BASE_URL / SYSTEM_BASE_URL / WECHAT_*  → online domains, would point callbacks and redirects at the wrong environment
//   - SWAGGER_USER / SWAGGER_PASSWORD                    → inheriting them would expose /api/docs in this package
const INHERIT_KEYS = [
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'JWT_ACCESS_EXPIRES_IN',
  'JWT_REFRESH_EXPIRES_IN',
  'SYSTEM_CONFIG_ENCRYPTION_KEY',
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'INFLUXDB_URL',
  'INFLUXDB_TOKEN',
  'INFLUXDB_ORG',
  'INFLUXDB_BUCKET',
  'HISTORICAL_DATA_BACKEND',
  'NANOMQ_PORT',
  'OPERATION_LOG_ENABLED',
  'OPERATION_LOG_RETENTION_DAYS',
];
/** Lite tier: Redis / InfluxDB keys are never inherited (inheriting would switch the tier back to Standard) */
const LITE_SKIP_KEYS = new Set([
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'INFLUXDB_URL',
  'INFLUXDB_TOKEN',
  'INFLUXDB_ORG',
  'INFLUXDB_BUCKET',
  'HISTORICAL_DATA_BACKEND',
  'NANOMQ_PORT',
]);
const inherited = []; // plain key names (written to VERSION.json)
const inheritedLabel = []; // annotated names (written to .env comments)
const inheritedSkipped = [];
for (const k of INHERIT_KEYS) {
  if (isLite && LITE_SKIP_KEYS.has(k)) continue;
  const v = ref.get(k);
  if (v === undefined || v === '') continue;
  // JWT_SECRET special case: in production main.ts validateJwtSecret() rejects
  // "known default / placeholder" secrets and calls process.exit(1). Historical production configs hold exactly
  // such weak values, so inheriting them would make the packaged app FATAL on first start => weak values are replaced with a random strong secret (users must log in again).
  if (k === 'JWT_SECRET' && isWeakSecret(v)) {
    inheritedSkipped.push(`${k}（值为已知默认/弱密钥，已改用随机强密钥）`);
    continue;
  }
  const existed = index.has(k);
  set(k, v, existed ? undefined : '以下键值继承自现有生产配置（同源可用：JWT / Redis / InfluxDB）');
  inherited.push(k);
  inheritedLabel.push(`${k}${existed ? '' : '（新增）'}`);
}
if (inheritedSkipped.length) {
  for (const s of inheritedSkipped) info(C.warn(`Inheritance skipped: ${s}`));
}

// ── Guard: JWT_SECRET must use the safe charset and be at least 32 chars ──
// Otherwise .env parsing truncates it and production startup fails with FATAL (see the incident in the randomSecret comment).
const jwtItem = items.find((it) => it.key === 'JWT_SECRET');
if (jwtItem && !/^[A-Za-z0-9_-]{32,}$/.test(String(jwtItem.value))) {
  info(
    C.warn(
      `JWT_SECRET is invalid (length ${String(jwtItem.value).length} or contains .env special chars like $ / #); regenerated a secure secret`,
    ),
  );
  jwtItem.value = randomSecret(48);
}

const envLines = [
  '# ===========================================================================',
  '#  Smart Site 单包运行时配置（S1 单进程，无 Nginx）',
  `#  生成时间：${builtAt}`,
  `#  生成脚本：bin/publish-smart-site.cjs（方案见 docs/00-全局/发布/单包发布方案.md）`,
  '#',
  '#  ⚠️ 本文件为生产模式唯一配置（NODE_ENV=production 时只读 cwd/.env）。',
  '#  ⚠️ 所有依赖 ${DATA_DIR} / ${RUN_DIR} 的路径变量必须留在本文件内 ——',
  '#     跨文件加载时 dotenv-expand 无法展开，会导致模板/字典/插件配置加载为空。',
  INTERNAL_PATHS
    ? '#  ✅ 自包含形态：DATA_DIR=./data、RUN_DIR=.、BASE_SERVICES_DIR=./base_services —— 整个目录可整体搬移。'
    : `#  ⚠️ 复用形态：DATA_DIR=${ENV_DATA_DIR}、BASE_SERVICES_DIR=${ENV_BASE_SERVICES_DIR}（按包目录层级反算）。`,
  INTERNAL_PATHS
    ? `#     一键启动：${opt.platform === 'linux' ? './start.sh（会先拉起包内 redis/influxd）' : '双击 start.bat（会拉起包内 redis/influxd）'}。`
    : '#     因此不要与其它实例（如 4000 端口的服务）同时运行并写同一套数据。',
  '# ===========================================================================',
  '',
];
let lastComment = null;
for (const it of items) {
  if (it.comment && it.comment !== lastComment) {
    envLines.push(`# ── ${it.comment} ──`);
    lastComment = it.comment;
  }
  envLines.push(`${it.key}=${it.value}`);
}
if (inherited.length) {
  envLines.push('');
  envLines.push(
    `# 说明：以上继承项来自现有生产配置 ${path.relative(ROOT, REF_ENV)}（同源可用）。`,
  );
  envLines.push(`#      继承键：${inheritedLabel.join(', ')}`);
  envLines.push('#      如需独立配置，直接修改本文件中对应行即可。');
}
envLines.push('');
// Linux targets require LF: CRLF makes `source .env` / systemd EnvironmentFile carry a trailing CR into values,
// and makes `#!/usr/bin/env bash` scripts fail with `bad interpreter`. Windows keeps CRLF (Notepad friendly).
const envEol = opt.platform === 'linux' ? '\n' : '\r\n';
fs.writeFileSync(path.join(T, '.env'), envLines.join(envEol), 'utf8');
info(`.env generated (${items.length} items, ${inherited.length} inherited)`);

    return { builtAt, inherited, inheritedLabel, inheritedSkipped };
  }


  return {
    generateEnv,
  };
};
