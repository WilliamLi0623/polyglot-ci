# Configuration

Polyglot CI reads `.i18n.yml` when the CLI or Action receives a `config` path.

```yaml
source_language: en
target_languages:
  - ja
  - zh-CN
provider:
  type: openai-compatible
  model: your-model
  base_url: https://api.example.test/v1
  api_key_env: OPENAI_API_KEY
  max_attempts: 3
  retry_base_delay_ms: 500
  max_input_characters: 120000
  max_output_characters: 120000
files:
  - source: README.md
    target: README.{lang}.md
translation:
  incremental: true
  preserve_code_blocks: true
  preserve_links: true
output:
  mode: pull-request
  branch: bot/i18n
```

Supported provider types are `openai-compatible`, `openai`, `ollama`, `anthropic`, and `gemini`.

Provider credentials stay in the runner environment. They are never stored in `.i18n.yml`.
