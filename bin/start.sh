#!/usr/bin/env bash
# Copyright (c) 2025 Smart Site Team
# SPDX-License-Identifier: Apache-2.0
# https://smartsite.top/
# Contact: zkxxa@qq.com, zcwebms@gmail.com
#
# ============================================================
#  Smart Site V7 - Full Stack Development Launcher
#  Linux counterpart of start.bat
#  Starts backend (NestJS) and frontend (Vite) together.
#
#  Unlike Windows, Linux has no universal "new terminal window" command,
#  so both services run as background jobs of this script. Logs:
#    bin/logs/backend.log
#    bin/logs/frontend.log
#  Press Ctrl-C to stop both services.
#
#  Usage:
#    bash bin/start.sh
#    ./bin/start.sh                 (after chmod +x)
# ============================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
NODE_DIR="$ROOT/ss-services/ss-node"
EDITOR_DIR="$ROOT/ss-editor"
LOG_DIR="$SCRIPT_DIR/logs"

if [ -t 1 ]; then
    GREEN=$'\033[0;92m'; YELLOW=$'\033[0;93m'; RED=$'\033[0;91m'
    CYAN=$'\033[0;96m'; BLUE=$'\033[0;94m'; NC=$'\033[0m'
else
    GREEN=''; YELLOW=''; RED=''; CYAN=''; BLUE=''; NC=''
fi

echo ""
echo "${CYAN}===================================================${NC}"
echo "${CYAN}   Smart Site V7 - Full Stack Dev Launcher       ${NC}"
echo "${CYAN}===================================================${NC}"
echo ""

echo "${BLUE}[PATH]${NC} Project Root:     $ROOT"
echo "${BLUE}[PATH]${NC} Backend:          $NODE_DIR"
echo "${BLUE}[PATH]${NC} Frontend:         $EDITOR_DIR"
echo ""

# Check prerequisites
if ! command -v node >/dev/null 2>&1; then
    echo "${RED}[ERROR]${NC} Node.js not found. Please install Node.js 18+" >&2
    exit 1
fi
echo "${GREEN}[OK]${NC} Node.js: $(node --version)"

if ! command -v pnpm >/dev/null 2>&1; then
    echo "${RED}[ERROR]${NC} pnpm not found. pnpm is the only supported package manager." >&2
    echo "${RED}[ERROR]${NC} Install it with: npm install -g pnpm" >&2
    exit 1
fi
echo "${GREEN}[OK]${NC} Package Manager: pnpm"
echo ""

# Check port availability (4000 = backend, 5173 = Vite)
check_port() {
    local port="$1"
    if command -v ss >/dev/null 2>&1; then
        ss -ltn 2>/dev/null | grep -q ":${port} "
    elif command -v lsof >/dev/null 2>&1; then
        lsof -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1
    else
        (echo >"/dev/tcp/127.0.0.1/$port") >/dev/null 2>&1
    fi
}

if check_port 4000; then
    echo "${YELLOW}[WARN]${NC} Port 4000 is already in use. Backend may fail to start."
    echo ""
fi
if check_port 5173; then
    echo "${YELLOW}[WARN]${NC} Port 5173 is already in use. Frontend may fail to start."
    echo ""
fi

# Read frontend env for API target display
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
echo "${BLUE}[CONFIG]${NC} API Proxy Target: $API_TARGET"
echo ""

for script in start-backend.sh start-frontend.sh; do
    if [ ! -f "$SCRIPT_DIR/$script" ]; then
        echo "${RED}[ERROR]${NC} launcher not found: $SCRIPT_DIR/$script" >&2
        exit 1
    fi
done

mkdir -p "$LOG_DIR"
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
    trap - INT TERM EXIT
    echo ""
    echo "${YELLOW}[STOP]${NC} Stopping services ..."
    [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
    [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
    wait 2>/dev/null || true
    echo "${GREEN}[STOPPED]${NC} All services stopped."
}
trap cleanup INT TERM EXIT

echo "${CYAN}---------------------------------------------------${NC}"
echo "${CYAN}  [1/2] Starting Backend (NestJS) ...              ${NC}"
echo "${CYAN}---------------------------------------------------${NC}"
bash "$SCRIPT_DIR/start-backend.sh" >"$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "${GREEN}[LAUNCHED]${NC} Backend PID $BACKEND_PID (log: bin/logs/backend.log)"
echo ""

echo "${CYAN}---------------------------------------------------${NC}"
echo "${CYAN}  [2/2] Starting Frontend (Vite) ...               ${NC}"
echo "${CYAN}---------------------------------------------------${NC}"
bash "$SCRIPT_DIR/start-frontend.sh" >"$LOG_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo "${GREEN}[LAUNCHED]${NC} Frontend PID $FRONTEND_PID (log: bin/logs/frontend.log)"
echo ""

echo ""
echo "${GREEN}===================================================${NC}"
echo "${GREEN}   All Services Launched!                         ${NC}"
echo "${GREEN}===================================================${NC}"
echo ""
echo "${BLUE}  Service           URL                              ${NC}"
echo "${BLUE}  ----------------  --------------------------------${NC}"
echo "${BLUE}  Frontend (Vite)   http://localhost:5173            ${NC}"
echo "${BLUE}  Editor Page       http://localhost:5173/editor     ${NC}"
echo "${BLUE}  System Page       http://localhost:5173/system     ${NC}"
echo "${BLUE}  Backend (NestJS)  http://localhost:4000            ${NC}"
echo "${BLUE}  Swagger Docs      http://localhost:4000/api/docs   ${NC}"
echo "${BLUE}  Health Check      http://localhost:4000/system/health ${NC}"
echo ""
echo "${YELLOW}  Tips:${NC}"
echo "${YELLOW}  - Press Ctrl-C to stop both services              ${NC}"
echo "${YELLOW}  - Tail logs: tail -f bin/logs/backend.log         ${NC}"
echo "${YELLOW}  - Modify .env.development to change backend port  ${NC}"
echo ""

# Keep the script alive while both services run
wait
