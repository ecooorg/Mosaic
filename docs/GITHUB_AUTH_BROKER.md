# GitHub App token-exchange broker

This Worker is the server-side OAuth code-exchange and private task-upload broker for the static Mosaic Pages client. GitHub's token endpoint does not expose a readable CORS response to the Pages origin, the GitHub App client secret must remain server-side, and browser clients must not upload request payloads directly to GitHub's release-upload host.

## Security contract

- Exact Origin allowlist; POST/OPTIONS only; JSON auth body capped at 4 KiB.
- Task upload returns only task ID, asset ID and SHA-256; it never echoes the request payload. Failed uploads attempt to remove the temporary draft release/tag.
- PKCE verifier is forwarded to GitHub; callback URL is fixed in Worker configuration.
- The broker supplies the GitHub App client secret and immutable private repository ID `1497525425`.
- It verifies the authenticated GitHub user and exact private repository access, including push permission.
- Tokens are returned with no-store headers and are never logged or persisted by the Worker.
- The browser client keeps the token in memory only.
- POST requests fail closed if either Cloudflare rate-limit binding is missing or unavailable. The broker rate-limits authorization attempts to 10 requests per 60 seconds per client IP using Cloudflare's trusted `CF-Connecting-IP` header before exchanging the OAuth code, then applies a separate per-user limit after identity verification. Do not substitute client-controlled `X-Forwarded-For` for the edge-provided address.

Cloudflare's Workers Rate Limiting binding is approximate and counters are local to each Cloudflare location. It is an initial abuse guard, not a strict global quota. A strict cross-location limit requires a Durable Object or an account-level edge rate-limiting rule.

## Configuration

Worker source:
- `src/platform/githubAuthBrokerWorker.ts`
- `src/platform/github-auth-broker.wrangler.toml`

Deployment workflow:
- `.github/workflows/deploy-github-auth-broker.yml`

The workflow deploys with Wrangler 4.68.0 and sets both `APP_CLIENT_ID` and `APP_CLIENT_SECRET` as Worker secrets. It requires these GitHub repository Actions secrets in `ecooorg/Mosaic`:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `APP_CLIENT_ID`
- `APP_CLIENT_SECRET`

The Cloudflare token should be a user-owned custom token from **My Profile → API Tokens**, scoped to the one account hosting the Worker, with **Workers Scripts → Edit**, **Account Settings → Read**, **User Details → Read**, and **Memberships → Read** (the UI may label Workers Scripts as Write). Do not grant KV, R2, DNS/routes, billing or Workers AI permissions for this broker deployment.

The workflow can be started manually after all four secrets exist. Push-triggered runs deploy only when repository variable `MOSAIC_CLOUDFLARE_DEPLOY_ENABLED=true`; otherwise the deploy job is skipped. Missing secrets cause a preflight failure before deployment.

## Current status and remaining gates

As of 2026-12-16, the GitHub authorization broker is deployed successfully. Workflow run 45 completed its offline security tests, deployment-credential validation, Worker deployment, and server-side secret configuration. The active Cloudflare bindings enforce a per-client-IP limit before OAuth code exchange and a separate per-user limit after identity verification.

The main Pages application is wired to GitHub App OAuth with PKCE: `src/App.tsx` handles the callback and `src/main.tsx` installs the Cloudflare API adapter. The Pages workflow sets the staging API URL, the App client ID, and the deployed broker URL. The browser keeps the GitHub token in memory during sign-in; the Cloudflare API creates its own opaque D1 session.

Sign-in works on staging. This does **not** mean the workspaces have reached parity; current gaps are listed in `CURRENT_STATE.md`.

A real browser end-to-end acceptance run for OAuth, the four workspace flows, persistence, queue recovery, and rollback is still outstanding. Do not switch production traffic or describe the staging Worker as complete until those gates pass.

Do not put client secrets, access tokens, private keys, database URLs or provider keys in the public bundle, repository files, workflow inputs, logs or chat.
