# 千帆 Token Plan 个人版上游接口说明

本文记录插件依赖的上游事实，便于维护者核对。信息来自百度智能云官方文档与 2026-12-15 的端点探测；实际行为以官方和控制台为准。

## 1. 地址与协议

| 协议 | Base URL | 完整路径 |
| --- | --- | --- |
| OpenAI Chat Completions | `https://qianfan.baidubce.com/v2/tokenplan/personal` | `POST .../chat/completions` |
| OpenAI Responses | `https://qianfan.baidubce.com/v2/tokenplan/personal` | `POST .../responses` |
| Anthropic Messages | `https://qianfan.baidubce.com/anthropic/tokenplan/personal` | `POST .../v1/messages` |

注意：Responses 的上游路径是 `/responses`，不是 `/v1/responses`。`POST /v1/responses` 在探测中返回 404。

## 2. 鉴权

- 使用 `Authorization: Bearer <专属 API Key>`。
- 专属 Key 在千帆控制台「我的订阅」获取，普通千帆 API Key 不可用。
- 普通千帆 Key 调用 Token Plan 地址会返回 401 `token_plan_person_api_key_required`。
- 专属 Key 也不能调用非 Token Plan 接口，否则返回 401 `token_plan_person_api_key_not_allowed`。

## 3. 模型参数

| 显示名 | model 参数 | 备注 |
| --- | --- | --- |
| 控制台选择模型 | `qianfan-code-latest` | 实际模型由 Token Plan 详情页选择；实测解析为 `deepseek-v4-pro` |
| GLM-5.4 | `glm-5.4` | 实测 `/models` 可见 |
| GLM-5.3 | `glm-5.3` | 通用 |
| GLM-5.3-Flash | `glm-5.3-flash` | 通用 |
| GLM-5.2 | `glm-5.2` | 实测 `/models` 可见 |
| GLM-5.1 | `glm-5.1` | 实测 `/models` 可见 |
| DeepSeek-V4-Pro | `deepseek-v4-pro` | 实测 `/models` 可见 |
| DeepSeek-V4-Pro 正式版 | `deepseek-v4-pro-0813` | 官方标注即将下线 |
| DeepSeek-V4.1-Flash | `deepseek-v4.1-flash` | 实测 `/models` 可见 |
| DeepSeek-V4.1-Flash-1017 | `deepseek-v4.1-flash-1017` | 仅积分制 |
| DeepSeek-V4-Flash-0731 | `deepseek-v4-flash-0731` | 实测 `/models` 可见 |
| ERNIE-5.5-Flash-Preview | `ernie-5.5-flash-preview` | 仅积分制 |
| ERNIE-Light-DT-1.0 | `ernie-light-dt-1.0` | 仅积分制 |
| Unlimited-OCR-2 | `unlimited-ocr-2` | 仅积分制；文档解析 |

模型大小写必须与上表一致。

