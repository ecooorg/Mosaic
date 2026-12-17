> **Authority clarification (2026-12-05):** The Owner has directed direct development on GitHub `main` without branches or pull requests and accepts the ordinary Render Auto-Deploy effect of product-code commits. Every product-code change requires a CHANGELOG entry and a one-step (0.1) product patch increment with synchronized package-lock metadata. Documentation-only/data-only changes do not require version/lockfile churn by default.


# Operations and Releases

## Quick orientation

- **Primary deploy: Render.** Confirm the active service URL and settings in the Render Dashboard before operational work.
- Non-secret Render settings: table in **Render environment contract** below; secrets never in docs or logs.
- Artifact download = SUCCESS only after validators + verified archive; PARTIAL/FAILED must be honest.
- Production deploy, DB mutation, destructive restore require explicit owner authorization.

## Environment and deployment

### Primary deployment host

- **Current Render web service for this repository (verified 2026-12-05):** `forge` — `https://forge-meol.onrender.com/` (service ID `srv-dc8m9lvlot8c73b79s40`, repository `ecooorg/bf`, branch `main`, Auto-Deploy on commit). Confirm the deployed commit and current settings before operational work. The old `immogr` service name/ID and historical `biforge.onrender.com` URL are stale and must not be used.
- Non-secret Render settings are the table in **Render environment contract** below; secrets stay in the host secret manager only.
- Standing Owner policy: commit directly to `main`; do not create branches or PRs. Ordinary product-code commits are expected to trigger Render Auto-Deploy. Verify CI and the exact Render deploy after each product-code delivery. Destructive operations, security/access-control changes, billing changes and production infrastructure changes remain separately gated.

### Secondary / legacy deploy files (not primary)

- Render is the only supported hosting platform for this application. Deployment settings and environment variables are managed in Render.
- PostgreSQL is whatever `DATABASE_URL` the deployment provides (often attached on the same host). Connector inventory text must not hard-require a specific cloud vendor name for the database.

Keep authentication enabled. Use GitHub Actions secrets or the host's secret manager for credentials; never copy secret values into files or logs. A public service remains public even when used by one person. Do not assume a separate staging service exists unless the owner documents one.

## Render environment contract (non-secret)

This is the repository-side contract for non-secret Render settings. The running service exposes the effective, sanitized subset at `GET /health/runtime-config`; the Model Carousel / routing health workflows compare that live snapshot with diagnostic policy. Never put secret values in documentation, workflow inputs, or diagnostic artifacts.

A future patch that changes a supported variable or its semantics must update this contract, `.env.example` where applicable, the runtime-config endpoint, and the Render probe in the same change.

| Variable | Canonical Production value |
|---|---|
| `APP_BUILDER_ENGINE` | `staged` |
| `APP_BUILDER_MODEL_SLICE` | `true` |
| `BIFORGE_GEMINI_DIRECT_MODE` | `true` |
| `CODE_APP_BUILDER_MAX_FILES` | `80` |
| `CODE_APP_BUILDER_MAX_LINES` | `8000` |
| `CODE_EXECUTOR` | `model_patch` |
| `DAILY_CALL_CAP` | `1000` |
| `ENABLE_APP_AUTH` | `true` |
| `ENABLE_EXTERNAL_MODEL_FALLBACK` | `true` |
| `ENABLE_PROJECT_MODE` | `true` |
| `ENABLE_WEB_SEARCH` | `true` |
| `GITHUB_REPOSITORY_NAME` | `bf` |
| `GITHUB_REPOSITORY_OWNER` | `ecooorg` |
| `GROQ_PLAN` | `free` |
| `JINA_READER_BASE_URL` | `https://r.jina.ai` |
| `LLM_CALL_TIMEOUT_MS` | `12000` |
| `LLM_TOTAL_DEADLINE_MS` | `30000` |
| `MAX_BODY_BYTES` | `262144` |
| `MAX_MODEL_CALLS` | `3` |
| `MODEL_CASCADE_LIGHT` | `gemini-3.1-flash-lite,gemini-3.5-flash-lite` |
| `MODEL_CASCADE_STRONG` | `gemini-3.5-flash-lite,gemini-3.1-flash-lite` |
| `NODE_ENV` | `production` |
| `PGSSLMODE` | `require` |
| `PROJECT_RATE_LIMIT_PER_MINUTE` | `300` |
| `RATE_LIMIT_PER_HOUR` | `200` |
| `SEARCH_CAROUSEL` | `connector,serper,gemini` |
| `TRUST_PROXY_HOPS` | `1` |
| `WEATHER_CONNECTOR_ENABLED` | `true` |
| `WEB_SEARCH_DEFAULT_COUNTRY` | `CH` |
| `WEB_SEARCH_FETCH_PAGES` | `true` |
| `WEB_SEARCH_MAX_PAGES` | `2` |
| `WEB_SEARCH_MAX_QUERIES` | `2` |
| `WEB_SEARCH_PLANNER` | `true` |
| `WEB_SEARCH_TIMEOUT_MS` | `15000` |
| `WORKER_POLL_MS` | `5000` |

