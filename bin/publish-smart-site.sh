#!/usr/bin/env bash
# Copyright (c) 2025 Smart Site Team
# SPDX-License-Identifier: Apache-2.0
# https://smartsite.top/
# Contact: zkxxa@qq.com, zcwebms@gmail.com
#
# ============================================================
#  Smart Site - Single Package Publisher (POSIX counterpart of publish-smart-site.bat)
#
#  Assemble backend + frontend into one folder. Default output:
#      ss-run/ss-win/04-win-node/      (--platform=win, start.bat starts node)
#      ss-run/ss-linux/node/           (--platform=linux, start.sh starts node)
#
#  Both forms are self-contained when --standalone/--with-data is given
#  (DATA_DIR=./data); otherwise they reuse ss-run/ss/data and ss-run/ss/base_services.
#
#  Usage:
#    bash bin/publish-smart-site.sh --platform=linux --standalone --port=4200
#    bash bin/publish-smart-site.sh --platform=linux --standalone --with-node --service --zip
#    bash bin/publish-smart-site.sh --platform=linux --no-build --no-deps   # repackage only
# ============================================================

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PACKER="$ROOT/bin/publish-smart-site.cjs"
if [ ! -f "$PACKER" ]; then
    echo "[ERROR] packer not found: $PACKER" >&2
    exit 1
fi

if ! command -v node >/dev/null 2>&1; then
    echo "[ERROR] node not found in PATH." >&2
    exit 1
fi

set +e
node "$PACKER" "$@"
PKG_EXIT=$?
set -e

if [ "$PKG_EXIT" -ne 0 ]; then
    echo ""
    echo "[ERROR] Package failed with exit code $PKG_EXIT." >&2
    exit "$PKG_EXIT"
fi

# Echo the resolved target the packer reported (it prints "Output dir : ...")
exit 0
