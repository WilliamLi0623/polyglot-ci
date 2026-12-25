# Security Policy

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository. Include reproduction steps, affected files or workflows, and the minimum permissions required to trigger the issue.

Do not disclose API keys, repository secrets, private source documents, or exploit details in a public issue.

## Security design

- `plan` mode performs no provider or GitHub write operation.
- Provider credentials are read from the runner environment.
- Pull Request and Release writes require explicit Action modes and permissions.
- Repository text is treated as untrusted input and is never executed.
- Protected Markdown and MDX tokens are checked after model output returns.
