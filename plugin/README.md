---
translations:
  zh-CN: README.zh-CN.md
---
# Qianfan Token Plan Personal

Connects a Baidu Qianfan Token Plan Personal subscription to New API as a native provider plugin. Chat Completions, Responses and Anthropic Messages are forwarded to the plan endpoints with the plan dedicated API key.

## Channel setup

Requires New API v1.0.0-rc.50 or later (v1.0.0-rc.52 or later recommended). Install the plugin, then create a channel:

- Channel type: **Plugin** / **Task Plugin (Type 61)**.
- Plugin: **Qianfan Token Plan Personal**.
- Base URL: leave empty to use `https://qianfan.baidubce.com/v2/tokenplan/personal`, or fill that address explicitly. Do not append `/v1`, `/chat/completions` or `/responses`.
- Key: the dedicated API key from Qianfan console > **My subscriptions** (`bce-v3/...`). One key per line; no `Bearer` prefix; do not paste a New API token.
- Models: select the models your plan supports, or use **Fetch models** after saving the key.
- Plugin settings: keep the Anthropic base URL `https://qianfan.baidubce.com/anthropic/tokenplan/personal` unless you use a reverse proxy; choose the error message language; keep **Request token usage in streams** on so New API can read streaming usage.

New API applies channel model mapping before calling the plugin. The plugin leaves the `model` field as sent.

The channel test sends a real request and consumes a small amount of plan quota.

## Models and endpoints

| Gateway endpoint | Upstream | Models |
| --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | all declared models |
| `POST /v1/responses` | `/responses` | all declared models |
| `POST /v1/messages` | Anthropic `/v1/messages` | all declared models |
| `GET /v1/models` | `/models` | model discovery for the channel form |

Declared model parameters: `qianfan-code-latest`, `glm-5.4`, `glm-5.3`, `glm-5.3-flash`, `glm-5.2`, `glm-5.1`, `deepseek-v4-pro`, `deepseek-v4-pro-0813`, `deepseek-v4.1-flash`, `deepseek-v4.1-flash-1017`, `deepseek-v4-flash-0731`, `ernie-5.5-flash-preview`, `ernie-light-dt-1.0`, `unlimited-ocr-2`.

This default list is the union of the official documentation and a live `/models` list. Use **Fetch models** in the channel form to read the current plan list through `/v1/models`; the plugin prepends `qianfan-code-latest` when the upstream list omits it.

`qianfan-code-latest` uses the model selected in the Token Plan console (a live test resolved to `deepseek-v4-pro`). Models marked points-only by Baidu are unavailable on token-based plans and return `model_not_supported`.

## Billing

This provider plugin declares no task usage fields (`usageSchema`). New API charges the model price you configure for each model from the token usage in the upstream reply:

- Non-streaming Chat and Responses carry `usage` in the JSON reply.
- Streaming Chat adds `stream_options.include_usage`, so the final chunk carries `usage`.
- Anthropic Messages and Responses streams carry their own usage in the message/response events.

Set a price for every model you enable. A Token Plan subscription and a New API quota are different meters; do not treat New API ratios as an exact copy of Qianfan points.

## Example

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"hello"}]}'
```

## Limits

- Personal plan only. Enterprise plan endpoints and keys are different.
- No balance or remaining-quota query: Qianfan has no public API for it; check the console.
- No custom usage fields: the gateway bills the model prices you set from upstream token usage.
- The default model list is a fallback. Fetch models reads the plan's current list; a changed upstream structure may make that fetch fail until a plugin update.
- The dedicated key only works on Token Plan endpoints.
- Baidu allows the personal plan only for interactive coding and agent tools. Do not use it for automation, application backends, resale or public sharing; a violation can suspend the subscription or ban the key.
