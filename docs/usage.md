# 使用说明：在 New API 中接入千帆 Token Plan 个人版

本文面向 New API 管理员，介绍如何安装插件、创建渠道、配置价格、接入客户端和排查错误。

> **合规提示（请先阅读）**
>
> 千帆 Token Plan 个人版仅限在兼容的 AI 编程工具和智能体工具中交互式使用，官方明确禁止用于自动化脚本、自定义应用程序后端或任何非交互式批量调用。通过 New API 对外提供 API、多人共享或用于后台服务，可能被上游视为违规，导致订阅暂停或 API Key 封禁。
>
> 本插件只做协议接入，不改变上游鉴权、额度和风控。请只在自己拥有订阅的账号上、按上游允许的方式使用。详见文末「合规与免责声明」。

## 1. 前置条件

| 项 | 要求 |
| --- | --- |
| New API | v1.0.0-rc.50 及以上；建议 v1.0.0-rc.52 及以上 |
| 权限 | Root 或具备插件管理、渠道管理权限的管理员 |
| 百度智能云账号 | 已订阅 Token Plan 个人版，并能在「我的订阅」看到专属 API Key |
| 网络 | New API 服务器能访问 `qianfan.baidubce.com`（HTTPS） |
| 可选 | 能修改模型价格、创建 API 令牌 |

如果 New API 的插件页面不存在或返回 403，先确认版本和账号角色。旧版本不支持 `meta.relay`，上传时会提示未知字段。

## 2. 获取 Token Plan 专属 API Key

1. 登录百度智能云千帆控制台，进入 **Token Plan 个人版** 概览页，完成套餐订阅。
2. 打开 **我的订阅**，复制 **专属 API Key**。
3. 确认复制的是 Token Plan 专属 Key，而不是普通千帆 API Key。普通 Key 调用 Token Plan 地址会返回 `token_plan_person_api_key_required`。

专属 Key 通常以 `bce-v3/` 开头。不要加 `Bearer ` 前缀，不要加引号。

不要把专属 Key 发到公开聊天、工单或截图；如果怀疑泄露，立即在「我的订阅」重新生成，并更新所有使用该 Key 的渠道。

## 3. 安装插件

以 Root 身份打开 **插件管理**（一般是 `/task-plugins`），确认插件总开关已启用。

### 方式 A：上传本地文件（推荐）

1. 在仓库中取 `plugin/plugin.js`。
2. 在插件管理页选择「上传插件」→「本地文件」或「粘贴源码」。
3. 检查插件信息：名称「千帆 Token Plan 个人版」，版本 `1.0.0`，类型显示为「插件」。
4. 保存并启用。

### 方式 B：从社区插件市场安装

插件发布到 <https://www.newapi.ai/zh/community> 后，可以在插件市场按名称安装；也可以从插件页复制安装地址，在插件管理的「从 URL 导入」中使用。市场按版本标签读取 `plugin/plugin.js`，并显示版本和更新记录。

从 URL 导入不会做市场索引那样的哈希校验。建议优先上传本地文件，并用 `Get-FileHash plugin.js -Algorithm SHA256`（Linux/macOS 用 `sha256sum plugin.js`）与仓库提交比对。不要从不可信镜像导入插件源码。

### 安装后的检查

- 插件列表显示「已注册」，而不是「编译失败」。
- 插件详情里能看到「渠道」标记，说明 provider 部分被识别。
- 升级或替换版本后，已绑定渠道继续使用原插件 key；关闭插件会让渠道不可用。

## 4. 创建渠道

1. 打开 **渠道**，点击 **创建渠道**。
2. 在提供商选择窗口选择 **插件 / 任务插件（类型 61）**。
3. 插件选择 **千帆 Token Plan 个人版**。
4. 按下表填写。

| 字段 | 填写 | 说明 |
| --- | --- | --- |
| 名称 | 自定义，例如 `千帆 Token Plan` | 仅显示用 |
| API 地址 | 留空，或 `https://qianfan.baidubce.com/v2/tokenplan/personal` | 不要包含 `/chat/completions`、`/responses` 或 `/v1`；留空时宿主会用插件默认地址 |
| 密钥 | 专属 API Key | 多账号可一行一个；不要加 `Bearer`；不要填 New API 令牌 |
| 模型 | 从列表勾选，或点「获取模型」/「填入默认模型」 | 「获取模型」会调用插件 `/v1/models` 拉取当前套餐列表；见第 5 节 |
| 分组 | 按需要选择 | 默认 `default` |
| 优先级 / 权重 | 按需要 | 多渠道路由时使用 |
| 插件设置 → Anthropic 协议地址 | 保持默认 | `https://qianfan.baidubce.com/anthropic/tokenplan/personal`；使用反向代理时再改 |
| 插件设置 → 错误提示语言 | 中文或 English | 影响客户端看到的错误提示 |
| 插件设置 → 流式请求返回用量 | 开启 | 让上游在流式 Chat 的最后一个 chunk 返回 `usage` |

