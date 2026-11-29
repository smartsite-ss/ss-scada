#!/usr/bin/env bash
# Copyright (c) 2025 Smart Site Team
# SPDX-License-Identifier: Apache-2.0
# https://smartsite.top/
# Contact: zkxxa@qq.com, zcwebms@gmail.com
#
# ============================================================
#  Smart Site V7 - Backend Dev Launcher
#  Linux counterpart of start-backend.bat
#  Called by start.sh or can be used standalone.
#
#  Four startup phases (mirrors the Windows script):
#    A: install dependencies
#    B: build all workspace packages
#    C: copy SQL init scripts to ss-run/ss/data/init
#    D: NestJS dev server (hot reload, debug port 9229)
#
#  Usage:
#    bash bin/start-backend.sh
#    ./bin/start-backend.sh          (after chmod +x)
# ============================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
NODE_DIR="$ROOT/ss-services/ss-node"

if [ ! -d "$NODE_DIR" ]; then
    echo "[ERROR] backend directory not found: $NODE_DIR" >&2
    exit 1
fi

# UV_THREADPOOL_SIZE must be in the environment before Node starts (not in dotenv)
export UV_THREADPOOL_SIZE=8

# pnpm is mandatory: `--filter`, `-r build` and the publicHoistPattern in
# pnpm-workspace.yaml are pnpm-only and required for NestJS/TypeORM DI.
if ! command -v pnpm >/dev/null 2>&1; then
    echo "[ERROR] pnpm not found. pnpm is the only supported package manager." >&2
    echo "        Install it with: npm install -g pnpm" >&2
    exit 1
fi
PKG_MANAGER=pnpm

echo ""
echo "============================================================"
echo "  Smart Site V7 Backend - Development Mode"
echo "============================================================"
echo ""
echo "[DIR]  $NODE_DIR"
echo "[MODE] Development Hot-Reload"
echo "[PORT] http://localhost:4000"
echo "[DOCS] http://localhost:4000/api/docs"
echo "[DEBUG] Chrome DevTools port 9229"
echo "[INFO] Package Manager: $PKG_MANAGER"
echo ""

cd "$NODE_DIR"

now() { date '+%Y-%m-%d %H:%M:%S'; }

echo ""
echo "[STARTUP] Phase A: Installing dependencies ..."
echo "[STARTUP] Start: $(now)"
"$PKG_MANAGER" install
echo "[STARTUP] Phase A done: $(now)"

echo ""
echo "[STARTUP] Phase B: Building all packages ..."
echo "[STARTUP] Start: $(now)"
"$PKG_MANAGER" build
echo "[STARTUP] Phase B done: $(now)"

echo ""
echo "[STARTUP] Phase C: Copying SQL init scripts to data dir ..."
echo "[STARTUP] Start: $(now)"
mkdir -p "$ROOT/ss-run/ss/data/init"
if compgen -G "$NODE_DIR/data/init/*.sql" >/dev/null 2>&1; then
    cp -f "$NODE_DIR"/data/init/*.sql "$ROOT/ss-run/ss/data/init/"
    echo "[STARTUP] Phase C done: Init scripts synced"
else
    echo "[STARTUP] Phase C done: No SQL files found at $NODE_DIR/data/init"
fi

echo ""
echo "[STARTUP] Phase C.5: Ensuring InfluxDB buckets for existing projects ..."
echo "[STARTUP] Start: $(now)"
if [ -f "$SCRIPT_DIR/ensure-project-buckets.cjs" ]; then
    node "$SCRIPT_DIR/ensure-project-buckets.cjs"
else
    echo "[WARN] bucket helper not found, skipping"
fi
echo "[STARTUP] Phase C.5 done: $(now)"

echo ""
echo "[STARTUP] Phase D: NestJS dev server ..."
echo "[STARTUP] Start: $(now)"
exec "$PKG_MANAGER" --filter ss-node-server start:dev
