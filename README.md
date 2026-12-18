# agy-zh · Antigravity 简体中文增强工具

![Beta](https://img.shields.io/badge/version-0.2.7--beta-blue) ![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon-lightgrey) ![License](https://img.shields.io/badge/license-MIT-green)

为 Google Antigravity 提供本地简体中文界面及使用体验增强。**非官方社区项目**，不包含、下载或分发 Google 原版应用、ASAR 或前端程序，不提供模型或订阅权益。

## 功能

- 2,877 条内置中文词条及动态翻译规则，覆盖设置、模型、额度、权限、浏览器、计算机使用、远程控制、语音等。
- Codex 风格蓝色用户消息气泡（浅色/深色主题）。
- 本地文件链接右键菜单：打开、打开方式、另存为、复制路径/文本、Finder 定位。SSH 窗口禁用本地文件菜单。
- 外置 JSON 词库，支持增量合并、备份和窗口内重新加载。
- 可选的未汉化文案采集面板；默认关闭，报告仅保存在本地会话内存，技能简介需主动开启。
- 首页动态问候语和原生退出确认框汉化。

## 兼容性（请先阅读）

| 项目 | 要求 |
| --- | --- |
| 操作系统 | macOS Apple Silicon（arm64，原生终端） |
| 官方应用 | `/Applications/Antigravity.app`，2.41.3 特定构建 |
| Node.js | ≥ 22.12，建议 Node 22 LTS，包含 npm/npx |
| Python | Python 3 |
| 其他 | Git、macOS 自带签名工具、安装时管理员权限 |

当前仅支持官方 2.41.3 已分析的 ASAR 头部 SHA-256：`7d06ffb61a7d30cfdf572c22c0d994c8164cc3caf1112a2c9cc6294330717099`。版本相同但构建不同也会停止。Intel Mac、Windows、Linux 暂不支持。首次检查可能需要联网获取固定版本 `@electron/asar@4.1.0`（仅查询摘要状态）；请使用可信 npm 源。若检查不通过，不要绕过。

**风险提示：** 本工具复制官方应用后修改副本，并使用本地 ad-hoc 签名，副本不再拥有 Google 原始签名/公证状态。不会关闭完整性校验或系统安全功能。原版应用保留，但两个版本仍使用相同 Bundle ID，可能共享用户数据、登录状态和更新设置。请先备份重要项目，勿同时运行，不要从中文版内执行官方更新。部分功能、登录或系统信任可能受影响。此版本为 Beta，不保证完整汉化或跨版本兼容。

## 安装（首次）

1. 从官方渠道安装匹配版本的 Antigravity，准备 Node.js 和 Python 3。
2. 打开终端，下载本项目并预检查：

```bash
git clone https://github.com/yunmx/agy-zh.git
cd agy-zh
node -v
python3 --version
bash install.sh --check
```

3. 检查通过后，使用 Command+Q 完全退出官方版及旧中文版，再执行：

```bash
bash install.sh --install
```

不要用 sudo 运行整个脚本；安装器仅在复制到 /Applications、签名、移动副本等步骤申请管理员权限。旧中文版如存在会被完整备份到 `/Applications/.agy-zh-backups/previous.*/Antigravity-ZH.app`，请记录安装输出中的准确路径。

4. 先确保两版均退出，再直接启动中文版，避免 macOS 因相同 Bundle ID 启动原版：

```bash
/Applications/Antigravity-ZH.app/Contents/MacOS/Antigravity
```

也可以从访达打开 `Antigravity-ZH.app`，如打开了原版，请使用上述可执行文件路径。若系统拒绝启动，不要关闭 Gatekeeper 或 SIP；停止使用副本并恢复原版。

## 仅更新中文词库（无需重新签名）

安装器会初始化 `~/Library/Application Support/Antigravity-ZH/locales/zh-CN.json`（若已存在则保留）。外置词库覆盖内置同名词条；读取失败时保留最近一次有效词库或内置词库。

```bash
git pull --ff-only
python3 tools/update-locale.py locales/zh-CN.json --check
python3 tools/update-locale.py locales/zh-CN.json --merge
```

也可把 `locales/zh-CN.json` 换成自定义的增量 JSON 文件。合并时输入文件的同名词条优先，其余已有词条保留。更新程序会备份旧词库并原子写入，不需要 sudo。若有个人翻译覆盖，请先备份并检查合并结果。

在中文版中按 **Command + Option + Shift + J**，点击「重新加载词库」。其他窗口分别加载，或退出重启中文版。原生退出框、动态规则、气泡等代码变更仍需重新安装补丁。

## 升级、卸载与恢复

- 词库更新：使用上一节命令，不需要重装。
- 汉化引擎更新：`git pull --ff-only`，重新执行预检查，通过后完全退出两版再安装。官方版本发生变化时必须先等本项目适配，禁止修改版本/hash 检查。
- 卸载：完全退出两个版本，在访达中将 `/Applications/Antigravity-ZH.app` 移至废纸篓即可。不要删除官方 `Antigravity.app`、共享用户数据或系统安全设置。外置词库及备份可按需要保留。
- 恢复旧版：先移走当前中文版，再从安装输出记录的具体备份目录将旧 `Antigravity-ZH.app` 移回 `/Applications`；不要覆盖合并两个 App。需管理员权限。备份可能与新版官方应用共享数据，不能保证旧版本能读取新版本产生的数据。

## 未汉化文案反馈

按 Command + Option + Shift + J，开始采集，打开有遗漏的界面，停止并生成报告。普通采集仅匹配预先筛选的候选文案；不会全量读取聊天或代码，但不能保证候选都不含私有信息。技能简介需单独启用，只针对已知匹配。提交 Issue 前务必检查并删除邮箱、令牌、项目名、路径、聊天内容等敏感信息。动态或原生文案可能无法被采集，可提供脱敏截图。

## 项目结构

```text
install.sh                  本地安装器（默认只读预检查）
locales/zh-CN.json          简体中文词库
src/asar-surgical.js         ASAR 定点修改与结构验证
src/zh-patch.js              汉化、动态规则、采集面板
src/message-bubble.js        消息气泡
src/file-context-menu.js     文件右键入口
src/native-file-actions.js   本地文件菜单 IPC
src/native-menu-zh.js        原生右键菜单汉化
src/locale-reader.js         外置词库只读加载 IPC
tools/build-locale.py        将 JSON 词库注入内置模块
tools/update-locale.py       独立词库更新
tools/scan-ui.py             本地静态候选文案扫描
tests/check.sh               基础语法及词库检查
```

## 测试与贡献

```bash
bash tests/check.sh
```

当前已在离线环境通过 Shell/JavaScript 语法检查、词库校验、原脚本模块重建一致性检查及真实 ASAR 结构验证（未打包文件用模拟文件验证索引及尺寸，不代表真实旁路文件验证）。早期版本蓝色气泡已在 Apple Silicon Mac 实机验证；本次模块化版本尚未完成实际安装、签名、登录和全部菜单验收。欢迎通过 [Issues](https://github.com/yunmx/agy-zh/issues) 反馈或提交 PR。

贡献仅提交原创补丁、翻译和文档，不要上传原版 App、ASAR、main.js、日志、个人信息、第三方技能正文等。请勿通过补丁修改模型可用权限、审批机制、订阅权益或系统安全设置。

## 许可证

本项目原创代码按仓库现有 MIT LICENSE 提供。Google Antigravity、相关标识及第三方资源归各自权利人所有，MIT 不授予 Google 或其他第三方材料的权利。使用前请自行确认适用的服务条款。
