# AGENTS.md

## Git 提交信息（强制）

- **Trae / AI 生成的提交信息必须使用英文**：类型前缀、模块前缀、描述都必须是英文，不得出现中文。
- 即使代码改动和对话是中文，提交描述也要翻译成简洁英文。
- 格式与模块命名遵循 `.trae/rules/git-commit-message.md`。
- 反例：`style: editor-顶部栏导航项文本过长换行显示 —DeepSeek-V4-Pro`
- 正例：`style: editor-wrap long topbar nav labels into two lines —DeepSeek-V4-Pro`

其他示例：

```
feat: editor-support rotation angle input —DeepSeek-V4.1-Flash
fix: data-management-group list not refreshed after creation —GLM-5.2
refactor: system-menu moved to centralized configuration —Claude-4.5-Opus
docs: design-doc-collection plugin interface optimization —DeepSeek-V4-Pro
```

## Linux 发布包测试（服务器为资源，仅测试不运行）

- **资源与边界**：以服务器作为发布测试的开发空间；本机只改代码并做本地构建验证，正式发布命令仍由人工执行。
- **目标**：在现有发布流程（`bin/pack-release.bat` / `bin/pack-release.cjs`）基础上增加 Linux 发布包，产物为 `ss-run/ss-linux/release/<tag>/linux-ss-<tag>.tar.gz`（含 `.sha256`、双语说明、`release-manifest.json`）。
- **约束**：
  - 不占用现有服务：不停止/重启服务器上的在跑实例，不复用其端口与 `DATA_DIR`；测试使用独立端口与独立数据目录。
  - 只做发布测试：仅打包、`--dry-run`、`--self-check`、校验 `sha256sum -c` 与 `release-manifest.json`；**不运行**发布包、不部署、不向 GitHub/Gitee 上传。
  - 不自动调用发布脚本；前端 `bin\ci_ss_front.bat`、后端 `bin\ci_ss_backand.bat` 由人工执行。
- **命令**（在 Linux 服务器的仓库根目录执行，只打包不启动）：

  ```bash
  bash bin/pack-release.sh <tag> --platform=linux --standalone --port=<独立端口> --no-user-data
  ```

- **平台限制**：Linux 包必须在 Linux 主机上打包（sqlite3 `.node` 与内置 Node 运行时与 OS/架构绑定）；跨主机打包只能加 `--no-deps`，且目标机需自备 Linux `node_modules`。
- **在 Windows 上做组装测试**（非正式发布，用 v7.0.5 验证过）：Windows 没有 Linux 版 base_services，`--standalone` 会因缺 redis/influxd/nanomq 失败；用 lite 层 + 跳过依赖 + 强制重建归档：

  ```bat
  node bin/pack-release.cjs v7.0.5 --platform=linux --with-data --no-user-data --tier=lite --service --no-build --no-deps --port=4200 --clean --rezip
  ```

  产物在 `ss-run/ss-linux/release/v7.0.5/`（包目录 + `linux-ss-v7.0.5.tar.gz` + sha256 + 双语说明 + manifest）。`--no-deps` 会让依赖校验项标 ✗、打包器跳过压缩，故必须加 `--rezip` 才能生成 tar.gz；缺 `node_modules` 与可执行位（win32 无 POSIX mode）属预期，需在 Linux 目标机上补依赖并 `chmod +x *.sh`。打包器已排除 `data/.ss-instance.lock` 等运行时残留，勿把开发机进程信息打进发布包。
