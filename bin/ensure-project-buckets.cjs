#!/usr/bin/env node
// Copyright (c) 2025 Smart Site Team
// SPDX-License-Identifier: Apache-2.0
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com
//
// ============================================================
//  Smart Site - Project InfluxDB bucket pre-provisioner
//
//  Called by start-backend.bat / start-backend.sh before the NestJS
//  dev server starts. Ensures every project directory under
//  PROJECTS_DIR has a matching InfluxDB v2 bucket so that realtime
//  data writing / historical trend queries do not fall back to the
//  default bucket on a fresh startup.
//
//  Naming rule (aligned with InfluxBucketService.getBucketName):
//    bucket = ${INFLUXDB_BUCKET}_${projectId with non [a-zA-Z0-9_-] -> _}
//
//  Behaviour:
//    - Reads env from ss-services/ss-node/.env.local / .env.dev / .env.base
//      (later files override earlier ones; ${VAR} references are expanded)
//    - Scans PROJECTS_DIR for directories containing projectinfo.json
//    - Creates missing buckets via InfluxDB v2 API (idempotent)
//    - InfluxDB unreachable / token rejected: warns and exits 0 so the
//      backend still starts; the backend's own periodic sweep will retry.
//
//  Usage:
//    node bin/ensure-project-buckets.cjs [--strict] [--verbose]
//      --strict   exit 1 if any bucket could not be ensured
//      --verbose  print per-project detail (including already-existing buckets)
// ============================================================

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const NODE_DIR = path.join(ROOT, 'ss-services', 'ss-node');
const ENV_FILES = ['.env.base', '.env.dev', '.env.local'];
const STRICT = process.argv.includes('--strict');
const VERBOSE = process.argv.includes('--verbose');

function loadEnv() {
  const shellEnv = { ...process.env };
  const fileEnv = {};
  for (const file of ENV_FILES) {
    const full = path.join(NODE_DIR, file);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      // Strip surrounding quotes
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      fileEnv[key] = value;
    }
  }
  // Shell environment takes precedence over .env files (allows explicit overrides)
  const env = { ...fileEnv, ...shellEnv };
  // Expand ${VAR} references (two passes for nested references)
  for (let pass = 0; pass < 2; pass++) {
    for (const key of Object.keys(env)) {
      const value = env[key];
      if (typeof value !== 'string' || !value.includes('${')) continue;
      env[key] = value.replace(/\$\{(\w+)\}/g, (_m, name) => env[name] || '');
    }
  }
  return env;
}

function resolvePath(p, base) {
  if (!p) return base;
  if (path.isAbsolute(p)) return path.normalize(p);
  return path.resolve(base, p);
}

function bucketName(env, projectId) {
  const base = env.INFLUXDB_BUCKET || 'ss_node_data';
  const safe = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${base}_${safe}`;
}

function listProjectIds(env) {
  const projectsDir = resolvePath(env.PROJECTS_DIR || './data/projects', NODE_DIR);
  if (!fs.existsSync(projectsDir)) {
    console.log(`[bucket] projects directory not found: ${projectsDir}`);
    return [];
  }
  return fs
    .readdirSync(projectsDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith('.') &&
        fs.existsSync(path.join(projectsDir, entry.name, 'projectinfo.json')),
    )
    .map((entry) => entry.name);
}

async function apiFetch(url, options, timeoutMs = 5000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

async function getBucketByName(baseUrl, token, orgId, name) {
  const params = new URLSearchParams({ orgID: orgId, name });
  const res = await apiFetch(`${baseUrl}/api/v2/buckets?${params}`, {
    headers: { Authorization: `Token ${token}` },
  });
  if (!res.ok) return null;
  const json = await res.json();
  return (json.buckets || []).find((b) => b.name === name) || null;
}

async function getOrgId(baseUrl, token, org) {
  const params = new URLSearchParams({ org });
  const res = await apiFetch(`${baseUrl}/api/v2/orgs?${params}`, {
    headers: { Authorization: `Token ${token}` },
  });
  if (!res.ok) return null;
  const json = await res.json();
  return (json.orgs || [])[0]?.id || null;
}

async function main() {
  const env = loadEnv();
  const url = (env.INFLUXDB_URL || 'http://localhost:8086').replace(/\/$/, '');
  const token = env.INFLUXDB_TOKEN || '';
  const org = env.INFLUXDB_ORG || 'ss-org';

  if (!token) {
    console.log('[bucket] INFLUXDB_TOKEN not configured — skipping (backend sweep will retry)');
    return;
  }

  const projectIds = listProjectIds(env);
  if (projectIds.length === 0) {
    console.log('[bucket] no projects found — nothing to provision');
    return;
  }

  // Probe InfluxDB first so we fail fast and only once
  let healthOk = false;
  try {
    const res = await apiFetch(`${url}/health`, {}, 3000);
    healthOk = res.ok;
  } catch {
    healthOk = false;
  }
  if (!healthOk) {
    console.log(`[bucket] InfluxDB at ${url} is not reachable — skipping (backend sweep will retry)`);
    if (STRICT) process.exitCode = 1;
    return;
  }

  const orgId = await getOrgId(url, token, org);
  if (!orgId) {
    console.log(`[bucket] cannot resolve org "${org}" with configured token — skipping (check INFLUXDB_TOKEN)`);
    if (STRICT) process.exitCode = 1;
    return;
  }

  let created = 0;
  let existing = 0;
  let failed = 0;

  for (const projectId of projectIds) {
    const name = bucketName(env, projectId);
    try {
      const found = await getBucketByName(url, token, orgId, name);
      if (found) {
        if (VERBOSE) console.log(`[bucket] OK       ${name} (project ${projectId})`);
        existing++;
        continue;
      }
      const res = await apiFetch(`${url}/api/v2/buckets`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orgID: orgId,
          name,
          retentionRules: [],
        }),
      });
      if (res.ok || res.status === 201 || res.status === 409) {
        console.log(`[bucket] CREATED  ${name} (project ${projectId})`);
        created++;
      } else {
        const body = await res.text().catch(() => '');
        console.log(`[bucket] FAILED   ${name}: HTTP ${res.status} ${body.slice(0, 120)}`);
        failed++;
      }
    } catch (err) {
      console.log(`[bucket] FAILED   ${name}: ${err.message}`);
      failed++;
    }
  }

  console.log(
    `[bucket] summary: ${created} created, ${existing} already present, ${failed} failed ` +
      `(total ${projectIds.length} project(s))`,
  );
  if (failed > 0 && STRICT) process.exitCode = 1;
}

main().catch((err) => {
  console.log(`[bucket] unexpected error: ${err.message}`);
  if (STRICT) process.exitCode = 1;
});
