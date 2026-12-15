/**
 * New API provider plugin: Baidu Qianfan Token Plan (Personal).
 *
 * Upstream contracts:
 *   OpenAI Chat Completions  https://qianfan.baidubce.com/v2/tokenplan/personal/chat/completions
 *   OpenAI Responses        https://qianfan.baidubce.com/v2/tokenplan/personal/responses
 *   Anthropic Messages      https://qianfan.baidubce.com/anthropic/tokenplan/personal/v1/messages
 *
 * The plugin is a single synchronous ECMAScript module. It never performs
 * network I/O itself: the New API host sends the request, attaches the
 * channel key, applies retries and bills from the usage the upstream reports.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 * Not affiliated with Baidu or New API.
 */

export const meta = {
  apiVersion: 1,
  key: "pucong_qianfan-tokenplan",
  name: {
    en: "Qianfan Token Plan Personal",
    zh: "千帆 Token Plan 个人版",
  },
  icon: "text:千帆",
  version: "1.0.0",
  author: {
    name: "pucong",
    url: "https://github.com/pucong/new-api-qianfan-tokenplan-plugin",
  },
  website: "https://github.com/pucong/new-api-qianfan-tokenplan-plugin",
  description: {
    en: "Connect Baidu Qianfan Token Plan (Personal) to New API: native OpenAI Chat, Responses and Anthropic Messages, with actionable errors.",
    zh: "把百度千帆 Token Plan 个人版专属 API Key 接入 New API：原生支持 OpenAI Chat、Responses 与 Anthropic Messages，并给出可操作的错误提示。",
  },
  baseUrl: "https://qianfan.baidubce.com/v2/tokenplan/personal",
  models: [
    "qianfan-code-latest",
    "glm-5.4",
    "glm-5.3",
    "glm-5.3-flash",
    "glm-5.2",
    "glm-5.1",
    "deepseek-v4-pro",
    "deepseek-v4-pro-0813",
    "deepseek-v4.1-flash",
    "deepseek-v4.1-flash-1017",
    "deepseek-v4-flash-0731",
    "ernie-5.5-flash-preview",
    "ernie-light-dt-1.0",
    "unlimited-ocr-2",
  ],
  relay: [
    {
      incoming_path: "/v1/chat/completions",
      upstream_path: "/chat/completions",
      converter: "plugin",
    },
    {
      incoming_path: "/v1/responses",
      upstream_path: "/responses",
      converter: "plugin",
    },
    {
      incoming_path: "/v1/messages",
      upstream_path: "{config.anthropicBaseUrl}/v1/messages",
      converter: "plugin",
    },
    {
      incoming_path: "/v1/models",
      upstream_path: "/models",
      converter: "plugin",
    },
  ],
  channelConfig: {
    type: "object",
    properties: {
      anthropicBaseUrl: {
        type: "string",
        format: "url",
        minLength: 1,
        title: {
          en: "Anthropic protocol base URL",
          zh: "Anthropic 协议地址",
        },
        description: {
          en: "Base URL for /v1/messages. Keep the default unless you use a reverse proxy; a wrong value breaks Claude clients only.",
          zh: "用于 /v1/messages 的 Base URL。除非使用反向代理，否则请保留默认值；填错只会影响 Claude 协议客户端。",
        },
        default: "https://qianfan.baidubce.com/anthropic/tokenplan/personal",
      },
      messageLocale: {
        type: "string",
        enum: ["zh", "en"],
        enumTitles: [
          { en: "Chinese", zh: "中文" },
          { en: "English", zh: "English" },
        ],
        default: "zh",
        title: {
          en: "Error message language",
          zh: "错误提示语言",
        },
        description: {
          en: "Language of the messages the plugin returns to clients for upstream failures.",
          zh: "上游报错时，插件返回给客户端的提示语言。",
        },
      },
      injectStreamUsage: {
        type: "boolean",
        default: true,
        title: {
          en: "Request token usage in streams",
          zh: "流式请求返回用量",
        },
        description: {
          en: "Adds stream_options.include_usage to streaming Chat Completions so New API can bill from the upstream usage. Disable it if the upstream rejects the parameter.",
          zh: "为流式 Chat Completions 自动添加 stream_options.include_usage，便于 New API 按上游用量计费；若上游拒绝该参数可关闭。",
        },
      },
    },
  },
  keyHint: {
    en: "Dedicated Token Plan API key from Qianfan console > My subscriptions (usually starts with bce-v3/)",
    zh: "千帆控制台「我的订阅」中的 Token Plan 个人版专属 API Key（通常以 bce-v3/ 开头）",
  },
};

