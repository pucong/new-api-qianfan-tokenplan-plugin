# 发布到 New API 社区插件市场

本文说明如何把本插件提交到 <https://www.newapi.ai/zh/community>。社区市场从作者公开 GitHub 仓库的**版本标签**读取插件，网关再从市场安装。

## 1. 当前发布参数

| 项 | 值 |
| --- | --- |
| `meta.key` | `pucong_qianfan-tokenplan` |
| `meta.version` | `1.0.0` |
| 版本标签 | `plugin/v1.0.0` |
| 提交路径 | `pucong/new-api-qianfan-tokenplan-plugin/plugin` |
| 发布文件 | `plugin/plugin.js`、`plugin/README.md`、`plugin/README.zh-CN.md`、`plugin/CHANGELOG.md`、`plugin/CHANGELOG.zh-CN.md` |

如果 GitHub 仓库名或目录不同，同步修改 `meta.author.url`、`meta.website`、README 中的路径和实际提交路径。

## 2. 前置条件

- 社区账号已用 GitHub `@pucong` 登录，且**邮箱已验证**。账号页显示「无邮箱（通过 GitHub 注册）」时，先在账号设置里添加并验证邮箱；否则可能无法提交。
- GitHub 仓库必须是 `@pucong` 名下的**公开**仓库；组织仓库暂不接受。
- `meta.key` 必须以 `pucong_` 开头，且第一次发布后不能改。当前 key 长度 24，符合网关 30 字符上限。
- `meta.version` 必须与标签的版本号一致。

## 3. 文件和标签布局

```text
new-api-qianfan-tokenplan-plugin/
├── plugin/
│   ├── plugin.js
│   ├── README.md
│   ├── README.zh-CN.md
│   ├── CHANGELOG.md
│   └── CHANGELOG.zh-CN.md
├── tests/
└── docs/
```

- `plugin.js` 在子目录 `plugin/`，所以提交路径是 `owner/repo/plugin`，标签是 `plugin/v1.0.0`。
- `README.md` 和 `CHANGELOG.md` 必须与 `plugin.js` 同目录，且在打标签的提交里。
- README 不能有 HTML 和图片；CHANGELOG 只写当前版本，分类只用 Added/Changed/Deprecated/Removed/Fixed/Security/Migration。

## 4. 首次提交流程

1. 本地校验：

   ```bash
   npm install
   npm test
   new-api plugin lint plugin/plugin.js
   new-api plugin test plugin/plugin.js --fixture tests/fixture.json
   ```

   `new-api` 用最新版 Windows `.exe` 或 Docker `calciumion/new-api:latest`；`plugin lint` 正常会输出 `plugin pucong_qianfan-tokenplan@1.0.0 is valid`。

   本次已用 v1.0.0-rc.52 Windows exe 验证：lint 通过，fixture 11/11 通过。

2. 在 GitHub 创建公开仓库 `new-api-qianfan-tokenplan-plugin`，推送代码。
3. 在包含上述文件的提交上打标签并推送：

   ```bash
   git tag plugin/v1.0.0
   git push github plugin/v1.0.0
   ```

   标签必须指向包含 `plugin/plugin.js`、`plugin/README.md`、`plugin/CHANGELOG.md` 的提交。

4. 打开 <https://www.newapi.ai/zh/community>，在「提交插件」填写：

   ```text
   pucong/new-api-qianfan-tokenplan-plugin/plugin
   ```

5. 站点按标签读取文件并检查；插件页会显示「已发布」或拒绝原因、文件和行号。

## 5. 发布新版本

1. 修改 `plugin/plugin.js`，提升 `meta.version`（例如 `1.1.0`）。
2. 用新版本内容重写 `plugin/CHANGELOG.md` 和 `plugin/CHANGELOG.zh-CN.md`，只保留这个版本。
3. 如果渠道设置、模型、接口或计费有变化，同步更新 README。
4. 提交，打 `plugin/v1.1.0` 标签并推送；市场会自动检查新标签（约每小时一次，作者也可以在插件页手动触发）。
5. 已发布的标签不要移动；修复已发布版本要发新版本。

## 6. 常见拒绝原因

| 原因 | 处理 |
| --- | --- |
| `not_found` | 标签提交里没有提交路径下的 `plugin.js` |
| `meta_unreadable` | `meta` 不是纯字面量（用了变量、函数、展开或模板字符串） |
| `version_mismatch` | `meta.version` 与标签版本不一致 |
| `key_invalid` / `key_prefix` | key 不是 `pucong_` 开头或超过 30 字符 |
| `key_changed` | 改动了首次发布的 key |
| `readme_missing` / `readme_invalid` | README 缺失或违反格式（HTML、图片、首行不是 H1 等） |
| `changelog_missing` / `changelog_invalid` | CHANGELOG 缺失、front matter 不匹配或分类错误 |
| `content_changed` | 移动了已发布标签；改为发新版本 |
| `fetch_failed` | GitHub 临时错误，站点会重试 |

## 7. 当前 remote 与后续推送

本仓库当前同时配置了 `origin`（Gitee）和 `github`（GitHub）；`master` 与 `plugin/v1.0.0` 已推送到两边。如果从其他克隆继续发版本：

```bash
git push github master
git tag plugin/v1.1.0
git push github plugin/v1.1.0
git push origin master
git push origin plugin/v1.1.0
```

推送前确认仓库公开、标签正确，并得到仓库所有者确认。

## 8. 参考

- 社区市场：<https://www.newapi.ai/zh/community>
- 插件规范：<https://github.com/QuantumNous/new-api/tree/main/pluginkit>
- 插件开发技能：<https://github.com/QuantumNous/skills>
