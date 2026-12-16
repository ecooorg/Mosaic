# GitHub Pages and GitHub-only runtime preview

The Vite project is built for the project site path `/Mosaic/`. `src/platform/appPaths.ts` keeps navigation and route detection correct both at root in local development and under the Pages subpath. The Pages build creates a `404.html` SPA fallback and a `.nojekyll` marker.

## Runtime preview

The Pages site root (`/Mosaic/`) serves the full Mosaic application, including the Simple, Expert, Architect/Project, and ImmoGR workspaces. The limited GitHub-only runtime preview is available only at `/Mosaic/runtime`; the OAuth callback is handled at `/Mosaic/auth/callback`. It supports Simple, Expert and Project task submission:
1. The browser starts GitHub App OAuth with PKCE.
2. The Cloudflare broker exchanges the code server-side and verifies the user and private Mosaic-data repository.
3. The browser uploads the request envelope through the broker to a private draft Release asset.
4. Only task ID, asset ID, revision and SHA-256 are sent to the private Actions workflow.
5. The worker claims the task with a Git-CAS lease, runs the provider handler, publishes a private result asset and records metadata-only state.
6. The browser polls private task state and downloads the result only after verifying SHA-256.

The user access token is held in memory; PKCE state/verifier are held in sessionStorage only for the OAuth redirect. The App client secret and provider keys remain server-side/private Actions secrets. Request and result bodies are never included in workflow inputs or logs.

## Required public build variables

Set these repository Actions variables (not secrets):
- `MOSAIC_GITHUB_APP_CLIENT_ID`: the GitHub App client ID;
- `MOSAIC_AUTH_BROKER_URL`: HTTPS URL of the deployed Cloudflare auth broker (its root auth route; the task upload route is `/task-request`).

The GitHub App callback URL must exactly equal `https://ecooorg.github.io/Mosaic/auth/callback`. Its user authorization must grant access to the private `ecooorg/Mosaic-data` repository with read/write contents/releases and Actions workflow dispatch permission. The Cloudflare Worker needs its App client secret and rate-limit bindings; never put these in Pages variables.

## Deployment gate

The Pages workflow always typechecks/tests/builds and uploads a Pages artifact. The deploy job runs only when repository variable `MOSAIC_PAGES_DEPLOY_ENABLED` equals `true`. Keep this gate disabled until:
- the GitHub App is registered and installed with the required repository permissions;
- the Cloudflare broker is deployed and its exact Origin/callback/rate-limit bindings are configured;
- the browser OAuth flow, request upload, worker dispatch, task state, and result download pass an end-to-end browser test;
- the existing legacy app routes no longer assume the old Express `/api/*` backend.

The runtime preview also includes a read-only ImmoGR reference-data panel backed by the private latest-manifest pointer and individually addressed JSONL assets. It loads communes and localities only; restricted property rows remain server-side/private and are not downloaded by default. The dataset client verifies SHA-256, row count and stable keys, and requires an explicit restricted-data grant for property rows.

The runtime preview is a limited migration slice, not full Mosaic parity. ImmoGR and maintenance workers, attachments, project plans/approvals, Drive workflows and remaining product services are not yet migrated. Do not describe the current preview as the complete application.
