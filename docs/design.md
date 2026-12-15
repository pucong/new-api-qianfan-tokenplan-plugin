# 设计文档：New API 千帆 Token Plan 个人版插件

| 项 | 内容 |
| --- | --- |
| 项目 | `new-api-qianfan-tokenplan-plugin` |
| 插件 key | `pucong_qianfan-tokenplan` |
| 插件版本 | 1.0.0 |
| 文档版本 | 1.0 |
| 更新日期 | 2026-12-15 |
| 适用 New API | v1.0.0-rc.50 及以上；建议 v1.0.0-rc.52 及以上 |
| 上游服务 | 百度智能云千帆 Token Plan 个人版 |

## 1. 摘要

本插件把百度千帆 Token Plan 个人版接成 New API 的原生渠道。安装后，管理员可以在 New API 中创建一个「插件」渠道（类型 61），填入 Token Plan 的专属 API Key，然后通过 New API 已有的令牌、分组、渠道选择、日志和计费能力调用千帆套餐。

插件只做四件事：

1. 声明三条原生中继路由：OpenAI Chat Completions、OpenAI Responses、Anthropic Messages。
2. 把客户端的请求体原样交给上游，并在流式 Chat 请求中补充 `stream_options.include_usage`。
3. 为 Anthropic 请求补上缺失的 `anthropic-version`。
4. 把千帆的套餐专属错误码翻译成客户端协议可读、可操作的错误，并保留上游的 HTTP 状态语义。

插件不发起网络请求，不保存密钥，不计算价格。HTTP、重试、渠道禁用、计费和日志都由 New API 宿主完成。

## 2. 背景

千帆 Token Plan 个人版是面向个人开发者的订阅产品，按 Token 或积分额度抵扣，支持 DeepSeek、GLM、ERNIE 等模型。它和普通的按量后付费千帆服务有三个关键差异：

- 使用「我的订阅」里的专属 API Key，普通千帆 API Key 不能调用 Token Plan 接口。
- 使用独立的 Base URL：OpenAI 兼容为 `https://qianfan.baidubce.com/v2/tokenplan/personal`，Anthropic 兼容为 `https://qianfan.baidubce.com/anthropic/tokenplan/personal`。
- 套餐额度、模型可用范围和限流规则由订阅档位决定，报错码也与普通千帆接口不同。

New API 从 v1.0.0-rc.50 起提供「提供商插件」（provider plugin）：插件是单文件 JavaScript 模块，可以通过 `meta.relay` 声明路由，在类型 61 渠道上转发普通 API 请求。这样无需修改 New API 源码，就能把千帆 Token Plan 接进来。

官方说明：

- Token Plan 个人版：<https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6>
- 快速开始：<https://cloud.baidu.com/doc/qianfan/s/kmracfgi2>
- 使用须知：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>
- New API 插件 API v1：<https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md>
- New API v1.0.0-rc.50 发布说明：<https://github.com/QuantumNous/new-api/releases/tag/v1.0.0-rc.50>

## 3. 目标与非目标

### 3.1 目标

- 用单个 `plugin.js` 接入，不要求 fork 或重编译 New API。
- 原生支持三条协议路径，尽量不做协议转换，保留思考内容、工具调用、多模态输入和缓存字段。
- 流式与非流式请求都能让 New API 从上游用量中计费。
- 对 Token Plan 专属错误码给出中文或英文的可操作提示。
- 通过官方 JSON Schema 和本地端到端测试验证。
- 文档覆盖安装、渠道配置、客户端接入、排障和合规边界。

### 3.2 非目标

- 不提供「绕过套餐额度」或「共享订阅」的能力。
- 不实现千帆控制台的登录、下单、续费、升配。
- 不查询套餐剩余额度：截至本文档更新时，没有找到可用的公开余额查询接口。
- 不支持 Token Plan 企业版、按量后付费千帆、Coding Plan 等其他套餐；这些套餐的 Base URL、Key 和模型范围不同。
- 不实现 `/v1/embeddings`、`/v1/images/*`、`/v1/audio/*`、Realtime WebSocket 等 Token Plan 未声明支持的接口。
- 不尝试判断请求是否「交互式」；这属于上游使用条款的合规判断，不能由网关可靠推断。

