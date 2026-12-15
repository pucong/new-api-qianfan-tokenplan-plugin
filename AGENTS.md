# AGENTS.md

本文件给 AI 代理快速理解、修改和维护本项目。人类读者先看 [README.md](README.md)；详细设计、使用和市场规则见 [docs/](docs/)。

## 1. 项目是什么

把 **百度千帆 Token Plan 个人版** 接成 **New API provider plugin**（提供商插件）的一个单文件 JavaScript 插件。

- New API 版本：v1.0.0-rc.50+，建议 rc.52+。
- 渠道类型：类型 61（界面叫「插件」/「任务插件」）。
- 不是任务型插件：没有 `buildSubmitRequest`、`parseTaskResult`、`/v1/tasks/<key>`。客户端走 `/v1/chat/completions`、`/v1/responses`、`/v1/messages`。
- 插件只声明 `meta.relay` 路由、透传请求、补 `stream_options.include_usage`、补 `anthropic-version`、映射错误；HTTP、鉴权、重试、计费、日志都由 New API 宿主负责。

## 2. 当前发布状态

| 项 | 值 |
| --- | --- |
| `meta.key` | `pucong_qianfan-tokenplan` |
| `meta.version` | `1.0.0` |
| 当前版本标签 | `plugin/v1.0.0`（指向 `06dd5a0`；市场提交中） |
| 社区提交路径 | `pucong/new-api-qianfan-tokenplan-plugin/plugin` |
| GitHub | https://github.com/pucong/new-api-qianfan-tokenplan-plugin |
| Gitee | https://gitee.com/pucong/new-api-qianfan-tokenplan-plugin |
| 许可证 | AGPL-3.0 |

标签一旦被市场接受就不能移动；修复已发布版本要发新版本、打新标签。`master` 可以继续提交文档/测试，但市场读取的是标签提交。

## 3. 先读哪些文件

按这个顺序读，不要凭记忆改插件：

1. `plugin/plugin.js`：唯一运行时代码，`meta` 和所有 hook。
2. `plugin/README.md` / `plugin/CHANGELOG.md`：市场发布文件，必须与 `plugin.js` 同目录。
3. `docs/upstream-api.md`：千帆 Token Plan 的真实地址、模型、错误码和验证记录。
4. `docs/design.md`：架构、路由、hook、错误映射、计费、限制。
5. `docs/development.md`：开发、测试、官方 CLI、发布流程。
6. `docs/marketplace.md`：社区市场提交规则、标签、拒绝原因。
7. `tests/fixture.json` 和 `tests/*.test.mjs`：现有行为和回归用例。

## 4. 目录结构

```text
new-api-qianfan-tokenplan-plugin/
├── plugin/                     # 市场发布目录（标签读取这里）
│   ├── plugin.js               # 插件实现，单文件 ESM
│   ├── README.md               # 市场用英文说明
│   ├── README.zh-CN.md
│   ├── CHANGELOG.md            # 只写当前版本
│   └── CHANGELOG.zh-CN.md
├── tests/
│   ├── fixture.json            # 官方 new-api plugin test 的 fixture
│   ├── helpers/                # mock 上游、宿主模拟、配置默认值
│   ├── plugin.test.mjs         # schema、清单、源码约束、checkKey
│   ├── hooks.test.mjs          # hook 与错误映射
│   └── e2e.test.mjs            # 本地 mock 端到端
├── scripts/
│   ├── check-source.mjs        # 单文件/无 I/O/大小检查
│   ├── check-release.mjs       # README/CHANGELOG 市场格式检查
│   └── smoke.mjs               # 可选真实上游冒烟
├── docs/
│   ├── design.md
│   ├── usage.md
│   ├── development.md
│   ├── upstream-api.md
│   └── marketplace.md
├── package.json                # 仅测试工具，不是运行时依赖
└── README.md                   # 项目说明（不是市场发布文件）
```

重要：市场只读 `plugin/` 下的 `plugin.js`、`README.md`、`CHANGELOG.md`（以及翻译）；根目录 `README.md` 是项目首页，不能当作市场说明。`AGENTS.md` 是项目级 AI 指南，不放进 `plugin/`，也不参与市场发布检查。

## 5. 架构与请求路径

```text
Client (OpenAI SDK / Codex / Claude Code)
  -> New API: token auth, model mapping, channel selection, billing, logs
  -> plugin/plugin.js (type 61 channel, meta.relay)
  -> Qianfan Token Plan Personal
```