const CHAT_PATH = "/v1/chat/completions";
const RESPONSES_PATH = "/v1/responses";
const MESSAGES_PATH = "/v1/messages";

const MESSAGES = {
  zh: {
    invalidKey: "Token Plan 个人版 API Key 无效或已失效。请在千帆控制台「我的订阅」重新复制专属 API Key。",
    dedicatedKey: "当前 Key 不是 Token Plan 个人版专属 API Key。普通千帆 API Key 不能调用 Token Plan 接口，请在「我的订阅」复制专属 Key。",
    keyNotAllowed: "该 Token Plan 专属 Key 只能用于 Token Plan 个人版接口，不能调用其他千帆接口。",
    expired: "Token Plan 个人版订阅已过期。请在千帆控制台「我的订阅」续费后再试。",
    noSubscription: "当前百度智能云账号未订阅 Token Plan 个人版。请先在千帆控制台完成订阅。",
    modelNotSupported: "当前模型不受 Token Plan 个人版支持。请切换到套餐支持的模型；仅积分制模型在 Token 制套餐中不可用。",
    quota: "Token Plan 个人版本月额度已用尽。请等待下个计费周期恢复，或在控制台升级套餐。",
    rateLimited: "Token Plan 个人版请求频率过高，已触发限流。请降低并发或稍后重试。",
    internal: "千帆 Token Plan 内部错误，请稍后重试。",
    badRequest: "千帆拒绝了该请求",
    malformed: "上游无法解析请求体",
    forbidden: "当前账号无权调用该模型或接口",
    notFound: "上游接口不存在（404）。请检查渠道 Base URL 是否只填到 /v2/tokenplan/personal，且没有包含 /v1 或完整接口路径。",
    timeout: "千帆 Token Plan 请求超时，请稍后重试。",
    server: "千帆 Token Plan 服务暂时不可用",
    unknown: "千帆 Token Plan 请求失败",
    keyBearer: "不要包含 “Bearer ” 前缀，只粘贴 API Key 本身。",
    keyNewApi: "这看起来是 New API 的令牌（sk-），不是千帆 Token Plan API Key。",
    keyUrl: "这里应该填写 API Key，而不是接口地址。",
    keyShort: "API Key 过短，请确认复制完整。",
    keyLong: "API Key 过长，请确认只粘贴了一条 Key。",
    keySpace: "API Key 不能包含空格或换行。",
    keyEmpty: "请填写 Token Plan 个人版专属 API Key。",
  },
  en: {
    invalidKey: "The Token Plan personal API key is invalid or has expired. Copy the dedicated key from Qianfan console > My subscriptions.",
    dedicatedKey: "This is not a Token Plan personal dedicated API key. A regular Qianfan API key cannot call Token Plan endpoints; copy the dedicated key from My subscriptions.",
    keyNotAllowed: "This dedicated Token Plan key can only call Token Plan personal endpoints, not other Qianfan APIs.",
    expired: "The Token Plan personal subscription has expired. Renew it in Qianfan console > My subscriptions and try again.",
    noSubscription: "This Baidu Cloud account has no Token Plan personal subscription. Subscribe in Qianfan console first.",
    modelNotSupported: "The model is not supported by Token Plan personal. Choose a model your plan supports; points-only models are unavailable on token-based plans.",
    quota: "The monthly Token Plan personal quota is exhausted. Wait for the next billing period or upgrade the plan.",
    rateLimited: "Token Plan personal rate limit exceeded. Lower concurrency or retry later.",
    internal: "Qianfan Token Plan internal error. Try again later.",
    badRequest: "Qianfan rejected the request",
    malformed: "The upstream could not parse the request body",
    forbidden: "This account is not allowed to call the model or endpoint",
    notFound: "The upstream endpoint was not found (404). Check that the channel Base URL is only /v2/tokenplan/personal, without /v1 or a full endpoint path.",
    timeout: "Qianfan Token Plan timed out. Try again later.",
    server: "Qianfan Token Plan is temporarily unavailable",
    unknown: "Qianfan Token Plan request failed",
    keyBearer: "Do not include the “Bearer ” prefix; paste the API key itself.",
    keyNewApi: "This looks like a New API token (sk-), not a Qianfan Token Plan API key.",
    keyUrl: "Fill in an API key here, not an endpoint URL.",
    keyShort: "The API key is too short. Copy the complete key.",
    keyLong: "The API key is too long. Paste one key per line.",
    keySpace: "The API key must not contain spaces or line breaks.",
    keyEmpty: "Enter the Token Plan personal dedicated API key.",
  },
};

