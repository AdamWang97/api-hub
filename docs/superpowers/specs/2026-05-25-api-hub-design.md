# API Hub — 本地 API 管理平台设计文档

> 日期：2026-05-25
> 状态：设计中

## 概述

API Hub 是一个本地运行的工具，统一管理所有项目中调用的第三方 API。提供 Web 界面浏览和 CLI 命令行操作，支持动态页面组件、用量自动拉取、项目扫描发现。设计之初即考虑 LLM 可通过 CLI 或未来 MCP Server 调用。

## 核心需求

1. **总览视角**：一目了然看到电脑里所有项目用到了哪些 API
2. **项目视角**：按项目查看其调用的 API 列表
3. **API 详情页**：每个平台一个专属页面，展示凭证、接口、用量等
4. **动态页面**：不同 API 的展示布局不同，新增 API 时可生成专属组件
5. **用量自动拉取**：付费 API 自动查询余额和用量
6. **数据录入**：扫描项目自动发现 + 手动编辑补充
7. **CLI 优先**：所有操作可通过命令行完成，支持 `--json` 结构化输出

## 架构：三层分离

```
┌─────────────┐  ┌─────────────┐
│   Web UI    │  │    CLI      │
│  (Next.js)  │  │ (commander) │
└──────┬──────┘  └──────┬──────┘
       │                │
       ▼                ▼
┌──────────────────────────────┐
│       Core Library           │
│  (TypeScript, 独立模块)      │
│  • api-manager (CRUD)       │
│  • scanner (项目扫描)        │
│  • billing (用量拉取)        │
│  • db (数据库)               │
└──────────────┬───────────────┘
               ▼
        SQLite + Files
```

Core 层不依赖任何 UI 框架，CLI 和 Web 共享同一套业务逻辑。

## 数据模型

### projects

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| name | TEXT | 项目名 |
| path | TEXT | 项目路径 |
| created_at | TEXT | ISO 时间 |

### apis

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| project_id | TEXT FK → projects | 所属项目 |
| platform | TEXT | 平台名 |
| slug | TEXT UNIQUE | URL 标识（deepseek、minimax） |
| status | TEXT | 使用中 / 已停用 |
| base_url | TEXT | API Base URL |
| auth_type | TEXT | 认证方式 |
| doc_url | TEXT | 文档地址 |
| notes | TEXT | 备注 |
| component | TEXT | 专属组件名（null 则用 DefaultPage） |
| created_at | TEXT | |

### credentials

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| api_id | TEXT FK → apis | |
| key | TEXT | 变量名（DEEPSEEK_API_KEY） |
| value | TEXT | 实际值 |
| label | TEXT | 显示名（API Key） |

### endpoints

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| api_id | TEXT FK → apis | |
| method | TEXT | GET / POST / PUT / DELETE |
| path | TEXT | 接口路径 |
| purpose | TEXT | 用途 |
| params_json | TEXT | 参数列表 JSON |
| response_example | TEXT | 返回示例 |

### usage

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| api_id | TEXT FK → apis | |
| date | TEXT | YYYY-MM-DD |
| tokens_in | INTEGER | 输入 token 数 |
| tokens_out | INTEGER | 输出 token 数 |
| cost | REAL | 花费（USD） |
| requests | INTEGER | 请求次数 |
| raw_data | TEXT | 平台原始返回 JSON |

## 页面结构

### 路由

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | 总览 | 所有 API 平台卡片，按项目分组 |
| `/project/[id]` | 项目详情 | 该项目下的 API 列表 |
| `/api/[slug]` | API 详情 | 动态组件渲染，每个平台可不同 |
| `/settings` | 设置 | 添加项目、管理凭证 |

### 总览页 `/`

- 顶部统计栏：API 总数、付费数、本月花费
- 主体：按项目分组的卡片
- 每张卡片：平台名、状态、一句话用途、付费的显示余额/花费
- 操作：「扫描项目」、「手动添加 API」

### 项目页 `/project/[id]`

- 项目信息（名称、路径）
- 该项目下的 API 列表

### API 详情页 `/api/[slug]`

通用部分（所有 API 共享）：
- 基本信息表格
- 凭证与配置（值可一键复制）
- 调用的接口列表

差异部分（由专属组件渲染）：
- DeepSeek：对话测试面板、模型选择
- MiniMax：TTS 试听播放器、音色选择
- 网易云音乐：歌曲搜索、播放链接测试
- 有 usage 数据时：用量趋势图、余额显示
- 无专属组件时：DefaultPage 兜底展示

### 设置页 `/settings`

- 添加/删除项目
- 刷新用量
- 数据库管理

## 动态组件系统

```
app/api/[slug]/page.tsx          ← 路由入口
  ↓ 查询 DB 获取 component 名
components/api-pages/
  ├── DefaultPage.tsx            ← 兜底通用页面
  ├── DeepSeekPage.tsx           ← 专属页面
  └── MiniMaxPage.tsx
  ↓ 动态 import
```

