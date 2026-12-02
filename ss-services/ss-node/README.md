# Smart SCADA Services — Node.js

基于 NestJS 的工业 SCADA 后端服务（Monorepo 架构）。提供项目与页面管理、设备与标签管理、数据采集、时序/快照存储、报警、脚本、报表、系统管理、国际化与 WebSocket 实时推送。

## Monorepo 结构

```text
ss-services/ss-node/
├── apps/
│   └── ss-node-server/            # 主应用（NestJS 启动入口）
├── packages/
│   ├── ss-core/                   # 认证、用户、WebSocket、EventBus、缓存、健康检查、AI Agent
│   ├── ss-sdk/                    # 公共类型、DTO 与工具
│   ├── ss-i18n/                   # 国际化支持（15 种语言）
│   ├── ss-system/                 # 系统配置、备份、监控、日志、字典、模板
│   ├── ss-project/                # 项目与页面管理、导入导出
│   ├── ss-device/                 # 设备与设备模板管理
│   ├── ss-datatag/                # 数据标签、变换、死区与限值
│   ├── ss-datasource/             # 外部数据库数据源管理
│   ├── ss-alarm/                  # 报警规则、触发、确认与统计
│   ├── ss-script/                 # 服务端脚本引擎（isolated-vm 沙箱）
│   ├── ss-report/                 # 报表模板、生成与历史
│   ├── ss-cli/                    # 命令行工具
│   ├── ss-storage/                # 存储抽象
│   ├── ss-storage/ss-storage-influx/    # InfluxDB 2 存储适配器
│   ├── ss-storage/ss-storage-influx3/   # InfluxDB 3 Core 存储适配器
│   ├── ss-storage/ss-storage-tdengine/  # TDengine 存储适配器
│   └── ss-collector/
│       ├── ss-collector-sdk/      # 采集插件 SDK
│       ├── ss-collector-modbus/   # Modbus TCP/RTU 采集插件
│       ├── ss-collector-mqtt/     # MQTT 采集插件
│       ├── ss-collector-opcua/    # OPC UA 采集插件
│       ├── ss-collector-s7/       # 西门子 S7 采集插件
│       └── ss-collector-virtual/  # 虚拟数据模拟器
├── __tests__/                     # 跨包集成测试
├── bin/                           # 启动与运维脚本
├── data/                          # 本地数据、日志与初始化脚本
├── scripts/                       # 仓库级辅助脚本
├── .env.example                   # 环境变量模板
├── package.json                   # Monorepo 根配置
├── pnpm-workspace.yaml            # Workspace 与 overrides 配置
└── tsconfig.json                  # TypeScript 根配置
```

## 技术栈

- **框架**：NestJS 10
- **语言**：TypeScript 5（严格模式）
- **ORM**：TypeORM 0.3
- **元数据数据库**：SQLite（默认），可选 MySQL
- **时序存储**：InfluxDB 2、InfluxDB 3 Core、TDengine；也支持 SQLite/MySQL 回退
- **认证**：JWT + Passport，支持 Access/Refresh Token 与可选微信登录
- **实时通信**：Socket.IO 4
- **工业协议**：Modbus TCP/RTU、OPC UA、MQTT、S7、Virtual
- **脚本引擎**：isolated-vm 沙箱
- **日志**：Winston 3
- **API 文档**：Swagger / OpenAPI
- **包管理**：pnpm workspace
- **国际化**：zh-CN、en-US、zh-TW、ja-JP、ko-KR、th-TH、de-DE、fr-FR、ru-RU、pt-BR、id-ID、vi-VN、es-MX、tr-TR、ms-MY

## 核心模块

状态列反映当前仓库中代码已落地并通过 `typecheck`/`build` 的情况；运行时稳定性仍以测试环境和部署环境为准。

