#!/usr/bin/env bash
# Copyright (c) 2025 Smart Site Team
# SPDX-License-Identifier: Apache-2.0
# https://smartsite.top/
# Contact: zkxxa@qq.com, zcwebms@gmail.com
#
# ============================================================
#  Smart Site V7 - Frontend Dev Launcher (Linux counterpart of start-frontend.bat)
#  Uses plugins-cli.js for unified build pipeline
#
#  Usage:
#    bash bin/start-frontend.sh
#    ./bin/start-frontend.sh        (after chmod +x)
# ============================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EDITOR_DIR="$ROOT/ss-editor"

if [ ! -d "$EDITOR_DIR" ]; then
    echo "[ERROR] frontend directory not found: $EDITOR_DIR" >&2
    exit 1
fi

# pnpm is mandatory: plugins-cli.cjs hard-codes `pnpm --filter ...`, and the
# workspace hoisting in pnpm-workspace.yaml is required for NestJS/TypeORM DI.
if ! command -v pnpm >/dev/null 2>&1; then
    echo "[ERROR] pnpm not found. pnpm is the only supported package manager." >&2
    echo "        Install it with: npm install -g pnpm" >&2
    exit 1
fi

# Read API target from frontend env (strip URL scheme for the banner)
API_TARGET="localhost:4000"
ENV_FILE="$EDITOR_DIR/apps/web/.env.development"
if [ -f "$ENV_FILE" ]; then
    while IFS='=' read -r key value; do
        case "$key" in
            VITE_API_BASE_URL)
                if [ -n "$value" ]; then
                    API_TARGET="${value#http://}"
                    API_TARGET="${API_TARGET#https://}"
                    API_TARGET="${API_TARGET%/}"
                fi
                ;;
        esac
    done < "$ENV_FILE"
fi

echo ""
echo "============================================================"
echo "  Smart Site V7 Frontend - Development Mode"
echo "============================================================"
echo ""
echo "[DIR]   $EDITOR_DIR"
echo "[MODE]  Vite Dev Server"
echo "[PORT]  http://localhost:5173"
echo "[PROXY] /api -> $API_TARGET"
echo "[INFO]  Package Manager: pnpm"
echo ""

cd "$EDITOR_DIR"
exec node packages/plugins/scripts/plugins-cli.cjs dev
