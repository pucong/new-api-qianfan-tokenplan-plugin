import { loadPlugin } from "../tests/helpers/plugin.mjs";
import { configWithDefaults } from "../tests/helpers/config.mjs";

const key = process.env.QIANFAN_TOKENPLAN_KEY;
if (!key) {
  console.error("Set QIANFAN_TOKENPLAN_KEY to a Token Plan personal dedicated API key.");
  console.error("This smoke test sends a real request and consumes a small amount of plan quota.");
  process.exit(1);
}

const plugin = await loadPlugin({ fresh: true });
const config = configWithDefaults(plugin.meta);
const model = process.env.QIANFAN_TOKENPLAN_MODEL || "glm-5.3";
const body = {
  model,
  messages: [{ role: "user", content: "Reply with the single word: ok" }],
  max_tokens: 8,
};
const converted = plugin.convertRequest(
  { baseUrl: plugin.meta.baseUrl, path: "/v1/chat/completions", config, token: null },
  { body, model, stream: false },
);

const response = await fetch(plugin.meta.baseUrl + "/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer " + key,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(converted.body),
  signal: AbortSignal.timeout(60000),
});
const text = await response.text();
console.log("status:", response.status);
console.log("content-type:", response.headers.get("content-type"));
if (!response.ok) {
  const mapped = plugin.convertResponse(
    { baseUrl: plugin.meta.baseUrl, path: "/v1/chat/completions", config, token: null, state: null },
    { status: response.status, headers: {}, body: text },
  );
  console.log("mapped error:", JSON.stringify(mapped));
  process.exit(1);
}
const json = JSON.parse(text);
console.log("model:", json.model);
console.log("usage:", JSON.stringify(json.usage));
console.log("content:", json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content);