## 4. 约束与假设

| 约束 | 影响 |
| --- | --- |
| 专属 Key 只能用于 Token Plan 地址 | 渠道 Base URL 必须使用 `/v2/tokenplan/personal`，不能填普通千帆 `/v2` |
| 每个百度智能云账号限购一个个人版套餐 | 需要更多额度时只能升级，不能在同一账号叠加多个个人套餐 |
| 上游可能按套餐限制模型 | 模型列表包含「仅积分制」模型；Token 制套餐调用它们会得到 403 `model_not_supported` |
| 上游可能进行流量调度和限流 | 插件把限流映射为 429，交由 New API 的重试策略处理 |
| 没有公开的余额查询接口 | 渠道余额列显示为空；请到千帆控制台「我的订阅」查看 |
| 个人版仅限交互式编程/智能体工具使用 | 通过 New API 对外提供 API 可能违反上游条款，见第 11 节 |

## 5. 总体架构

```mermaid
flowchart LR
  A[客户端<br/>OpenAI SDK / Codex / Claude Code] --> B[New API<br/>令牌鉴权、选渠道、计费、日志]
  B --> C[插件渠道 pucong_qianfan-tokenplan<br/>类型 61 + meta.relay]
  C -->|POST /chat/completions| D[千帆 Token Plan 个人版<br/>OpenAI Chat]
  C -->|POST /responses| E[千帆 Token Plan 个人版<br/>OpenAI Responses]
  C -->|POST /v1/messages| F[千帆 Token Plan 个人版<br/>Anthropic Messages]
```

组件职责：

| 组件 | 职责 |
| --- | --- |
| 客户端 | 使用 New API 令牌，按 OpenAI、Responses 或 Anthropic 协议发请求 |
| New API | 鉴权、选渠道、模型映射、重试、自动禁用、计费、日志、流式转发 |
| `plugin.js` | 声明路由、透传请求、补参数、映射错误；不执行 I/O |
| 千帆 Token Plan | 校验专属 Key、扣减套餐额度、返回模型结果和用量 |

## 6. 路由与协议映射

插件声明四条路由：三条对话路由，一条模型发现管理路由。对话路由使用 `converter: "plugin"` 和 `nativeResponse: true`。

| 客户端路径 | 上游路径 | 客户端协议 | 上游协议 | 转换方式 |
| --- | --- | --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | OpenAI Chat | OpenAI Chat | 原生透传 |
| `POST /v1/responses` | `/responses` | OpenAI Responses | OpenAI Responses | 原生透传 |
| `POST /v1/messages` | `{config.anthropicBaseUrl}/v1/messages` | Anthropic Messages | Anthropic Messages | 原生透传 |
| `GET /v1/models` | `/models` | 管理请求 | OpenAI 模型列表 | 2xx 原样返回 |

为什么原生透传：

- 千帆 Token Plan 的 OpenAI 兼容地址同时提供 Chat Completions 和 Responses；Anthropic 地址提供 Messages。三条路径的上游协议和客户端协议一致。
- 用 `nativeResponse: true` 让 New API 把 2xx 响应原样交给对应协议处理器，避免逐事件反序列化和重新序列化，保留思考、工具调用、缓存用量等字段。
- 只有在非 2xx 时才进入 `convertResponse` 做错误映射，所以正常请求没有额外的协议转换成本。
- 不用 `openai_responses_to_openai_chat_completions` 之类的转换器，避免 Responses 的 `input`、`reasoning`、`tools` 在 Chat 往返中丢失语义。
- `/v1/models` 是 New API 的管理路由，用于渠道页「获取模型」；它读取上游 `/models` 的 OpenAI 模型列表，不产生对话计费。

