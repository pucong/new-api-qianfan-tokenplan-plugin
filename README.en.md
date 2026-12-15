# new-api-qianfan-tokenplan-plugin

**A [New API](https://github.com/QuantumNous/new-api) provider plugin for the Baidu Qianfan Token Plan Personal subscription.**

[![License](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Plugin version](https://img.shields.io/badge/plugin-v1.0.0-2ea043.svg)](https://github.com/pucong/new-api-qianfan-tokenplan-plugin/tags)
[![New API](https://img.shields.io/badge/New%20API-%E2%89%A5%20v1.0.0--rc.50-2f6feb.svg)](https://github.com/QuantumNous/new-api)
[![Plugin API](https://img.shields.io/badge/plugin%20API-v1-8a2be2.svg)](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2020-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![GitHub stars](https://img.shields.io/github/stars/pucong/new-api-qianfan-tokenplan-plugin?style=social)](https://github.com/pucong/new-api-qianfan-tokenplan-plugin)

**English** · [简体中文](README.md)

## Contents

- [Overview](#overview)
- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Channel configuration](#channel-configuration)
- [Endpoints](#endpoints)
- [Models and billing](#models-and-billing)
- [Client setup](#client-setup)
- [Error handling](#error-handling)
- [Documentation](#documentation)
- [Development and testing](#development-and-testing)
- [Layout](#layout)
- [Compatibility](#compatibility)
- [Security and compliance](#security-and-compliance)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Overview

[Baidu Qianfan Token Plan Personal](https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6) is a subscription plan for individual developers, metered in tokens or points and covering DeepSeek, GLM, ERNIE and other models. It uses a **dedicated API key** from **My subscriptions** and dedicated base URLs, so it cannot be attached through a regular Qianfan pay-as-you-go channel.

This project connects the plan to New API as a native channel through the **provider plugin API v1**:

- one [`plugin/plugin.js`](plugin/plugin.js), with no New API fork or rebuild;
- three protocols forwarded as-is, with no lossy conversion in the gateway;
- New API keeps handling tokens, groups, model mapping, logs and billing.

> This is not an official Baidu project and is not affiliated with Baidu or New API.

## Features

- **Three native protocols**: `/v1/chat/completions`, `/v1/responses` and `/v1/messages` go directly to the Qianfan OpenAI Chat, OpenAI Responses and Anthropic Messages endpoints, preserving reasoning content, tool calls, multimodal input and cache fields.
- **Single-file plugin**: one synchronous `plugin.js` with no imports, filesystem access or network calls. Upload and enable it.
- **Stream usage**: adds `stream_options.include_usage` to streaming Chat so New API can bill from upstream usage.
- **Actionable errors**: maps plan-specific codes such as `token_plan_person_api_key_required`, `token_quota_exceeded` and `model_not_supported` to Chinese or English messages while keeping useful HTTP semantics.
- **Model discovery**: besides the default list, `GET /v1/models` fetches the current models of the plan.
- **Simple settings**: default base URLs, the Anthropic base URL, error language and stream usage are channel plugin settings.
- **Verified**: official JSON Schema validation, 29 local tests and mock end-to-end coverage; official `new-api` CLI lint passes and its fixture passes 11/11.

## How it works

```mermaid
flowchart LR
  A["Client<br/>OpenAI SDK · Codex · Claude Code"] --> B["New API<br/>auth · routing · billing · logs"]
  B --> C["Plugin<br/>pucong_qianfan-tokenplan · type 61"]
  C --> D["Qianfan Token Plan Personal<br/>qianfan.baidubce.com"]
```

The plugin does only four things:

1. Declare three native relay routes (Chat Completions, Responses, Anthropic Messages).
2. Pass request bodies through untouched, adding `stream_options.include_usage` to streaming Chat only.
3. Supply a missing `anthropic-version` header for Anthropic requests.
4. Translate plan error codes into actionable Chinese or English errors for the client protocol.

HTTP, retries, channel disabling, billing and logging are handled by the New API host. The plugin stores no keys, performs no `fetch` and computes no prices.

## Requirements

| Dependency | Version | Notes |
| --- | --- | --- |
| New API | ≥ v1.0.0-rc.50; ≥ v1.0.0-rc.52 recommended | Must support provider plugins (`meta.relay`) |
| Baidu Cloud account | Active Token Plan Personal subscription | The dedicated key is under **My subscriptions** |
| Network | HTTPS egress to `qianfan.baidubce.com` | The New API server must be able to reach the domain over HTTPS |
| Node.js | ≥ 20 | Only for development and tests; not needed to run the plugin |

## Quick start

1. Subscribe to Token Plan Personal in the Qianfan console and copy the dedicated API key from **My subscriptions** (usually starts with `bce-v3/`; no `Bearer` prefix).
2. As Root, open New API **Plugin management**, upload [`plugin/plugin.js`](plugin/plugin.js) and enable it.
3. Create a **plugin channel (type 61)**, choose **Qianfan Token Plan Personal**, and fill in the key and models as described in [Channel configuration](#channel-configuration).
4. Set a price or ratio for every enabled model under **Model pricing**; otherwise requests may fail because the model is unpriced.
5. Save the channel and run **Test**. The test sends a real request and consumes a little plan quota; on success, call it with a New API token.

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"glm-5.3","messages":[{"role":"user","content":"hello"}]}'
```

> Installation, upgrades, troubleshooting and client setup are covered in the [usage guide](docs/usage.md) (Chinese).

## Channel configuration

| Field | Value | Notes |
| --- | --- | --- |
| Channel type | Plugin / Task plugin (type 61) | Provider plugins bind to type 61 channels only |
| Plugin | Qianfan Token Plan Personal | Plugin key `pucong_qianfan-tokenplan` |
| Base URL | Empty, or `https://qianfan.baidubce.com/v2/tokenplan/personal` | Do not append `/v1`, `/chat/completions` or `/responses`; the host uses the plugin default when empty |
| Key | Dedicated API key | One per line for several accounts; no `Bearer`; never a New API token |
| Models | Select models, or use **Fetch models** | Fetch models reads the current plan list through the plugin `/v1/models` route |
| Plugin settings → Anthropic base URL | Keep the default | `https://qianfan.baidubce.com/anthropic/tokenplan/personal` |
| Plugin settings → Error language | Chinese or English | Controls messages shown to clients |
| Plugin settings → Request token usage in streams | On | Makes the last streaming Chat chunk carry `usage` for billing |

New API applies channel model mapping before calling the plugin; the plugin does not rewrite the `model` field. Multi-key channels follow the New API rotation and retry rules.

## Endpoints

| New API route | Upstream | Notes |
| --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | OpenAI Chat; streaming requests get `stream_options.include_usage` |
| `POST /v1/responses` | `/responses` | OpenAI Responses; body passed through |
| `POST /v1/messages` | Anthropic `/v1/messages` | Anthropic Messages; adds `anthropic-version` when missing |
| `GET /v1/models` | `/models` | Model discovery for the channel form; always on |

From New API rc.52 the channel detail page can toggle routes individually, for example keeping OpenAI Chat only.

## Models and billing

The plugin declares these model parameters as the channel default:

```text
qianfan-code-latest  glm-5.4  glm-5.3  glm-5.3-flash  glm-5.2  glm-5.1
deepseek-v4-pro  deepseek-v4-pro-0813  deepseek-v4.1-flash  deepseek-v4.1-flash-1017
deepseek-v4-flash-0731  ernie-5.5-flash-preview  ernie-light-dt-1.0  unlimited-ocr-2
```

- The default list is the union of the official documentation and a live `/models` response. After a plan change, use **Fetch models** again.
- Points-only models are unavailable on token-based plans and return `model_not_supported`.
- `qianfan-code-latest` resolves to the model selected in the Qianfan console (a live test resolved to `deepseek-v4-pro`).
- The plugin declares no `usageSchema`. New API charges the prices you configure from the upstream `usage`; streaming Chat depends on the `include_usage` injection above.
- New API quota and Qianfan plan points are separate meters; do not treat ratios as an exact copy of points.

## Client setup

The examples assume New API at `http://127.0.0.1:3000`, token `sk-...` and model `glm-5.3`.

**OpenAI-compatible client (Chat Completions)**

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:3000/v1", api_key="sk-...")
resp = client.chat.completions.create(
    model="glm-5.3",
    messages=[{"role": "user", "content": "hello"}],
)
print(resp.choices[0].message.content)
```

**Claude Code (Anthropic Messages)**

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

`ANTHROPIC_BASE_URL` must be the New API root without `/v1`; Claude Code appends `/v1/messages` itself.

**Codex (Responses)**

```toml
model = "glm-5.3"
model_provider = "newapi"

[model_providers.newapi]
name = "New API"
base_url = "http://127.0.0.1:3000/v1"
env_key = "NEWAPI_API_KEY"
wire_api = "responses"
```

When a client hardcodes names such as `gpt-5-codex` or `claude-sonnet-*`, use New API channel model mapping to reach Qianfan models. More clients (Cherry Studio, Open WebUI, NextChat) are covered in the usage guide.

## Error handling

The plugin returns errors with a `code` and keeps meaningful 401, 403, 429 and 5xx statuses. Common cases:

| HTTP | `code` | Meaning | Action |
| --- | --- | --- | --- |
| 401 | `token_plan_person_api_key_required` | A regular Qianfan key was used | Copy the dedicated key from **My subscriptions** |
| 401 | `invalid_api_key` / `invalid_iam_token` | Wrong, deleted or truncated key | Copy again and check for line breaks |
| 403 | `no_subscription` | Account has no personal plan, or the key belongs elsewhere | Check the subscription and key ownership |
| 403 / 400 | `model_not_supported` | Model outside the plan, or points-only model on a token plan | Switch model or upgrade the plan |
| 429 | `token_quota_exceeded` | Plan quota exhausted for this cycle | Wait for the next cycle or upgrade |
| 429 | `token_plan_person_rate_limit_exceeded` | Concurrency or rate too high | Reduce concurrency; check for automated bursts |
| 404 | — | Base URL has extra paths, or the Anthropic URL was cleared | Keep only `.../v2/tokenplan/personal` and the default Anthropic URL |

Temporary upstream internal errors become retryable 5xx responses and are not reported as an invalid key. See the Chinese [troubleshooting table](docs/usage.md#8-排障) and the [error model](docs/design.md#9-错误模型).

## Documentation

| Document | Content |
| --- | --- |
| [Design](docs/design.md) | Background, architecture, routes, hooks, errors, billing, security, limits |
| [Usage](docs/usage.md) | Install, channel setup, pricing, OpenAI/Codex/Claude Code, troubleshooting, compliance |
| [Development](docs/development.md) | Layout, tests, mock host, release process |
| [Marketplace publishing](docs/marketplace.md) | Repository, tag, submission path and rejection reasons |
| [Upstream API](docs/upstream-api.md) | Qianfan endpoints, models, error codes, probe record |
| [Plugin README](plugin/README.md) | Short English guide shown in the install dialog |

The detailed guides under `docs/` are written in Chinese. The marketplace-facing English guide is [`plugin/README.md`](plugin/README.md).

## Development and testing

Node.js 20 or later is required. Tests never contact Qianfan and consume no quota.

```bash
npm install
npm test        # 29 tests: schema, hooks, mock end-to-end
npm run check   # single-file/no-I/O checks and marketplace README/CHANGELOG format
```

The optional live smoke test consumes quota; run it manually and never in CI:

```powershell
$env:QIANFAN_TOKENPLAN_KEY = "bce-v3/..."
npm run smoke
```

Before a release, validate with the official New API CLI (latest `new-api` binary or the `calciumion/new-api` image):

```bash
new-api plugin lint plugin/plugin.js
new-api plugin test plugin/plugin.js --fixture tests/fixture.json
```

This repository was verified with v1.0.0-rc.52: lint passes and the fixture passes 11/11. Releases use the tag `plugin/v1.0.0`; published tags must not move, and fixes require a new version. See [Development](docs/development.md) and [Marketplace publishing](docs/marketplace.md).

## Layout

```text
new-api-qianfan-tokenplan-plugin/
├── plugin/                  # marketplace release directory
│   ├── plugin.js            # single-file ESM implementation
│   ├── README.md            # English marketplace guide
│   ├── README.zh-CN.md      # Chinese marketplace guide
│   ├── CHANGELOG.md         # release notes for this version
│   └── CHANGELOG.zh-CN.md   # Chinese release notes
├── tests/                   # schema, hooks, mock end-to-end tests, fixture
├── scripts/                 # source/release checks and optional live smoke
├── docs/                    # design, usage, development, upstream, marketplace
├── package.json
└── README.md
```

## Compatibility

| Item | Version |
| --- | --- |
| New API | ≥ v1.0.0-rc.50; ≥ v1.0.0-rc.52 recommended |
| Plugin API | v1 (`meta.relay`, `channelConfig`, provider hooks) |
| Node.js (tests only) | ≥ 20 |
| Plans | Token Plan Personal only; enterprise, pay-as-you-go Qianfan and Coding Plan are unsupported |

## Security and compliance

### Protecting the API key

- Keep the dedicated key in the New API channel only; never commit it, paste it into a public issue or screenshot it.
- If it leaks, regenerate it under **My subscriptions** and update every channel that uses it.
- Prefer uploading a local `plugin.js`. When importing from a URL, compare its SHA-256 hash (`Get-FileHash plugin.js -Algorithm SHA256` on Windows, `sha256sum` elsewhere) with the repository file.

### Terms of use

Baidu limits Token Plan Personal to **interactive** use in supported coding and agent tools. Automation, application backends, batch or non-interactive use, resale and public sharing can violate the upstream terms and may suspend the subscription or ban the key.

This project does not provide, resell or share any key or subscription. Use it only on an account you own and within the upstream terms.

### Disclaimer

The project is provided **as is**, without warranties of any kind. Upstream endpoints, model availability and plan rules may change at any time; use is at your own risk. See the [compliance section](docs/usage.md#11-合规与免责声明) of the usage guide.

## Contributing

Issues and pull requests are welcome. Search existing issues first and include the New API version, plugin version, error `code` and sanitized logs. **Never paste an API key.**

Before opening a pull request:

- keep the plugin a single synchronous ESM file with no `import`, `require`, filesystem access or direct `fetch`;
- provide error messages in both Chinese and English;
- add tests for new behavior and update `plugin/CHANGELOG.md` and `plugin/CHANGELOG.zh-CN.md`;
- run `npm test`, `npm run check` and, when available, the official `new-api plugin lint/test` commands;
- use `feat:`, `fix:`, `docs:` and similar prefixes in commit messages.

Release, tagging and marketplace submission rules are in [Marketplace publishing](docs/marketplace.md).

## License

Released under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). If you modify this project and offer it to others over a network, AGPL-3.0 requires you to offer those users the corresponding source code.

## Acknowledgements

- [New API](https://github.com/QuantumNous/new-api): plugin host and community marketplace.
- [New API plugin API v1](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md) and [pluginkit](https://github.com/QuantumNous/new-api/tree/main/pluginkit): specification and JSON Schema.
- [Qianfan Token Plan Personal documentation](https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6), [quick start](https://cloud.baidu.com/doc/qianfan/s/kmracfgi2) and [usage notes](https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp).
- [New API community marketplace](https://www.newapi.ai/en/community).
