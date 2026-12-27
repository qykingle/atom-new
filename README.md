# Atoms · AI 建站工作台

Atoms 是一个面向中文用户的 AI 建站工作台：用一句话描述想做的网站，系统生成真实可运行的 React + Vite + Mantine 多文件项目；随后可以继续用中文对话修改、在隔离 iframe 中预览、直接编辑代码与文件、查看静态检查与运行日志、比较并回滚版本，最后把通过检查的版本发布到 Vercel。

实现思路、取舍与后续路线见 [项目说明](docs/implementation-notes.md)。

它不是静态演示页：前端、后端 API、数据持久化、模型适配、版本服务与发布适配器都在同一个可部署的 Next.js 全栈工程内。模型只使用用户自己配置的模型：当前标签页的临时 Key，或服务端环境变量 / 配置文件；不再调用匿名免费模型，也不提供 Mock 兜底。

## 核心功能

- **一句话生成，先分析问题再选实现方式**：生成前先由 AI 分析真实问题，产出问题摘要和 3-4 条核心需求，显示在任务卡片的「问题分析与需求」中；只有明确匹配标准官网 / 活动落地页 / 任务看板模板的需求才使用模板，其余（例如类似百度的搜索首页、门户、自定义互动、网页游戏、网页幻灯片）一律自由生成。模型从最小 React + Vite 脚手架空手设计多文件页面。模板提供 8 套主题配色（含 sunset / violet / ocean）；创建请求立即返回并打开工作台，生成步骤显示在左侧对话上下文，可随时「停止生成」。首页类型下拉除企业官网、活动落地页、工作台应用外，还可直接选择网页幻灯片、网页游戏、互动工具并强制走自由生成。原本可走模板的活动页/官网如果自由生成返回坏 JSON，会自动回退到对应模板保底，避免整次生成失败。未配置模型时明确提示去设置，不再自动降级到 Mock。
- **分阶段生成与续跑**：新建项目的第一次函数调用只做需求分析，结果落库后标记 `awaitingStage`；前端看到标记后会自动发起第二个独立 API 请求继续生成和页面校验，让需求分析和代码/校验各自使用独立的 Vercel 函数时长。失败后点「重新生成」会复用上一次已保存的问题摘要、需求和设计方向，直接进入生成阶段；只有没有旧分析结果时才重新分析。

- **对话修改与自动修复**：任务以「分析需求 → 规划文件变更 → 写入文件 → 检查并验证页面渲染」步骤展示，可轮询进度、停止未完成任务；模型思考、当前写入文件和阶段推进也会实时同步到这段对话里；完成后会展示 3 条结合本次结果的继续修改建议，点击即可填入输入框（不会自动发送）；对话区在用户上滚阅读时会停止自动跟随，右下角提供「回到底部」按钮；模型失败或输出不合法时任务标记失败，旧项目保持不变。每次修改在保存前还会做真实 React 渲染检查；发现缺失导出、render 抛错或渲染为空时，会把具体错误自动发回模型修复（只自动修复 1 次，失败就尽早停止并保留最初校验原因）。仍失败则不保存坏版本，原文件保持不变。
- **自由生成**：模型可以重写 `src/App.tsx`、`src/styles.css`（子组件写在 App 文件内），按需求自由设计网页游戏、网页幻灯片或互动工具；任务卡片会实时显示「自由设计 → 检查渲染 → 自动修复」阶段，并把模型流式返回的 reasoning 思考写入左侧思考区——思考区整体可收起，并且换模型和每次自动修复的思考会拆成多张独立轮次卡片，每条都能单独展开或收起；思考结束后阶段会推进到「编写项目文件」，并显示「正在编写 src/App.tsx（已生成 N 字）…」这样的当前文件进度；提示词要求功能实现优先、控制思考长度和装饰性代码；流式模型请求在 90 秒没有任何新片段时才超时，本地默认 600 秒总预算，Vercel 环境默认 250 秒（可用 `ATOMS_GENERATION_BUDGET_MS` 覆盖）；输出解析失败或空闲超时会先自动重试一次，仍失败才明确报错，不会一直转圈；保存前同样经过静态检查、真实渲染检查，并只自动修复 1 次。
- **生成过程可见**：流式模型通道会在生成过程中实时显示模型的思考文本，以及已整理出的品牌、首屏和模块数量等蓝图细节（「模型正在思考」「正在整理蓝图：…」），不是只在完成后出现；结构化输出第一次校验不通过会自动重试一次，仍失败时才终止生成且不写入文件。
- **隔离预览**：右侧 iframe 真实运行生成页面，支持桌面 / 平板 / 手机尺寸切换、新窗口打开、预览内选中元素并回传选择器，供对话做定向修改。任务进度轮询与步骤更新不会重载 iframe，只有文件版本变化或手动刷新时才更新预览。
- **Code / Files**：CodeMirror 6 语法高亮（含 TSX）代码编辑、按目录层级展开/收起的文件树、新建、重命名、删除、未保存提示、保存后自动生成版本并刷新预览。
- **可调整工作区**：左侧对话与右侧预览的分隔条支持拖拽、方向键微调和双击恢复默认；把聊天区拉宽，预览仍会自动适配。
- **科技感动效**：首页顶部使用纯 CSS 的原子轨道、光晕、网格和扫描线动画，不依赖图片或运行时动画库；下方随机展示 3 条建议，可点「换一批」继续换。
- **模型设置**：不再接入匿名免费模型。平台可以把默认模型保存在 Neon 的 `model_settings` 表，用户进入后可直接生成；仍可在 `/settings` 填写自己的 API Key、模型名称和可选接口地址，只覆盖当前标签页。自己填写的 Key 只放在 `sessionStorage`，关闭页面自动清除；接口不返回 Key 内容。
- **Console**：静态检查、渲染烟雾检查结果、预览页运行时错误与 console.error 回传，并可从错误发起 AI 修复指令。
- **版本**：每次有效 AI 修改或手动保存自动留档，支持查看 Diff、恢复任意可运行版本；回滚前会先备份当前内容。
- **导出**：一键下载项目源码 ZIP，保留 `package.json`、`index.html`、`src/` 等完整源文件并排除 `node_modules`；解压后执行 `npm install` 与 `npm run dev` 即可运行。 还没有任何可预览版本时，刷新预览、导出 ZIP、新窗口和发布入口会自动禁用。
- **Vercel 发布**：顶部状态区展示存储、模型和发布配置；配置服务端 `VERCEL_TOKEN` 后可触发部署并轮询状态，未配置时返回明确的配置错误。
- **最近项目**：首页展示当前浏览器访客的最近项目，支持创建与删除；服务端用 HttpOnly Cookie 做访客级数据隔离。

## 技术选型与理由

| 层 | 选型 | 为什么这样选 |
| --- | --- | --- |
| 前端 | Next.js 16 App Router、React 19、TypeScript、Tailwind CSS 4、CodeMirror 6、Radix UI（Select / Popover / Dialog）、Mantine 9（生成站点的组件库） | 一个工程同时承载页面、API 与 Serverless 函数，直接适配 Vercel；严格 TypeScript 保证前后端共享类型；CodeMirror 提供开源语法高亮编辑；下拉统一使用 MIT 许可的 Radix UI；生成的网站本身是 React 19 + Vite + Mantine 项目 |
| 后端 | Next.js Route Handlers（Node.js runtime） | 无需单独维护服务；API 层按 `src/lib/http/api.ts` 统一错误映射 |
| 数据层 | PostgreSQL + Drizzle ORM，生产推荐 Neon；本地提供 JSON 文件存储 | 项目按聚合文档存取，Drizzle 负责建表与迁移；Neon HTTP 驱动适配 Serverless，普通 PostgreSQL 走 `postgres-js` |
| 模型 | Vercel AI SDK 7（OpenAI 兼容 / Vercel AI Gateway） | 模型只负责结构化规划，文件由确定性模板渲染器落盘并校验；模型失败时任务失败，不回退 Mock |
| 预览 | iframe sandbox + CSP + esbuild 打包 + postMessage 桥接 | React/TSX 在服务端打成单文件 bundle 后放进沙盒 iframe，旧静态项目仍走资源内联；不向预览暴露主站 Cookie 或密钥 |
| 发布 | Vercel Deployments API（`/v13/deployments`） | React 项目使用 `framework: vite`、`npm run build`、输出 `dist`；直接以文件 payload 创建部署，Token 只在服务端读取 |
| 测试 | Vitest + Testing Library + jsdom | 覆盖路径校验、模型设置与请求失败、预览转义、服务流程、版本与发布配置 |

## 架构与目录

