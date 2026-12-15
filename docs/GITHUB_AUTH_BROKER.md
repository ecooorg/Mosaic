# GitHub App token-exchange broker (candidate only)

This Worker is a server-side OAuth code-exchange broker for the static Mosaic Pages client. It exists because the GitHub OAuth token endpoint does not expose a readable CORS response to the Pages origin.

## Security contract

- Exact Origin allowlist; POST/OPTIONS only; JSON body capped at 4 KiB.
- PKCE verifier is forwarded to GitHub; callback URL is fixed in Worker configuration.
- The broker supplies the private GitHub App client secret and repository_id 1497525425.
- It verifies the authenticated GitHub user and exact private repository access, including push permission.
- Tokens are returned with no-store headers and are never logged or persisted by the Worker.
- The browser client keeps the token in memory only.

## Configuration (not deployed)

Use `wrangler deploy --config src/platform/github-auth-broker.wrangler.toml` only after owner approval. Set ALLOWED_ORIGIN and CALLBACK_URL in that config to the exact production Pages origin/callback. Set GITHUB_APP_CLIENT_ID as a Worker variable and GITHUB_APP_CLIENT_SECRET with `wrangler secret put GITHUB_APP_CLIENT_SECRET --config src/platform/github-auth-broker.wrangler.toml`. Add Cloudflare rate limiting for this route before any deployment.

This is a candidate implementation only. Do not deploy or add production secrets until the owner approves Cloudflare Worker hosting, callback URL, rate limits and billing implications.
