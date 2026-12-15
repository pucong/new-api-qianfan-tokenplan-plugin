import test from "node:test";
import assert from "node:assert/strict";
import { loadPlugin } from "./helpers/plugin.mjs";
import { configWithDefaults } from "./helpers/config.mjs";
import { createMockUpstream } from "./helpers/upstream.mjs";
import { createHost } from "./helpers/host.mjs";

const plugin = await loadPlugin();

async function setup(t, overrides = {}) {
  const upstream = await createMockUpstream();
  t.after(() => upstream.close());
  const config = configWithDefaults(plugin.meta, Object.assign({
    anthropicBaseUrl: upstream.url + "/anthropic",
  }, overrides));
  const host = createHost(plugin, { baseUrl: upstream.url, config, apiKey: "test-key" });
  return { upstream, host, config };
}

test("serves non-streaming Chat Completions natively", async (t) => {
  const { upstream, host } = await setup(t);
  const result = await host.request("/v1/chat/completions", {
    model: "glm-5.3",
    messages: [{ role: "user", content: "hi" }],
    max_tokens: 64,
  });
  assert.equal(result.ok, true);
  assert.equal(result.native, true);
  assert.match(result.body, /"object":"chat\.completion"/);
  assert.match(result.body, /"usage"/);
  assert.equal(upstream.requests.length, 1);
  const sent = upstream.requests[0];
  assert.equal(sent.pathname, "/chat/completions");
  assert.equal(sent.headers.authorization, "Bearer test-key");
  const body = JSON.parse(sent.body);
  assert.equal(body.model, "glm-5.3");
  assert.equal(body.stream_options, undefined);
});

test("injects stream usage for streaming Chat Completions", async (t) => {
  const { upstream, host } = await setup(t);
  const result = await host.request("/v1/chat/completions", {
    model: "glm-5.3",
    messages: [{ role: "user", content: "hi" }],
    stream: true,
  }, { stream: true });
  assert.equal(result.ok, true);
  assert.match(result.body, /data: \[DONE\]/);
  assert.match(result.body, /"usage"/);
  const body = JSON.parse(upstream.requests[0].body);
  assert.deepEqual(body.stream_options, { include_usage: true });
});

test("honours injectStreamUsage=false", async (t) => {
  const { upstream, host } = await setup(t, { injectStreamUsage: false });
  await host.request("/v1/chat/completions", {
    model: "glm-5.3",
    messages: [{ role: "user", content: "hi" }],
    stream: true,
  }, { stream: true });
  const body = JSON.parse(upstream.requests[0].body);
  assert.equal(body.stream_options, undefined);
});

test("serves native Responses requests at /responses", async (t) => {
  const { upstream, host } = await setup(t);
  let result = await host.request("/v1/responses", { model: "glm-5.3", input: "hi", max_output_tokens: 64 });
  assert.equal(result.ok, true);
  assert.match(result.body, /"object":"response"/);
  assert.match(result.body, /"usage"/);
  assert.equal(upstream.requests[0].pathname, "/responses");
  assert.equal(JSON.parse(upstream.requests[0].body).stream_options, undefined);

  result = await host.request("/v1/responses", { model: "glm-5.3", input: "hi", stream: true }, { stream: true });
  assert.match(result.body, /event: response\.completed/);
});

test("serves native Anthropic Messages through the configurable base URL", async (t) => {
  const { upstream, host } = await setup(t);
  const result = await host.request("/v1/messages", {
    model: "glm-5.3",
    max_tokens: 64,
    messages: [{ role: "user", content: "hi" }],
  });
  assert.equal(result.ok, true);
  assert.match(result.body, /"type":"message"/);
  assert.match(result.body, /"usage"/);
  const sent = upstream.requests[0];
  assert.equal(sent.pathname, "/anthropic/v1/messages");
  assert.equal(sent.headers.authorization, "Bearer test-key");
  assert.equal(sent.headers["anthropic-version"], "2023-06-01");
  const body = JSON.parse(sent.body);
  assert.equal(body.model, "glm-5.3");
  assert.equal(body.stream_options, undefined);
});

test("discovers the plan model list through /v1/models", async (t) => {
  const { upstream, host } = await setup(t);
  const result = await host.fetchModels();
  assert.equal(result.ok, true);
  const list = typeof result.body === "string" ? JSON.parse(result.body) : result.body;
  assert.equal(list.object, "list");
  assert.ok(list.data.some((item) => item.id === "glm-5.4"));
  assert.equal(list.data[0].id, "qianfan-code-latest", "the console alias is kept when the upstream omits it");
  assert.equal(upstream.requests.length, 1);
  assert.equal(upstream.requests[0].method, "GET");
  assert.equal(upstream.requests[0].pathname, "/models");
  assert.equal(upstream.requests[0].headers.authorization, "Bearer test-key");
});

test("returns the mapped monthly quota error", async (t) => {
  const { upstream, host } = await setup(t);
  upstream.setError({
    status: 429,
    body: JSON.stringify({ error: { code: "token_quota_exceeded", message: "Token Plan Person monthly quota limit exceeded", type: "quota_exceeded" } }),
  });
  const result = await host.request("/v1/chat/completions", { model: "glm-5.3", messages: [{ role: "user", content: "hi" }] });
  assert.equal(result.ok, false);
  assert.equal(result.status, 429);
  assert.equal(result.error.type, "insufficient_quota");
  assert.equal(result.error.code, "token_quota_exceeded");
  assert.match(result.error.message, /额度/);
});

test("returns the mapped wrong-key error", async (t) => {
  const { upstream, host } = await setup(t);
  upstream.setError({
    status: 401,
    body: JSON.stringify({ error: { code: "token_plan_person_api_key_required", message: "Token Plan Person requires a dedicated API key", type: "invalid_request_error" } }),
  });
  const result = await host.request("/v1/chat/completions", { model: "glm-5.3", messages: [{ role: "user", content: "hi" }] });
  assert.equal(result.status, 401);
  assert.equal(result.error.type, "authentication_error");
  assert.match(result.error.message, /专属/);
});

test("returns a clear 404 hint when the Base URL is wrong", async (t) => {
  const { upstream, host } = await setup(t);
  upstream.setError({ status: 404, contentType: "text/plain", body: "404 page not found" });
  const result = await host.request("/v1/chat/completions", { model: "glm-5.3", messages: [{ role: "user", content: "hi" }] });
  assert.equal(result.status, 404);
  assert.match(result.error.message, /Base URL/);
});

test("parses an Anthropic-wrapped error", async (t) => {
  const { upstream, host } = await setup(t);
  upstream.setError({
    status: 401,
    body: JSON.stringify({
      type: "error",
      error: { type: "api_error", message: "Error code: 401 - {'error': {'code': 'invalid_iam_token', 'message': 'invalid_iam_token'}}" },
    }),
  });
  const result = await host.request("/v1/messages", { model: "glm-5.3", max_tokens: 8, messages: [{ role: "user", content: "hi" }] });
  assert.equal(result.status, 401);
  assert.equal(result.error.code, "invalid_iam_token");
  assert.equal(result.error.type, "authentication_error");
});

test("localizes runtime errors to English when configured", async (t) => {
  const { upstream, host } = await setup(t, { messageLocale: "en" });
  upstream.setError({
    status: 429,
    body: JSON.stringify({ error: { code: "token_plan_person_rate_limit_exceeded", message: "slow down" } }),
  });
  const result = await host.request("/v1/chat/completions", { model: "glm-5.3", messages: [{ role: "user", content: "hi" }] });
  assert.match(result.error.message, /rate limit/i);
});