关于模型：

- `meta.models` 声明 14 个默认模型参数，是官方文档与实测 `/models` 的并集；管理员在渠道里勾选实际需要的模型。
- `GET /v1/models` 让渠道页「获取模型」拉取当前套餐的真实列表，避免把默认列表当成套餐承诺；如果上游列表没有 `qianfan-code-latest`，插件会把它补到最前面。
- `qianfan-code-latest` 是「控制台选择模型」模式：实际模型由 Token Plan 详情页的模型选择列表决定；实测可解析到 `deepseek-v4-pro`。
- 如果要精确计价或日志可读，建议使用显式模型名，例如 `glm-5.3`。

## 7. 请求处理流程

### 7.1 非流式 Chat

1. 客户端向 New API 发送 `POST /v1/chat/completions`。
2. New API 完成令牌鉴权、模型映射、渠道选择。
3. 插件 `convertRequest` 收到已解析的 JSON，返回 `{body, nativeResponse: true, stream}`。
4. 宿主把 `body` 序列化后发到 `渠道 Base URL + /chat/completions`，并附带 `Authorization: Bearer <专属 Key>`。
5. 上游 2xx 响应原样交给 New API 的 OpenAI Chat 处理器；处理器读取 `usage` 计费。

### 7.2 流式 Chat

1. 请求体包含 `"stream": true`。
2. 插件在 `stream_options` 中补充 `include_usage: true`，保留已有的 `chunk_include_usage` 等字段。
3. 上游返回 SSE；最终 chunk 带 `usage`，New API 据此扣费。
4. 如果上游拒绝 `stream_options`，管理员可在渠道插件设置中关闭「流式请求返回用量」，插件就不再注入该字段，由 New API 的估算逻辑兜底。

### 7.3 Responses

1. 客户端向 New API 发送 `POST /v1/responses`。
2. 插件原样透传到 `渠道 Base URL + /responses`。
3. 上游的 `response.completed` 事件带 `usage`；New API 的 Responses 处理器计费。

### 7.4 Anthropic Messages

1. 客户端向 New API 发送 `POST /v1/messages`。
2. 插件 `convertRequest` 原样透传请求体。
3. 如果客户端没有带 `anthropic-version`，`prepareRequest` 通过 `header.patch` 补 `2023-06-01`。
4. 请求发到插件设置里的「Anthropic 协议地址」+ `/v1/messages`。
5. 上游的 `message_start`、`message_delta` 等事件原样返回；New API 从 `usage` 计费。

### 7.5 模型映射

New API 在调用插件前完成渠道模型映射，并把映射后的模型写进请求体。插件不修改 `model` 字段，避免覆盖宿主的映射结果。管理员可以用 New API 的模型映射把 `gpt-5-codex`、`claude-sonnet-4-5` 等客户端写死的模型名转到 `glm-5.3`。

## 8. Hook 设计

### 8.1 `checkKey(ctx, key)`

在管理员保存渠道时校验新的静态 Key：

- 拒绝空值、首尾空白、内部空白、`Bearer ` 前缀、`sk-` 前缀、URL、过短或过长的值。
- 错误信息同时提供 `zh` 和 `en`，由宿主按管理员语言展示。
- 不做网络校验，因为宿主不向 `checkKey` 提供 `utils.fetch`，而且保存时发测试请求会消耗额度。

### 8.2 `convertRequest(ctx, request)`

返回 `{body, nativeResponse: true, stream}`：

- 对 Chat 流式请求补充 `stream_options.include_usage`；不修改原对象，返回浅拷贝。
- 对 Responses 和 Anthropic 请求完全不改 body。
- 不修改 `model`、`messages`、`tools` 等字段。
- `nativeResponse` 告诉宿主：2xx 响应是客户端协议的合法响应，直接交给处理器。

