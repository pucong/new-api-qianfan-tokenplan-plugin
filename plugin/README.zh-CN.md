---
locale: zh-CN
---
# 千帆 Token Plan 个人版

把百度千帆 Token Plan 个人版接入 New API，作为原生提供商插件使用。Chat Completions、Responses 和 Anthropic Messages 会带着套餐专属 API Key 转发到对应上游。

## 渠道设置

需要 New API v1.0.0-rc.50 及以上，建议 v1.0.0-rc.52 及以上。安装插件后创建渠道：

- 渠道类型：**插件** / **任务插件（类型 61）**。
- 插件：**千帆 Token Plan 个人版**。
- API 地址：留空使用 `https://qianfan.baidubce.com/v2/tokenplan/personal`，也可以显式填写。不要追加 `/v1`、`/chat/completions` 或 `/responses`。
- 密钥：千帆控制台「我的订阅」里的专属 API Key（`bce-v3/...`）。一行一个；不要加 `Bearer`；不要填 New API 令牌。
- 模型：勾选套餐支持的模型，或填好 Key 后点「获取模型」。
- 插件设置：除非使用反向代理，否则保留 Anthropic 协议地址默认值 `https://qianfan.baidubce.com/anthropic/tokenplan/personal`；选择错误提示语言；保持「流式请求返回用量」开启，便于 New API 读取流式用量。

New API 会在调用插件前完成渠道模型映射，插件不修改 `model` 字段。

渠道测试会发真实请求，消耗少量套餐额度。

## 模型与接口

| 网关接口 | 上游 | 模型 |
| --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | 所有已声明模型 |
| `POST /v1/responses` | `/responses` | 所有已声明模型 |
| `POST /v1/messages` | Anthropic `/v1/messages` | 所有已声明模型 |
| `GET /v1/models` | `/models` | 渠道页「获取模型」 |

声明的模型参数：`qianfan-code-latest`、`glm-5.4`、`glm-5.3`、`glm-5.3-flash`、`glm-5.2`、`glm-5.1`、`deepseek-v4-pro`、`deepseek-v4-pro-0813`、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`、`deepseek-v4-flash-0731`、`ernie-5.5-flash-preview`、`ernie-light-dt-1.0`、`unlimited-ocr-2`。

默认列表是官方文档与实测 `/models` 的并集。渠道表单里点「获取模型」可通过 `/v1/models` 拉取当前套餐的真实列表；上游未返回时会把 `qianfan-code-latest` 补到最前面。

`qianfan-code-latest` 使用 Token Plan 控制台里选择的模型（实测解析为 `deepseek-v4-pro`）。百度标注「仅积分制」的模型在 Token 制套餐中不可用，会返回 `model_not_supported`。

## 计费

这是提供商插件，不声明任务用量字段（`usageSchema`）。New API 按你为每个模型配置的价格和上游返回的 token 用量扣费：

- 非流式 Chat 和 Responses 在 JSON 响应里带 `usage`。
- 流式 Chat 自动加 `stream_options.include_usage`，最后一个 chunk 带 `usage`。
- Anthropic Messages 和 Responses 流在消息/响应事件里自带用量。

请为启用的每个模型设置价格。Token Plan 订阅和 New API 额度是两套计量，不要把 New API 倍率当作千帆积分的精确映射。

## 示例

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"你好"}]}'
```

## 限制

- 仅支持个人版。企业版的地址和 Key 不同。
- 不支持余额/剩余额度查询：千帆没有公开接口，请到控制台查看。
- 不声明自定义用量字段：网关按你设置的模型价格和上游 token 用量计费。
- 默认模型列表只是兜底；「获取模型」会读取套餐当前列表。上游结构变化时抓取可能失败，需要插件更新。
- 专属 Key 只能用于 Token Plan 地址。
- 百度只允许个人版在交互式编程和智能体工具中使用。不要用于自动化、应用后端、转售或公开共享；违规可能导致订阅暂停或 Key 封禁。
