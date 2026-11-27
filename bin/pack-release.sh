#!/usr/bin/env bash
# Copyright (c) 2025 Smart Site Team
# SPDX-License-Identifier: Apache-2.0
# https://smartsite.top/
# Contact: zkxxa@qq.com, zcwebms@gmail.com
#
# ============================================================
#  Smart Site - release packer (POSIX counterpart of pack-release.bat)
#
#  Stages one version under ss-run/<ss-win|ss-linux>/release/<tag>/:
#    win-ss-<tag>/     + win-ss-<tag>.zip     + sha256   (--platform=win)
#    linux-ss-<tag>/   + linux-ss-<tag>.tar.gz + sha256  (--platform=linux)
#    + RELEASE-NOTES-en.md + RELEASE-NOTES-zh-CN.md + release-manifest.json
#
#  Platform note: native modules (sqlite3) and a bundled Node runtime are OS/arch
#  specific, so the Windows package must be staged on Windows and the Linux package
#  on Linux. Use a CI matrix (windows-latest + ubuntu-latest) to produce both.
#
#  Usage:
#    bash bin/pack-release.sh v7.0.4 --platform=linux --standalone --port=4200
#    bash bin/pack-release.sh --tag=v7.0.3 --platform=linux --no-build
#    bash bin/pack-release.sh v7.0.3 --platform=linux --skip-pack --rezip
# ============================================================

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PACKER="$ROOT/bin/pack-release.cjs"
if [ ! -f "$PACKER" ]; then
    echo "[ERROR] packer not found: $PACKER" >&2
    exit 1
fi

if ! command -v node >/dev/null 2>&1; then
    echo "[ERROR] node not found in PATH." >&2
    exit 1
fi

if [ "$#" -eq 0 ]; then
    echo ""
    echo "Usage: bash bin/pack-release.sh vX.Y.Z [--platform=win|linux] [packager options]"
    echo "       bash bin/pack-release.sh --help"
    echo ""
    node "$PACKER" --help
    exit 1
fi

set +e
node "$PACKER" "$@"
EXIT_CODE=$?
set -e

if [ "$EXIT_CODE" -ne 0 ]; then
    echo ""
    echo "[ERROR] release staging finished with exit code $EXIT_CODE." >&2
fi

exit "$EXIT_CODE"