### 8.3 `prepareRequest(ctx, request)`

只处理 `/v1/messages`：如果上游请求头里没有非空的 `anthropic-version`，返回一个 `header.patch` 补默认值。客户端已经带了版本时保持原值。

### 8.4 `convertResponse(ctx, response)`

分两种情况：

- 2xx：作为兜底，把上游 body 和 `content-type` 原样返回（正常情况下 `nativeResponse` 会跳过这里）。
- 非 2xx：解析 OpenAI 风格、Anthropic 风格、FastAPI 422 风格和纯文本错误，按第 9 节映射为 `{error}`。

### 8.5 `convertStreamEvent(ctx, input)`

作为兜底，原样转发 SSE 事件、二进制 chunk 和 `[DONE]`。正常情况下 `nativeResponse` 不会调用它。

### 8.6 状态与并发

插件不在模块作用域保存任何请求数据。模块级只有不可变常量；所有 hook 都是纯函数式的输入输出。这样在宿主共享插件实例、并发处理多请求时不会串数据。

## 9. 错误模型

上游错误分两类：HTTP 状态 + JSON `error.code`，以及 Anthropic 包装的 `api_error`（真正的 code 嵌在 message 字符串里）。插件先提取 code，再映射。

| 上游状态 | 上游 code | 插件返回状态 | 插件 `type` | 处理 |
| --- | --- | --- | --- | --- |
| 401 | `token_plan_person_api_key_required` | 401 | `authentication_error` | 提示使用专属 Key |
| 401 | `token_plan_person_api_key_not_allowed` | 401 | `authentication_error` | 提示 Key 只能用于 Token Plan |
| 401 | `invalid_iam_token`、`invalid_api_key`、`invalid_token` | 401 | `authentication_error` | 提示 Key 无效或去「我的订阅」复制 |
| 401 | `subscription_expired` | 403 | `permission_error` | 提示续费；不改 401，避免误触发渠道自动禁用 |
| 403 | `no_subscription` | 403 | `permission_error` | 提示先订阅 |
| 403 | `model_not_supported` | 400 | `invalid_request_error` | 提示切换模型，说明积分制限制 |
| 429 | `token_quota_exceeded` | 429 | OpenAI 用 `insufficient_quota`；Anthropic 用 `rate_limit_error` | 提示等额度刷新或升级 |
| 429 | `token_plan_person_rate_limit_exceeded` | 429 | `rate_limit_error` | 提示降低并发 |
| 401 | `internal_error` | 502 | `server_error` | 临时错误，映射成可重试状态，避免误禁用渠道 |
| 422 | `json_invalid` 等 FastAPI 校验 | 400 | `invalid_request_error` | 提示请求体无法解析 |
| 404 | 任意 | 404 | `not_found_error` | 提示检查 Base URL 是否多写了 `/v1` 或完整路径 |
| 5xx | 任意 | 原状态 | `server_error` | 提示服务暂不可用 |
| 其他 4xx | 任意 | 原状态 | `invalid_request_error` | 尽量附上上游 message |

状态码语义：New API 默认只对 401 自动禁用渠道。插件把「订阅过期」映射为 403、把「内部错误」映射为 502，是为了避免把可恢复状态误判为 Key 失效。无效 Key 仍然是 401，便于宿主按既有策略禁用。

提示语言由渠道插件设置里的「错误提示语言」决定，默认中文。上游的原始 message 只作为补充，最多截断到 300 个字符。

## 10. 配置项

| 名称 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `anthropicBaseUrl` | URL | `https://qianfan.baidubce.com/anthropic/tokenplan/personal` | `/v1/messages` 的上游地址；使用反向代理时改这里 |
| `messageLocale` | `zh` / `en` | `zh` | 运行时错误提示语言 |
| `injectStreamUsage` | 布尔 | `true` | 是否为流式 Chat 注入 `stream_options.include_usage` |

