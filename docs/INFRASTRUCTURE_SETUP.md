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

## 3. Read-only source PostgreSQL snapshot

A guarded workflow now exists in the private `ecooorg/Mosaic-data` repository:

- `.github/workflows/source-postgres-snapshot.yml`
- It uses `pg_dump` custom format, verifies the archive, attempts a restore into an isolated PostgreSQL 16 service, and uploads the dump plus a non-sensitive schema manifest as a private Actions artifact.
- Artifact retention is one day. The dump is not committed to Git, and the workflow never prints the connection string or row contents.
- If PostgreSQL 16 restore verification fails (for example, because a source extension is unavailable in the verification image), the artifact is still uploaded for diagnosis, but the workflow fails closed.

To enable it:

1. In Render, open the source PostgreSQL database and copy its **External Database URL**. If the source is Neon, use a direct/non-pooled connection URL suitable for `pg_dump`.
2. In **ecooorg/Mosaic-data → Settings → Secrets and variables → Actions**, create secret `SOURCE_DATABASE_URL`. Do not put it in Mosaic's public repository, a workflow input, or chat.
3. Open **Actions → Export source PostgreSQL snapshot (manual) → Run workflow**.
4. Set `confirm_source_export` to `true` and run it.
5. Download the artifact from that run before its one-day retention expires. Keep it local and private.

This workflow is read-only against the source database. It does not import, overwrite, or delete any Render/Neon data. The next migration step is a separate schema/data mapping and target-import validation; do not use the snapshot to populate Git-tracked JSON until the retention and deletion policy is accepted.

## 4. Provider credentials for the future private worker

The public Mosaic repository must not contain provider keys. Add provider credentials as **Actions secrets in private `ecooorg/Mosaic-data`**. The guarded workflow `.github/workflows/provider-live-acceptance.yml` checks secret presence without printing values, then can run explicit billable Gemini/Groq and Serper/Gemini/Jina smoke calls:

| Secret | Source implementation |
|---|---|
| `GEMINI_API_KEY` | Primary Gemini key |
| `GEMINI_API_KEY_1` … `GEMINI_API_KEY_10` | Optional additional independent Gemini key slots, as in BiForge |
| `GROQ_API_KEY` | Optional Groq fallback; keep fallback disabled until explicitly configured |
| `SERPER_API_KEY` | Optional Serper search provider |
| `JINA_API_KEY` | Optional Jina Reader |
| `OPENAI_API_KEY` | Optional direct OpenAI Responses API credential smoke; it does not enable an OpenAI runtime provider yet |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Optional Cloudflare Workers AI provider credentials; use a separate least-privilege token if needed |

The current BiForge runtime has Gemini, Groq (via an OpenAI-compatible adapter), Serper, Jina Reader and optional Cloudflare Workers AI references. The live acceptance workflow probes Gemini, optional Groq, Serper/Gemini Search, optional Jina Reader, and an optional direct OpenAI Responses API credential smoke. The OpenAI smoke uses `gpt-6-luna` by default (override with repository variable `OPENAI_MODEL`) and sends `store:false`; it prints only pass/fail metadata. It verifies API reachability, not product integration. A direct `OPENAI_API_KEY` runtime adapter was not found in the current source snapshot. Cloudflare Workers AI is not included in that smoke yet.

After adding the desired secrets, open **Actions → Live provider acceptance (manual, billable)** in Mosaic-data, set `run_live_provider_calls` to `true`, and run it. The workflow requires an immutable 40-character `mosaic_commit` input; its default is the latest source commit that passed Core CI when this workflow was added. To test a newer build, use its full commit SHA after Core CI succeeds. The workflow is deliberately manual because provider calls can consume quota or incur charges. It stores only sanitized diagnostic output as a short-lived Actions artifact.

## 5. What cannot be completed by repository automation alone

- Cloudflare account creation, API-token issuance, `workers.dev` activation, and billing/plan choices.
- GitHub App registration, client-secret generation, and installation approval.
- Adding external source database credentials to GitHub Actions secrets.
- Starting the guarded source export after the secret is present.
- Live provider acceptance until valid provider credentials have been added.

No credentials should be sent through this chat. Once the four Mosaic deployment secrets and the private source database secret have been configured, the repository workflows can carry out the deploy and snapshot verification steps.
