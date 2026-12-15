# new-api-qianfan-tokenplan-plugin

A [New API](https://github.com/QuantumNous/new-api) provider plugin for the **Baidu Qianfan Token Plan Personal** subscription.

Install the plugin, create a Plugin channel (type 61), paste the plan dedicated API key, and use the plan through New API tokens, groups, model mapping, logs and billing.

## Features

- **Three native protocols**: `/v1/chat/completions`, `/v1/responses` and `/v1/messages` go directly to the Qianfan OpenAI Chat, OpenAI Responses and Anthropic Messages endpoints.
- **Single-file plugin**: one `plugin.js`; no New API fork or rebuild.
- **Stream usage**: adds `stream_options.include_usage` to streaming Chat so New API bills from upstream usage.
- **Actionable errors**: maps plan-specific codes such as `token_plan_person_api_key_required`, `token_quota_exceeded` and `model_not_supported` to Chinese or English messages while keeping useful HTTP semantics.
- **Simple settings**: default base URLs, error language and stream usage are channel plugin settings.
- **Model discovery**: besides the default list, `GET /v1/models` fetches the plan's current models.
- **Verified**: official JSON Schema validation, 29 local tests and mock end-to-end coverage; official `new-api` CLI lint passes and its fixture passes 11/11.

## Quick start

Requires New API **v1.0.0-rc.50** or later; **v1.0.0-rc.52** or later recommended.

1. Subscribe to Token Plan Personal in the Qianfan console and copy the dedicated API key from **My subscriptions**.
2. Upload [`plugin/plugin.js`](plugin/plugin.js) in New API plugin management and enable it.
3. Create a type 61 channel, choose **Qianfan Token Plan Personal**, leave the Base URL empty or use `https://qianfan.baidubce.com/v2/tokenplan/personal`, paste the key, then use **Fetch models** or select models.
4. Save and run the channel test. It sends a real request and consumes a small amount of plan quota.
5. Call it with a New API token over OpenAI, Responses or Anthropic. See the [usage guide](docs/usage.md).

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"hello"}]}'
```

## Publish to the New API community marketplace

| Item | Value |
| --- | --- |
| `meta.key` | `pucong_qianfan-tokenplan` |
| `meta.version` | `1.0.0` |
| Version tag | `plugin/v1.0.0` |
| Repository path | `pucong/new-api-qianfan-tokenplan-plugin/plugin` |

Steps:

1. Create the public GitHub repository `new-api-qianfan-tokenplan-plugin` under `@pucong` and push this repository with the tag `plugin/v1.0.0`.
2. Sign in to <https://www.newapi.ai/en/community> with GitHub; confirm the account is linked and the email is verified.
3. In **Submit plugin**, enter `pucong/new-api-qianfan-tokenplan-plugin/plugin` and submit.
4. The marketplace reads `plugin/plugin.js`, `plugin/README.md` and `plugin/CHANGELOG.md` at the tag and reports checks on the plugin page. See [Marketplace publishing](docs/marketplace.md) for the repository, tag and rejection rules.

Local checks before tagging:

```bash
new-api plugin lint plugin/plugin.js
new-api plugin test plugin/plugin.js --fixture tests/fixture.json
npm test
```

## Documentation

| Document | Content |
| --- | --- |
| [Design](docs/design.md) | Background, architecture, routes, hooks, errors, billing, security, limits |
| [Usage](docs/usage.md) | Install, channel setup, pricing, OpenAI/Codex/Claude Code, troubleshooting, compliance |
| [Development](docs/development.md) | Layout, tests, mock host, release process |
| [Marketplace publishing](docs/marketplace.md) | Repository, tag, submission path and rejection reasons |
| [Upstream API](docs/upstream-api.md) | Qianfan endpoints, models, error codes, probe record |
| [Plugin README](plugin/README.md) | Short guide shown in the install dialog |

## Models

Declared models: `qianfan-code-latest`, `glm-5.4`, `glm-5.3`, `glm-5.3-flash`, `glm-5.2`, `glm-5.1`, `deepseek-v4-pro`, `deepseek-v4-pro-0813`, `deepseek-v4.1-flash`, `deepseek-v4.1-flash-1017`, `deepseek-v4-flash-0731`, `ernie-5.5-flash-preview`, `ernie-light-dt-1.0`, `unlimited-ocr-2`.

This is the union of the official documentation and a live `/models` list, used as the channel default. In the channel, use Fetch models to read the plan's current list through `/v1/models`.

Points-only models are unavailable on token-based plans. `qianfan-code-latest` uses the model selected in the Qianfan console.

## Layout

```text
plugin/
  plugin.js            # implementation
  README.md            # marketplace usage guide
  README.zh-CN.md      # Chinese usage guide
  CHANGELOG.md         # release notes for this version
  CHANGELOG.zh-CN.md   # Chinese release notes
tests/                 # schema, hooks, mock end-to-end tests, fixture
docs/                  # design, usage, development, upstream API
scripts/               # source/release-file checks and optional live smoke
```

## Development and tests

```bash
npm install
npm test
npm run check
```

Tests do not need a real Qianfan key and consume no quota. The optional live smoke is described in the [development guide](docs/development.md).

## Compatibility

| Item | Version |
| --- | --- |
| New API | ≥ v1.0.0-rc.50; ≥ v1.0.0-rc.52 recommended |
| Plugin API | v1 (`meta.relay`, `channelConfig`, provider hooks) |
| Node.js (tests only) | ≥ 20 |

## Compliance

Baidu limits the Token Plan Personal subscription to **interactive** use in supported coding and agent tools. Automation, application backends, batch/non-interactive use, resale or public sharing can violate the upstream terms and may suspend the subscription or ban the key.

This project is not affiliated with Baidu and does not provide, resell or share any key or subscription. Use it only on an account you own and within the upstream terms. See the [compliance section](docs/usage.md#11-合规与免责声明).

## License

[AGPL-3.0](LICENSE)