渠道的 Base URL 默认从 `meta.baseUrl` 带入 `https://qianfan.baidubce.com/v2/tokenplan/personal`。管理员可以留空让宿主自动填入，也可以显式填写。

## 11. 计费与用量

New API 负责对最终用户扣费，千帆负责对套餐额度扣减，两者是两套计量：

- 非流式 Chat / Responses / Anthropic：上游响应自带 `usage`，New API 按其模型倍率计费。
- 流式 Chat：插件请求上游在最后一个 chunk 返回 `usage`；New API 从 SSE 中解析。
- 流式 Responses / Anthropic：上游事件本身带 `usage`，无需插件干预。
- Token 制套餐按 Token 数抵扣；积分制套餐按输入、输出、缓存等系数折算积分。New API 的额度不是千帆积分，不能用 New API 倍率精确复刻积分。

建议：

- 个人自用：把相关模型价格设为 0 或一个名义倍率，仅用 New API 做协议转换和路由。
- 多人共用：先确认上游条款允许，再设置内部倍率用于分摊；不要把 New API 的扣费当作千帆积分的精确映射。

## 12. 安全与合规

### 12.1 密钥处理

- 插件不读取、不记录、不返回 API Key；Key 由宿主存在渠道配置中。
- 插件不调用 `utils.fetch`，所有请求由宿主发出。
- `checkKey` 只做格式检查，不做网络探测，避免保存时消耗额度。
- 多 Key 渠道按行保存；插件对每一行独立工作。

### 12.2 上游条款

千帆《使用须知》明确：Token Plan 个人版仅限在兼容的 AI 编程和智能体工具中交互式使用，不可用于自动化脚本、自定义应用程序后端或任何非交互式批量调用场景；违规可能导致订阅暂停或 API Key 封禁。

本插件是技术接入工具，不改变上游的额度、鉴权和使用范围。请只在自己拥有订阅的账号上、按上游允许的方式使用。不要用本项目做：

- 对外转售或公开共享订阅；
- 批量自动化、爬取、后台任务；
- 规避限流、额度或风控；
- 把个人版 Key 放进面向公众的生产服务。

## 13. 兼容性

| 项 | 要求 |
| --- | --- |
| New API | v1.0.0-rc.50 及以上支持提供商插件；建议 rc.52+（支持按渠道开关插件路由） |
| 插件 API | `apiVersion: 1`，使用 `meta.relay`、`channelConfig`、`keyHint`、provider hooks |
| 渠道类型 | 类型 61（界面显示为「插件」或「任务插件」） |
| Node.js（仅测试） | 20 及以上 |

更老的 New API 会拒绝未知的 `meta.relay` 字段，表现为插件编译失败。此时升级 New API，而不是删除路由。

## 14. 测试与验证

仓库内测试：

- `tests/plugin.test.mjs`：官方 JSON Schema 校验、清单字段、模型列表、源码单文件/无 I/O 约束、`checkKey`。
- `tests/hooks.test.mjs`：`convertRequest`、`prepareRequest`、错误映射、`convertResponse`、`convertStreamEvent`。
- `tests/e2e.test.mjs`：本地 mock 千帆上游，验证 Chat、流式 Chat、Responses、Anthropic、模型发现、错误路径和配置开关。
- `tests/fixture.json`：供官方 `new-api plugin test` 重放 provider hooks。

当前共有 29 个本地测试，全部通过。官方 New API v1.0.0-rc.52 CLI 验证：`plugin lint` 输出 `plugin pucong_qianfan-tokenplan@1.0.0 is valid`，`plugin test` 的 11 个 fixture 用例全部通过。

真实上游验证（2026-12-15）：用真实 Token Plan 个人版订阅 Key 直接调用 Chat（流式/非流式）、Responses、Anthropic Messages 和 `/models`，均返回 200；流式 Chat 在注入 `stream_options.include_usage` 后返回带 `usage` 的最后一个 chunk；Anthropic 流式事件带 `usage`；上游 `/models` 返回 13 个模型，插件的 `/v1/models` 渠道视图补充 `qianfan-code-latest` 后为 14 个；`qianfan-code-latest` 解析为 `deepseek-v4-pro`。验证用的 Key 未写入仓库或日志。