5. 保存渠道。
6. 在渠道列表点「测试」。测试会向千帆发一条真实的小请求，消耗少量套餐额度。

> 测试失败不一定是配置错误：如果模型是仅积分制模型而套餐是 Token 制，会返回 `model_not_supported`；换一个套餐支持的模型再测。

### 多条 Key

一个渠道可以按行放多个百度账号的专属 Key。New API 会按多 Key 渠道的规则轮询和重试。请确认每个 Key 对应的账号都已订阅，并且这种用法符合上游条款。

### 只开放部分协议

默认三条对话路由都开启；`/v1/models` 是常开的管理路由。如果你的客户端只用 OpenAI Chat，可以在渠道详情里关闭 `/v1/responses` 和 `/v1/messages`，减少误用面。New API rc.52 起支持按渠道开关各条插件路由。

## 5. 模型与套餐

插件默认列出以下模型参数。这是官方文档与实测 `/models` 的并集，作为渠道默认值。

| 模型参数 | 模型 | 说明 |
| --- | --- | --- |
| `qianfan-code-latest` | 控制台选择的模型 | 实际模型由 Token Plan 详情页的模型选择列表决定；实测可解析到 `deepseek-v4-pro` |
| `glm-5.4` | GLM-5.4 | 实测 `/models` 可见且可调用 |
| `glm-5.3` | GLM-5.3 | 通用 |
| `glm-5.3-flash` | GLM-5.3-Flash | 通用 |
| `glm-5.2` | GLM-5.2 | 实测 `/models` 可见；以套餐为准 |
| `glm-5.1` | GLM-5.1 | 实测 `/models` 可见且可调用 |
| `deepseek-v4-pro` | DeepSeek-V4-Pro | 实测 `/models` 可见；以套餐为准 |
| `deepseek-v4-pro-0813` | DeepSeek-V4-Pro 正式版 | 官方标注即将下线，请关注控制台 |
| `deepseek-v4.1-flash` | DeepSeek-V4.1-Flash | 实测 `/models` 可见且可调用 |
| `deepseek-v4.1-flash-1017` | DeepSeek-V4.1-Flash-1017 | 仅积分制（官方文档） |
| `deepseek-v4-flash-0731` | DeepSeek-V4-Flash-0731 | 实测 `/models` 可见；以套餐为准 |
| `ernie-5.5-flash-preview` | ERNIE-5.5-Flash-Preview | 仅积分制（官方文档） |
| `ernie-light-dt-1.0` | ERNIE-Light-DT-1.0 | 仅积分制（官方文档） |
| `unlimited-ocr-2` | Unlimited-OCR-2 | 仅积分制；文档解析场景 |

> 模型范围和可用性以千帆控制台、`GET /v1/models` 和官方文档为准。渠道里点「获取模型」会通过插件的 `/v1/models` 路由拉取当前套餐的真实列表，并把 `qianfan-code-latest` 补到最前面；如果抓取失败，仍可使用上面的默认列表。套餐升级或模型上下线后，建议重新抓取，必要时升级插件版本。

使用 `qianfan-code-latest` 时，先在 Token Plan 详情页选好模型；否则上游可能拒绝或调用到非预期模型。

## 6. 设置价格与计费

New API 需要为渠道提供的模型配置价格，否则请求可能因未定价失败。

1. 打开 **模型价格** / **计费配置**。
2. 为第 5 节勾选的每个模型设置倍率或价格。
3. 保存后回到渠道测试。

计费建议：

- **个人自用**：把模型价格设为 0 或一个名义倍率，仅使用 New API 的协议转换、路由和日志。真正的额度由千帆套餐扣减。
- **团队共用**：先确认上游条款允许，再设置内部倍率用于分摊。New API 的额度不是千帆积分，不要试图用倍率精确复刻积分消耗。
- **流式计费**：保持「流式请求返回用量」开启；如果关闭，New API 会退回到估算逻辑，账单可能与上游 `usage` 有偏差。

## 7. 客户端接入

下面假设 New API 地址是 `http://127.0.0.1:3000`，令牌是 `sk-...`，模型是 `glm-5.3`。请替换成实际值。

### 7.1 OpenAI 兼容客户端

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "glm-5.3",
    "messages": [{"role": "user", "content": "你好"}]
  }'
```

Python OpenAI SDK：

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:3000/v1",
    api_key="sk-...",
)
resp = client.chat.completions.create(
    model="glm-5.3",
    messages=[{"role": "user", "content": "你好"}],
)
print(resp.choices[0].message.content)
```

