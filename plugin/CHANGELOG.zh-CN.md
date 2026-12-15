---
changelogVersion: 1
plugin: "pucong_qianfan-tokenplan"
version: "1.0.0"
locale: "zh-CN"
---
# Changelog

## [1.0.0]

### Added

- 在类型 61 插件渠道上支持 OpenAI Chat Completions、OpenAI Responses 和 Anthropic Messages。
- 通过 `GET /v1/models` 读取套餐当前模型，并保留 `qianfan-code-latest`；默认列表是官方文档与实测个人套餐的并集。
- 使用 Token Plan 个人版专属 Key 和套餐原生地址。
- 为流式 Chat 请求添加 `stream_options.include_usage`，让 New API 能按上游用量计费。
- 为 Anthropic 请求补上缺失的 `anthropic-version`。
- 把 Token Plan 错误码映射成可操作的中文或英文提示，并避免把临时内部错误误判为 Key 失效。
- 提供安装、渠道设置、客户端配置、排障和个人版使用限制文档。