| 客户端路径 | 上游路径 | 说明 |
| --- | --- | --- |
| `POST /v1/chat/completions` | `/chat/completions` | OpenAI Chat；流式请求补 `stream_options.include_usage` |
| `POST /v1/responses` | `/responses` | OpenAI Responses；原样透传 |
| `POST /v1/messages` | Anthropic `/v1/messages` | 缺 `anthropic-version` 时补 `2023-06-01` |
| `GET /v1/models` | `/models` | 渠道页「获取模型」；补 `qianfan-code-latest` 后返回 |

`convertRequest` 返回 `nativeResponse: true`，2xx 响应原样交给对应协议处理器；只有非 2xx 才进 `convertResponse` 做错误映射。不要改成逐事件转换，除非有明确理由并补测试。

## 6. 开发硬约束

- `plugin.js` 必须是**单文件、同步**的 ES 模块：不能用 `import`、`require`、`async/await`、全局 `fetch`、文件系统、环境变量。
- `export const meta = { ... }` 必须是**纯字面量**：只能字符串、数字、布尔、null、数组、对象；不能引用变量、调用函数、用展开或模板字符串，否则市场读不出来。
- `meta.apiVersion` 为 `1`；`meta.key` 必须是 `pucong_` 开头，长度 ≤ 30，只能 `a-z0-9_-`；**首次发布后不能改**。
- `meta.version` 用语义化版本，必须等于标签的版本号。
- 模块作用域不能保存请求数据；所有 hook 只做输入到输出的转换。
- 不发起网络请求、不计算价格、不读取 Key、不打印 Key。Key 由宿主存在渠道里。
- `meta.relay` 非空，所以这是 provider 插件；不要声明 task-only 字段：`fetchMode`、`protocols`、`submitResponseTypes`、`usageSchema`、`usageExamples`、`usageProfiles`、`auth`、`channelTypes`、`upstreams`、`routes`。
- provider 路由使用 `converter: "plugin"` 时，必须同时导出 `convertRequest`、`convertResponse`、`convertStreamEvent`。
- `checkKey` 只做格式检查，不做网络校验；报错对象同时给 `zh` 和 `en`。
- 错误映射必须保留上游状态语义：`{error:{status,type,code,message}}`；不要把临时内部错误误判成 Key 失效。
- 市场 README 不能有 HTML、图片、脚注；CHANGELOG 只写当前版本，分类顺序固定。

## 7. 修改流程

1. 先读 `plugin/plugin.js`、`tests/fixture.json` 和相关测试。
2. 改行为时同时补/改 Node 测试和 `tests/fixture.json`；只改文档不需要动 fixture。
3. 发布新版本才改 `meta.version`；日常文档提交可以不改版本。
4. 更新 `plugin/README.md` / `README.zh-CN.md` / `CHANGELOG.md`（如果设置、模型、接口、计费有变化）。
5. 跑完整校验（见下一节）。
6. 提交前确认工作区没有真实 Key、Token、`.env` 或临时文件。
7. 得到仓库所有者确认后再 commit / tag / push；不要擅自移动已发布标签。

## 8. 校验命令

```bash
npm install
npm test                 # 29 个 Node 测试
npm run check            # 源码约束 + README/CHANGELOG 市场格式
```

官方 New API CLI（最新版，本次用 v1.0.0-rc.52 Windows exe 验证过）：

```bash
new-api plugin lint plugin/plugin.js
new-api plugin test plugin/plugin.js --fixture tests/fixture.json
```

期望输出：

```text
plugin pucong_qianfan-tokenplan@1.0.0 is valid
plugin fixture passed: 11/11 cases
```

`plugin lint` 用真实注册表编译插件；`plugin test` 只重放同步 hook，不发网络请求。

真实上游冒烟（可选，会消耗套餐额度）：

```powershell
$env:QIANFAN_TOKENPLAN_KEY = "bce-v3/..."
npm run smoke
```

不要把真实 Key 写入文件、提交、日志或 issue。

## 9. 发布社区市场规则

前提：

- 仓库必须在 GitHub 用户名 `@pucong` 名下，且是**公开**仓库；组织仓库暂不接受。
- 社区账号已用 GitHub 登录，**邮箱已验证**。
- `meta.key` 以 `pucong_` 开头，首次发布后固定。
- 版本标签必须与 `meta.version` 一致。