Cherry Studio、Open WebUI、NextChat 等工具：Base URL 填 `http://127.0.0.1:3000/v1`，API Key 填 New API 令牌，模型选择渠道里勾选的模型或它的映射别名。

### 7.2 Claude Code / Anthropic 协议

Claude Code 的 `settings.json`：

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:3000",
    "ANTHROPIC_AUTH_TOKEN": "sk-...",
    "ANTHROPIC_MODEL": "glm-5.3",
    "ANTHROPIC_SMALL_FAST_MODEL": "glm-5.3",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1"
  }
}
```

说明：

- `ANTHROPIC_BASE_URL` 只填 New API 根地址，不要带 `/v1`；Claude Code 会自己拼接 `/v1/messages`。
- 如果客户端写死 Claude 模型名，可以在渠道里配置模型映射，例如 `claude-sonnet-4-5` → `glm-5.3`。
- 某些 Anthropic beta 参数千帆可能不支持；遇到 400 时先关闭对应的 beta 功能。

### 7.3 Codex / Responses 协议

Codex 等使用 OpenAI Responses 的客户端：

```toml
model = "glm-5.3"
model_provider = "newapi"

[model_providers.newapi]
name = "New API"
base_url = "http://127.0.0.1:3000/v1"
env_key = "NEWAPI_API_KEY"
wire_api = "responses"
```

确保渠道的 `/v1/responses` 路由处于开启状态。如果客户端写死 `gpt-5-codex` 等模型名，用渠道模型映射转到千帆模型。

## 8. 排障

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 插件页面没有本插件 | 未上传、未启用、版本不兼容 | 重新上传 `plugin.js`；确认 New API ≥ rc.50 |
| 上传提示未知字段 `relay` | New API 太旧，不支持提供商插件 | 升级到 rc.50+，建议 rc.52+ |
| 渠道保存失败，提示 API Key 格式 | Key 带了 `Bearer`、空格、URL，或用了 `sk-` 令牌 | 只粘贴专属 Key 本身 |
| 401 `token_plan_person_api_key_required` | 用了普通千帆 Key | 到「我的订阅」复制 Token Plan 专属 Key |
| 401 `invalid_iam_token` / `invalid_api_key` | Key 错误、被删、复制不完整 | 重新复制；确认没有换行截断 |
| 401 `subscription_expired` | 订阅过期 | 控制台续费 |
| 403 `no_subscription` | 账号未订阅个人版 | 先订阅；确认 Key 属于该账号 |
| 403 / 400 `model_not_supported` | 模型不在套餐范围；Token 制用了仅积分制模型 | 换模型；或升级到积分制套餐 |
| 429 `token_quota_exceeded` | 本月额度用完 | 等下一个周期，或控制台升级套餐 |
| 429 `token_plan_person_rate_limit_exceeded` | 并发/频率过高 | 降低并发，检查是否被自动化脚本高频调用 |
| 404，提示检查 Base URL | 渠道 API 地址填了 `/v1`、`/chat/completions` 或完整路径 | 只保留 `https://qianfan.baidubce.com/v2/tokenplan/personal` |
| Claude 客户端 404，OpenAI 客户端正常 | Anthropic 协议地址被清空或填错 | 恢复默认 `https://qianfan.baidubce.com/anthropic/tokenplan/personal` |
| 渠道测试失败，但客户端可用 | 测试用的模型不在套餐或控制台选择未设置 | 换测试模型；或设置 `qianfan-code-latest` 的控制台模型 |
| 流式请求计费为 0 或明显偏低 | 上游没有返回 usage | 开启「流式请求返回用量」；检查上游是否支持 `stream_options` |
| 渠道余额显示为空 | 插件没有实现余额查询 | 到千帆控制台「我的订阅」查看剩余额度 |
| 请求返回 `model_price_error` 或未定价 | New API 缺少模型价格 | 在模型价格页为对应模型设置价格 |
| 「获取模型」看不到某个新模型 | 上游新增模型，但插件默认列表尚未更新；宿主可能按默认列表过滤 | 升级插件，或在渠道里手动添加模型名 |

### 查看日志

New API 的调用日志会显示请求模型、渠道、prompt/completion tokens 和错误。插件返回的错误会带 `code`，例如 `token_quota_exceeded`，便于和上游对照。

如果错误信息是英文，检查渠道插件设置里的「错误提示语言」。

## 9. 升级、禁用与卸载

- **升级插件**：上传新版本 `plugin.js`，激活后检查渠道是否仍绑定同一个插件 key。插件默认地址变化不会自动修改已有渠道。
- **禁用插件**：会让绑定该插件的渠道停止工作；正在进行的请求可能失败。先在渠道里切走流量。
- **卸载**：删除插件前先删除或改绑渠道。
- **回滚**：在插件详情里切换到旧版本；渠道继续使用旧版本的路由。

## 10. 常见问题

