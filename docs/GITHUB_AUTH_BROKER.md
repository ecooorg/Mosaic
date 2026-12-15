# GitHub App token-exchange broker

This Worker is the server-side OAuth code-exchange broker for the static Mosaic Pages client. GitHub's token endpoint does not expose a readable CORS response to the Pages origin, and the GitHub App client secret must remain server-side.

## Security contract

- Exact Origin allowlist; POST/OPTIONS only; JSON body capped at 4 KiB.
- PKCE verifier is forwarded to GitHub; callback URL is fixed in Worker configuration.
- The broker supplies the GitHub App client secret and immutable private repository ID `1497525425`.
- It verifies the authenticated GitHub user and exact private repository access, including push permission.
- Tokens are returned with no-store headers and are never logged or persisted by the Worker.
- The browser client keeps the token in memory only.
- POST requests fail closed if the Cloudflare rate-limit binding is missing or unavailable. The configured initial limit is 10 requests per 60 seconds per client IP.

Cloudflare's Workers Rate Limiting binding is approximate and counters are local to each Cloudflare location. It is an initial abuse guard, not a strict global quota. A strict cross-location limit requires a Durable Object or an account-level edge rate-limiting rule.

## Configuration

Worker source:
- `src/platform/githubAuthBrokerWorker.ts`
- `src/platform/github-auth-broker.wrangler.toml`

Deployment workflow:
- `.github/workflows/deploy-github-auth-broker.yml`

The workflow deploys with Wrangler 4.68.0 and sets both `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET` as Worker secrets. It requires these GitHub repository Actions secrets in `ecooorg/Mosaic`:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `GITHUB_APP_CLIENT_ID`
- `GITHUB_APP_CLIENT_SECRET`

The Cloudflare token should be a user-owned custom token from **My Profile → API Tokens**, scoped to the one account hosting the Worker, with **Workers Scripts → Edit**, **Account Settings → Read**, **User Details → Read**, and **Memberships → Read** (the UI may label Workers Scripts as Write). Do not grant KV, R2, DNS/routes, billing or Workers AI permissions for this broker deployment.

The workflow can be started manually after all four secrets exist. Push-triggered runs deploy only when repository variable `MOSAIC_CLOUDFLARE_DEPLOY_ENABLED=true`; otherwise the deploy job is skipped. Missing secrets cause a preflight failure before deployment.

## Current status and remaining gates

The Worker, rate-limit binding, offline security tests, Wrangler config and CI deployment workflow are implemented. The Worker is **not deployed** because the Cloudflare account credentials and GitHub App OAuth credentials have not yet been configured.

The main Mosaic UI still uses its existing server/API and local-storage paths. The OAuth module and private data adapter are tested primitives, not yet wired into the user-facing UI. Before enabling sign-in, complete:
1. GitHub App registration and installation on `ecooorg/Mosaic-data` only.
2. Add the four deployment secrets listed above.
3. Run the broker deployment workflow and record the resulting `workers.dev` URL.
4. Configure the Pages build's broker URL and implement/verify the callback route and sign-in UI.
5. Run a real browser authorization test and verify read/write access only to the private Mosaic-data repository.

Do not put client secrets, access tokens, private keys, database URLs or provider keys in the public bundle, repository files, workflow inputs, logs or chat.
