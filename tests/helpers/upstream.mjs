import http from "node:http";

const openaiUsage = { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 };
const responseUsage = { input_tokens: 12, output_tokens: 5, total_tokens: 17 };
const anthropicUsage = { input_tokens: 12, output_tokens: 5 };

function send(res, status, contentType, body) {
  const headers = { "Content-Type": contentType, "Content-Length": Buffer.byteLength(body) };
  res.writeHead(status, headers);
  res.end(body);
}

function sendError(res, error) {
  send(res, error.status || 500, error.contentType || "application/json", error.body || "");
}

function sendSse(res, events) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
  });
  for (const event of events) {
    res.write(event);
  }
  res.end();
}

function chatJson(model) {
  return JSON.stringify({
    id: "chatcmpl_test",
    object: "chat.completion",
    created: 1700000000,
    model,
    choices: [{ index: 0, message: { role: "assistant", content: "你好" }, finish_reason: "stop" }],
    usage: openaiUsage,
  });
}

function chatSse(model) {
  return [
    "data: " + JSON.stringify({ id: "chatcmpl_test", object: "chat.completion.chunk", created: 1700000000, model, choices: [{ index: 0, delta: { role: "assistant", content: "你好" }, finish_reason: null }] }) + "\n\n",
    "data: " + JSON.stringify({ id: "chatcmpl_test", object: "chat.completion.chunk", created: 1700000000, model, choices: [], usage: openaiUsage }) + "\n\n",
    "data: [DONE]\n\n",
  ];
}

function responsesJson(model) {
  return JSON.stringify({
    id: "resp_test",
    object: "response",
    created_at: 1700000000,
    status: "completed",
    model,
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "你好" }] }],
    usage: responseUsage,
  });
}

function responsesSse(model) {
  return [
    "event: response.created\n",
    "data: " + JSON.stringify({ type: "response.created", response: { id: "resp_test", object: "response", created_at: 1700000000, status: "in_progress", model } }) + "\n\n",
    "event: response.output_text.delta\n",
    "data: " + JSON.stringify({ type: "response.output_text.delta", delta: "你好" }) + "\n\n",
    "event: response.completed\n",
    "data: " + JSON.stringify({ type: "response.completed", response: { id: "resp_test", object: "response", created_at: 1700000000, status: "completed", model, output: [], usage: responseUsage } }) + "\n\n",
  ];
}

function modelsJson() {
  return JSON.stringify({
    object: "list",
    data: [
      { id: "glm-5.4", object: "model", owned_by: "qianfan" },
      { id: "glm-5.3", object: "model", owned_by: "qianfan" },
      { id: "deepseek-v4.1-flash", object: "model", owned_by: "qianfan" },
      { id: "unlimited-ocr-2", object: "model", owned_by: "qianfan" },
    ],
  });
}

function messagesJson(model) {
  return JSON.stringify({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text: "你好" }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: anthropicUsage,
  });
}

function messagesSse(model) {
  return [
    "event: message_start\n",
    "data: " + JSON.stringify({ type: "message_start", message: { id: "msg_test", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 1 } } }) + "\n\n",
    "event: content_block_start\n",
    "data: " + JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }) + "\n\n",
    "event: content_block_delta\n",
    "data: " + JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "你好" } }) + "\n\n",
    "event: content_block_stop\n",
    "data: " + JSON.stringify({ type: "content_block_stop", index: 0 }) + "\n\n",
    "event: message_delta\n",
    "data: " + JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } }) + "\n\n",
    "event: message_stop\n",
    "data: " + JSON.stringify({ type: "message_stop" }) + "\n\n",
  ];
}

export async function createMockUpstream() {
  const state = {
    error: null,
    requests: [],
  };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const pathname = new URL(req.url, "http://mock.invalid").pathname;
      state.requests.push({ method: req.method, url: req.url, pathname, headers: req.headers, body: raw });
      if (state.error) {
        return sendError(res, state.error);
      }
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch (error) {
        body = {};
      }
      const model = typeof body.model === "string" ? body.model : "glm-5.3";
      if (req.method === "POST" && pathname.endsWith("/chat/completions")) {
        if (body.stream === true) {
          return sendSse(res, chatSse(model));
        }
        return send(res, 200, "application/json", chatJson(model));
      }
      if (req.method === "POST" && pathname === "/responses") {
        if (body.stream === true) {
          return sendSse(res, responsesSse(model));
        }
        return send(res, 200, "application/json", responsesJson(model));
      }
      if (req.method === "POST" && pathname.endsWith("/v1/messages")) {
        if (body.stream === true) {
          return sendSse(res, messagesSse(model));
        }
        return send(res, 200, "application/json", messagesJson(model));
      }
      if (req.method === "GET" && pathname === "/models") {
        return send(res, 200, "application/json", modelsJson());
      }
      send(res, 404, "text/plain", "404 page not found");
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    url: "http://127.0.0.1:" + address.port,
    requests: state.requests,
    setError(error) {
      state.error = error;
    },
    clearError() {
      state.error = null;
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

export { openaiUsage, responseUsage, anthropicUsage };
