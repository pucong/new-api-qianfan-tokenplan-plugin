import test from "node:test";
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { loadPlugin, readPluginSource, schemaPath } from "./helpers/plugin.mjs";
import { readFile } from "node:fs/promises";

const plugin = await loadPlugin();
const meta = plugin.meta;
const models = [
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
];

test("manifest matches the official New API plugin v1 JSON schema", async () => {
  const schema = JSON.parse(await readFile(schemaPath, "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  const valid = validate(JSON.parse(JSON.stringify(meta)));
  assert.equal(valid, true, JSON.stringify(validate.errors, null, 2));
});

test("manifest describes a provider-only type-61 channel plugin", () => {
  assert.equal(meta.apiVersion, 1);
  assert.equal(meta.key, "qianfan-tokenplan");
  assert.ok(meta.key.length <= 30);
  assert.match(meta.version, /^\d+\.\d+\.\d+$/);
  assert.equal(meta.name.en, "Qianfan Token Plan Personal");
  assert.equal(meta.name.zh, "千帆 Token Plan 个人版");
  assert.ok(meta.description.en.length > 0);
  assert.ok(meta.description.zh.length > 0);
  assert.equal(meta.baseUrl, "https://qianfan.baidubce.com/v2/tokenplan/personal");
  assert.equal(meta.channelConfig.properties.anthropicBaseUrl.default, "https://qianfan.baidubce.com/anthropic/tokenplan/personal");
  for (const taskField of ["fetchMode", "protocols", "submitResponseTypes", "usageSchema", "usageExamples", "usageProfiles", "auth", "channelTypes", "upstreams", "routes"]) {
    assert.equal(Object.prototype.hasOwnProperty.call(meta, taskField), false, taskField + " belongs to a task plugin");
  }
});

test("declares the documented and observed Token Plan personal models", () => {
  assert.deepEqual(meta.models, models);
  assert.equal(new Set(meta.models).size, meta.models.length);
});

test("declares native Chat, Responses and Anthropic routes plus model discovery", () => {
  assert.deepEqual(meta.relay, [
    { incoming_path: "/v1/chat/completions", upstream_path: "/chat/completions", converter: "plugin" },
    { incoming_path: "/v1/responses", upstream_path: "/responses", converter: "plugin" },
    { incoming_path: "/v1/messages", upstream_path: "{config.anthropicBaseUrl}/v1/messages", converter: "plugin" },
    { incoming_path: "/v1/models", upstream_path: "/models", converter: "plugin" },
  ]);
  for (const route of meta.relay) {
    assert.equal(route.default_enabled, undefined);
    assert.equal(route.models, undefined, "the routes serve every declared model");
    assert.equal(route.auth, undefined, "New API attaches the channel key as Bearer");
  }
  assert.deepEqual(Object.keys(plugin).sort(), [
    "checkKey",
    "convertRequest",
    "convertResponse",
    "convertStreamEvent",
    "meta",
    "prepareRequest",
  ]);
});

test("channel config exposes only documented defaults", () => {
  const properties = meta.channelConfig.properties;
  assert.deepEqual(Object.keys(properties), ["anthropicBaseUrl", "messageLocale", "injectStreamUsage"]);
  assert.equal(properties.anthropicBaseUrl.type, "string");
  assert.equal(properties.anthropicBaseUrl.format, "url");
  assert.equal(properties.messageLocale.default, "zh");
  assert.deepEqual(properties.messageLocale.enum, ["zh", "en"]);
  assert.equal(properties.messageLocale.enumTitles.length, 2);
  assert.equal(properties.injectStreamUsage.type, "boolean");
  assert.equal(properties.injectStreamUsage.default, true);
});

test("source stays a single synchronous module under the 1 MiB upload limit", async () => {
  const source = await readPluginSource();
  const info = await stat(new URL("../plugins/qianfan-tokenplan/1.0.0/plugin.js", import.meta.url));
  assert.ok(info.size < 1024 * 1024, "size " + info.size);
  assert.doesNotMatch(source, /^\s*import\s/m, "plugins are single files");
  assert.doesNotMatch(source, /\brequire\s*\(/);
  assert.doesNotMatch(source, /\butils\.fetch\s*\(/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  assert.doesNotMatch(source, /\beval\s*\(/);
  assert.doesNotMatch(source, /new\s+Function/);
  assert.doesNotMatch(source, /process\.env/);
  assert.match(source, /export const meta/);
  assert.match(source, /export function convertRequest/);
  assert.match(source, /export function convertResponse/);
  assert.match(source, /export function convertStreamEvent/);
  assert.match(source, /export function prepareRequest/);
  assert.match(source, /export function checkKey/);
});

test("checkKey accepts a plausible dedicated key and rejects paste mistakes", () => {
  const good = "bce-v3/ALTAK-1234567890abcdef/0123456789abcdef0123456789abcdef";
  assert.equal(plugin.checkKey({ config: { messageLocale: "zh" } }, good), undefined);
  const bad = [
    "",
    "   ",
    "Bearer " + good,
    "sk-0123456789abcdef0123456789abcdef",
    "https://qianfan.baidubce.com/v2/tokenplan/personal",
    "short",
    good + " ",
    good + "\n" + good,
    "x".repeat(513),
  ];
  for (const value of bad) {
    const result = plugin.checkKey({ config: { messageLocale: "zh" } }, value);
    assert.ok(result && result.error, "rejects " + JSON.stringify(value));
    assert.ok(result.error.zh, "zh message for " + JSON.stringify(value));
    assert.ok(result.error.en, "en message for " + JSON.stringify(value));
  }
});