```text
浏览器（Next.js 页面 / 工作台组件）
        │  same-origin fetch + HttpOnly owner cookie
        ▼
Next.js Route Handlers（/api/*）
        ├── ProjectService：创建、文件操作、版本、回滚、AI 计划落盘
        ├── ChatService：排队、步骤推进、取消、失败兜底
        ├── PublishService：发布前快照、Vercel 创建与状态刷新
        └── StatusService：存储 / 模型 / 发布配置状态
        ▼
WorkspaceStore 接口
        ├── FileWorkspaceStore（本地 JSON，原子写入 + 串行队列 + 乐观锁）
        └── PostgresWorkspaceStore（Neon HTTP / postgres-js，revision 乐观锁）
        ▼
AI Provider（OpenAI 兼容 / AI Gateway） + Vercel API
```

```text
projects/atoms-new/
├── src/app/                    # 页面与 16 组 API 路由
│   ├── page.tsx                # 首页：创建项目与最近项目
│   ├── settings/page.tsx       # 模型设置
│   ├── projects/[id]/page.tsx  # 项目工作台入口
│   └── api/                    # projects / files / messages / versions / publish / settings / status 等
├── src/components/
│   ├── home/ProjectHome.tsx
│   ├── ui/                     # Radix UI Select 与可输入 Combobox 的封装
│   ├── settings/               # 模型设置表单
│   └── workspace/              # Chat / Preview / Code / Files / Console / Versions / Publish / Header / FileTree
├── src/lib/
│   ├── ai/                     # provider、模型设置、站点蓝图、生成与修改
│   ├── projects/               # React 模板、内容数据、文件树、静态检查、服务层、发布服务
│   ├── db/                     # schema、JSON 存储、Postgres/Neon 存储、owner cookie
│   ├── runtime/                # preview.ts 与 react-bundle.ts（esbuild 打包、CSP、iframe 桥接）
│   ├── publish/vercel.ts       # Vercel 部署 payload 与 API 客户端
│   ├── validation/             # 路径校验与 Zod schema
│   └── types.ts                # 前后端共享类型
├── tests/                      # Vitest 单元与流程测试
├── drizzle/                    # Drizzle 迁移文件
└── .env.example                # 环境变量样例
```

### 数据模型

数据以 `WorkspaceState` 聚合文档保存：`project`、`files`、`messages`、`tasks`、`versions`、`deployments`；`projects` 表同时保存 `owner_id`、`revision` 与时间索引，写入时用 `revision` 做乐观并发控制，冲突返回 409 可重试错误。新建项目产出 `react-vite-mantine`（React 19 + Vite + Mantine，带 `src/` 与 `src/components/` 目录树）；`framework` 仍保留 `static-html` 以兼容已有项目。预览入口会自动区分：有 `src/main.tsx` 的 React 项目用 esbuild 即时打包，其余项目继续内联旧 HTML/CSS/JS 文件。

## 本地启动

要求 Node.js 22+（开发环境使用 Node 22.23、npm 10.9）。

```bash
cp .env.example .env.local   # 可选；启动后也可在 /settings 配置模型
npm install
npm run dev
```

