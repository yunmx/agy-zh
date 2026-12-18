#!/usr/bin/env bash
# Antigravity-ZH 0.2.8-beta — 简体中文与功能增强测试版
# 仅针对官方 Antigravity 2.42.0 / macOS Apple Silicon，默认只读检查。
# Electron 41+ 通过固定版本的 @electron/asar 查询额外摘要状态，首次可能需要网络。
# 不修改官方 App 或用户数据，不包含原版程序。
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
OFFICIAL=/Applications/Antigravity.app
DEST=/Applications/Antigravity-ZH.app
INFO="$OFFICIAL/Contents/Info.plist"
ASAR="$OFFICIAL/Contents/Resources/app.asar"
EXPECTED_VERSION=2.42.0
MODE="${1:---check}"
fail(){ echo "错误：$*" >&2; exit 1; }
[[ $# -le 1 && ( "$MODE" == --check || "$MODE" == --install ) ]] || fail "用法：bash $0 --check 或 --install"
[[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 ]] || fail '当前仅支持 macOS Apple Silicon 原生终端。'
for tool in node python3 codesign plutil ditto; do command -v "$tool" >/dev/null || fail "缺少 $tool"; done
[[ -d "$OFFICIAL" && ! -L "$OFFICIAL" && -f "$INFO" && ! -L "$INFO" && -f "$ASAR" && ! -L "$ASAR" ]] || fail '缺少官方 App 或资源文件。'
[[ ! -L "$DEST" ]] || fail '中文版路径是符号链接，拒绝操作。'
if [[ -e "$DEST" && ! -d "$DEST" ]]; then fail '中文版目标不是 App 目录'; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/agy-zh.XXXXXX")"
STAGE=''
BACKUP=''
MOVED_OLD=0
cleanup(){
  local rc=$?
  trap - EXIT
  if [[ "$MOVED_OLD" == 1 && ! -e "$DEST" && -n "$BACKUP" ]]; then
    sudo mv "$BACKUP/Antigravity-ZH.app" "$DEST" || echo "恢复失败，旧版仍在：$BACKUP" >&2
  fi
  if [[ -n "$STAGE" && "$STAGE" == /Applications/.agy-zh-stage.* ]]; then sudo rm -rf -- "$STAGE" || true; fi
  rm -rf -- "$WORK"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
check_stopped(){
  if pgrep -x Antigravity >/dev/null 2>&1 || pgrep -f '^/Applications/Antigravity(-ZH)?\.app/Contents/' >/dev/null 2>&1; then fail '请先完全退出官方版及中文版（Command+Q）。'; fi
}
plist_get(){ /usr/libexec/PlistBuddy -c "Print :$2" "$1"; }
echo '[1/4] 检查官方版本和签名（只读）...'
version="$(plist_get "$INFO" CFBundleShortVersionString)"
identifier="$(plist_get "$INFO" CFBundleIdentifier)"
echo "系统：$(sw_vers -productVersion) / $(uname -m)"
echo "官方版：$version / $identifier"
[[ "$version" == "$EXPECTED_VERSION" && "$identifier" == com.google.antigravity ]] || fail '官方版不符合 2.42.0 的目标条件。'
export AG_EXPECTED_VERSION="$EXPECTED_VERSION"
codesign --verify --deep --strict "$OFFICIAL" || fail '官方 App 签名验证未通过。'
codesign -dv --verbose=4 "$OFFICIAL" >"$WORK/signature" 2>&1
cat "$WORK/signature" | grep -E '^(Authority|TeamIdentifier)=' || true
grep -qx 'TeamIdentifier=EQHXZ8M8AV' "$WORK/signature" || fail '官方 App TeamIdentifier 不匹配。'
FWINFO="$OFFICIAL/Contents/Frameworks/Electron Framework.framework/Resources/Info.plist"
[[ -f "$FWINFO" ]] || fail '未找到 Electron Framework Info.plist，需人工适配。'
electron_version="$(plist_get "$FWINFO" CFBundleShortVersionString 2>/dev/null || plist_get "$FWINFO" CFBundleVersion 2>/dev/null)" || fail '无法读取 Electron 版本字段。'
echo "Electron：$electron_version"
[[ "$electron_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([+-][a-zA-Z0-9.-]+)?$ ]] || fail '无法识别 Electron 版本。'
major="${electron_version%%.*}"
# Query only. Never enable/disable the embedded digest or change any fuses.
check_digest_off(){
  local bundle="$1" status
  if (( major < 41 )); then return 0; fi
  command -v npx >/dev/null || fail '缺少 npx；请先使用 nvm use 22。'
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)' || fail '完整性摘要查询需要 Node.js 22.12.0 或以上。请先 nvm use 22。'
  if ! status="$(NO_COLOR=1 FORCE_COLOR=0 npm_config_loglevel=error npx --yes @electron/asar@4.1.0 integrity-digest status "$bundle")"; then
    fail '无法查询 Electron 内嵌摘要状态；不修改应用（若首次卡住，请检查网络或配置 npm 镜像后重试）。'
  fi
  printf '%s\n' "$status"
  [[ "$status" == 'Integrity digest is OFF' ]] || fail '内嵌摘要已启用或状态未知，本版本不支持；不会关闭任何校验。'
}
check_digest_off "$OFFICIAL"
[[ "$(plist_get "$INFO" 'ElectronAsarIntegrity:Resources/app.asar:algorithm')" == SHA256 ]] || fail '未知 ASAR 完整性算法。'
original_hash="$(plist_get "$INFO" 'ElectronAsarIntegrity:Resources/app.asar:hash')"
header_hash(){ node - "$1" <<'NODEHASH'
const fs=require('fs'),c=require('crypto'),b=fs.readFileSync(process.argv[2]);
if(b.length<16)throw Error('ASAR 太短');const n=b.readUInt32LE(12);
if(n<2||16+n>b.length)throw Error('ASAR 头部异常');const h=b.subarray(16,16+n);JSON.parse(h.toString('utf8'));console.log(c.createHash('sha256').update(h).digest('hex'));
NODEHASH
}
[[ "$(header_hash "$ASAR")" == "$original_hash" ]] || fail '官方 ASAR 头部校验值与 Info.plist 不一致。'
echo "原版 ASAR SHA256（头部）：$original_hash"
[[ "$original_hash" == 32761dc3c8fffe169b1dc5b2bc799d9863ae9dc7ef17d1cb86452da50c28349e ]] || fail "该 2.42.0 构建与已分析的 ASAR 不同，需重新适配。"
if [[ -d "$DEST" && -f "$DEST/Contents/Info.plist" ]]; then echo "现有中文版：$(plist_get "$DEST/Contents/Info.plist" CFBundleShortVersionString || true)（安装时完整备份）"; fi
if [[ "$MODE" == --install ]]; then [[ "$EUID" != 0 ]] || fail "请勿使用 sudo 运行整个脚本"; check_stopped; fi

cp "$ROOT/src/asar-surgical.js" "$WORK/asar-surgical.js"

python3 "$ROOT/tools/build-locale.py" "$ROOT/src/zh-patch.js" "$ROOT/locales/zh-CN.json" "$WORK/zh-patch.js"

cp "$ROOT/src/message-bubble.js" "$WORK/message-bubble.js"

cp "$ROOT/src/file-context-menu.js" "$WORK/file-context-menu.js"

cp "$ROOT/src/native-file-actions.js" "$WORK/native-file-actions.js"

cp "$ROOT/src/native-menu-zh.js" "$WORK/native-menu-zh.js"

cp "$ROOT/src/locale-reader.js" "$WORK/locale-reader.js"

echo '[2/4] 生成汉化、消息气泡与文件菜单补丁，验证 ASAR ...'
mkdir "$WORK/edited"
node "$WORK/asar-surgical.js" extract "$ASAR" "$WORK/edited"
for js in zh-patch message-bubble file-context-menu native-file-actions native-menu-zh locale-reader; do node --check "$WORK/$js.js"; done
cat "$WORK/zh-patch.js" "$WORK/message-bubble.js" "$WORK/file-context-menu.js" >> "$WORK/edited/preload.js"
cat "$WORK/native-file-actions.js" "$WORK/native-menu-zh.js" "$WORK/locale-reader.js" >> "$WORK/edited/ipcHandlers.js"
node --check "$WORK/edited/preload.js"
node --check "$WORK/edited/ipcHandlers.js"
node --check "$WORK/edited/main.js"
node "$WORK/asar-surgical.js" patch "$ASAR" "$WORK/edited" "$WORK/patched.asar"
if [[ -d "$ASAR.unpacked" ]]; then ln -s "$ASAR.unpacked" "$WORK/patched.asar.unpacked"; fi
node "$WORK/asar-surgical.js" verify "$ASAR" "$WORK/patched.asar"
new_hash="$(header_hash "$WORK/patched.asar")"
[[ "$new_hash" != "$original_hash" ]] || fail '未生成有效补丁。'
echo "新 ASAR SHA256（头部）：$new_hash"
cp "$ROOT/tools/update-locale.py" "$WORK/update-locale.py"
cp "$ROOT/locales/zh-CN.json" "$WORK/zh-CN.json"
python3 "$WORK/update-locale.py" "$WORK/zh-CN.json" --check
echo '[3/4] 提取并验证官方签名权限 ...'
codesign -d --entitlements - --xml "$OFFICIAL" > "$WORK/entitlements.raw" 2> "$WORK/entitlements.err" || { cat "$WORK/entitlements.err" >&2; fail '无法读取签名权限'; }
python3 - "$WORK/entitlements.raw" "$WORK/entitlements.plist" <<'PYENT'
import plistlib,sys
from pathlib import Path
obj=plistlib.loads(Path(sys.argv[1]).read_bytes())
if not isinstance(obj,dict): raise ValueError('entitlements 不是字典')
Path(sys.argv[2]).write_bytes(plistlib.dumps(obj,fmt=plistlib.FMT_XML))
print('签名权限：%s 项' % len(obj))
PYENT
plutil -lint "$WORK/entitlements.plist"
if [[ "$MODE" == --check ]]; then
  echo '预检查通过：未修改任何 App。新版前端选择器已核对；尚未验证 macOS 实际启动、登录、样式和采集面板。'
  echo "下一步：bash $0 --install"
  exit 0
fi
# All operations below target only a staged copy, not the official App.
echo '[4/4] 创建独立中文版，验证后替换旧中文版 ...'
check_stopped
sudo -v
STAGE="$(sudo mktemp -d /Applications/.agy-zh-stage.XXXXXX)"
sudo chmod 755 "$STAGE"
COPY="$STAGE/Antigravity-ZH.app"
sudo ditto "$OFFICIAL" "$COPY"
COPY_ASAR="$COPY/Contents/Resources/app.asar"
COPY_INFO="$COPY/Contents/Info.plist"
# Check that the official app did not update during preflight and copy.
cmp -s "$ASAR" "$COPY_ASAR" || fail '复制期间官方 ASAR 发生变化，请重新检查。'
[[ "$(header_hash "$COPY_ASAR")" == "$original_hash" ]] || fail '副本 ASAR 与预检查不符。'
[[ "$(plist_get "$COPY_INFO" CFBundleShortVersionString)" == "$EXPECTED_VERSION" ]] || fail '副本版本不符。'
sudo codesign --verify --deep --strict "$COPY"
check_digest_off "$COPY"
cp "$COPY_INFO" "$WORK/new.Info.plist"
/usr/libexec/PlistBuddy -c "Set :ElectronAsarIntegrity:Resources/app.asar:hash $new_hash" "$WORK/new.Info.plist"
sudo cp "$WORK/patched.asar" "$COPY_ASAR.zh-new"
sudo mv -f "$COPY_ASAR.zh-new" "$COPY_ASAR"
sudo cp "$WORK/new.Info.plist" "$COPY_INFO.zh-new"
sudo mv -f "$COPY_INFO.zh-new" "$COPY_INFO"
# Sign only the modified outer bundle; preserve all nested signatures.
sudo codesign --force --sign - --timestamp=none --entitlements "$WORK/entitlements.plist" "$COPY"
sudo codesign --verify --deep --strict --verbose=1 "$COPY"
[[ "$(header_hash "$COPY_ASAR")" == "$new_hash" && "$(plist_get "$COPY_INFO" 'ElectronAsarIntegrity:Resources/app.asar:hash')" == "$new_hash" ]] || fail '新版 ASAR 校验失败。'
check_stopped
# Create the user-owned locale only if missing, never overwrite user customizations.
python3 "$WORK/update-locale.py" "$WORK/zh-CN.json" --init
if [[ -d "$DEST" ]]; then
  sudo mkdir -p /Applications/.agy-zh-backups
  BACKUP="$(sudo mktemp -d /Applications/.agy-zh-backups/previous.XXXXXX)"
  sudo mv "$DEST" "$BACKUP/Antigravity-ZH.app"
  MOVED_OLD=1
  echo "旧中文版完整备份：$BACKUP/Antigravity-ZH.app"
fi
[[ ! -e "$DEST" && ! -L "$DEST" ]] || fail "中文版目标路径被占用，停止。"
sudo mv "$COPY" "$DEST"
MOVED_OLD=0
# Verify again after move.
codesign --verify --deep --strict --verbose=1 "$DEST"
codesign --verify --deep --strict "$OFFICIAL"
echo "安装完成：$DEST"
echo '官方版未修改；中文版已重新签名，尚需实际运行测试。'
echo '功能：简体中文 / Codex 消息气泡 / 本地文件右键菜单（SSH 窗口禁用文件操作）'
echo '两个版本仍共用应用标识及可能共用用户数据；勿同时运行，勿在中文版使用应用内更新。'
echo '启动测试（先退出两个版本）：/Applications/Antigravity-ZH.app/Contents/MacOS/Antigravity'
echo '词库更新：Command+Option+Shift+J，点击「重新加载词库」；也可重启中文版。'
echo '可选文案采集：同一面板点击开始采集。'
