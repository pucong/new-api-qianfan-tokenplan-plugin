import test from "node:test";
import assert from "node:assert/strict";
import { loadPlugin } from "./helpers/plugin.mjs";
import { configWithDefaults } from "./helpers/config.mjs";

const plugin = await loadPlugin();
const defaults = configWithDefaults(plugin.meta);

function context(path, overrides = {}) {
  return {
    baseUrl: plugin.meta.baseUrl,
    path,
    config: Object.assign({}, defaults, overrides),
    token: null,
  };
}

function errorFor(status, body, path = "/v1/chat/completions", overrides = {}) {
  return plugin.convertResponse(
    context(path, overrides),
    { status, headers: { "content-type": "application/json" }, body },
  );
}

test("convertRequest passes Chat bodies through and adds stream usage once", () => {
  const body = { model: "glm-5.3", messages: [{ role: "user", content: "hi" }], stream: true };
  const before = JSON.stringify(body);
  const result = plugin.convertRequest(context("/v1/chat/completions"), { body, model: "glm-5.3", stream: true });
  assert.equal(result.nativeResponse, true);
  assert.equal(result.stream, true);
  assert.deepEqual(result.body.stream_options, { include_usage: true });
  assert.equal(JSON.stringify(body), before, "the hook must not mutate the request body");
});

test("convertRequest keeps existing stream options and can be disabled", () => {
  const body = { model: "glm-5.3", messages: [], stream: true, stream_options: { chunk_include_usage: true } };
  const result = plugin.convertRequest(context("/v1/chat/completions"), { body, stream: true });
  assert.deepEqual(result.body.stream_options, { chunk_include_usage: true, include_usage: true });

  const disabled = plugin.convertRequest(
    context("/v1/chat/completions", { injectStreamUsage: false }),
    { body, stream: true },
  );
  assert.deepEqual(disabled.body.stream_options, { chunk_include_usage: true });
});

test("convertRequest leaves non-streaming and non-Chat bodies alone", () => {
  const chat = { model: "glm-5.3", messages: [{ role: "user", content: "hi" }] };
  const chatResult = plugin.convertRequest(context("/v1/chat/completions"), { body: chat, stream: false });
  assert.equal(chatResult.body.stream_options, undefined);
  assert.equal(chatResult.stream, false);

  const responses = { model: "glm-5.3", input: "hi", stream: true };
  const responsesResult = plugin.convertRequest(context("/v1/responses"), { body: responses, stream: true });
  assert.equal(responsesResult.body.stream_options, undefined);
  assert.deepEqual(responsesResult.body, responses);

  const messages = { model: "glm-5.3", max_tokens: 16, messages: [{ role: "user", content: "hi" }], stream: true };
  const messagesResult = plugin.convertRequest(context("/v1/messages"), { body: messages, stream: true });
  assert.deepEqual(messagesResult.body, messages);
});

test("prepareRequest supplies the Anthropic version header only when missing", () => {
  const request = { path: "/v1/messages", upstreamPath: "/v1/messages", model: "glm-5.3", stream: false, headers: {} };
  const prepared = plugin.prepareRequest(context("/v1/messages"), request);
  assert.deepEqual(prepared, { effects: [{ type: "header.patch", set: { "anthropic-version": "2023-06-01" } }] });

  for (const headers of [
    { "anthropic-version": "2024-10-22" },
    { "Anthropic-Version": "2024-10-22" },
  ]) {
    assert.equal(plugin.prepareRequest(context("/v1/messages"), Object.assign({}, request, { headers })), undefined);
  }
  assert.ok(plugin.prepareRequest(context("/v1/messages"), Object.assign({}, request, { headers: { "anthropic-version": "" } })));
  assert.equal(plugin.prepareRequest(context("/v1/chat/completions"), request), undefined);
});

test("maps the documented Token Plan error codes", () => {
  let result = errorFor(401, JSON.stringify({
    error: { code: "token_plan_person_api_key_required", message: "Token Plan Person requires a dedicated API key", type: "invalid_request_error" },
  }));
  assert.equal(result.error.status, 401);
  assert.equal(result.error.type, "authentication_error");
  assert.equal(result.error.code, "token_plan_person_api_key_required");
  assert.match(result.error.message, /专属/);

  result = errorFor(401, JSON.stringify({ error: { code: "invalid_iam_token", message: "invalid_iam_token", type: "invalid_request_error" } }));
  assert.equal(result.error.status, 401);
  assert.equal(result.error.type, "authentication_error");
  assert.match(result.error.message, /无效/);

  result = errorFor(401, JSON.stringify({ error: { code: "subscription_expired", message: "expired" } }));
  assert.equal(result.error.status, 403);
  assert.equal(result.error.type, "permission_error");

  result = errorFor(403, JSON.stringify({ error: { code: "no_subscription", message: "no subscription" } }));
  assert.equal(result.error.status, 403);
  assert.equal(result.error.code, "no_subscription");

  result = errorFor(403, JSON.stringify({ error: { code: "model_not_supported", message: "not supported" } }));
  assert.equal(result.error.status, 400);
  assert.equal(result.error.type, "invalid_request_error");
  assert.match(result.error.message, /模型/);
});

