---
changelogVersion: 1
plugin: "qianfan-tokenplan"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.0]

### Added

- Serve OpenAI Chat Completions, OpenAI Responses and Anthropic Messages on a type 61 plugin channel.
- Use the Token Plan personal dedicated key and native plan endpoints.
- Add `stream_options.include_usage` to streaming Chat requests so New API can bill from upstream usage.
- Add a missing `anthropic-version` header for Anthropic requests.
- Map Token Plan error codes to actionable Chinese or English client errors without treating a temporary internal error as an invalid key.
- Document installation, channel setup, client configuration, troubleshooting and the personal-plan usage limits.
