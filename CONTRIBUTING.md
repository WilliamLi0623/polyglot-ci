# Contributing

## Development setup

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run bundle-action
```

## Pull Requests

- Add or update tests for behavior changes.
- Keep generated `action-dist/` synchronized with `src/action.ts`.
- Explain provider, permission, or release-workflow changes in the Pull Request body.
- Do not include real API keys or private repository content in tests, fixtures, logs, or screenshots.

## Translation safety

Model output is untrusted. Changes must preserve protected tokens and must fail closed when structural validation cannot prove the output is safe to write.
