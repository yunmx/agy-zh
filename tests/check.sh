#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
bash -n install.sh
for f in src/*.js; do node --check "$f"; done
python3 tools/update-locale.py locales/zh-CN.json --check
python3 tools/build-locale.py src/zh-patch.js locales/zh-CN.json "$tmp/zh-patch.js"
node --check "$tmp/zh-patch.js"
echo '基础检查通过（不含 macOS 实机安装或签名）'