组件 props 接口：

```typescript
interface APIPageProps {
  api: ApiRecord
  credentials: Credential[]
  endpoints: Endpoint[]
  usage: UsageRecord[]
}
```

新增 API 页面流程：
1. 添加 API 时 `component = null`，使用 DefaultPage
2. 需要专属页面时，生成 React 组件文件到 `components/api-pages/`
3. 更新 DB 中 `component` 字段
4. `npm run build` 即可生效

## 用量自动拉取

### 每平台独立 fetcher

```
server/billing/
  ├── index.ts          ← 分发器，根据 platform 找 fetcher
  ├── openai.ts
  ├── deepseek.ts
  ├── anthropic.ts
  ├── stripe.ts
  └── minimax.ts
```

统一接口：

```typescript
interface BillingFetcher {
  platform: string
  fetchUsage(credentials: Credential[]): Promise<UsageRecord[]>
}
```

### 支持的平台与接口

| 平台 | 接口 | 返回 |
|------|------|------|
| OpenAI | GET /organization/costs | 每日花费 |
| DeepSeek | GET /user/balance | 余额 |
| Anthropic | Admin API usage | Token 用量 |
| Stripe | Balance API | 余额、交易 |
| MiniMax | GET /v1/balance | 余额 |

### 触发方式

- Web 界面「刷新用量」按钮
- CLI：`api-hub usage --refresh`
- 可选：启动时自动拉取或 node-cron 定时

## CLI 命令

```bash
# 列出
api-hub list                              # 所有 API
api-hub list --project "Radio station"    # 按项目
api-hub list --json                       # JSON 输出

# 添加/删除
api-hub add <platform>                    # 交互式添加
api-hub remove <slug>                     # 删除

# 扫描
api-hub scan /path/to/project             # 扫描项目
api-hub scan /path/to/project --json      # 扫描结果 JSON

# 用量
api-hub usage                             # 摘要
api-hub usage deepseek                    # 某平台详细
api-hub usage --refresh                   # 重新拉取
api-hub usage --json                      # JSON 输出

# 凭证
api-hub creds <slug>                      # 查看
api-hub creds <slug> --set KEY=VALUE      # 设置

# Web
api-hub web                               # 启动 Web 界面
```

所有命令支持 `--json`，输出结构化数据供 LLM 解析。

## 技术栈

| 层 | 选择 | 理由 |
|---|------|------|
| 框架 | Next.js 15 (App Router) | 动态路由 + API Route |
| 数据库 | better-sqlite3 + drizzle-orm | 零配置，类型安全 |
| UI | shadcn/ui + Tailwind CSS | 美观，组件丰富 |
| 图表 | recharts | 用量趋势 |
| CLI | commander | 命令行解析 |
| 项目根 | `/Users/adamwang/Project/api-hub` | |

## 项目结构

```
api-hub/
├── src/
│   ├── core/                        ← 核心逻辑（CLI 和 Web 共享）
│   │   ├── db/
│   │   │   ├── index.ts
│   │   │   └── schema.ts
│   │   ├── api-manager.ts           ← CRUD 操作
│   │   ├── scanner.ts               ← 项目扫描
│   │   ├── billing/
│   │   │   ├── index.ts
│   │   │   ├── openai.ts
│   │   │   └── deepseek.ts
│   │   └── types.ts
│   ├── cli/
│   │   └── index.ts                 ← commander 命令注册
│   └── web/                         ← Next.js 应用
│       ├── app/
│       │   ├── layout.tsx
│       │   ├── page.tsx             ← 总览
│       │   ├── project/[id]/page.tsx
│       │   ├── api/[slug]/page.tsx  ← 动态组件
│       │   ├── settings/page.tsx
│       │   └── api/                 ← Next.js API Routes
│       │       ├── apis/route.ts
│       │       ├── projects/route.ts
│       │       ├── credentials/route.ts
│       │       ├── usage/refresh/route.ts
│       │       └── scan/route.ts
│       ├── components/
│       │   ├── ui/                  ← shadcn 组件
│       │   └── api-pages/           ← 动态页面组件
│       │       ├── DefaultPage.tsx
│       │       ├── DeepSeekPage.tsx
│       │       └── MiniMaxPage.tsx
│       └── lib/
│           └── core.ts              ← 重新导出 src/core
├── bin/
│   └── api-hub.ts                   ← CLI 入口
├── data/
│   └── api-hub.db                   ← SQLite 数据文件
├── package.json
├── tsconfig.json
├── drizzle.config.ts
└── next.config.ts
```

## 与现有工具的关系

- **api-vault-sync skill**：扫描项目后数据写入同一个 SQLite，Web 界面可编辑
- **Obsidian vault**：数据独立，vault 中的 Markdown 笔记和 SQLite 数据可共存
- **CC Switch**：参考其本地工具 + SQLite 的模式