## Retired ImmoFinder publisher and ImmoGR diagnostics

The old ImmoFinder GitHub publisher is retired. Do not recreate ImmoFinder snapshot writes or scheduled ImmoFinder runs. `GITHUB_DIFF_UPLOAD` is a separate BiForge code-diff capability and must not be used as an ImmoFinder data publisher. The historical IDs previously recorded in this document (`GITHUB_APP_ID=5276629`, `GITHUB_APP_INSTALLATION_ID=170347326`) are unverified documentation values, not authoritative live Render settings; do not use them to configure an app.

`.github/workflows/immogr-drive-export.yml` is not that publisher: it can copy the stored ImmoGR registry into the owner's Google Sheet and Doc, runs only when started by hand, and is not in use (owner, 2026-12-17). It runs no search and writes nothing to GitHub.

The Owner has authorized reconfiguring the existing `biforge-control` integration for ImmoGR diagnostics only. Initial diagnostics must be manual-triggered and provider-free: health/build identity, source registry/config validation, parser/test outcomes, event counters, and sanitized error codes only. Exclude listing contents, personal/contact data, raw page text, secrets, provider queries/results, and paid Serper/Gemini calls. Do not add a schedule or paid provider calls without separate owner approval. GitHub App permissions and installation identity must be verified before enabling writes.

## Release evidence

A release record must bind the exact commit/build to: version/patch, hosted CI conclusion, deployed `/health` identity where available, live workflow result, artifact/download checks, and unresolved items. Separate source presence, local tests, hosted CI, deployed behavior, and user outcomes. `NOT_RUN` is not PASS.

## Artifact delivery policy

- Do not offer a download as complete SUCCESS until required generation stages and validators have passed and the archive has been created and verified.
- For PARTIAL or FAILED outcomes, state what is incomplete and why. Do not imply the result is complete. Download availability for PARTIAL must follow an explicit, tested policy; never make it accidental or provider-dependent.
- Verify artifact ownership, operation/build identity, ZIP integrity, expected files, and relevant validators. Missing/corrupt archives must produce a truthful error, not a success-shaped response.
- Refusal controls and negative cases (unconfirmed prerequisites, missing artifact, unauthorized access) are part of release evidence.

## Operational safety

Production deployment, database mutation, destructive restore/rollback, and other live changes require explicit owner authorization. Treat the public service as shared/live, not disposable. Before rollback, distinguish application rollback from database schema/data rollback.

## Backup and restore

Operational scripts are the executable source for the checks they perform. Historical targets in earlier operations material were RPO ≤ 24 hours and RTO ≤ 4 hours; these are targets, not verified guarantees. A restore drill is NOT_RUN until performed against a disposable/approved environment and the result recorded.

## Procedures

Use the existing package scripts and `.github/workflows/` definitions as the current executable procedures. Inspect the current scripts before following historical command text. Keep evidence and logs downloadable where possible, with secrets redacted.
