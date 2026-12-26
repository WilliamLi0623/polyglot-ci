# Changelog

All notable changes to Polyglot CI are documented here.

## [0.5.1] - 2026-12-26

### Fixed

- Updated public CI and Release workflows to Node 24-compatible checkout and setup-node actions.

## [0.5.0] - 2026-12-26

### Added

- JSON locale segmentation by JSON Pointer paths.
- JSON placeholder protection and structure-preserving translation output.
- Automatic JSON format selection in CLI and GitHub Action translation mode.

## [0.4.0] - 2026-12-26

### Added

- Glossary parsing with do-not-translate terms and language-specific terminology.
- Glossary instructions passed to all provider adapters.
- Character-based token and cost estimator exposed through the CLI.

## [0.3.0] - 2026-12-26

### Added

- Public repository release preparation with issue templates, Pull Request template, CODEOWNERS, configuration documentation, and repository metadata.
- Published Action bundle and public CI verification path.

## [0.2.0] - 2026-12-26

### Added

- Anthropic Messages API and Gemini `generateContent` provider adapters.
- Provider factory selection for OpenAI-compatible, Anthropic, Gemini, and Ollama-compatible endpoints.
- Provider adapter tests with protected-token validation.

## [0.1.0] - 2026-12-25

### Added

- Incremental Markdown and MDX segmentation with protected code, links, expressions, and JSX.
- Translation Manifest planning with reuse, conflict, and deletion detection.
- OpenAI-compatible translation with protected-token validation.
- Retry and exponential backoff for transient provider failures.
- Provider input and output character budgets.
- GitHub Action modes for planning, translation, Pull Requests, and Release body updates.
- Project maintenance files, CI, security guidance, and a committed Action bundle.