| 分类 | 包 | 主要职责 | 状态 |
| ---- | -- | -------- | ---- |
| 基础 | `@ss-node/ss-core` | 认证、用户、WebSocket、EventBus、缓存、健康检查、指标、连接池、设备状态、AI Agent | 已实现 |
| 基础 | `@ss-node/ss-sdk` | 公共类型、DTO、工具函数 | 已实现 |
| 基础 | `@ss-node/ss-i18n` | 后端 i18n 与语言包 | 已实现 |
| 基础 | `@ss-node/ss-system` | 系统配置、健康检查、备份、监控、日志、字典、模板、重启管理 | 已实现 |
| 业务 | `@ss-node/ss-project` | 项目/页面管理、导入导出、画布模板 | 已实现 |
| 业务 | `@ss-node/ss-device` | 设备 CRUD、设备模板、设备授权、连接状态 | 已实现 |
| 业务 | `@ss-node/ss-datatag` | 数据标签 CRUD、变换、死区、限值、模板配置解析 | 已实现 |
| 业务 | `@ss-node/ss-datasource` | 外部数据库数据源管理 | 已实现 |
| 业务 | `@ss-node/ss-alarm` | 报警规则、触发、确认、清除、统计 | 已实现 |
| 业务 | `@ss-node/ss-script` | 服务端脚本编辑与隔离执行 | 已实现 |
| 业务 | `@ss-node/ss-report` | 报表模板、生成、历史记录 | 已实现 |
| 工具 | `@ss-node/ss-cli` | 命令行工具 | 已实现 |
| 存储 | `@ss-node/ss-storage` | 存储抽象与路由 | 已实现 |
| 存储 | `@ss-node/ss-storage-influx` | InfluxDB 2 写入与查询 | 已实现 |
| 存储 | `@ss-node/ss-storage-influx3` | InfluxDB 3 Core SQL/Line Protocol 适配 | 已实现 |
| 存储 | `@ss-node/ss-storage-tdengine` | TDengine taosAdapter 适配 | 已实现 |
| 采集 | `@ss-node/ss-collector-sdk` | 采集插件接口、注册、日志与监控基类 | 已实现 |
| 采集 | `@ss-node/ss-collector-modbus` | Modbus TCP/RTU 采集 | 已实现 |
| 采集 | `@ss-node/ss-collector-mqtt` | MQTT 采集 | 已实现 |
| 采集 | `@ss-node/ss-collector-opcua` | OPC UA 采集 | 已实现 |
| 采集 | `@ss-node/ss-collector-s7` | 西门子 S7 采集 | 已实现 |
| 采集 | `@ss-node/ss-collector-virtual` | 无硬件虚拟数据模拟 | 已实现 |
| 应用 | `ss-node-server` | Controller、Module 组装、Swagger、静态站点托管、启动引导 | 已实现 |

## 功能特性

- **项目管理**：项目/页面 CRUD、导入导出、画布模板
- **设备管理**：设备与模板、数据标签、连接状态、设备级授权
- **数据采集**：Pipeline 责任链、多协议适配器、隔离执行、背压控制、插件监控
- **报警系统**：多级报警、规则配置、确认清除、实时推送与统计
- **数据存储**：SQLite 快照 + 时序库历史，支持 InfluxDB 2/3、TDengine
- **认证权限**：JWT、角色权限、设备级授权、可选微信登录
- **实时通信**：WebSocket 推送、房间隔离、心跳检测、离线消息
- **脚本与报表**：服务端隔离脚本引擎、报表模板与历史
- **系统管理**：配置、备份恢复、运行监控、日志查看、字典与知识库
- **国际化**：15 种语言，前后端共用语言列表

## 界面预览

以下为系统运行界面截图，图片文件位于仓库 `docs/screenshots/` 目录：

![界面截图 1](../../docs/screenshots/screenshot-01.png)
![界面截图 2](../../docs/screenshots/screenshot-02.png)
![界面截图 3](../../docs/screenshots/screenshot-03.png)
![界面截图 4](../../docs/screenshots/screenshot-04.png)
![界面截图 5](../../docs/screenshots/screenshot-05.png)
![界面截图 6](../../docs/screenshots/screenshot-06.png)
![界面截图 7](../../docs/screenshots/screenshot-07.png)
![界面截图 8](../../docs/screenshots/screenshot-08.png)
![界面截图 9](../../docs/screenshots/screenshot-09.png)
![界面截图 10](../../docs/screenshots/screenshot-10.png)
![界面截图 11](../../docs/screenshots/screenshot-11.png)
![界面截图 12](../../docs/screenshots/screenshot-12.png)
![界面截图 13](../../docs/screenshots/screenshot-13.png)
![界面截图 14](../../docs/screenshots/screenshot-14.png)
![界面截图 15](../../docs/screenshots/screenshot-15.png)
![界面截图 16](../../docs/screenshots/screenshot-16.png)
![界面截图 17](../../docs/screenshots/screenshot-17.png)
![界面截图 18](../../docs/screenshots/screenshot-18.png)
![界面截图 19](../../docs/screenshots/screenshot-19.png)
![界面截图 20](../../docs/screenshots/screenshot-20.png)
![界面截图 21](../../docs/screenshots/screenshot-21.png)
![界面截图 22](../../docs/screenshots/screenshot-22.png)
![界面截图 23](../../docs/screenshots/screenshot-23.png)
![界面截图 24](../../docs/screenshots/screenshot-24.png)
![界面截图 25](../../docs/screenshots/screenshot-25.png)
![界面截图 26](../../docs/screenshots/screenshot-26.png)
![界面截图 27](../../docs/screenshots/screenshot-27.png)
![界面截图 28](../../docs/screenshots/screenshot-28.png)
![界面截图 29](../../docs/screenshots/screenshot-29.png)
![界面截图 30](../../docs/screenshots/screenshot-30.png)
![界面截图 31](../../docs/screenshots/screenshot-31.png)
![界面截图 32](../../docs/screenshots/screenshot-32.png)
![界面截图 33](../../docs/screenshots/screenshot-33.png)
![界面截图 34](../../docs/screenshots/screenshot-34.png)
![界面截图 35](../../docs/screenshots/screenshot-35.png)