function configOf(ctx) {
  if (ctx && ctx.config && typeof ctx.config === "object") {
    return ctx.config;
  }
  return {};
}

function messagesOf(ctx) {
  return configOf(ctx).messageLocale === "en" ? MESSAGES.en : MESSAGES.zh;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function headerValue(headers, name) {
  if (!headers || typeof headers !== "object") {
    return "";
  }
  const lower = String(name).toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      return headers[key] === undefined || headers[key] === null ? "" : String(headers[key]);
    }
  }
  return "";
}

function responseContentType(response, fallback) {
  const headers = response && response.headers;
  if (headers && typeof headers === "object") {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "content-type" && headers[key]) {
        return String(headers[key]);
      }
    }
  }
  return fallback;
}

function truncate(value, limit) {
  const text = typeof value === "string" ? value : "";
  return text.length > limit ? text.slice(0, limit) + "…" : text;
}

function nestedErrorCode(message) {
  if (!message) {
    return "";
  }
  let match = /'code'\s*:\s*'([^']+)'/.exec(message);
  if (match) {
    return match[1];
  }
  match = /"code"\s*:\s*"([^"]+)"/.exec(message);
  if (match) {
    return match[1];
  }
  match = /\bcode\s*[=:]\s*([A-Za-z0-9_.-]+)/.exec(message);
  if (match) {
    return match[1];
  }
  return "";
}

function parseUpstreamError(response) {
  const raw = response && typeof response.body === "string" ? response.body : "";
  let code = "";
  let message = raw;
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    parsed = null;
  }
  if (parsed && typeof parsed === "object") {
    if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
      const first = parsed.detail[0];
      code = first && first.type ? String(first.type) : "invalid_request";
      message = first && first.msg ? String(first.msg) : message;
    } else if (parsed.error && typeof parsed.error === "object") {
      const error = parsed.error;
      code = error.code !== undefined && error.code !== null ? String(error.code) : "";
      if (!code && error.type) {
        code = String(error.type);
      }
      if (error.message) {
        message = String(error.message);
      }
    } else if (typeof parsed.error === "string") {
      message = parsed.error;
    } else if (parsed.code !== undefined && parsed.code !== null) {
      code = String(parsed.code);
      message = parsed.msg || parsed.message || message;
    }
    if (!code || code === "api_error" || code === "error") {
      const nested = nestedErrorCode(message);
      if (nested) {
        code = nested;
      }
    }
  }
  return {
    code: code || "",
    message: truncate(message, 2000),
  };
}