打开 <http://localhost:3000>。如果服务端已经配置默认模型可以直接生成；否则进入「模型设置」（`/settings`）填写自己的 API Key、模型名称和可选的接口地址。自己填写的 Key 只保存在当前标签页的 `sessionStorage`，关闭页面自动清除，不写入服务端。也兼容服务端环境变量 / `ATOMS_MODEL_SETTINGS_FILE` 配置。本地项目数据默认写入 `.data/atoms-workspace.json`，可用 `ATOMS_LOCAL_DATA_FILE` 指定其他位置。需要重置本地项目数据时，停止服务后删除该 JSON 文件即可。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | Vercel 部署必填 | PostgreSQL 连接串；本地不填时使用 JSON 文件存储 |
| `DB_DRIVER` | 否 | 填 `postgres-js` 可强制普通驱动；`neon.tech` / `neon.build` 默认走 Neon HTTP 驱动 |
| `ATOMS_LOCAL_DATA_FILE` | 否 | 仅本地 JSON 模式，自定义持久化文件路径 |
| `ATOMS_MODEL_SETTINGS_FILE` | 否 | 服务端兼容的回退模型配置文件；默认 `.data/atoms-model-settings.json`，页面「保存到当前标签页」不会写入它 |
| `ATOMS_GENERATION_BUDGET_MS` | 否 | 生成任务总预算（毫秒）；本地默认 600000，Vercel 默认 250000，为 Vercel 约 300 秒的函数硬上限留余量 |
| `NEXT_PUBLIC_APP_URL` | 否 | 应用外部访问地址，用于部署元信息 |
| `OPENAI_API_KEY` | 否 | OpenAI 或兼容服务的环境变量密钥；没有标签页临时 Key 时使用 |
| `OPENAI_MODEL` | 否 | 默认 `gpt-4.1-mini` |
| `OPENAI_BASE_URL` | 否 | 兼容 OpenAI 协议的自建服务地址 |
| `AI_GATEWAY_API_KEY` | 否 | Vercel AI Gateway 密钥；也可用平台注入的 `VERCEL_OIDC_TOKEN` |
| `AI_GATEWAY_MODEL` | 否 | 默认 `openai/gpt-4.1-mini` |
| `VERCEL_TOKEN` | 否 | 发布生成站点到 Vercel 的 Access Token，只在服务端读取 |
| `VERCEL_TEAM_ID` | 否 | Vercel 团队 ID |
| `VERCEL_PROJECT_NAME` | 否 | 发布项目名的固定前缀，未填按项目名与项目 ID 哈希生成 |
| `VERCEL_DEPLOY_TARGET` | 否 | `production`（默认）或 `preview` |

模型来源优先级：**当前标签页 `sessionStorage` 中的临时 Key → 服务端保存的页面设置 → Neon `model_settings` 表中的平台默认模型 → 环境变量**，只使用当前生效的一层。没有可用配置时返回 `MODEL_NOT_CONFIGURED` 并引导去设置；模型请求失败或输出不合法时返回错误，不会回退 Mock，也不会污染原项目。匿名免费模型已移除。

## 模型设置

- 页面「模型设置」支持 OpenAI 兼容接口（API Key、模型名称、可选 Base URL）和 Vercel AI Gateway（API Key、模型名称）。
- 填写自定义 Base URL 的 OpenAI 兼容接口（如 DeepSeek）使用 Chat Completions；只有官方 OpenAI 默认地址仍使用 Responses API。模型请求失败时会直接显示当前模型的具体错误原因，便于检查接口地址或模型名。
- 模型名称框带主流模型候选列表（按服务商切换，输入关键字可筛选）；不是只读下拉，未列出的模型名称可以直接输入。候选仅作参考，具体可用模型以你的服务商账号和接口返回为准。
- 自己填写的 API Key 只保存在当前标签页的 `sessionStorage`，通过同源请求头 `x-atoms-model-session` 发给服务端；关闭页面后自动清除，不写入服务端。API 响应只返回 `configured`、provider、model、base URL 等元信息，**不返回 API Key**。
- 模型只负责返回结构化站点蓝图或文件修改操作；文件由确定性模板渲染和服务端校验后写入。

### 平台默认模型（Neon）

- 平台默认模型存放在 `model_settings` 表（`id = 'default'`）。API Key 只在服务端读取，`/api/status` 与 `/api/settings/model` 只返回 `provider`、`model`、`baseUrl`、`apiKeyConfigured` 等元信息，**不会回传 Key**。
- 配置 / 更新默认模型（管理员在本地终端执行，API Key 只通过环境变量传入，不进入代码）：

```bash
DATABASE_URL="postgresql://..." \
ATOMS_DEFAULT_MODEL_PROVIDER=openai \
ATOMS_DEFAULT_MODEL=deepseek-flash \
ATOMS_DEFAULT_MODEL_BASE_URL=https://api.deepseek.com/v1 \
ATOMS_DEFAULT_MODEL_API_KEY="你的 API Key" \
npm run model:set-default
```

- 普通用户仍然可以在 `/settings` 填写自己的 API Key 与模型名，保存到当前标签页覆盖平台默认；清除该标签页的 Key 后会回到平台默认。数据库 Key 为服务端凭据，依赖数据库访问权限保护；如果要支持多管理员或更高安全级别，后续可接入密钥管理服务或加密存储。

## 数据库与迁移

生产环境推荐 Neon（Vercel Marketplace 可直接创建并注入 `DATABASE_URL`）。迁移文件已提交在 `drizzle/`（包括 `projects` 表与 `model_settings` 表）：

