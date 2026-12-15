# 开发与维护说明

## 1. 目录结构

```text
new-api-qianfan-tokenplan-plugin/
├── plugins/qianfan-tokenplan/
│   ├── 1.0.0/
│   │   ├── plugin.js            # 插件实现，单文件 ESM
│   │   ├── CHANGELOG.md         # 版本变更说明（英文）
│   │   └── CHANGELOG.zh-CN.md   # 版本变更说明（中文）
│   ├── README.md                # 插件使用说明（英文）
│   └── README.zh-CN.md          # 插件使用说明（中文）
├── tests/
│   ├── contract/v1.schema.json  # 官方插件清单 JSON Schema
│   ├── helpers/                 # mock 上游、宿主模拟、配置默认值
│   ├── plugin.test.mjs
│   ├── hooks.test.mjs
│   └── e2e.test.mjs
├── scripts/
│   ├── check-source.mjs         # 单文件/无 I/O/大小检查
│   └── smoke.mjs                # 可选的真实千帆冒烟
├── docs/
│   ├── design.md
│   ├── usage.md
│   ├── development.md
│   └── upstream-api.md
├── package.json
└── README.md
```

## 2. 插件运行约束

New API 的插件是单文件、同步 ECMAScript 模块，运行在宿主 JS 引擎中：

- 不能 `import`、`require`、访问文件系统或直接 `fetch`。需要网络时只能通过 `utils.fetch`，本插件不使用。
- 每个 hook 调用有执行时间和内存限制；模块作用域被并发请求共享，不能保存请求级状态。
- 源码上限 1 MiB。
- 提供商插件通过 `meta.relay` 声明路由；类型 61 渠道绑定插件后才生效。
- `convertRequest` 返回 `nativeResponse: true` 时，2xx 响应不再逐事件转换，宿主把上游响应交给对应协议处理器。
- `convertResponse` 只处理错误和兜底的成功响应。

## 3. 本地测试

要求 Node.js 20 及以上。

```bash
npm install
npm test
```

测试内容（29 个）：

- 用官方 `v1.schema.json` 校验 `meta`。
- 校验模型列表、路由（含 `/v1/models` 模型发现）、配置项、导出函数。
- 校验源码是单文件、无 `import` / `require` / `fetch` / `eval` / `process.env`，大小小于 1 MiB。
- 校验 `checkKey` 的接受和拒绝规则。
- 校验 `convertRequest` 的 `stream_options` 注入、非 Chat 路径不改 body、不修改原对象。
- 校验 `prepareRequest` 的 `anthropic-version` 行为。
- 校验所有已文档化错误码的状态、type、code、message，以及中英文切换。
- 用本地 mock 千帆跑通 Chat、流式 Chat、Responses、Anthropic、模型发现和错误路径。

测试不会访问真实千帆，也不会消耗额度。

## 4. 测试助手

| 文件 | 作用 |
| --- | --- |
| `tests/helpers/plugin.mjs` | 加载插件、定位 schema |
| `tests/helpers/config.mjs` | 应用 `channelConfig` 的默认值 |
| `tests/helpers/upstream.mjs` | 本地 HTTP mock：`/chat/completions`、`/responses`、`/v1/messages`、`/models`、错误注入、SSE |
| `tests/helpers/host.mjs` | 模拟宿主：选路由、调 `convertRequest`、解析 `{config.*}` 地址、加 Bearer、调 `convertResponse`、`fetchModels` |

宿主模拟器只用于验证插件 hook 的输入输出，不替代真实 New API。合并前建议在真实实例上做一次手工验证。

## 5. 真实冒烟（可选，会消耗额度）

```powershell
$env:QIANFAN_TOKENPLAN_KEY = "bce-v3/..."
npm run smoke
```

脚本会向真实 Token Plan 发一条 `glm-5.3` 的极短请求，打印 HTTP 状态、响应头和响应体前几百字节。不要把它放进 CI。

## 6. 在真实 New API 上验证

1. 启动/登录 New API，确认版本 ≥ v1.0.0-rc.50。
2. 插件管理上传 `plugins/qianfan-tokenplan/1.0.0/plugin.js`，启用。
3. 创建类型 61 渠道，选择本插件，填真实专属 Key，勾选模型。
4. 渠道测试：应返回 200；若返回 403 `model_not_supported`，换模型。
5. 用 OpenAI SDK 调 `/v1/chat/completions`，用 Codex 调 `/v1/responses`，用 Claude Code 调 `/v1/messages`。
6. 查看 New API 日志中的 prompt/completion tokens，确认来自上游 `usage`。
7. 故意填错 Key，确认返回 401 且渠道按 New API 的策略自动禁用；改回正确 Key 后手动启用。

## 7. 修改插件

1. 新建版本目录：`plugins/qianfan-tokenplan/<new-version>/plugin.js`。
2. 更新 `meta.version`。
3. 更新 `README.md` / `README.zh-CN.md` / `CHANGELOG.md`；如变化涉及渠道设置、模型、接口或计费，必须同步。
4. 运行 `npm test`。
5. 如果新增 hook、路由或配置项，先查 `pluginkit/v1.md` 和 `v1.schema.json`，确认宿主支持。
6. 用官方 schema 重新校验；如果官方 schema 更新，替换 `tests/contract/v1.schema.json` 并注明来源。

不要修改已发布版本目录，否则同一 `key + version` 的源码会漂移，宿主/市场无法做完整性校验。

## 8. 调试

- 插件编译失败：看 New API 插件详情的错误行；常见原因是未知字段、路由 converter 与 `incoming_path` 不匹配、`channelConfig` 的 URL 字段非法。
- 请求 404：先确认渠道 Base URL 只到 `/v2/tokenplan/personal`，Anthropic 地址只到 `/anthropic/tokenplan/personal`。
- 错误映射不符合预期：用 `tests/hooks.test.mjs` 的 `errorFor` 模式补一个用例，再改 `mapError`。
- 流式计费异常：确认「流式请求返回用量」开启，确认上游返回了带 `usage` 的 chunk。
- 不要打印 API Key；日志里只保留 plugin key、channel id、错误 code。

## 9. 代码风格

- 插件文件保持 ES2017 兼容语法，不依赖宿主未声明的全局对象。
- 只使用常量与纯函数；不要新增模块级可变状态。
- 错误信息同时提供 `zh` 和 `en`。
- 新增上游 code 时，先确认官方文档，再补映射和测试。

## 10. 发布检查清单

- [ ] `npm test` 全绿
- [ ] 官方 JSON Schema 校验通过
- [ ] 真实 New API 实例上完成渠道测试和三条协议各一条请求
- [ ] `CHANGELOG.md` 的 `plugin`/`version` 与插件一致
- [ ] 文档中的 URL、模型名、字段名没有过期
- [ ] 计算并记录 `plugin.js` 的 SHA-256（如需在文档中给出）
- [ ] 提交并打 tag（如果发布到市场）
