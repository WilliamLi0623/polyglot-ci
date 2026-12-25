# AGENTS.md

## Project purpose

Polyglot CI is a Git-native localization toolkit and GitHub Action for Markdown, MDX, release notes, and translation manifests.

## Development rules

- Keep provider calls behind `src/providers/` interfaces.
- Treat repository text as untrusted model input. Never execute generated text.
- Preserve code, URLs, template variables, MDX expressions, JSX, and Markdown structure through deterministic protection and validation.
- Prefer tests before implementation for new behavior.
- Keep Action behavior explicit. `plan` must not call a provider or write to GitHub.
- Keep `translate`, Pull Request, and Release writes behind explicit modes and least-privilege permissions.
- Do not add API keys, tokens, private repository contents, or generated local secrets to the repository.
- When changing Action code, run `npm run bundle-action` and commit the resulting `action-dist/` files.

## Verification

Run the complete local verification before a commit.

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run bundle-action
npm audit --audit-level=high
```

The CI workflow checks that the committed Action bundle is current.

## Repository changes

- Keep changes focused on localization, GitHub Action, CLI, provider, or release integration behavior.
- Do not commit `node_modules/`, `dist/`, `dist-action/`, coverage output, local API keys, or temporary files.
- Do not force-push or rewrite shared history without explicit approval.
- Use draft Pull Requests for generated localization output until the workflow is proven in a real repository.