```bash
# 对 DATABASE_URL 指向的数据库应用迁移
DATABASE_URL="postgresql://..." npm run db:migrate

# 修改 src/lib/db/schema.ts 后生成新迁移
npm run db:generate
```

未配置 `DATABASE_URL` 且运行在 Vercel（`VERCEL=1`）时，项目列表与所有项目接口会返回 503 和明确的配置提示，不会静默落到不可持久化的本地文件。

## 部署本项目到 Vercel

1. 把本工程作为 Git 仓库推送到 GitHub / GitLab，在 Vercel 中 **Add New → Project** 导入；Root Directory 设为 `projects/atoms-new`（如果以 Atlas 大仓整体导入）。
2. 在 Storage 中创建 Neon 数据库并注入 `DATABASE_URL`；在 Project Settings → Build & Development Settings 中确认 Build Command 使用 `npm run build`（仓库不依赖额外的 `vercel.json`）。
3. 按需配置 `OPENAI_API_KEY` 或 `AI_GATEWAY_API_KEY`，以及发布用 `VERCEL_TOKEN` / `VERCEL_TEAM_ID` / `VERCEL_PROJECT_NAME` 到 Project Environment Variables（只选服务端变量，不要加 `NEXT_PUBLIC_`）。
4. 部署后访问 `/api/status`，确认 `storage.mode = "postgres"`、`storage.configured = true`，模型与发布状态符合预期。
5. 首次使用前执行一次数据库迁移（本地或 CI 中对生产 `DATABASE_URL` 执行 `npm run db:migrate`）。

> 注意：`projects/atoms-new` 是独立 Next.js 工程。若以 Atlas 大仓根目录导入 Vercel，需要在 Vercel 控制台明确设置 Root Directory，或把该工程单独建库；两种方式都需要让构建命令找到 `package.json`。

## 验证

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

最近一次本地基线：TypeScript 无错误；ESLint 0 error / 0 warning；Vitest 11 个文件 106 条测试全部通过；`npm run build` 使用 Next.js 16.5.3 的 **Webpack + `@tailwindcss/postcss`** 生产构建通过（`dev` / `build` 脚本显式使用 `--webpack`）。本项目未把 Turbopack 作为构建前提。`typecheck` 前会由 `pretypecheck` 自动执行 `next typegen`，生成 Next 16 的路由类型。

## 安全边界

- **路径校验**：所有写入路径必须为项目内相对路径，禁止 `..`、绝对路径、`.env*`、`.git`、`node_modules`、`package-lock.json`、中文路径与二进制可执行扩展名；限制单文件 512KB、总大小 2MB、最多 120 个文件，并要求必须存在 `index.html`。
- **AI 输出校验**：模型只返回结构化计划，服务端统一校验路径、内容、文件数量、总大小、静态检查结果和真实 React 渲染结果后才落盘；AI 不能删除 `index.html`，校验失败时原项目与版本保持不变。
- **预览隔离**：iframe 使用 `sandbox="allow-scripts allow-forms allow-popups allow-modals"`，**不包含 `allow-same-origin`**，因此预览页面无法读取主站 Cookie、localStorage 或父页面 DOM；响应带 `Content-Security-Policy`（`default-src 'none'`、`connect-src 'none'`、`frame-ancestors 'self'` 等），并禁用远程脚本、`eval`、`new Function`、`document.write` 和外部 `fetch`。
- **资源内联**：旧静态项目构建预览文档时将 CSS / JS 内联，转义脚本与样式中的关闭标签，防止 `</script>` 等内容逃逸；SVG 图片转 data URL。React 项目由服务端 esbuild 将 `src/main.tsx` 打成 IIFE，只允许导入项目内文件和已安装的 npm 包，再把 bundle 内联到沙盒 iframe。保存前还会把同一套文件编译进独立 Node 子进程做 React 服务端渲染烟雾检查：清空环境变量、8 秒超时、禁止项目代码导入 Node 内置模块或项目目录外文件。
- **发布边界**：`VERCEL_TOKEN` 只在服务端读取，不会出现在前端 bundle、状态接口或错误信息中；Vercel 返回的错误消息会对 `Bearer` Token 脱敏。
- **模型密钥边界**：标签页临时 Key 只放在 `sessionStorage` 并随同源请求头发送，不写入服务端、不出现在页面正文或 API 响应；关闭页面自动清除。模型请求会把提示词发送给你配置的模型服务商，不要提交敏感信息。服务端环境变量配置对所有访客共享，公开多用户部署仍需要访问控制或平台统一 Key。
- **不承诺任意代码执行安全**：当前预览只针对受控模板生成并可在 Code 中编辑的 React/TSX 文件做 esbuild 打包；保存前的渲染烟雾检查跑在带超时和环境隔离的独立 Node 子进程中，但仍不是生产级任意不受信任代码沙箱。如未来需要运行用户自由编写的 Node 工程或任意包，应接入 Vercel Sandbox 等隔离执行服务并单独威胁建模。