## 快速开始

### 前置要求

- Node.js 20 LTS 或更高版本
- pnpm（Monorepo workspace）
- SQLite 3.35+（默认元数据数据库，零配置）
- InfluxDB / TDengine / Redis（均可选）

### 安装依赖

```bash
cd ss-services/ss-node
pnpm install
```

### 环境配置

仓库提供多个环境模板，按运行场景选择：

```bash
cp .env.example .env.dev
# 或 .env.data / .env.scada / .env.pro
```

密钥类配置（如 `JWT_SECRET`、InfluxDB Token、微信凭证）建议写入 `.env.local` 或 `.env.*.local`；这些文件已被 `.gitignore` 排除，不得提交。

常用配置项：

```env
APP_ENV=dev
NODE_ENV=development
PORT=4000

DB_TYPE=sqlite
DATABASE_PATH=./data/db/ss-node.db

INFLUXDB_URL=http://localhost:8086
INFLUXDB_TOKEN=
INFLUXDB_ORG=ss-org
INFLUXDB_BUCKET=ss_node_data
STORAGE_DEFAULT_ENGINE=influxdb2

DATA_DIR=./data
PROJECT_DB_MODE=isolated
TEMPLATES_DIR=${DATA_DIR}/templates
PROJECTS_DIR=${DATA_DIR}/projects

JWT_SECRET=replace-this-in-production
JWT_EXPIRES_IN=7d
LOG_LEVEL=debug
```

完整配置说明见 `.env.example`。InfluxDB、TDengine、Redis 未配置时服务会按对应降级路径运行。

### 启动应用

```bash
# 开发模式（先构建依赖包，再启动热重载）
pnpm start:dev

# 生产模式
pnpm build
pnpm start:prod
```

启动后：

- Swagger API 文档：`http://localhost:4000/api/docs`
- 健康检查：`http://localhost:4000/api/v1/system/health`

生产环境若配置了 `SWAGGER_USER` / `SWAGGER_PASSWORD`，API 文档会启用 HTTP Basic Auth。

## API 接口说明

所有业务接口统一前缀 `/api/v1`。

### 认证接口

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| POST | `/api/v1/auth/login` | 用户登录 |
| POST | `/api/v1/auth/register` | 用户注册（按部署策略开放） |

### 项目管理接口

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| GET | `/api/v1/projects` | 获取项目列表 |
| POST | `/api/v1/projects` | 创建项目 |
| GET | `/api/v1/projects/:id` | 获取项目详情 |
| PATCH | `/api/v1/projects/:id` | 更新项目 |
| DELETE | `/api/v1/projects/:id` | 删除项目 |
| POST | `/api/v1/projects/:id/export` | 导出项目 |
| POST | `/api/v1/projects/import` | 导入项目 |

### 设备管理接口

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| GET | `/api/v1/projects/:projectId/devices` | 获取设备列表 |
| POST | `/api/v1/projects/:projectId/devices` | 创建设备 |
| GET | `/api/v1/projects/:projectId/devices/:id` | 获取设备详情 |
| PATCH | `/api/v1/projects/:projectId/devices/:id` | 更新设备 |
| DELETE | `/api/v1/projects/:projectId/devices/:id` | 删除设备 |

### 实时事件

