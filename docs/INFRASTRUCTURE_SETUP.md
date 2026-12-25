# External infrastructure setup

This runbook lists the small set of account-level actions that cannot be performed from the repository connection. Do not paste credentials into chat, issues, commits, or workflow inputs.

## 1. Cloudflare authorization broker

The broker source and deployment pipeline are already in Mosaic:

- Worker: `src/platform/githubAuthBrokerWorker.ts`
- Wrangler config: `src/platform/github-auth-broker.wrangler.toml`
- Deployment workflow: `.github/workflows/deploy-github-auth-broker.yml`
- The workflow is path-triggered, but push deployments are skipped until `MOSAIC_CLOUDFLARE_DEPLOY_ENABLED=true`; manual dispatch is available after secrets are configured.

### Create a least-privilege Cloudflare API token

1. Open the Cloudflare dashboard for the account that should host Mosaic.
2. Open **My Profile → API Tokens → Create Token**.
3. Choose **Custom** permissions.
4. Add **Account → Workers Scripts → Edit**, **Account → Account Settings → Read**, **User → User Details → Read**, and **User → Memberships → Read**. The UI may label Workers Scripts as Write.
5. Restrict Account Resources to the one Cloudflare account that will host the broker. Do not grant access to other accounts or any zones. Do not add KV, R2, Routes, billing or Workers AI permissions.
6. Create the token and copy it once.
7. Find the account ID in the account overview.

Add these four repository Actions secrets in **ecooorg/Mosaic → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | The restricted token created above |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account ID |
| `GITHUB_APP_CLIENT_ID` | Client ID from the GitHub App created in section 2 |
| `GITHUB_APP_CLIENT_SECRET` | Client secret from the same GitHub App |

Enable the account's `workers.dev` subdomain if it is not enabled yet. Then run **Actions → Deploy GitHub authorization broker → Run workflow**. The workflow deploys the Worker and installs both GitHub App OAuth credentials as Cloudflare Worker secrets. It never prints their values. Push-triggered deployments remain disabled until you add the repository Actions variable `MOSAIC_CLOUDFLARE_DEPLOY_ENABLED=true`; after the first successful manual deployment, set this variable to enable automatic deployments for later broker changes. Manual dispatch works without this variable.

The Worker enforces exact Pages-origin CORS, limits repeated use of the same authorization code (3 attempts per 60 seconds), and limits verified GitHub users (10 requests per 60 seconds). It deliberately avoids IP-based throttling because shared NATs can block unrelated users. Cloudflare documents its binding as approximate and location-local, not a globally strict quota. A strict global limit would need a Durable Object.

## 2. GitHub App for browser sign-in and private data access

Create the App under the `ecooorg` GitHub account (not under a personal alternate account):

1. Open **Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Set **GitHub App name** to `Mosaic` (or another unique name).
3. Set **Homepage URL** to `https://ecooorg.github.io/Mosaic/`.
4. Set **Callback URL** to exactly `https://ecooorg.github.io/Mosaic/auth/callback`.
5. Leave callback wildcard matching disabled.
6. Leave **Request user authorization (OAuth) during installation** disabled. Mosaic starts the web authorization flow itself and sends the exact `redirect_uri`.
7. Leave webhook delivery inactive. No webhook URL, webhook secret, or App private key is required by the current user-token exchange design.
8. Under **Repository permissions**, grant only:
   - **Contents: Read and write**
   - **Actions: Read and write**
   - **Metadata: Read-only** (default)
9. Grant no organization permissions.
10. Under **Where can this GitHub App be installed?**, choose **Only on this account**.
11. Create the App, generate a client secret, and copy the **Client ID** and **Client secret** into the two Mosaic repository secrets listed in section 1.
12. Install the App on `ecooorg` and select **Only select repositories → Mosaic-data**. Do not install it on the public Mosaic repository or any unrelated repository.

The browser flow uses PKCE, restricts the resulting user token to the immutable Mosaic-data repository ID, verifies the signed-in GitHub identity and repository write access, and keeps the token in memory. GitHub App user tokens are limited by both App permissions and the user's own repository access.

**Important implementation boundary:** the OAuth broker and auth/data adapters are implemented and tested, but the main Mosaic UI and its existing API/storage paths have not yet been switched to this GitHub-backed session. Successful deployment of the Worker alone does not mean browser sign-in or data persistence is live.

The former source PostgreSQL database is preserved in `ecooorg/Mosaic-data` under `migration/`; no live PostgreSQL database is used.

## 3. Secrets inventory

Names only; values are never written to a repository, a workflow input or a chat. Observed 2026-12-24.

**Actions secrets of `ecooorg/Mosaic`**

| Secret | Used for |
|---|---|
| `ECOOORG_DATA_TOKEN` | Fine-grained token for `ecooorg/Mosaic-data` with **Contents: read and write** and **Actions: read** (run-log archive). All jobs that read or write private data use it, and the Worker deployment copies it to the Worker secret `MOSAIC_DATA_GITHUB_TOKEN` |
| `ECOOORG_READ_TOKEN` | Read-only token for the same repository; checks prefer it and fall back to the data token |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Worker deployment, D1 migrations, nightly backup and restore rehearsal (Workers, D1 and R2 edit) |
| `APP_CLIENT_ID`, `APP_CLIENT_SECRET` | GitHub App sign-in through the authorization broker |
| `CODE_APP_ID`, `CODE_APP_PRIVATE_KEY` | GitHub App for Project code delivery |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_1` … `GEMINI_API_KEY_5` | Model keys copied to the Worker at deployment |
| `GOOGLE_SERVICE_ACCOUNT_JSON`, `IMMOGR_DRIVE_FOLDER_ID` | Dormant manual Drive export |

**Secrets of the Worker `mosaic-api-staging`:** the Gemini and code App secrets above, `MOSAIC_DATA_GITHUB_TOKEN`, `CODE_REPOSITORY`, `CODE_REPOSITORY_WRITE`, and the search providers `TAVILY_API_KEY`, `EXA_API_KEY`, `FIRECRAWL_API_KEY`, `BRIGHTDATA_API_KEY`, `KEENABLE_API_KEY`, `LANGSEARCH_API_KEY`, `LINKUP_API_KEY`, `PARALLEL_API_KEY`, `TINYSEARCH_API_KEY`, `YOU_API_KEY`. The search-provider keys exist only in Cloudflare: after a rebuild they must be entered again.

**Secrets of the broker `mosaic-github-auth-broker`:** `APP_CLIENT_ID`, `APP_CLIENT_SECRET`.

When a token expires, the affected workflow fails and opens an issue (`OPERATIONS_AND_RELEASES.md` §4). `private-data-token-probe.yml` checks access to the private repository.

## 4. What cannot be completed by repository automation alone

- Cloudflare account creation, API-token issuance, `workers.dev` activation, and billing/plan choices.
- GitHub App registration, client-secret generation, and installation approval.
- Live provider acceptance until valid provider credentials have been added.

No credentials should be sent through this chat. Once the secrets above are configured, the repository workflows carry out deployment, backup and verification.