布局与标签：

- `plugin.js` 在子目录 `plugin/`，所以提交路径是 `owner/repo/plugin`。
- 标签格式是 `plugin/v<version>`，当前 `plugin/v1.0.0`；不要打 `v1.0.0`（那是根目录插件的格式）。
- 标签提交里必须有 `plugin/plugin.js`、`plugin/README.md`、`plugin/CHANGELOG.md`。翻译文件可选但必须存在。

提交步骤：

1. 跑 `npm test`、`npm run check`、官方 CLI lint/test。
2. 提交 `plugin/` 发布文件，打标签 `plugin/v<version>`，推 GitHub/Gitee。
3. 到 https://www.newapi.ai/zh/community 的「提交插件」填写：
   `pucong/new-api-qianfan-tokenplan-plugin/plugin`
4. 站点按标签读取文件；插件页显示已发布或拒绝原因。
5. 以后发新版本：改 `meta.version`，重写 `CHANGELOG.md`，提交，打 `plugin/v<new>`，推送。

**最常见错误**：仓库路径只填 `pucong/new-api-qianfan-tokenplan-plugin`（根目录）会报「现有的标签都不是版本号：plugin/v1.0.0」。必须填到 `/plugin`。

其他常见拒绝原因：

| 原因 | 处理 |
| --- | --- |
| `not_found` | 标签提交里没有提交路径下的 `plugin.js` |
| `meta_unreadable` | `meta` 不是纯字面量 |
| `version_mismatch` | `meta.version` 与标签版本不一致 |
| `key_invalid` / `key_prefix` | key 不是 `pucong_` 开头或超过 30 字符 |
| `readme_invalid` | README 有 HTML/图片、首行不是 H1 等 |
| `changelog_invalid` | front matter 不匹配、分类错误或版本不对 |
| `content_changed` | 移动了已发布标签；改发新版本 |

详细规则见 [docs/marketplace.md](docs/marketplace.md)。

## 10. 当前插件行为要点

- 默认 14 个模型：`qianfan-code-latest`、`glm-5.4`、`glm-5.3`、`glm-5.3-flash`、`glm-5.2`、`glm-5.1`、`deepseek-v4-pro`、`deepseek-v4-pro-0813`、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`、`deepseek-v4-flash-0731`、`ernie-5.5-flash-preview`、`ernie-light-dt-1.0`、`unlimited-ocr-2`。
- `/v1/models` 上游返回 13 个模型时，插件补 `qianfan-code-latest` 到最前，渠道视图 14 个。
- `qianfan-code-latest` 的实际模型由千帆控制台选择；实测解析为 `deepseek-v4-pro`。
- 流式 Chat 用 `stream_options.include_usage`；如果上游拒绝，渠道设置可关闭。
- Anthropic 请求只补缺失的 `anthropic-version`；客户端已有版本时保留。
- 不实现余额查询：千帆没有公开的 Token Plan 剩余额度接口。
- 仅支持个人版，不支持企业版/按量后付费。

## 11. 已知坑

- 渠道 Base URL 只能到 `/v2/tokenplan/personal`；多写 `/v1` 或 `/chat/completions` 会 404。
- Anthropic 地址是 `https://qianfan.baidubce.com/anthropic/tokenplan/personal`；清空会破坏 Claude 客户端。
- `plugin/` 子目录 + `plugin/v1.0.0` 标签必须配套；只填仓库根会触发市场标签错误。
- 市场要求 README/CHANGELOG 与 `plugin.js` 同目录；不要把它们放回仓库根。
- 修改已发布版本必须升版本、打新标签；不要移动已接受标签。
- 不要提交真实 Key；测试 Key 用完建议轮换。

## 12. 合规

千帆 Token Plan 个人版仅限在兼容的 AI 编程/智能体工具中**交互式**使用，禁止自动化脚本、应用后端、非交互式批量调用。转售、公开共享或生产 API 服务可能违反上游条款，导致订阅暂停或 Key 封禁。

本项目不是百度或 New API 官方项目；按 AGPL-3.0 发布。

## 13. 相关链接

- New API：https://github.com/QuantumNous/new-api
- 插件规范：https://github.com/QuantumNous/new-api/tree/main/pluginkit
- 插件开发技能：https://github.com/QuantumNous/skills
- 社区市场：https://www.newapi.ai/zh/community
- 千帆 Token Plan：https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6
- 千帆使用须知：https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp
