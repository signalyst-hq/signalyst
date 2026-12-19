# Security policy

## Supported versions

Signalyst does not publish versioned releases yet. Security fixes go to the latest `main` branch. If you run Signalyst, update to the latest `main` to get them.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report it privately through GitHub instead:

1. Go to the [Security tab](https://github.com/signalyst-hq/signalyst/security) of signalyst-hq/signalyst.
2. Click **Report a vulnerability**.
3. Describe the problem, the steps to reproduce it and the impact you expect.

Or open a new report directly: https://github.com/signalyst-hq/signalyst/security/advisories/new

We will reply in the advisory, keep you updated while we work on a fix and credit you when it is published, unless you prefer not to be named.

## Security model

Signalyst is built to run on your own computer or server. A few things it does by default:

- The app listens on `127.0.0.1` and only answers requests addressed to localhost, which also blocks DNS rebinding. Serving it on any other address needs `SIGNALYST_ALLOW_REMOTE=1`. If you turn that on, put it behind a reverse proxy with TLS and your own access control.
- Source credentials (API keys and tokens) are encrypted at rest with AES-GCM in the SQLite database, using `SIGNALYST_ENCRYPTION_KEY`. If you leave it empty, a key is generated into the data folder on first run. Back that folder up and keep it private.
- Every connector only needs read access. Use restricted or read-only API keys wherever the source offers them, so a leaked key cannot change anything.
- The AI provider you pick receives totals and top lists. Customer records are never sent to it.

Reports about these defaults are in scope, as are issues with authentication, credential storage, the connectors and the AI integrations.