test("maps quota and rate limits with protocol-appropriate types", () => {
  const quota = JSON.stringify({ error: { code: "token_quota_exceeded", message: "monthly quota limit exceeded", type: "quota_exceeded" } });
  let result = errorFor(429, quota);
  assert.equal(result.error.status, 429);
  assert.equal(result.error.type, "insufficient_quota");
  assert.equal(result.error.code, "token_quota_exceeded");

  result = errorFor(429, quota, "/v1/messages");
  assert.equal(result.error.type, "rate_limit_error", "Anthropic clients know rate_limit_error, not insufficient_quota");

  result = errorFor(429, JSON.stringify({ error: { code: "token_plan_person_rate_limit_exceeded", message: "slow down" } }));
  assert.equal(result.error.status, 429);
  assert.equal(result.error.type, "rate_limit_error");
  assert.match(result.error.message, /频率/);
});

test("turns temporary internal errors into retryable server errors", () => {
  const result = errorFor(401, JSON.stringify({ error: { code: "internal_error", message: "Token Plan Person internal error", type: "invalid_request_error" } }));
  assert.equal(result.error.status, 502);
  assert.equal(result.error.type, "server_error");
  assert.equal(result.error.code, "internal_error");

  const anthropic = errorFor(401, JSON.stringify({ error: { code: "internal_error", message: "internal" } }), "/v1/messages");
  assert.equal(anthropic.error.status, 502);
  assert.equal(anthropic.error.type, "api_error", "Anthropic uses api_error for server failures");
});

test("parses Anthropic nested error messages and FastAPI validation replies", () => {
  const anthropic = JSON.stringify({
    type: "error",
    error: { type: "api_error", message: "Error code: 401 - {'error': {'code': 'invalid_iam_token', 'message': 'invalid_iam_token'}}" },
  });
  let result = errorFor(401, anthropic, "/v1/messages");
  assert.equal(result.error.status, 401);
  assert.equal(result.error.code, "invalid_iam_token");

  result = errorFor(422, JSON.stringify({ detail: [{ type: "json_invalid", loc: ["body", 1], msg: "JSON decode error" }] }));
  assert.equal(result.error.status, 400);
  assert.equal(result.error.type, "invalid_request_error");
  assert.match(result.error.message, /解析/);
});

test("keeps useful statuses for generic failures and localizes messages", () => {
  let result = errorFor(404, "404 page not found");
  assert.equal(result.error.status, 404);
  assert.match(result.error.message, /Base URL/);

  result = errorFor(500, "upstream exploded");
  assert.equal(result.error.status, 500);
  assert.equal(result.error.type, "server_error");
  assert.match(result.error.message, /服务/);

  result = errorFor(429, JSON.stringify({ error: { code: "token_quota_exceeded", message: "quota" } }), "/v1/chat/completions", { messageLocale: "en" });
  assert.match(result.error.message, /quota/i);

  result = errorFor(418, "teapot");
  assert.equal(result.error.status, 418);
  assert.equal(result.error.code, "error");
});

test("convertResponse passes successful bodies through as a fallback", () => {
  const body = JSON.stringify({ id: "chatcmpl", object: "chat.completion", choices: [], usage: { total_tokens: 1 } });
  const result = plugin.convertResponse(context("/v1/chat/completions"), { status: 200, headers: { "Content-Type": "application/json" }, body });
  assert.equal(result.body, body);
  assert.equal(result.contentType, "application/json");

  const binary = plugin.convertResponse(context("/v1/chat/completions"), { status: 200, headers: {}, bodyBase64: "AAEC" });
  assert.equal(binary.bodyBase64, "AAEC");
  assert.equal(binary.contentType, "application/octet-stream");
});

test("convertStreamEvent forwards events and handles done/binary inputs", () => {
  assert.deepEqual(plugin.convertStreamEvent(context("/v1/chat/completions"), { done: true }), {});
  assert.deepEqual(
    plugin.convertStreamEvent(context("/v1/chat/completions"), { event: "message_delta", data: "{\"x\":1}" }),
    { events: [{ event: "message_delta", data: "{\"x\":1}" }] },
  );
  assert.deepEqual(
    plugin.convertStreamEvent(context("/v1/responses"), { data: "[DONE]" }),
    { events: [{ data: "[DONE]" }] },
  );
  assert.deepEqual(
    plugin.convertStreamEvent(context("/v1/messages"), { dataBase64: "AAEC" }),
    { chunks: [{ bodyBase64: "AAEC" }] },
  );
});
