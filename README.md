# Gentle Shell GPUI 简体中文版

基于 [Gentle Shell GPUI](https://github.com/Gentleman-Programming/gentle-shell-gpui) 的独立 Windows 中文版。保留原版安装，默认中文，可在设置中切回英文或西班牙文。

## 下载与状态

在本仓库 Releases 下载 `gentle-shell-gpui-<版本>-windows-x86_64.zip` 和 `SHA256SUMS`。**只有成功发布的 Release 才是可用构建；源码存在不代表已经编译成功。** ZIP 包含 GUI 和配套 server 两个 EXE，请放在同一目录。首次启动可能被 Windows SmartScreen 提醒：本项目没有付费代码签名，不要把这种提示当成已经验证安全。

当前翻译基线：上游 `v0.1.38`，提交 `b5277427ddcfe5283995702bc3d9803ed438d47b`，4562 个词条。品牌名、命令、快捷键、格式控制值和纯标点保留；不翻译用户内容、代码或模型输出。**词典覆盖率不等于所有界面已逐屏验收**；上游未接入词典的硬编码文本仍需后续补齐。

## 自动跟随上游

- GitHub Actions 在每小时第 17、47 分钟检查最新上游稳定 Release；GitHub 调度可能延迟，闲置公共仓库也可能被平台停用定时任务，因此不承诺零延迟。
- 解析 tag 的精确提交哈希，检查这个中文版本是否已发布或正在构建；无变化不重复编译。
- 自动触发标准公共 `windows-latest` 构建，不使用大规格付费 runner，也不调用翻译或模型 API。
- 自动浅拉取精确 tag，并核对提交哈希；用确定性源码补丁加入中文、默认中文和独立更新地址。
- 上游新增或改写的词句，暂时回退**当前英文**，不沿用可能失效的译文；已删除词句自动移除。`translation-gaps.json` 列出回退和删除键，发布说明提供数量。
- 若上游改动使补丁失效或测试、编译失败，停止发布，旧版保持不动。相同源码的失败不会每半小时重试浪费构建资源；修复仓库后或手动重试。
- 构建通过、校验和自检通过才发布；中文版应用内更新指向本仓库，不会更新回英文原版。不会强关正在使用的程序。

**这是自动检查、自动尝试适配和编译，不是对任何上游破坏性改动都能无人维护。** 未来新功能的中文翻译需要补充到词典，不能承诺永远自动保持100%中文。

## 本地验证与复现

需要 Node.js 22+、Git、Rust 1.100+、Visual Studio C++ Build Tools。验证词典和补丁逻辑不需要编译 GUI：

```bash
node scripts/assemble-locale.mjs --check
node scripts/report-gaps.mjs locales/en.reference.json
node --test tests/*.test.mjs
```

从固定提交生成新源码目录（目标目录必须不存在，不会覆盖旧目录）：

```bash
node scripts/apply.mjs ../build
cd ../build
cargo test -p gentle-core --locked
cargo --config packaging/windows/cargo-config.toml build --profile dist --locked -p gentle-shell-gpui -p gentle-shell-server --target x86_64-pc-windows-msvc
```

复用本地干净上游检出时可传 `--offline-src <目录>`。适配新版需传 `--tag vX.Y.Z --commit <40位commit>`，指定 tag 与实际提交不符会失败。

Actions 手动运行 `Build and release (Windows)`，`publish=false` 只产生 artifact；`publish=true` 才发布。`Sync upstream` 可手动运行，检测稳定版后自动排队发布构建。

## 仓库结构

- `locales/parts/`：分片译文，可评审的唯一翻译来源。
- `locales/en.reference.json`：翻译依据的英文原文，不能为了通过测试直接换成新英文。
- `locales/zh-CN.json`：由分片生成的基线词典，`node scripts/assemble-locale.mjs` 更新。
- `overlay/edits.mjs`：所有 Rust 补丁，锚点丢失即失败，不静默跳过。
- `scripts/apply.mjs`：检出、提交验证、应用补丁、组装适配词典、写入版本号。
- `scripts/sync-upstream.mjs`：稳定版检测、构建去重与触发。
- `tests/`：键和占位符一致性、缺译回退、版本号与更新渠道测试。
- `.github/workflows/`：自动检测、Windows构建、测试和发布。

## 版本与更新安全

上游更新器只接受三段稳定版本号，因此中文版将上游 patch 乘1000再加中文修订号。例如上游 `0.1.37` 对应 `0.1.37000`，中文修订1为 `0.1.37001`。应用内更新沿用上游的 `SHA256SUMS` 下载哈希校验、ZIP处理和安装逻辑，只更换发布渠道。校验和保证下载与该发布一致，不等于第三方安全审计或代码签名。

源码通过本 overlay 和记录的上游提交重现；发布附带 `build-info.json` 和 `translation-gaps.json`。仓库不包含用户配置、聊天、密钥或本机安装目录。

## 许可与归属

本仓库翻译和补丁以 MIT 许可发布，见 LICENSE。原应用及第三方代码的归属、许可和商标以精确上游源码为准；构建保留上游 CREDITS、关于页面及第三方许可内容。本项目是非官方中文适配，不代表上游团队。

## 固定注入与内存占用（实测，2026-12）

后端是 gentle-Pig 组合包（`gentle-Pig.exe`，6 个融合 Go 扩展 + PiG 内置）：

| 项 | 数值 |
| --- | --- |
| 固定注入（系统提示 6,793 字符 + 16 个工具定义 13,869 字符） | 约 **5,900 token**（含 codemode，供 MCP/engram 使用） |
| 不含 codemode | 约 5,570 token |
| 再加 `AGENTS.md`（约 5.5 KB） | 实际每轮约 **7,500–8,000 token** |
| `gentle-Pig.exe` 内存 | 约 **165 MB**（GOGC=20、GOMEMLIMIT=100MiB） |
| `gentle-shell-gpui.exe` / 两个 server / engram | 约 268 / 31 / 21 MB，合计约 505 MB |

组合包仓库：https://github.com/xuehan2007/gentle-Pig