手工验证（宿主内）：

1. 在 New API 插件管理上传 `plugin/plugin.js`，确认显示「已注册」。
2. 创建类型 61 渠道，选择本插件，填入真实专属 Key，勾选模型。
3. 点击渠道测试；测试会真实消耗少量套餐额度。
4. 分别用 OpenAI SDK、Codex/Responses、Claude Code 各发一条小请求。
5. 在 New API 日志中确认 prompt/completion tokens 与上游 `usage` 一致。

可选真实冒烟：设置环境变量 `QIANFAN_TOKENPLAN_KEY` 后运行 `npm run smoke`。该脚本会向真实千帆发一条极短请求，会产生少量套餐消耗。

本开发环境没有运行中的 New API 实例，因此没有在宿主内创建渠道并跑端到端；已用官方 New API v1.0.0-rc.52 CLI 完成插件编译/lint/fixture，协议与 hook 也用真实上游验证过。正式部署前请按上面的手工验证清单在目标实例上跑一遍。

## 15. 已知限制与后续

| 限制 | 说明 | 后续可能 |
| --- | --- | --- |
| 无余额查询 | 没有公开的套餐剩余额度接口 | 若官方开放接口，可加 `buildBalanceRequest`/`parseBalance` |
| 模型发现依赖上游 `/models` | 默认列表是并集；若 `/models` 结构变化，渠道页抓取会失败，但静态默认列表仍可用。宿主可能仍按 `meta.models` 过滤，新增模型需更新插件或手动添加 | 持续跟随上游结构与模型上下线 |
| 仅个人版 | 企业版地址和 Key 不同 | 可做独立插件或增加套餐选择配置 |
| 不做交互式判断 | 无法可靠区分交互式与自动化 | 保持文档警示，必要时加请求频率软限制 |
| 错误映射是尽力而为 | 上游可能新增未列出的 code | 未识别 code 保留上游状态和 message |
| 不支持 Realtime / Embeddings / 图片 / 音频 | Token Plan 文档未声明这些能力 | 官方支持后再加路由 |

## 16. 版本与发布

- 插件遵循语义化版本；当前 `1.0.0`。
- 社区市场读取 `plugin/` 目录：`plugin.js`、`README.md`、`README.zh-CN.md`、`CHANGELOG.md`、`CHANGELOG.zh-CN.md`。
- 版本标签为 `plugin/v<version>`；当前标签 `plugin/v1.0.0`。提交路径为 `pucong/new-api-qianfan-tokenplan-plugin/plugin`。
- 发布前运行 `npm test`、`new-api plugin lint plugin/plugin.js` 和 `new-api plugin test plugin/plugin.js --fixture tests/fixture.json`，并用官方 JSON Schema 校验。
- 已发布的 `key + version` 不可修改；修复要发新版本并打新标签。详细提交步骤见[社区市场发布](marketplace.md)。
- 插件源码超过 1 MiB 时 New API 会拒绝上传；本插件不到 20 KiB。

## 17. 参考资料

- Token Plan 个人版：<https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6>
- 快速开始：<https://cloud.baidu.com/doc/qianfan/s/kmracfgi2>
- 使用须知：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>
- 千帆文本生成 API（含 `stream_options`）：<https://cloud.baidu.com/doc/qianfan-api/s/wmwbl48n4>
- New API 插件 API v1：<https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md>
- New API 插件管理：<https://docs.newapi.pro/zh/docs/guide/feature-guide/admin/task-plugins>
- New API 发布 v1.0.0-rc.50：<https://github.com/QuantumNous/new-api/releases/tag/v1.0.0-rc.50>
