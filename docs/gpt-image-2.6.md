# v0.5.0：GPT-Image-2.6

核对日期：2026-11-05。适配依据为 OpenAI 官方文档：

- [图像生成与编辑指南](https://developers.openai.com/api/docs/guides/image-generation)
- [GPT-Image-2.6 Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst)
- [GPT-Image-2.6 Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare)
- [Images API 参考](https://developers.openai.com/api/reference/resources/images)

## 模型与入口

在「设置 → API 配置」使用 Images API，选择 `gpt-image-2.6-sunburst`（精细视觉创作）或 `gpt-image-2.6-flare`（快速迭代）。新建配置默认使用 Sunburst，已有配置和历史任务的模型不自动替换。调用仍使用项目配置的服务商，模型和功能是否可用取决于该服务商及账号。

新增特性通过 `POST /v1/images/generations`、`POST /v1/images/edits` 接入。2.6 的新参数仅在匹配的 Images API 配置中启用；Responses / Agent 与 Codex CLI 兼容模式继续采用已有能力，不会向这些接口发送未经确认的新参数。切换至旧模型时会清除不支持的新参数。

前端按各项能力分别显示入口，不把所有增强功能都当作 2.6 独有。根据官方指南及 [编辑 API 的 markup 说明](https://developers.openai.com/api/reference/resources/images/methods/edit)，常规 Images API 的显示规则如下：

| 模型 | 复杂度 | SVG / GIF 与动画参数 | 超高 / 极致质量 | 标注引导编辑 |
| --- | --- | --- | --- | --- |
| 2.6 Sunburst / Flare | 显示 | 显示 | 显示 | 图生图时显示 |
| 2.5 Sunburst / Flare 及日期快照 | 隐藏 | 隐藏 | 显示 | 图生图时显示 |
| 2.0、1.5、1 Mini、1、其他未确认模型 | 隐藏 | 隐藏 | 隐藏 | 隐藏 |

2.5 文生图不显示空的增强面板；标注引导需要绘制局部区域后才能操作。切换到 2.5 时保留其支持的质量与标注模式，清除复杂度、SVG / GIF 及帧参数；切换到更早或未确认的模型时，一并清除这些增强参数。API schema 中列出的预览字段不代表所有旧模型或账号都已开通该能力，应用不为未确认的预览能力展示入口。

## 功能

| 功能 | API 参数 | 应用中的行为 |
| --- | --- | --- |
| 规划复杂度 | `complexity: low / medium / high` | 右侧「GPT Image 2.6」中选择；默认省略，模型默认为 high。复杂度独立于渲染质量，高值可能增加延迟或额外改动。 |
| 扩展质量 | `quality: xhigh / max` | 右侧质量中选择「超高 / 极致」，同时保留 auto / low / medium / high。2.5 Sunburst / Flare 也支持这两档。 |
| 标注引导编辑 | multipart `markup` PNG 附件 | 2.5 / 2.6 支持。上传主图，在「局部」画笔中绘制区域或圈线，然后将「局部编辑方式」切换为「标注引导」。应用把涂抹区域转成独立红色透明 PNG，原图排在第一张，其余图片作为参考。提示词应描述改动、保留细节和移除标记。 |
| SVG 矢量输出 | `output_format: svg` | 选择文生图与 SVG；自动限制为 1 张，关闭本次请求的流式与压缩。预览通过图片元素呈现，下载与 ZIP 备份保留 SVG XML 字节。 |
| 动态 GIF | `output_format: gif` | 选择文生图与 GIF，在提示词中描述主体、动作和循环。支持帧数 2–64（默认 9）、每帧 20–2000 毫秒（默认 200，API 按 10 毫秒取整）。自动关闭本次请求的流式与压缩。 |

SVG、GIF 不支持图生图、遮罩或标注编辑；SVG 不能作为编辑输入。JPEG / WebP 继续支持压缩质量；PNG / SVG / GIF 不发送 `output_compression`。选择 SVG / GIF 不会修改配置中保存的流式偏好，回到普通位图后仍按该偏好请求。

标注图层与第一张输入图必须同尺寸、有透明像素，不能整张涂满；主图至多 16,777,216 像素。应用复用已有遮罩草稿保存和任务重试机制，发送时只使用 `markup` 或 `mask` 其中一个，不叠加两者。官方单个标注文件限制为 50 MB；本应用的部署安全策略仍可能采用更低的上传限制。

GIF 尺寸描述每帧，支持自动尺寸或宽高为 16 倍数的自定义尺寸，包括 512×512。帧数、尺寸及数量共同受到上游像素预算限制，应用不假定未公开的总预算；遇到上限时优先使用自动尺寸，或减少帧数和数量。

Docker 任务后端同样透传新参数与标注附件；SVG / GIF 直接保存原始文件，跳过静态位图裁剪和重采样，避免栅格化矢量或丢失动画帧。SVG 下载路径采用受限的内容安全策略。

## 升级与验证

按仓库原有部署方式重新构建前后端。此更新不包含线上发布，也不修改已有任务数据。

```powershell
npm test
npm run lint --prefix backend
npm run test:backend
npm run build
```

后端测试需要项目指定的 Node 24.22.1，以匹配 `better-sqlite3` 原生依赖。测试使用模拟上游，不发送收费的真实图片生成请求；账号权限、实际服务商支持及最终图像效果需用可用的 API Key 验证。

本次验证：Node 24.22.1 下 345 项 Vitest 测试、14 项 Node 后端测试、TypeScript 检查和生产构建均通过。新增界面渲染测试覆盖 2.6、2.5、2.0、1.5、1 Mini、1、Grok、未知模型及不兼容的 API 模式；同时验证切换模型会清理不支持的残留参数。浏览器验证了模型选择、GIF 帧参数保存、SVG 单张限制和旧模型隐藏入口。`git diff --check` 通过。

全后端 lint 已通过：为有意过滤控制字符的正则添加局部规则豁免及原因说明，去除多余转义，并删除确认无调用的 `normalizeCustomImageSize`。错误文本的控制字符过滤、密钥脱敏和异常 JSON 分支检查均通过。
