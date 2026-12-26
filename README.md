# Polyglot CI

Release-aware, Git-native localization for GitHub repositories.

[![CI](https://github.com/WilliamLi0623/polyglot-ci/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/WilliamLi0623/polyglot-ci/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/WilliamLi0623/polyglot-ci)](https://github.com/WilliamLi0623/polyglot-ci/releases)
[![License](https://img.shields.io/github/license/WilliamLi0623/polyglot-ci)](LICENSE)

## Current release

The current release supports Markdown, MDX, and JSON locale files, headings, paragraphs, list items, table cells, protected inline code, link destinations, MDX expressions, JSX nodes, translation manifests, incremental planning, OpenAI-compatible, Anthropic, Gemini, and Ollama-compatible providers, and GitHub Action write modes.

The CLI and Action can run explicit OpenAI-compatible translation. The Action can write a working tree, create or update a translation Pull Request, and update managed sections of a GitHub Release body.

## Local usage

```bash
npm install
npm test
npm run typecheck
npm run build
npm run bundle-action
node dist/src/cli.js plan README.md --language ja
node dist/src/cli.js plan --config .i18n.yml
OPENAI_API_KEY=... node dist/src/cli.js translate README.md --target README.ja.md --language ja --model your-model
```

The CLI prints a machine-readable plan. Unchanged segments can be connected to a committed Manifest in a later step.

`translate` writes the target file only when explicitly invoked. Add `--manifest path/to/manifest.json` to persist the source and translation hashes. The provider URL can be overridden with `--base-url`, and the key environment variable with `--api-key-env`.

Estimate a run before calling a provider.

```bash
node dist/src/cli.js estimate --input-characters 4000 --output-characters 2000 --target-languages 2 --input-rate 1 --output-rate 2
```

## GitHub Action plan mode

```yaml
name: Localization plan

on:
  pull_request:
    paths:
      - 'README.md'
      - 'docs/**/*.md'
      - 'docs/**/*.mdx'

permissions:
  contents: read

jobs:
  plan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: WilliamLi0623/polyglot-ci@v0
        with:
          mode: plan
          source: README.md
          language: ja
```

Plan mode performs no network calls and requires no model secret. Translate mode calls the configured OpenAI-compatible endpoint and writes the target file in the runner workspace.

```yaml
- uses: WilliamLi0623/polyglot-ci@v0
  with:
    mode: translate
    source: README.md
    target: README.ja.md
    language: ja
    model: your-model
    manifest: .i18n/README.ja.json
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

To let the Action create or update a translation PR, set the output mode and token explicitly.

```yaml
permissions:
  contents: write
  pull-requests: write

- uses: WilliamLi0623/polyglot-ci@v0
  with:
    mode: translate
    source: README.md
    target: README.ja.md
    language: ja
    model: your-model
    output-mode: pull-request
    github-token: ${{ github.token }}
    branch: bot/i18n-ja
    manifest: .i18n/README.ja.json
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

Release mode updates only Polyglot CI managed sections inside an existing GitHub Release body. Prepare a JSON file such as `release-sections.json`.

```json
[
  { "language": "ja", "heading": "日本語", "content": "更新内容。" },
  { "language": "zh-CN", "heading": "简体中文", "content": "更新内容。" }
]
```

Then run the Action on a `release` event with `contents: write`, `mode: release`, `release-sections: release-sections.json`, and `github-token: ${{ github.token }}`. The managed sections are marked with `polyglot-ci:<language>:start` and `end` comments, so repeated runs are idempotent.

## Configuration preview

```yaml
source_language: en
target_languages:
  - ja
  - zh-CN
provider:
  type: openai-compatible
  model: your-model
  base_url: https://example.test/v1
files:
  - source: README.md
    target: README.{lang}.md
translation:
  incremental: true
  preserve_code_blocks: true
output:
  mode: pull-request
```

Provider credentials are intentionally read from the process environment in a later integration step and are never stored in this file.