`GET /v2/tokenplan/personal/models` 返回标准 OpenAI 模型列表（`object: "list"`, `data: [{id, object, owned_by}]`）。实测个人套餐返回 13 个模型：`glm-5.1`、`glm-5.2`、`glm-5.3`、`glm-5.3-flash`、`glm-5.4`、`deepseek-v4-pro`、`deepseek-v4-pro-0813`、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`、`deepseek-v4-flash-0731`、`ernie-5.5-flash-preview`、`ernie-light-dt-1.0`、`unlimited-ocr-2`。插件用这条路由实现渠道页的「获取模型」，并在上游未返回时补充 `qianfan-code-latest`。

## 4. 流式与用量

OpenAI Chat 支持 `stream_options.include_usage`：设为 `true` 时，最后一个 chunk 带整个请求的 `usage`。千帆通用 v2 文档也提供 `chunk_include_usage`，表示每个 chunk 都带截至当前的用量。

插件默认注入 `include_usage: true`，保留已有的 `chunk_include_usage`。如果上游拒绝该参数，渠道插件设置里可以关闭。

Responses 和 Anthropic 的用量在各自协议的响应/事件里返回，插件不需要额外注入。

## 5. 错误码

| HTTP | code | 含义 |
| --- | --- | --- |
| 401 | `token_plan_person_api_key_required` | 未使用专属 Key |
| 401 | `token_plan_person_api_key_not_allowed` | 专属 Key 不能调用非 Token Plan 接口 |
| 401 | `invalid_iam_token` | Key 无效（探测中普通错误 Key 返回此码） |
| 401 | `internal_error` | Token Plan 内部错误，可重试 |
| 401 | `subscription_expired` | 订阅过期 |
| 403 | `no_subscription` | 未订阅个人版 |
| 403 | `model_not_supported` | 当前模型不在套餐范围 |
| 429 | `token_quota_exceeded` | 月度额度用尽 |
| 429 | `token_plan_person_rate_limit_exceeded` | 请求频率过高 |

Anthropic 端会把上游错误包成：

```json
{
  "type": "error",
  "error": {
    "type": "api_error",
    "message": "Error code: 401 - {'error': {'code': 'invalid_iam_token', 'message': 'invalid_iam_token'}}"
  }
}
```

真正的 code 嵌在 message 字符串里，插件用正则提取。

## 6. 端点验证记录（2026-12-15）

### 6.1 路由与鉴权探测

使用无效 Key 或无鉴权请求探测路由是否存在。结果只说明路由和鉴权层。

| 请求 | 结果 |
| --- | --- |
| `POST /v2/tokenplan/personal/chat/completions`（无效 Key） | 401，OpenAI 风格 `{"error":{"code":"invalid_iam_token"}}` |
| `POST /v2/tokenplan/personal/chat/completions`（无鉴权） | 401 |
| `POST /v2/tokenplan/personal/responses`（无鉴权） | 401，说明路由存在 |
| `GET /v2/tokenplan/personal/responses` | 404 |
| `POST /v2/tokenplan/personal/v1/responses` | 404，说明应使用 `/responses` |
| `POST /anthropic/tokenplan/personal/v1/messages`（无效 Key） | 401，Anthropic 风格包装错误 |
| `GET /v2/tokenplan/personal/models`（无效 Key） | 401，路由存在 |
| `GET /v2/tokenplan/personal/nope` | 404 |

### 6.2 真实订阅 Key 验证

使用一个真实的 Token Plan 个人版订阅 Key，通过 curl 直接验证（不经过 New API）：

| 请求 | 结果 |
| --- | --- |
| Chat 非流式，`glm-5.3`，`max_tokens: 16` | 200；返回 `choices`、`reasoning_content`、`usage` |
| Chat 流式，`stream_options.include_usage: true` | 200；最后 chunk 带 `usage` |
| Responses 非流式，`glm-5.3` | 200；返回 `response.completed` 结构和 `usage` |
| Responses 流式 | 200；`response.completed` 事件带 `usage` |
| Anthropic Messages 非流式，`glm-5.3` | 200；返回 `message`、thinking 内容块和 `usage` |
| Anthropic Messages 流式 | 200；`message_delta` 带 `usage` |
| `qianfan-code-latest` | 200；实际请求到 `deepseek-v4-pro` |
| `GET /models` | 200；返回 13 个 OpenAI 模型对象 |
| 抽测 `glm-5.4`、`glm-5.1`、`deepseek-v4.1-flash` | 均返回 200 |

这些结果确认了 Chat、Responses、Anthropic 三条协议、流式用量、`qianfan-code-latest`、模型发现路由和新增模型都可用。验证用的 Key 未写入仓库或日志。

## 7. 余额与用量查询

截至 2026-12-15，未在公开文档中找到 Token Plan 个人版剩余额度/用量的 API。控制台「我的订阅」可以查看剩余额度和到期时间，「用量明细」可以查看调用记录。

因此插件不实现 `buildBalanceRequest` / `parseBalance`，渠道余额列保持为空。

## 8. 使用条款

- 仅限兼容的 AI 编程和智能体工具交互式使用。
- 禁止自动化脚本、自定义应用后端、非交互式批量调用。
- 违规可能导致订阅暂停或 API Key 封禁。
- 每个百度智能云账号限购一个个人版套餐。
- 套餐一经购买不支持退款、降配。

原文：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>

## 9. 参考

- Token Plan 个人版：<https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6>
- 快速开始：<https://cloud.baidu.com/doc/qianfan/s/kmracfgi2>
- 文本生成 API：<https://cloud.baidu.com/doc/qianfan-api/s/wmwbl48n4>
- 使用须知：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>
