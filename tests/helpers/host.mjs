export function resolveUpstreamUrl(upstreamPath, baseUrl, config) {
  let target = upstreamPath;
  const match = /^\{config\.([A-Za-z0-9_]+)\}(.*)$/.exec(target);
  if (match) {
    const address = config[match[1]];
    if (typeof address !== "string" || !address) {
      throw new Error("missing config address: " + match[1]);
    }
    target = address.replace(/\/+$/, "") + match[2];
  }
  if (/^https?:\/\//i.test(target)) {
    return target;
  }
  return baseUrl.replace(/\/+$/, "") + (target.startsWith("/") ? target : "/" + target);
}

export function createHost(plugin, options = {}) {
  const baseUrl = options.baseUrl || plugin.meta.baseUrl;
  const config = Object.assign({}, options.config || {});
  const apiKey = options.apiKey || "test-key";

  async function request(path, body, requestOptions = {}) {
    const route = plugin.meta.relay.find((item) => item.incoming_path === path);
    if (!route) {
      throw new Error("no route for " + path);
    }
    const model = requestOptions.model || (body && body.model) || "glm-5.3";
    const stream = requestOptions.stream !== undefined ? !!requestOptions.stream : !!(body && body.stream);
    const converted = plugin.convertRequest(
      { baseUrl, path, config, token: null },
      { body, model, stream },
    );
    const upstreamUrl = resolveUpstreamUrl(route.upstream_path, baseUrl, config);
    const headers = {
      "Authorization": "Bearer " + apiKey,
      "Content-Type": "application/json",
    };
    if (plugin.prepareRequest) {
      const prepared = plugin.prepareRequest(
        { baseUrl, path, config, token: null },
        { path, upstreamPath: route.upstream_path, model, stream, body: converted.body, headers: Object.assign({}, headers) },
      );
      const effects = prepared && prepared.effects ? prepared.effects : [];
      for (const effect of effects) {
        if (effect.type === "header.patch") {
          for (const [name, value] of Object.entries(effect.set || {})) {
            headers[name] = value;
          }
          for (const name of effect.remove || []) {
            delete headers[name];
          }
        }
      }
    }
    const payload = typeof converted.body === "string" ? converted.body : JSON.stringify(converted.body);
    const response = await fetch(upstreamUrl, { method: "POST", headers, body: payload });
    const text = await response.text();
    const responseHeaders = {};
    response.headers.forEach((value, name) => {
      responseHeaders[name] = value;
    });
    if (!response.ok) {
      const mapped = plugin.convertResponse(
        { baseUrl, path, config, token: null, state: null },
        { status: response.status, headers: responseHeaders, body: text },
      );
      return {
        ok: false,
        status: mapped.error ? mapped.error.status : response.status,
        error: mapped.error || null,
        upstreamStatus: response.status,
        upstreamBody: text,
        upstreamUrl,
        native: false,
      };
    }
    if (converted.nativeResponse) {
      return {
        ok: true,
        status: response.status,
        headers: responseHeaders,
        body: text,
        upstreamUrl,
        native: true,
      };
    }
    const mapped = plugin.convertResponse(
      { baseUrl, path, config, token: null, state: null },
      { status: response.status, headers: responseHeaders, body: text },
    );
    return {
      ok: true,
      status: response.status,
      headers: responseHeaders,
      body: mapped.body !== undefined ? mapped.body : text,
      upstreamUrl,
      native: false,
    };
  }

  async function fetchModels() {
    const route = plugin.meta.relay.find((item) => item.incoming_path === "/v1/models");
    if (!route) {
      throw new Error("no /v1/models route");
    }
    const upstreamUrl = resolveUpstreamUrl(route.upstream_path, baseUrl, config);
    const response = await fetch(upstreamUrl, {
      method: "GET",
      headers: { "Authorization": "Bearer " + apiKey },
    });
    const text = await response.text();
    const responseHeaders = {};
    response.headers.forEach((value, name) => {
      responseHeaders[name] = value;
    });
    const mapped = plugin.convertResponse(
      { baseUrl, path: "/v1/models", config, token: null, state: null },
      { status: response.status, headers: responseHeaders, body: text },
    );
    if (!response.ok) {
      return { ok: false, status: mapped.error ? mapped.error.status : response.status, error: mapped.error || null };
    }
    return { ok: true, status: response.status, body: mapped.body !== undefined ? mapped.body : text };
  }

  return { baseUrl, config, apiKey, request, fetchModels };
}
