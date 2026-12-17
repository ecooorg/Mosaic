> **Architecture status (2026-12-16):** GitHub Pages remains the static frontend host. The GitHub Actions task adapter described below is transitional and is not the target interactive backend. New API/auth/task execution will be provided by Cloudflare Workers + Queues, with D1 and R2. See [Cloudflare + GitHub architecture](CLOUDFLARE_GITHUB_ARCHITECTURE.md) and [migration plan](MIGRATION_PLAN.md). Keep the existing Pages deployment during preparation; do not change DNS or production routing until the Cloudflare runtime passes all acceptance gates.

# GitHub Pages and GitHub-only runtime preview

The Vite project is built for the project site path `/Mosaic/`. `src/platform/appPaths.ts` keeps navigation and route detection correct both at root in local development and under the Pages subpath. The Pages build creates a `404.html` SPA fallback and a `.nojekyll` marker.

## Runtime preview

The Pages site root (`/Mosaic/`) serves the full Mosaic application, including the Simple, Expert, Architect/Project, and ImmoGR workspaces. Every Pages build also opens each agent screen as a signed-in user sees it (`scripts/pages-screens-check.mjs`: mocked backend, synthetic data, desktop and phone width) and fails on a missing top-bar control, unreadable or non-English text, sideways scrolling or a page error; the pictures are kept as the `screens` artifact of the run. The limited GitHub-only runtime preview is available only at `/Mosaic/runtime`; the OAuth callback is handled at `/Mosaic/auth/callback`. It supports Simple, Expert and Project task submission:
1. The browser starts GitHub App OAuth with PKCE.
2. The Cloudflare broker exchanges the code server-side and verifies the user and private Mosaic-data repository.
3. The browser uploads the request envelope through the broker to a private draft Release asset.
4. Only task ID, asset ID, revision and SHA-256 are sent to the private Actions workflow.
5. The worker claims the task with a Git-CAS lease, runs the provider handler, publishes a private result asset and records metadata-only state.
6. The browser polls private task state and downloads the result only after verifying SHA-256.

The user access token is held in memory; PKCE state/verifier are held in sessionStorage only for the OAuth redirect. The App client secret and provider keys remain server-side/private Actions secrets. Request and result bodies are never included in workflow inputs or logs.

## Build configuration

`.github/workflows/pages.yml` sets the public values: the staging API URL, the authorization broker URL and the GitHub App client ID (read from the repository secret `APP_CLIENT_ID`). `VITE_GOOGLE_CLIENT_ID` is read from the repository variable `GOOGLE_CLIENT_ID`; while the variable is empty, Google Drive is unavailable on the published site. The Google OAuth client must list `https://ecooorg.github.io` as an authorized JavaScript origin.

The built page carries a Content-Security-Policy (`vite.config.ts`): a new external service must be added there.

The GitHub App callback URL must equal `https://ecooorg.github.io/Mosaic/auth/callback`. Never put the App client secret or provider keys into the Pages build.

## Diagnostics and connector access

Every private task-worker execution in `ecooorg/Mosaic-data` emits correlated `MOSAIC_DIAG` JSON lines to its GitHub Actions job log. The record includes task/run IDs, task type, workspace classification (Chat, Expert, Architect, ImmoGR), lifecycle stage, duration, result size, provider/model metadata where available, and stable error codes. API-proxy tasks also emit a bounded allowlisted subset of structured server events.

The private task run is discoverable by its run name (`Mosaic task <task-id>`) in the Mosaic-data Actions history. The GitHub connector can retrieve the run's jobs and decoded job logs directly; no user prompt or result body is needed to correlate a failure. Unstructured log lines and free-text message/prompt/response fields are omitted from the connector-facing trace. Credentials, tokens, addresses, contact details and property result payloads are excluded.

The authenticated app's All Logs archive is split into `simple/`, `expert/`, `architect/`, and `immogr/` folders. ImmoGR contributes bounded `diagnostic.log` files only, never its property/contact `result.json` records. The transitional GitHub runtime's own browser-side request log remains separate from server-side task-worker logs. These Actions logs are migration diagnostics, not the future production observability system.

## Deployment

A push to `main` and a twice-hourly schedule build and deploy the site; pull requests only build.
