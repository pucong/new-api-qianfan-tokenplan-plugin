# new-api-qianfan-tokenplan-plugin

把 **百度千帆 Token Plan 个人版** 接入 [New API](https://github.com/QuantumNous/new-api) 的提供商插件。

安装后，在 New API 创建一个「插件」渠道（类型 61），填入 Token Plan 专属 API Key，即可通过 New API 已有的令牌、分组、模型映射、日志和计费能力使用千帆套餐。

## 特性

- **原生三条协议**：`/v1/chat/completions`、`/v1/responses`、`/v1/messages`，分别直连千帆 OpenAI Chat、OpenAI Responses、Anthropic Messages 地址。
- **单文件插件**：一个 `plugin.js`，无需 fork 或重编译 New API。
- **流式用量**：自动为流式 Chat 注入 `stream_options.include_usage`，New API 可按上游 `usage` 计费。
- **可操作错误**：把 `token_plan_person_api_key_required`、`token_quota_exceeded`、`model_not_supported` 等套餐专属错误码翻译成中文/英文提示，并保留正确的 HTTP 语义。
- **配置简单**：默认 Base URL、Anthropic 地址、错误提示语言、流式用量开关都在渠道插件设置里。
- **模型发现**：除默认模型列表外，支持通过 `GET /v1/models` 拉取当前套餐的真实模型列表。
- **可验证**：官方 JSON Schema 校验、29 个本地测试、mock 千帆端到端测试；官方 `new-api` CLI 的 lint 通过，fixture 11/11 通过。

## 快速开始

要求 New API **v1.0.0-rc.50** 及以上，建议 **v1.0.0-rc.52** 及以上。

1. 在千帆控制台订阅 Token Plan 个人版，到「我的订阅」复制专属 API Key。
2. 在 New API 插件管理上传 [`plugin/plugin.js`](plugin/plugin.js)，启用。
3. 创建类型 61 渠道，选择「千帆 Token Plan 个人版」；API 地址留空或填 `https://qianfan.baidubce.com/v2/tokenplan/personal`，填入专属 Key，点「获取模型」或勾选模型。
4. 保存后点渠道「测试」。测试会发真实请求，消耗少量套餐额度。
5. 用 New API 令牌按 OpenAI / Responses / Anthropic 协议调用；详细客户端配置见[使用说明](docs/usage.md)。

一行 curl：

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"你好"}]}'
```

## 发布到 New API 社区插件市场

| 项 | 值 |
| --- | --- |
| `meta.key` | `pucong_qianfan-tokenplan` |
| `meta.version` | `1.0.0` |
| 版本标签 | `plugin/v1.0.0` |
| 提交路径 | `pucong/new-api-qianfan-tokenplan-plugin/plugin` |

发布步骤：

1. 在 GitHub 的 `@pucong` 名下创建公开仓库 `new-api-qianfan-tokenplan-plugin`，推送本仓库代码和标签 `plugin/v1.0.0`。
2. 用 GitHub 登录 <https://www.newapi.ai/zh/community>，确认账号已绑定 GitHub 且邮箱已验证。
3. 在「提交插件」填写 `pucong/new-api-qianfan-tokenplan-plugin/plugin`，提交。
4. 市场按标签读取 `plugin/plugin.js`、`plugin/README.md`、`plugin/CHANGELOG.md`；检查结果会显示在插件页。

发布前本地校验：

```bash
new-api plugin lint plugin/plugin.js
new-api plugin test plugin/plugin.js --fixture tests/fixture.json
npm test
```

市场要求 `plugin.js`、`README.md` 和 `CHANGELOG.md` 位于同一目录（这里是 `plugin/`），版本标签的版本号与 `meta.version` 一致。仓库、标签和拒绝原因的详细说明见[社区市场发布](docs/marketplace.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [设计文档](docs/design.md) | 背景、架构、路由、hook、错误映射、计费、安全、限制 |
| [使用说明](docs/usage.md) | 安装、渠道配置、价格、OpenAI/Codex/Claude Code 接入、排障、合规 |
| [开发与维护](docs/development.md) | 目录、测试、mock 宿主、发布流程 |
| [社区市场发布](docs/marketplace.md) | 仓库、标签、提交路径、拒绝原因 |
| [上游接口说明](docs/upstream-api.md) | 千帆 Token Plan 地址、模型、错误码、探测记录 |
| [插件使用说明（中文）](plugin/README.zh-CN.md) | 插件安装弹窗里的简版指南 |

## 模型

插件默认声明：`qianfan-code-latest`、`glm-5.4`、`glm-5.3`、`glm-5.3-flash`、`glm-5.2`、`glm-5.1`、`deepseek-v4-pro`、`deepseek-v4-pro-0813`、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`、`deepseek-v4-flash-0731`、`ernie-5.5-flash-preview`、`ernie-light-dt-1.0`、`unlimited-ocr-2`。

这是官方文档与实测 `/models` 的并集，作为渠道默认值；管理员可在渠道里点「获取模型」通过 `/v1/models` 路由拉取当前套餐的真实列表。

「仅积分制」模型在 Token 制套餐中不可用；`qianfan-code-latest` 的实际模型由控制台选择。

## 目录结构

```text
plugin/
  plugin.js            # 插件实现
  README.md            # 市场用英文说明
  README.zh-CN.md      # 市场用中文说明
  CHANGELOG.md         # 当前版本变更（英文）
  CHANGELOG.zh-CN.md   # 当前版本变更（中文）
tests/                 # schema、hook、mock 端到端测试、fixture
docs/                  # 设计、使用、开发、上游接口文档
scripts/               # 源码/发布文件检查、真实冒烟
```

## 开发与测试

```bash
npm install
npm test
npm run check
```

测试不需要真实千帆 Key，也不会消耗额度。可选的真实冒烟见[开发说明](docs/development.md#5-真实冒烟可选会消耗额度)。

## 兼容性

| 项 | 版本 |
| --- | --- |
| New API | ≥ v1.0.0-rc.50；建议 ≥ v1.0.0-rc.52 |
| 插件 API | v1（`meta.relay`、`channelConfig`、provider hooks） |
| Node.js（仅测试） | ≥ 20 |

## 合规提示

千帆 Token Plan 个人版仅限在兼容的 AI 编程和智能体工具中**交互式**使用，官方明确禁止自动化脚本、应用后端、非交互式批量调用。通过 New API 对外提供 API、多人共享或用于后台服务，可能违反上游条款，导致订阅暂停或 API Key 封禁。

本项目不是百度官方项目，不提供、不转售、不共享任何 Key 或订阅；请只在自己拥有订阅的账号上、按上游允许的方式使用。详见[使用说明的合规章节](docs/usage.md#11-合规与免责声明)。

## 许可证

[AGPL-3.0](LICENSE)

## 参考

- [New API](https://github.com/QuantumNous/new-api)
- [New API 插件 API v1](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md)
- [千帆 Token Plan 个人版](https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6)
