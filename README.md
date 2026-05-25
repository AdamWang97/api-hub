# API Hub

统一管理所有项目中的第三方 API 调用：自动扫描发现、余额查询、用量追踪。

## 功能

- **项目扫描** — 一键扫描项目文件夹，自动发现所有第三方 API 调用（平台、凭证、接口端点），写入本地数据库
- **余额查询** — 支持 DeepSeek、MiniMax 等平台的余额实时查询，CLI 或前端一键触发
- **管理界面** — Web UI 按项目分组展示 API 卡片，详情页包含基本信息、凭证、接口、用量趋势
- **本地优先** — SQLite 本地存储（sql.js WASM），数据不离开本机

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

打开 http://localhost:3001 查看 Web 界面。

## 使用

### 扫描项目

扫描指定项目文件夹，自动发现 API 调用并写入数据库：

```bash
npx tsx src/cli/scan-project.ts /path/to/your/project
```

扫描父目录下所有项目：

```bash
for dir in /Users/adamwang/Project/*/; do
  npx tsx src/cli/scan-project.ts "$dir"
done
```

清理已删除的项目：

```bash
npx tsx src/cli/scan-project.ts --prune
```

### 查询余额

查询所有支持平台的余额：

```bash
npx tsx src/cli/fetch-usage.ts
```

查询指定平台：

```bash
npx tsx src/cli/fetch-usage.ts deepseek
```

也可以在 Web 界面 → API 详情页 → "用量 & 计费" Tab 中点击 **刷新余额** 按钮。

## 技术栈

- **前端**: Next.js (App Router) + Tailwind CSS
- **数据库**: sql.js (SQLite WASM)，文件存储在 `data/api-hub.db`
- **语言**: TypeScript
- **扫描**: 静态分析项目 `.env`、源码中的 API 调用模式

## 项目结构

```
src/
├── app/                    # Next.js 页面和 API Routes
│   ├── page.tsx            # 总览页
│   ├── api-detail/         # API 详情页
│   └── api/                # 后端 API Routes
├── cli/                    # CLI 工具
│   ├── scan-project.ts     # 项目扫描
│   └── fetch-usage.ts      # 余额查询
├── core/                   # 核心逻辑
│   ├── api-manager.ts      # 数据库 CRUD
│   ├── billing/            # 平台余额查询
│   │   ├── index.ts        # 分发器
│   │   ├── deepseek.ts     # DeepSeek
│   │   └── minimax.ts      # MiniMax
│   ├── db/                 # SQLite 初始化
│   ├── scanner.ts          # 项目扫描引擎
│   └── types.ts            # 类型定义
└── components/             # UI 组件
```

## 支持的余额查询平台

| 平台 | 接口 |
|------|------|
| DeepSeek | `GET /user/balance` |
| MiniMax | `GET /v1/balance` |

添加新的平台只需在 `src/core/billing/` 下新建文件并注册到分发器。

## License

MIT