function statusOf(response) {
  const status = response && Number(response.status);
  if (!Number.isFinite(status) || status < 400 || status > 599) {
    return 502;
  }
  return status;
}

function defaultCode(status) {
  if (status === 400 || status === 422) return "invalid_request";
  if (status === 401) return "invalid_api_key";
  if (status === 403) return "permission_denied";
  if (status === 404) return "not_found";
  if (status === 408) return "timeout";
  if (status === 429) return "rate_limit_exceeded";
  if (status >= 500) return "upstream_error";
  return "error";
}

function mapError(ctx, status, parsed) {
  const text = messagesOf(ctx);
  const anthropic = ctx && ctx.path === MESSAGES_PATH;
  const code = parsed.code;
  let outStatus = status === 422 ? 400 : status;
  let type = "server_error";
  let message = "";

  switch (code) {
    case "token_plan_person_api_key_required":
      outStatus = 401;
      type = "authentication_error";
      message = text.dedicatedKey;
      break;
    case "token_plan_person_api_key_not_allowed":
      outStatus = 401;
      type = "authentication_error";
      message = text.keyNotAllowed;
      break;
    case "invalid_iam_token":
    case "invalid_api_key":
    case "invalid_token":
    case "authentication_error":
      outStatus = 401;
      type = "authentication_error";
      message = text.invalidKey;
      break;
    case "subscription_expired":
      outStatus = 403;
      type = "permission_error";
      message = text.expired;
      break;
    case "no_subscription":
      outStatus = 403;
      type = "permission_error";
      message = text.noSubscription;
      break;
    case "model_not_supported":
      outStatus = 400;
      type = "invalid_request_error";
      message = text.modelNotSupported;
      break;
    case "token_quota_exceeded":
      outStatus = 429;
      type = anthropic ? "rate_limit_error" : "insufficient_quota";
      message = text.quota;
      break;
    case "token_plan_person_rate_limit_exceeded":
      outStatus = 429;
      type = "rate_limit_error";
      message = text.rateLimited;
      break;
    case "internal_error":
      if (status === 401) {
        outStatus = 502;
        type = "server_error";
        message = text.internal;
      }
      break;
    default:
      break;
  }

  if (!message) {
    if (outStatus === 401) {
      type = "authentication_error";
      message = text.invalidKey;
    } else if (outStatus === 403) {
      type = "permission_error";
      message = text.forbidden;
    } else if (outStatus === 404) {
      type = "not_found_error";
      message = text.notFound;
    } else if (outStatus === 408) {
      type = "timeout_error";
      message = text.timeout;
    } else if (outStatus === 429) {
      type = "rate_limit_error";
      message = text.rateLimited;
    } else if (outStatus >= 500) {
      type = "server_error";
      message = text.server + "（" + outStatus + "）";
    } else {
      type = "invalid_request_error";
      message = text.badRequest + (parsed.message ? "：" + truncate(parsed.message, 300) : "");
    }
  }

  if ((outStatus === 400 || outStatus === 422) && code === "json_invalid") {
    message = text.malformed + "：" + truncate(parsed.message, 300);
  }

  return {
    error: {
      status: outStatus,
      type: protocolErrorType(ctx, type),
      code: code || defaultCode(outStatus),
      message: truncate(message, 4096),
    },
  };
}

function modelListWithAlias(body) {
  let parsed = null;
  try {
    parsed = JSON.parse(body);
  } catch (error) {
    return null;
  }
  if (!parsed || !Array.isArray(parsed.data)) {
    return null;
  }
  for (const item of parsed.data) {
    if (item && item.id === "qianfan-code-latest") {
      return null;
    }
  }
  parsed.data.unshift({ id: "qianfan-code-latest", object: "model", owned_by: "qianfan" });
  return parsed;
}

function protocolErrorType(ctx, type) {
  if (ctx && ctx.path === MESSAGES_PATH && (type === "server_error" || type === "timeout_error")) {
    return "api_error";
  }
  return type;
}

