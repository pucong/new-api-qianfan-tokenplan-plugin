# new-api-qianfan-tokenplan-plugin

**把百度千帆 Token Plan 个人版接入 [New API](https://github.com/QuantumNous/new-api) 的提供商插件。**

[![License](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Plugin version](https://img.shields.io/badge/plugin-v1.0.0-2ea043.svg)](https://github.com/pucong/new-api-qianfan-tokenplan-plugin/tags)
[![New API](https://img.shields.io/badge/New%20API-%E2%89%A5%20v1.0.0--rc.50-2f6feb.svg)](https://github.com/QuantumNous/new-api)
[![Plugin API](https://img.shields.io/badge/plugin%20API-v1-8a2be2.svg)](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2020-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![GitHub stars](https://img.shields.io/github/stars/pucong/new-api-qianfan-tokenplan-plugin?style=social)](https://github.com/pucong/new-api-qianfan-tokenplan-plugin)

[English](README.en.md) · **简体中文**

## 目录

- [项目简介](#项目简介)
- [特性](#特性)
- [工作原理](#工作原理)
- [环境要求](#环境要求)
- [快速开始](#快速开始)
- [渠道配置](#渠道配置)
- [支持的接口](#支持的接口)
- [模型与计费](#模型与计费)
- [客户端接入](#客户端接入)
- [错误处理](#错误处理)
- [文档](#文档)
- [开发与测试](#开发与测试)
- [目录结构](#目录结构)
- [兼容性](#兼容性)
- [安全与合规](#安全与合规)
- [贡献](#贡献)
- [许可证](#许可证)
- [致谢与参考](#致谢与参考)

## 项目简介

[百度千帆 Token Plan 个人版](https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6) 是面向个人开发者的订阅套餐，按 Token 或积分额度抵扣，覆盖 DeepSeek、GLM、ERNIE 等模型。它使用「我的订阅」中的**专属 API Key** 和独立 Base URL，无法直接套用普通的千帆按量渠道。

本项目通过 New API 的**提供商插件 API v1** 把该套餐接成原生渠道：

- 一个 [`plugin/plugin.js`](plugin/plugin.js)，无需 fork 或重新编译 New API；
- 三条协议原样转发，不在网关侧做有损转换；
- 复用 New API 已有的令牌、分组、模型映射、日志和计费能力。

> 本项目不是百度官方项目，与百度、New API 均无隶属关系。

## 特性

- **三条原生协议**：`/v1/chat/completions`、`/v1/responses`、`/v1/messages` 分别直连千帆 OpenAI Chat、OpenAI Responses、Anthropic Messages 地址，保留思考内容、工具调用、多模态输入和缓存字段。
- **单文件插件**：一个 `plugin.js`，同步 ESM，无 `import`、无文件系统访问、无网络请求，上传即用。
- **流式用量**：自动为流式 Chat 注入 `stream_options.include_usage`，New API 可按上游 `usage` 计费。
- **可操作错误**：把 `token_plan_person_api_key_required`、`token_quota_exceeded`、`model_not_supported` 等套餐专属错误码翻译成中文或英文提示，并保留正确的 HTTP 语义。
- **模型发现**：除默认模型列表外，支持通过 `GET /v1/models` 拉取当前套餐的真实模型列表。
- **配置简单**：默认 Base URL、Anthropic 地址、错误提示语言、流式用量开关都在渠道插件设置里。
- **可验证**：官方 JSON Schema 校验、29 个本地测试、mock 千帆端到端测试；官方 `new-api` CLI 的 lint 通过，fixture 11/11 通过。

## 工作原理

```mermaid
flowchart LR
  A["客户端<br/>OpenAI SDK · Codex · Claude Code"] --> B["New API<br/>鉴权 · 选渠道 · 计费 · 日志"]
  B --> C["插件<br/>pucong_qianfan-tokenplan · 类型 61"]
  C --> D["千帆 Token Plan 个人版<br/>qianfan.baidubce.com"]
```

插件只做四件事：

1. 声明三条原生中继路由（Chat Completions、Responses、Anthropic Messages）。
2. 把请求体原样交给宿主，只给流式 Chat 补充 `stream_options.include_usage`。
3. 为 Anthropic 请求补上缺失的 `anthropic-version`。
4. 把上游错误码翻译成客户端协议可读、可操作的中文或英文错误。

网络请求、重试、渠道禁用、计费和日志都由 New API 宿主完成。插件不保存密钥、不发起 `fetch`、不计算价格。

## 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| New API | ≥ v1.0.0-rc.50；建议 ≥ v1.0.0-rc.52 | 需要支持 provider plugin（`meta.relay`） |
| 百度智能云账号 | 已订阅 Token Plan 个人版 | 专属 Key 从控制台「我的订阅」获取 |
| 网络 | HTTPS 出站访问 `qianfan.baidubce.com` | New API 服务器需能通过 HTTPS 访问该域名 |
| Node.js | ≥ 20 | 仅本地开发和测试需要；运行插件不需要 Node.js |

## 快速开始

1. 在千帆控制台订阅 Token Plan 个人版，到「我的订阅」复制专属 API Key（通常以 `bce-v3/` 开头，不要加 `Bearer` 前缀）。
2. 以 Root 身份进入 New API **插件管理**，上传 [`plugin/plugin.js`](plugin/plugin.js) 并启用。
3. 创建**插件渠道（类型 61）**，选择「千帆 Token Plan 个人版」，按[渠道配置](#渠道配置)填写 Key 和模型。
4. 在 New API **模型价格**中为启用的模型设置价格或倍率，否则请求可能因未定价失败。
5. 保存渠道并点「测试」。测试会发送真实请求，消耗少量套餐额度；成功后即可用 New API 令牌调用。

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"你好"}]}'
```

> 完整安装、升级、排障与客户端配置见[使用说明](docs/usage.md)。

## 渠道配置

| 字段 | 填写 | 说明 |
| --- | --- | --- |
| 渠道类型 | 插件 / 任务插件（类型 61） | 提供商插件只能绑定到类型 61 渠道 |
| 插件 | 千帆 Token Plan 个人版 | 插件 key 为 `pucong_qianfan-tokenplan` |
| API 地址 | 留空，或 `https://qianfan.baidubce.com/v2/tokenplan/personal` | 不要包含 `/v1`、`/chat/completions`、`/responses`；留空时宿主使用插件默认值 |
| 密钥 | 专属 API Key | 多账号可一行一个；不要加 `Bearer`；不要填 New API 令牌 |
| 模型 | 勾选模型，或点「获取模型」 | 「获取模型」通过插件的 `/v1/models` 路由拉取当前套餐列表 |
| 插件设置 → Anthropic 协议地址 | 保持默认 | 默认 `https://qianfan.baidubce.com/anthropic/tokenplan/personal` |
| 插件设置 → 错误提示语言 | 中文或 English | 决定客户端看到的错误文案 |
| 插件设置 → 流式请求返回用量 | 开启 | 使流式 Chat 的最后一个 chunk 携带 `usage`，便于计费 |

New API 会先应用渠道模型映射，再调用插件；插件不改写 `model` 字段。多 Key 渠道按 New API 的轮询与重试规则处理。

## 支持的接口

| New API 路由 | 上游路径 | 说明 |
| --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | OpenAI Chat；流式请求自动补充 `stream_options.include_usage` |
| `POST /v1/responses` | `/responses` | OpenAI Responses；请求体原样转发 |
| `POST /v1/messages` | Anthropic `/v1/messages` | Anthropic Messages；缺失时补 `anthropic-version` |
| `GET /v1/models` | `/models` | 渠道表单「获取模型」使用的模型发现路由，常开 |

New API rc.52 起可在渠道详情里按路由开关，例如只保留 OpenAI Chat，关闭 Responses 和 Messages。

## 模型与计费

插件默认声明以下模型参数，作为渠道默认值：

```text
qianfan-code-latest  glm-5.4  glm-5.3  glm-5.3-flash  glm-5.2  glm-5.1
deepseek-v4-pro  deepseek-v4-pro-0813  deepseek-v4.1-flash  deepseek-v4.1-flash-1017
deepseek-v4-flash-0731  ernie-5.5-flash-preview  ernie-light-dt-1.0  unlimited-ocr-2
```

- 默认列表是官方文档与实测 `/models` 的并集；套餐升级或模型上下线后，建议在渠道里重新「获取模型」。
- 「仅积分制」模型在 Token 制套餐中不可用，调用会返回 `model_not_supported`。
- `qianfan-code-latest` 的实际模型由千帆控制台的模型选择决定（实测可解析到 `deepseek-v4-pro`）。
- 插件不声明 `usageSchema`。New API 按你为模型配置的价格，使用上游返回的 `usage` 计费；流式 Chat 依赖上面的 `include_usage` 注入。
- New API 额度与千帆套餐积分是两套计量，不要用倍率精确复刻积分消耗。

## 客户端接入

以下示例假设 New API 地址为 `http://127.0.0.1:3000`，令牌为 `sk-...`，模型为 `glm-5.3`。

**OpenAI 兼容客户端（Chat Completions）**

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:3000/v1", api_key="sk-...")
resp = client.chat.completions.create(
    model="glm-5.3",
    messages=[{"role": "user", "content": "你好"}],
)
print(resp.choices[0].message.content)
```

**Claude Code（Anthropic Messages）**

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:3000",
    "ANTHROPIC_AUTH_TOKEN": "sk-...",
    "ANTHROPIC_MODEL": "glm-5.3",
    "ANTHROPIC_SMALL_FAST_MODEL": "glm-5.3"
  }
}
```

`ANTHROPIC_BASE_URL` 只填 New API 根地址，不要带 `/v1`；Claude Code 会自行拼接 `/v1/messages`。

**Codex（Responses）**

```toml
model = "glm-5.3"
model_provider = "newapi"

[model_providers.newapi]
name = "New API"
base_url = "http://127.0.0.1:3000/v1"
env_key = "NEWAPI_API_KEY"
wire_api = "responses"
```

客户端写死 `gpt-5-codex`、`claude-sonnet-*` 等模型名时，用 New API 的渠道模型映射转到千帆模型。更多客户端（Cherry Studio、Open WebUI、NextChat）配置见[使用说明](docs/usage.md#7-客户端接入)。

## 错误处理

插件把上游错误统一成带 `code` 的客户端错误，并按语义保留 401、403、429、5xx 状态。常见错误：

| HTTP | `code` | 含义 | 处理 |
| --- | --- | --- | --- |
| 401 | `token_plan_person_api_key_required` | 使用了普通千帆 Key | 到「我的订阅」复制 Token Plan 专属 Key |
| 401 | `invalid_api_key` / `invalid_iam_token` | Key 错误、被删或复制不完整 | 重新复制，确认没有换行截断 |
| 403 | `no_subscription` | 账号未订阅个人版，或 Key 不属于该账号 | 检查订阅与 Key 的归属 |
| 403 / 400 | `model_not_supported` | 模型不在套餐范围，或 Token 制用了仅积分制模型 | 换模型，或升级套餐 |
| 429 | `token_quota_exceeded` | 本周期套餐额度用完 | 等待周期刷新，或升级套餐 |
| 429 | `token_plan_person_rate_limit_exceeded` | 并发或频率过高 | 降低并发，检查是否被自动化高频调用 |
| 404 | — | Base URL 带了多余路径，或 Anthropic 地址被清空 | 只保留 `.../v2/tokenplan/personal` 与默认 Anthropic 地址 |

临时性上游内部错误会映射为可重试的 5xx，不会误报为 Key 失效。完整错误模型与排障表见[使用说明](docs/usage.md#8-排障)和[设计文档](docs/design.md#9-错误模型)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [设计文档](docs/design.md) | 背景、架构、路由、hook、错误映射、计费、安全、限制 |
| [使用说明](docs/usage.md) | 安装、渠道配置、价格、客户端接入、排障、合规 |
| [开发与维护](docs/development.md) | 目录、测试、mock 宿主、发布流程 |
| [社区市场发布](docs/marketplace.md) | 仓库、标签、提交路径、拒绝原因 |
| [上游接口说明](docs/upstream-api.md) | 千帆 Token Plan 地址、模型、错误码、探测记录 |
| [插件市场说明](plugin/README.zh-CN.md) | 插件安装弹窗中的简版指南 |

## 开发与测试

要求 Node.js 20 及以上。测试不会访问真实千帆，也不消耗套餐额度。

```bash
npm install
npm test        # 29 个测试：schema / hook / mock 端到端
npm run check   # 单文件与无 I/O 检查、市场 README/CHANGELOG 格式检查
```

真实冒烟测试会消耗额度，仅在需要时手动运行，不要放进 CI：

```powershell
$env:QIANFAN_TOKENPLAN_KEY = "bce-v3/..."
npm run smoke
```

发布前还需用官方 New API CLI 校验（下载最新版 `new-api` 或使用 `calciumion/new-api` 镜像）：

```bash
new-api plugin lint plugin/plugin.js
new-api plugin test plugin/plugin.js --fixture tests/fixture.json
```

本项目已用 v1.0.0-rc.52 验证：lint 通过，fixture 11/11 通过。发布时打标签 `plugin/v1.0.0`；已发布标签不要移动，修复需发新版本。详细流程见[开发与维护](docs/development.md)与[社区市场发布](docs/marketplace.md)。

## 目录结构

```text
new-api-qianfan-tokenplan-plugin/
├── plugin/                  # 市场发布目录（plugin.js + README + CHANGELOG）
│   ├── plugin.js            # 插件实现，单文件 ESM
│   ├── README.md            # 市场用英文说明
│   ├── README.zh-CN.md      # 市场用中文说明
│   ├── CHANGELOG.md         # 当前版本变更（英文）
│   └── CHANGELOG.zh-CN.md   # 当前版本变更（中文）
├── tests/                   # schema、hook、mock 端到端测试与 fixture
├── scripts/                 # 源码/发布文件检查、真实冒烟
├── docs/                    # 设计、使用、开发、上游接口、市场文档
├── package.json
└── README.md
```

## 兼容性

| 项 | 版本 |
| --- | --- |
| New API | ≥ v1.0.0-rc.50；建议 ≥ v1.0.0-rc.52 |
| 插件 API | v1（`meta.relay`、`channelConfig`、provider hooks） |
| Node.js（仅测试） | ≥ 20 |
| 套餐 | 仅 Token Plan 个人版；企业版、按量后付费千帆、Coding Plan 不支持 |

## 安全与合规

### 保护 API Key

- 专属 Key 只填在 New API 渠道里，不要提交到 Git、粘贴到公开 issue 或截图。
- 怀疑泄露时立即在「我的订阅」重新生成，并更新所有使用该 Key 的渠道。
- 优先上传本地 `plugin.js`；如需从 URL 导入，用 `Get-FileHash plugin.js -Algorithm SHA256`（Linux/macOS 用 `sha256sum`）与仓库文件比对。

### 使用条款

千帆 Token Plan 个人版仅限在兼容的 AI 编程和智能体工具中**交互式**使用，官方明确禁止自动化脚本、应用后端和非交互式批量调用。通过 New API 对外提供 API、多人共享或用于后台服务，可能违反上游条款，导致订阅暂停或 API Key 封禁。

本项目不提供、不转售、不共享任何 Key 或订阅；请只在自己拥有订阅的账号上、按上游允许的方式使用。

### 免责声明

本项目按「现状」提供，不附带任何明示或暗示的担保。上游接口、模型范围和套餐规则可能随时变化，使用风险由使用者自行承担。完整条款见[使用说明的合规章节](docs/usage.md#11-合规与免责声明)。

## 贡献

欢迎提交 Issue 和 Pull Request。请先搜索已有 Issue，并在反馈中附上 New API 版本、插件版本、错误 `code` 和脱敏后的日志；**不要粘贴 API Key**。

提交 PR 前请确认：

- 插件保持单文件、同步 ESM，不引入 `import`、`require`、文件系统访问或直接 `fetch`；
- 错误信息同时提供中文和英文；
- 新增行为补充对应测试，并更新 `plugin/CHANGELOG.md`、`plugin/CHANGELOG.zh-CN.md`；
- 运行 `npm test`、`npm run check`，以及可用的官方 `new-api plugin lint/test`；
- 提交信息使用 `feat:`、`fix:`、`docs:` 等前缀，便于生成变更记录。

涉及发布、标签和市场提交的规则见[社区市场发布](docs/marketplace.md)。

## 许可证

本项目以 [GNU Affero General Public License v3.0](LICENSE)（AGPL-3.0）发布。如果你修改本项目并通过网络向他人提供服务，AGPL-3.0 要求你向这些用户提供对应的源代码。

## 致谢与参考

- [New API](https://github.com/QuantumNous/new-api)：插件宿主与社区市场。
- [New API 插件 API v1](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md) 与 [pluginkit](https://github.com/QuantumNous/new-api/tree/main/pluginkit)：插件规范与 JSON Schema。
- [千帆 Token Plan 个人版文档](https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6)、[快速开始](https://cloud.baidu.com/doc/qianfan/s/kmracfgi2)、[使用须知](https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp)。
- [New API 社区插件市场](https://www.newapi.ai/zh/community)。