## 已知限制

- 新建项目的模型生成和对话修改都使用 Next.js `after()` 异步执行，属于 **best-effort**；项目当前没有 Redis / 持久任务队列，进程中断可能留下未完成任务，刷新后可继续查看但不会自动重试。生产级高可靠任务应改为持久队列。 此外，当前使用的 Vercel Hobby 方案单个 Function 最长约 300 秒；当前通过分阶段请求与 250 秒预算适配，但这只是缓解。后续应把生成 worker 迁出 Serverless，放到常驻容器 / 自建服务器或支持长任务的平台，并接入持久任务队列。当前也只适合单页、前端为主的中小型网页作品，不支持很复杂的应用（后端、数据库、登录、支付、多路由后台等）。
- 导出为源码 ZIP，不包含 `node_modules` 与构建产物；下载后需先执行 `npm install`。
- 新项目目前只生成 React 19 + Vite + Mantine 项目，旧 `static-html` 项目仍可预览；不支持 Vue / Next.js（SSR）项目、自定义域名、GitHub 导出、多 Agent 赛马、账号登录或团队协作。
- PostgreSQL / Neon 存储实现与迁移脚本已提供，但当前开发环境没有真实数据库实例，**尚未做过真实数据库集成验证**；Vercel 发布只用 stub fetch 测试了配置与 payload，**尚未调用真实 Vercel API 验证**。
- `after()` 任务没有自动重试与幂等队列；仅支持一个浏览器访客维度的 Cookie 隔离，不等价于正式账号体系。
- React 预览不安装新依赖、不从外部拉取资源：只能使用已安装的 React、Mantine、lucide-react 等包，项目内相对路径导入会经过目录守卫；远程字体、远程图片、外部脚本和外部接口按 CSP 被禁止。
- 暂不支持生成视频（首页「视频」入口标记为“暂不支持”并给了说明，可先做网页幻灯片、网页游戏或互动工具）。
- 暂不支持定时任务：没有 cron / 调度器，不能定时发布、定期重新生成或周期性刷新内容。
- 暂不支持独立的资源管理：没有图片 / 文件上传、素材库、对象存储、资源引用与清理、配额与访问鉴权。
- 网页幻灯片目前由 React 自由生成实现（整屏翻页、键盘/点击、进度、全屏入口），页数严格按用户明确要求（说 4 页就是 4 页，未指定时才默认 6-8 页），没有直接安装 Slidev 或 Reveal.js。调研结论：Slidev 是 Vue 3 + Vite 的 Markdown-first 幻灯片框架，Reveal.js 是 HTML/JS 演示框架；当前项目预览栈是 React + Vite，后续可以把 Reveal.js 作为模板库接入，但不会直接引入 Vue 技术栈。
- 匿名免费模型已移除，生成前必须配置自己的模型。标签页 Key 关闭页面即失效；需要平台统一稳定模型时请用服务端环境变量。模型偶尔返回不匹配 schema 的结构化结果时会自动重试一次，仍失败时任务标记失败并保留当次思考文本；对话里的「重新生成」可在同一草稿上再试。

## 代码质量与错误处理

- 所有 API 输入通过 Zod 校验，错误统一返回 `{ error, details? }`，路径错误 400、未授权/不存在 404、并发冲突 409、存储未配置 503、发布未配置 503、Vercel 上游错误 502。
- 文件存储采用临时文件 + rename 原子写入，并对同进程写操作串行化；PostgreSQL 使用 `revision` 乐观锁。
- 修改任务在写入文件前重新加载并检查取消状态；任一校验失败会把任务标记 failed 并向对话追加中文说明，不覆盖现有文件。
- 最近项目按 `ownerId` 过滤，跨访客读取返回 404；API 响应中的公开项目对象不包含内部 `ownerId`。

## 许可

内部项目初始版本，未声明对外开源许可。