function withStreamUsage(body) {
  const current = isObject(body.stream_options) ? body.stream_options : {};
  if (current.include_usage === true) {
    return body;
  }
  const next = {};
  for (const key of Object.keys(current)) {
    next[key] = current[key];
  }
  next.include_usage = true;
  const result = {};
  for (const key of Object.keys(body)) {
    result[key] = body[key];
  }
  result.stream_options = next;
  return result;
}

export function checkKey(ctx, key) {
  const value = typeof key === "string" ? key : "";
  if (!value || !value.trim()) {
    return { error: { zh: MESSAGES.zh.keyEmpty, en: MESSAGES.en.keyEmpty } };
  }
  if (/^bearer\b/i.test(value)) {
    return { error: { zh: MESSAGES.zh.keyBearer, en: MESSAGES.en.keyBearer } };
  }
  if (/^\s|\s$/.test(value) || /\s/.test(value)) {
    return { error: { zh: MESSAGES.zh.keySpace, en: MESSAGES.en.keySpace } };
  }
  if (/^sk-/i.test(value)) {
    return { error: { zh: MESSAGES.zh.keyNewApi, en: MESSAGES.en.keyNewApi } };
  }
  if (value.indexOf("://") >= 0) {
    return { error: { zh: MESSAGES.zh.keyUrl, en: MESSAGES.en.keyUrl } };
  }
  if (value.length < 8) {
    return { error: { zh: MESSAGES.zh.keyShort, en: MESSAGES.en.keyShort } };
  }
  if (value.length > 512) {
    return { error: { zh: MESSAGES.zh.keyLong, en: MESSAGES.en.keyLong } };
  }
  return undefined;
}

export function convertRequest(ctx, request) {
  const config = configOf(ctx);
  const body = request && request.body !== undefined ? request.body : {};
  const stream = !!(request && request.stream);
  let outgoing = body;
  if (
    ctx &&
    ctx.path === CHAT_PATH &&
    config.injectStreamUsage !== false &&
    isObject(body) &&
    body.stream === true
  ) {
    outgoing = withStreamUsage(body);
  }
  return {
    body: outgoing,
    nativeResponse: true,
    stream: stream,
  };
}

export function prepareRequest(ctx, request) {
  if (!ctx || ctx.path !== MESSAGES_PATH) {
    return undefined;
  }
  if (headerValue(request && request.headers, "anthropic-version")) {
    return undefined;
  }
  return {
    effects: [
      {
        type: "header.patch",
        set: { "anthropic-version": "2023-06-01" },
      },
    ],
  };
}

export function convertResponse(ctx, response) {
  const status = response && Number(response.status);
  if (status >= 200 && status < 300) {
    if (ctx && ctx.path === "/v1/models" && typeof response.body === "string") {
      const withAlias = modelListWithAlias(response.body);
      if (withAlias) {
        return { body: withAlias, contentType: responseContentType(response, "application/json") };
      }
    }
    if (typeof response.body === "string") {
      return {
        body: response.body,
        contentType: responseContentType(response, "application/json"),
      };
    }
    if (typeof response.bodyBase64 === "string") {
      return {
        bodyBase64: response.bodyBase64,
        contentType: responseContentType(response, "application/octet-stream"),
      };
    }
    return { body: "", contentType: "application/json" };
  }
  const parsed = parseUpstreamError(response);
  return mapError(ctx, statusOf(response), parsed);
}

export function convertStreamEvent(ctx, input) {
  if (!input || input.done) {
    return {};
  }
  if (typeof input.dataBase64 === "string") {
    return { chunks: [{ bodyBase64: input.dataBase64 }] };
  }
  const data = input.data === undefined ? "" : input.data;
  if (input.event !== undefined && input.event !== null) {
    return { events: [{ event: String(input.event), data: data }] };
  }
  return { events: [{ data: data }] };
}