**Q：能查剩余额度吗？**

A：不能。截至本文档更新时，千帆没有公开的 Token Plan 余额查询接口。请在控制台「我的订阅」查看。

**Q：能同时用多个百度账号吗？**

A：可以按行放多个 Key，但每个账号限购一个个人版套餐，且多人共享是否符合上游条款需要自行确认。

**Q：支持企业版吗？**

A：不支持。企业版 Base URL 是 `/v2/tokenplan/team` 和 `/anthropic/tokenplan/team`，模型和 Key 也不同。

**Q：为什么模型列表里有「仅积分制」，我的 Token 制套餐调用失败？**

A：这是上游的套餐限制。插件如实保留上游的 `model_not_supported`，并提示切换模型或升级套餐。

**Q：New API 扣的额度和千帆积分是一回事吗？**

A：不是。New API 按自己的倍率扣用户额度，千帆按套餐 Token/积分扣减。两者只能近似对应。

**Q：能在公网多人共享吗？**

A：技术上可以，但很可能违反 Token Plan 个人版「仅限交互式使用、禁止应用后端/自动化」的条款。请先阅读上游协议并自行承担风险。

## 11. 合规与免责声明

千帆《使用须知》原文要点：

> 禁止API调用：Token Plan 个人版仅限在兼容的 AI 编程工具和智能体工具中交互式使用，不可用于自动化脚本、自定义应用程序后端或任何非交互式批量调用场景。将套餐 API Key 用于允许范围之外的调用将被视为违规或滥用，可能导致订阅暂停或 API Key 被封禁。

来源：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>

本项目：

- 不是百度官方项目，也不受百度背书；
- 不提供、不转售、不共享任何 API Key 或订阅；
- 不承诺上游额度、模型或接口长期不变；
- 不承担因违反上游条款导致的封禁、停机或数据损失责任。

请只在你拥有合法授权的账号和场景中使用。

## 12. 发布到社区插件市场

更完整的仓库、标签和拒绝原因说明见[社区市场发布](marketplace.md)。

前提：

- 使用 GitHub 账号 `@pucong` 登录 <https://www.newapi.ai/zh/community>；账号必须绑定 GitHub，且邮箱已验证（页面显示「无邮箱」时先在账号设置里添加并验证邮箱）。
- 仓库必须是 `@pucong` 名下的 **公开** GitHub 仓库（组织仓库暂不接受）。
- 本插件要求 `plugin.js`、`README.md`、`CHANGELOG.md` 位于仓库的 `plugin/` 目录。

发布参数：

| 项 | 值 |
| --- | --- |
| `meta.key` | `pucong_qianfan-tokenplan` |
| `meta.version` | `1.0.0` |
| 标签 | `plugin/v1.0.0` |
| 提交路径 | `pucong/new-api-qianfan-tokenplan-plugin/plugin` |

步骤：

1. 用最新版 New API 本地校验：`new-api plugin lint plugin/plugin.js`、`new-api plugin test plugin/plugin.js --fixture tests/fixture.json`、`npm test`。
2. 在 GitHub 创建公开仓库，提交代码，打标签 `plugin/v1.0.0`，推送分支和标签。标签版本必须等于 `meta.version`。
3. 打开社区账号页的「提交插件」，填写 `pucong/new-api-qianfan-tokenplan-plugin/plugin` 并提交。
4. 站点按标签读取文件；插件页会显示已发布或拒绝原因、文件和行号。
5. 以后发新版本：改 `meta.version`，用新版本内容替换 `CHANGELOG.md`，提交后打 `plugin/v<新版本>` 标签；已发布的标签不要移动。

当前本地仓库的 remote 是 Gitee；推 GitHub 前需要新增 remote（示例，仓库名不同请替换）：

```bash
git remote add github https://github.com/pucong/new-api-qianfan-tokenplan-plugin.git
git push github master
git tag plugin/v1.0.0
git push github plugin/v1.0.0
```

推送前确认 GitHub 仓库是公开的，且标签打在包含 `plugin/plugin.js`、`plugin/README.md`、`plugin/CHANGELOG.md` 的提交上。

如果仓库名或目录不同，同步修改 `meta.author.url`、`meta.website` 和提交路径。

## 13. 参考

- Token Plan 个人版：<https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6>
- 快速开始：<https://cloud.baidu.com/doc/qianfan/s/kmracfgi2>
- 使用须知：<https://cloud.baidu.com/doc/qianfan/s/mmt8h5mfp>
- 千帆文本生成 API：<https://cloud.baidu.com/doc/qianfan-api/s/wmwbl48n4>
- New API 插件管理：<https://docs.newapi.pro/zh/docs/guide/feature-guide/admin/task-plugins>
- New API 渠道管理：<https://docs.newapi.pro/zh/docs/guide/feature-guide/admin/channel>
