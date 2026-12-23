# AIPic · AI 视觉创作工作室

AIPic 是一款可自行部署的中文图像工作台。选择模板或直接描述画面，上传参考图、绘制局部编辑区域，再对比和下载结果。常用提示词和生成参数可以保存为个人模板。

**当前维护仓库** [DreamEnding/AIPic](https://github.com/DreamEnding/AIPic) · [v0.8.0 更新说明](docs/releases/v0.8.0.md) · [快速开始](#快速开始) · [安全部署](docs/security.md) · [来源与许可证](#来源与许可证)

应用不提供 API Key。新建的图片请求由浏览器直连所选服务，模型权限、额度和计费由服务商决定。请在可信设备和站点使用自己的密钥。

## AIPic 的开发贡献

本版本整合了 [simplaj/AIPic](https://github.com/simplaj/AIPic) v0.7.1 的创作工作室、商业模板、个人模板库与版本检测，并保留本仓库的模块化任务执行、历史管理和服务端访问控制。v0.8.0 加入 Google Gemini 原生接口，扩展 GPT Image 2.6 参数和发布验证。

| 功能 | 实现与说明 |
| --- | --- |
| 创作工作室 | [工作区](src/components/RetouchWorkspace.tsx)、[Kumo 组件与模板编辑器](src/components/studio/)、[界面素材](docs/studio-assets.md) |
| 个人与商业模板 | [个人模板存储](src/lib/userTemplates.ts)、[电商和小红书预设](src/lib/commercePresets.ts)、[模板来源](docs/skills-sources.md) |
| 图像接口 | [请求分发](src/lib/api.ts)、[Gemini](src/lib/geminiImageApi.ts)、[OpenAI 兼容接口](src/lib/openaiCompatibleImageApi.ts) |
| 任务与历史 | [任务执行](src/services/task-execution.ts)、[状态管理](src/store.ts)、[IndexedDB](src/lib/db.ts) |
| 后端与发布 | [后端说明](backend/README.md)、[安全策略](docs/security.md)、[发布工作流](.github/workflows/docker.yml) |

## 主要能力

- **文生图与图生图**。文生图只提交文字。图生图可上传多张参考图，使用遮罩指定编辑范围，生成后可放大、对比原图和下载。
- **商业创作与照片精修**。从电商商品图、小红书封面和信息海报示例开始，也可以选择人像、背景、服装、调色或裁剪预设。
- **个人模板**。在「我的模板」中保存、编辑和复用提示词、创作模式及可选的输出参数。桌面和移动端均支持模板浏览、深色模式和历史筛选。
- **多配置与 AI 助手**。可在多个配置间切换。助手需要 OpenAI 兼容的 Responses API 配置，Gemini 当前用于图像生成与编辑。

## 快速开始

建议使用 [.nvmrc](.nvmrc) 指定的 Node.js 24.22.1 和 npm。在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开终端显示的地址，通常为 `http://127.0.0.1:5173/`。浏览器直连生图无需启动 Node 后端。

1. 打开右上角「API 设置」，选择服务商，填写对应的 API Key 并确认模型。
2. 选择「文生图」输入描述，或选择「图生图」上传参考图。也可在模板库点击「填入示例」。
3. 打开「输出设置」，选择数量、画幅和格式。确认参数后生成，在「历史」中查看结果。

如需本地预览生产构建，执行 `npm run build`，然后执行 `npm run preview`。Vite 预览仅用于本地检查。

## 图像生成参数

| 模型或模式 | 可用功能与限制 |
| --- | --- |
| Gemini Nano Banana 3 | 1K、2K、4K、8K，自动或指定画幅，思考级别，PNG/JPEG，透明或不透明背景，局部遮罩 |
| 其他 Gemini 图像模型 | 按模型显示可选参数。更换模型后会调整不支持的分辨率、画幅和背景设置 |
| GPT Image 2.6 Images API | 扩展画质、复杂度、标注引导、SVG、GIF。使用这些专属选项时关闭 Codex 兼容模式 |
| 支持标注的 GPT Image 2.5 / 2.6 | 绘制局部区域后可选择遮罩编辑或标注引导。标注引导将区域转成独立红色标注层，请在提示词中说明修改要求 |
| Responses API | 文本模型、图像工具模型和推理强度分别配置。图像模型留空时由接口决定 |

**SVG 和 GIF** 仅用于文生图，自动关闭流式预览和有损压缩。SVG 每次生成 1 张，可在高级参数中指定 SVG 编写模型。GIF 支持 2–64 帧、每帧 20–2000 毫秒，手动填写的宽高须为 16 的倍数。模型或网关仍可能限制总像素和帧数。

## API 配置

### Google Gemini 与 Nano Banana

选择「Google Gemini · Nano Banana」并填写 [Google AI Studio API Key](https://aistudio.google.com/apikey)。应用通过 [Models API](https://aistudio.google.com/api-reference/models/list-models) 分页获取并筛选图像模型，优先选择 `gemini-nano-banana-3`。可手动刷新列表或切换模型。模型出现在目录中不代表当前账号有可用额度。

- 请求直连 `https://www.chream.me/v1beta`（与 OpenAI 兼容接口统一使用 `https://www.chream.me` 上游，不再直连 Google），密钥与 OpenAI 兼容配置分开保存。
- 选择透明背景时使用 PNG。局部编辑会将涂抹区域转换成白色可编辑、黑色保留的二值 PNG 遮罩。主图与遮罩须符合[官方遮罩要求](https://ai.google.dev/gemini-api/docs/image-generation#hard-mask-editing)。
- 每个版本单独发起一次 [Interactions API](https://ai.google.dev/gemini-api/docs/image-generation) 请求。例如选择 4 张会发起 4 次请求，分别计费。部分请求失败时会保留成功结果。

### OpenAI 兼容接口

浏览器固定直连 `https://www.chream.me`，请使用该服务接受的密钥。设置页中的地址只读，导入配置和部署变量不能更改实际请求目标。Images API 默认模型为 `gpt-image-2.6-sunburst`。新建 OpenAI 配置默认开启流式预览，已有配置保留明确保存的开关值。

在「高级参数」中可调整流式传输、中间预览图数量、超时和 Codex 兼容模式等。Grok Imagine 预设默认关闭流式传输。选择 Responses 模式后可设置图像模型和推理强度。

### 浏览器直连与后台任务

当前工作室不会把新的生图请求自动提交到 `/api/flyreq/` 或 `/api-proxy/`。服务器提供的队列、图片、WebSocket 及代理接口供兼容客户端使用。即使设置 `VITE_TASK_BACKEND=flyreq`，也不会让工作室改走后台队列。发出直连请求后请保持页面打开。

## Docker 部署

### 从源码启动

在仓库根目录的本地 `.env` 文件中设置 `AIPIC_ACCESS_TOKEN`，使用独立的随机密钥并避免提交该文件。此令牌用于应用后端鉴权，与模型 API Key 分开管理。

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

默认访问地址为 `http://localhost:8080/`，容器内端口为 `8788`。可通过 `/health` 检查进程，通过 `/ready` 检查存储就绪状态。Compose 默认映射宿主机端口，对外提供服务前请限制端口访问，避免绕过网关。

使用受保护的服务端接口时，由已认证的反向代理覆盖并注入 `X-Aipic-Access-Token`，包括图片请求和 WebSocket 升级请求。不要将应用令牌写进前端、URL 或 `VITE_*`。这是一套共享任务空间的单租户部署。详细要求见[安全部署与兼容边界](docs/security.md)。

### 使用已发布的镜像

先在[当前仓库的 Releases](https://github.com/DreamEnding/AIPic/releases) 确认目标版本已有附件。若未发布，请使用上面的源码构建方式。不要混用不同版本的 Compose 文件、镜像或校验清单。

1. 下载对应版本的 `docker-compose.yml`、`SHA256SUMS` 和系统架构对应的镜像包。Intel/AMD 通常使用 `amd64`，Apple Silicon 使用 `arm64`。
2. 核对下载文件的 SHA-256。下载了全部附件时，可在支持该命令的环境执行 `sha256sum -c SHA256SUMS`。
3. 使用 `docker load -i <镜像包文件名>` 加载，配置应用令牌后执行 `docker compose up -d`。使用 GHCR 时，可将 `AIPIC_IMAGE` 设为同一发布版本的 `release.json` 中的 `registryImage`，或使用其中的摘要固定镜像。

### 运行时配置

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `AIPIC_IMAGE` | `aipic:0.8.0` | 本地镜像名及版本 |
| `AIPIC_PORT` | `8080` | 宿主机端口 |
| `AIPIC_ACCESS_TOKEN` | 必填 | 服务端应用访问令牌 |
| `AIPIC_PROVIDERS` | `{}` | 服务端允许的附加提供商，值为 HTTPS 地址 |
| `DEFAULT_API_URL`、`API_PROXY_URL` | `https://www.chream.me` | 旧客户端及服务端代理的默认上游 |
| `ENABLE_API_PROXY`、`LOCK_API_PROXY` | `true` | 保留的服务端兼容配置，不开启工作室转发 |
| `FLYREQ_TASK_CONCURRENCY` | `4` | 后台队列并发数 |

### 升级和数据保留

浏览器通过 localStorage 保存配置和个人模板，通过 IndexedDB 保存本地任务、图片和助手对话。更换域名、协议、端口或浏览器配置文件会切换到另一套站点存储。升级前请导出重要任务，另行保留个人模板和密钥。浏览器无法写入 localStorage 时，工作区设置会暂存于当前页面内存，刷新可能丢失未保存的变更。

Docker 的 `aipic-data` 卷保存服务端任务、图片和日志。升级前独立备份该卷。避免执行会删除卷的 `docker compose down -v`。旧历史记录和 ZIP 备份会在读取时补全缺失参数。

## Cloudflare Pages 部署

静态前端使用 `npm run build`，输出目录为 `dist`。Pages 不提供 Node 后台队列和 SQLite 存储。只需要浏览器直连时，可以直接托管构建产物。

若同时部署仓库中的 [Pages 代理](functions/api-proxy/)，先按[安全部署说明](docs/security.md)配置 `AIPIC_ACCESS_TOKEN`、认证网关和全局限流 Worker。根目录 [wrangler.jsonc](wrangler.jsonc) 引用 [aipic-security Worker](deploy/cloudflare/wrangler.jsonc) 提供的 `AIPIC_LIMITER`。自定义出站域名还需要受控的 `AIPIC_EGRESS` 绑定。

## 本地后端与代理开发

需要调试兼容客户端时，执行 `npm ci --prefix backend`，再执行 `npm run build`。设置服务端令牌后执行 `npm start`，默认监听 `127.0.0.1:8788`。Vite 开发服务器可将 `/api/flyreq/` 转给本地后端。服务端会检查上游白名单、限流和请求体大小，详见[安全策略](docs/security.md)。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm test` | 运行 Vitest 前端和代理测试 |
| `npm run test:backend` | 运行 Node 后端测试，需先安装后端依赖 |
| `npm run build` | TypeScript 检查及生产构建 |
| `npm run preview` | 在本地预览生产构建 |
| `npm run test:ui` | 使用 Playwright 检查桌面与移动端，拦截模型请求 |

首次运行 UI 测试前执行 `npx playwright install chromium`，或将 `AIPIC_CHROMIUM_PATH` 指向已安装的浏览器。设置 `AIPIC_UI_URL` 可指定本地生产预览地址。默认报告路径为 `node_modules/.tmp/studio-ui-qa/smoke-report.json`。

发布工作流会检查版本标签、锁文件和对应的发布说明，然后运行后端测试、Vitest、生产构建及浏览器回归。验证通过后才构建 Linux amd64 和 arm64 镜像。发布附件包含源码、部署文件、两份许可证、`validation.json`、`release.json` 和 `SHA256SUMS`。详见[发布脚本](scripts/package-release.mjs)。

## 目录结构

| 路径 | 内容 |
| --- | --- |
| [src/components](src/components/) | 工作室、模板、设置与助手界面 |
| [src/lib](src/lib/) | 服务商配置、模型接口、参数兼容及浏览器存储 |
| [src/services](src/services/) 和 [src/stores](src/stores/) | 任务执行、助手对话和状态管理 |
| [backend](backend/) | Node 服务、队列、提供商适配和安全策略 |
| [deploy](deploy/) 和 [functions](functions/) | Docker 与 Cloudflare 部署配置 |
| [docs](docs/) 和 [tests](tests/) | 使用说明、来源记录和集成测试 |

## 来源与许可证

- [DreamEnding/AIPic](https://github.com/DreamEnding/AIPic) 维护本分支。前端及适用的项目代码使用根目录 [MIT 许可证](LICENSE)，保留 CookSleep 与 AIPic 贡献者署名。
- [simplaj/AIPic](https://github.com/simplaj/AIPic) 提供新版工作室、模板和发布验证等上游改进。本次合入的上游提交为 [9501598](https://github.com/simplaj/AIPic/commit/9501598bdcf58f59ee4b8748ec857e203b725eb1)。
- [CookSleep/gpt_image_playground](https://github.com/CookSleep/gpt_image_playground) 提供原始前端、图像调用、多 API 配置和历史管理基础。
- [doudou770/flyreq-image-studio](https://github.com/doudou770/flyreq-image-studio) 提供后台任务队列基础。后端及相关服务端代理模块的许可见 [AGPL-3.0](backend/LICENSE)，来源版本与适配说明见 [backend/README.md](backend/README.md)。
- 界面使用 [Cloudflare Kumo](https://github.com/cloudflare/kumo)、React、Lucide 等开源组件，依赖保留各自许可证。
- 商业模板参考 [xianyu110/ecommerce-image-skills](https://github.com/xianyu110/ecommerce-image-skills) 与 [JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills)。固定提交、原文和授权见 [模板来源](docs/skills-sources.md) 与 [模板清单](templates/skills/manifest.json)。摄影素材来源与授权见 [素材记录](docs/studio-assets.md)。