客户端事件：`subscribe:data`、`unsubscribe:data`、`join:project`、`leave:project`。

服务端事件：`data:update`、`alarm:trigger`、`alarm:acknowledged`、`device:status`。

## 开发说明

### 常用命令

```bash
# 安装依赖
pnpm install

# 构建全部包
pnpm build

# 只构建核心依赖链
pnpm build:core

# 构建单个包（注意包名带 ss- 前缀）
pnpm --filter @ss-node/ss-core build

# 启动开发模式
pnpm start:dev

# 静态检查
pnpm lint
pnpm typecheck

# 测试
pnpm test
pnpm --filter @ss-node/ss-core test
```

当前静态检查基线为 `pnpm lint`、`pnpm typecheck` 全部通过；提交前应确保无新增 ESLint 警告或类型错误。

### 添加采集协议

1. 在 `packages/ss-collector/` 下新增协议包，参考 `ss-collector-modbus` / `ss-collector-mqtt`。
2. 实现 `ss-collector-sdk` 定义的适配器接口，并补齐 `build`/`typecheck`/`test` 脚本。
3. 在 `apps/ss-node-server/src/app.module.ts` 中注册对应 Collector Module。
4. 补充单元测试、协议配置说明与 `.env.example` 示例变量。

### 发布

发布包构建由人工执行，AI 不自动发布。后端发布脚本：

```bat
bin\ci_ss_backand.bat
```

前端发布单独执行 `bin\ci_ss_front.bat`。

## 测试

```bash
# 运行所有包测试
pnpm test

# 运行指定包测试
pnpm --filter @ss-node/ss-core test
```

根测试包含跨包集成用例（`__tests__/`）。部分环境相关测试依赖本机 Redis、InfluxDB 或设备模拟器，缺失时以对应包的测试说明为准。

## 常见问题

### 1. SQLite 数据库锁定

- 确保同一数据库文件未被多个进程同时写入。
- 检查 `DATABASE_PATH` 是否指向预期文件。
- 并发较高时可在启动脚本中设置 `UV_THREADPOOL_SIZE=8`（需在 Node 进程启动前设置）。

### 2. 时序库连接失败

- 检查 `INFLUXDB_URL` / `INFLUXDB3_URL` / `TDENGINE_URL` 与 Token/用户名密码。
- 确认 Bucket/Database 已创建且 Token 具备读写权限。
- `STORAGE_DEFAULT_ENGINE` 支持 `influxdb2`、`influxdb3`、`tdengine`、`sqlite`、`mysql`。

### 3. 设备采集失败

- 检查设备网络连通性与协议端口。
- 核对标签 `config` 中的协议参数，例如 MQTT topic、jsonPath、Modbus 寄存器地址。
- 查看 `LOG_DIR` 下的主日志与 `plugins/<protocol>/` 数据日志。

### 4. 进程存活但 HTTP 无响应

- 验证端口是否监听（例如 `Test-NetConnection localhost -Port 4000`）。
- `apps/ss-node-server/src/main.ts` 已对 `bootstrap()` 失败执行 `process.exit(1)`；如仍出现僵尸实例，应检查守护进程/启动脚本并重启。

## 文档

详细文档位于仓库根目录 `docs/`：

- [快速开始](../../docs/zh-CN/01-getting-started.md)
- [后端说明](../../docs/zh-CN/02-backend.md)
- [故障排查](../../docs/zh-CN/04-troubleshooting.md)
- [部署运维](../../docs/zh-CN/06-deployment-ops.md)
- [开发环境](../../docs/zh-CN/07-dev-environment.md)
- [开发规范](./DEVELOPMENT_GUIDELINES.md)

英文文档见 `../../docs/en/`。

## 许可

本项目基于 [Apache License 2.0](../../LICENSE) 开源，详见仓库根目录 `LICENSE` 文件。

## 联系方式

如有问题或建议，欢迎提交 Issue 或 Pull Request。

---

**文档版本**：1.2（Monorepo 现状更新）
**最后更新**：2026-12-01

## 文档更新记录

| 版本 | 日期 | 更新内容 | 模型 |
| ---- | ---- | -------- | ---- |
| v1.0 | — | 初始版本 | — |
| v1.1 | 2026-08-02 | 补充文档更新记录章节（统一规范化） | GLM-5.2 |
| v1.2 | 2026-12-01 | 按当前代码更新结构、核心模块、配置、静态检查与发布说明，修复截断文本 | Hy |
