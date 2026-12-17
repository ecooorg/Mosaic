# Cloudflare + GitHub target architecture

**Decision:** replace GitHub Actions as the interactive application backend with Cloudflare Workers, Queues and D1. Keep GitHub as the source-code, CI/CD and static-frontend platform. This decision supersedes the earlier GitHub-only backend direction in this migration plan.

## Goals

- Keep all four Mosaic spaces: Simple, Expert, Architect and ImmoGR.
- Preserve the working BiForge service and repository `ecooorg/bf` unchanged until Mosaic has passed full parity and owner-approved cutover.
- Keep GitHub Pages as the frontend host initially; the browser calls a Cloudflare Worker API.
- Move request handling, authentication, task state and execution off GitHub Actions.
- Keep user data private and separate from the public `ecooorg/Mosaic` source repository.
- Prefer free tiers, enforce quotas and fail safely when a free-tier limit is reached.
- Keep provider credentials server-side; never put them in the browser bundle, Git history, task payloads or logs.

## Target topology

```text
Browser
  |-- static assets --> GitHub Pages (Mosaic UI)
  |
  |-- HTTPS /api/* --> Cloudflare Worker (API + auth + routing)
                          |-- D1: users, sessions, projects, tasks, events, approvals
                          |-- R2: uploads, generated files, large task results
                          |-- Queues: asynchronous agent jobs + retry / dead-letter
                          |-- external AI/search/weather providers (server-side secrets)
                          |-- GitHub API: source metadata, CI/CD and optional repository operations

GitHub Actions: tests, security scans, build, deploy Pages and deploy Worker
Mosaic-data: private migration snapshots / controlled exports only
ecooorg/bf: immutable BiForge reference and live service until explicit cutover
```

## Platform responsibilities

| Component | Responsibility | Explicit non-responsibility |
|---|---|---|
| GitHub Pages | Serve the React/Vite application | No secrets, API execution, task polling through Actions |
| GitHub Actions | CI, tests, artifact builds, controlled deployments and scheduled maintenance | Not the interactive API or primary user task queue |
| Cloudflare Worker | API gateway, auth, validation, quotas, task creation, status/result APIs | No long CPU-heavy model processing inside a request |
| D1 | Transactional application state and relational records | Not a drop-in PostgreSQL replacement; SQL/schema compatibility must be migrated and tested |
| Queues | Durable asynchronous dispatch, retries, dead-letter routing | Not the canonical task database |
| R2 | Uploads, documents, generated artifacts and large results | Not relational query storage |
| External providers | Model inference, web search, weather and other integrations | No provider secret is exposed to the browser |

## Key architecture decisions

### API and task lifecycle

All four workspaces use one backend contract. A request is authenticated and validated by the Worker, persisted as a task in D1, then enqueued. The queue consumer dispatches a typed task handler. The handler writes progress/events and final output to D1/R2. The browser reads status and results from the Worker API; it never polls GitHub Actions or reads private repository files directly.

Canonical task states: `queued`, `running`, `retry_wait`, `succeeded`, `failed`, `cancelled`, `expired`. Every task has an owner, workspace, handler/version, idempotency key, attempt count, timestamps, lease, correlation ID, safe error code and result reference. State transitions are transactional and validated. Retries are bounded and idempotent. Poison tasks go to a dead-letter queue and remain inspectable.

Queue consumers have bounded execution time. Long workflows are decomposed into resumable steps with checkpoints and re-enqueue, rather than relying on one long invocation. Provider timeouts, rate limits, retries and budgets are explicit per provider.

### Database and data migration

D1 is SQLite-based and must not be treated as a PostgreSQL wire-compatible database. Before porting repositories, inventory all 50 SQL migrations, SQL syntax, JSONB, arrays, transactions, locking, advisory locks, indexes, constraints, full-text search and concurrent worker assumptions. Define a D1 schema and repository interface; port one vertical slice at a time and prove behavior with fixtures and integration tests. Do not bulk-convert SQL mechanically.

Keep canonical relational state in D1. Store binary/large content in R2 and reference it by opaque object key plus checksum. Use D1 transactions for task state, leases, idempotency and audit records. Use optimistic concurrency/version columns where PostgreSQL locking semantics cannot be reproduced directly. Build export, backup, restore and reconciliation before importing user data.

### Authentication and authorization

Use a GitHub App OAuth web flow handled by the Worker. The App client secret and signing credentials live only in Worker secrets. Validate OAuth state, PKCE where supported by the chosen flow, callback origin, replay protection and session rotation. Issue an application session cookie with Secure, HttpOnly and SameSite protections. Authorize every user-owned row/object on the server. Do not use a browser-held GitHub PAT as the production session or as permission to access private user data.

### Diagnostics and operations

Every request/task gets a correlation ID. Emit structured, redacted logs for API request, auth decision, D1 operation, queue delivery, handler start/finish, provider call, retry, artifact write and response delivery. Include durations, attempt, workspace, task ID, provider/model, status and stable error code. Exclude prompts, completions, uploaded content, tokens, addresses and property/contact records by default. Provide authenticated diagnostic endpoints and bounded log retention. Add dashboards/alerts for queue age, failures, dead letters, provider latency, D1 quota use and Worker errors.

### Free-tier constraints and honest product behavior

The free tier is a starting operating envelope, not unlimited infrastructure. Current official limits must be rechecked at deployment. At the time this ADR was written:
- Workers Free: 100,000 requests/day; 10 ms CPU per HTTP request; 128 MB memory; 50 external subrequests per invocation.
- Queues Free: 10,000 operations/day; message retention is 24 hours on Free; queue consumer wall-time limit is 15 minutes.
- D1 Free: up to 10 databases, 500 MB per database, 5 GB total account storage; 7-day Time Travel.
- R2 free-tier allowances and any operation/egress terms must be checked in the current pricing page before deciding retention and archive strategy.

These limits can interrupt service when exceeded. Implement usage meters, backpressure, user-visible retry-after messages, queue age alarms and graceful degradation. Do not promise zero-cost unlimited operation. AI/model inference, search APIs, domain registration and some third-party integrations can still incur charges or have independent free quotas. Configure spending limits/alerts where available.

Official limits:
- Workers: https://developers.cloudflare.com/workers/platform/limits/
- Queues: https://developers.cloudflare.com/queues/platform/limits/
- D1: https://developers.cloudflare.com/d1/platform/limits/
- Queue free tier: https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/

## Migration phases and acceptance gates

| Phase | Work | Acceptance gate |
|---:|---|---|
| 0. Preserve BiForge | Freeze `ecooorg/bf` and its Render service; do not change DNS, secrets, workflows, code or data | Confirm source and live BiForge remain untouched |
| 1. Baseline and contracts | Capture current BiForge behavior for all four spaces; map routes, inputs, outputs, auth, files, providers and error behavior | Golden scenario set and route/feature matrix reviewed; source remains unchanged |
| 2. Cloudflare account setup | Owner creates account and Worker/API project, D1 database, R2 bucket, Queue(s), DLQ and OAuth application | Resources exist in a non-production namespace; no production traffic routed |
| 3. Infrastructure scaffold | Add Wrangler config, environment bindings, local dev, migrations, secret names, CI validation and preview deploy | Worker health endpoint and D1/R2/Queue binding tests pass |
| 4. Secure identity | Implement GitHub App OAuth callback in Worker, app sessions, CSRF/state validation and per-user authorization | Automated auth/security tests plus real owner login; no PAT in browser |
| 5. Persistence foundation | Implement D1 repositories and schema migrations; R2 file adapter; export/restore/reconciliation | CRUD, transactions, concurrency, backup/restore and privacy tests pass |
| 6. Task engine | Implement task API, queue consumer, leases, checkpoints, retries, cancellation, DLQ and status/events API | Real queued test task completes end-to-end; worker crash/retry and duplicate delivery tests pass |
| 7. Port Simple | Move chat route, model routing, search/weather integrations and conversation persistence | Golden prompts, latency budgets, provider fallback and real browser-to-provider tests pass |
| 8. Port Expert | Port expert routes, staged workflows, citations, files and persistence | Expert scenario and recovery suite passes |
| 9. Port Architect | Port projects, plans, tasks, approvals, artifacts, code execution/review and resume behavior | Project create/edit/approve/build/resume flows pass against D1/R2 |
| 10. Port ImmoGR | Port archive search, cards, filters, locality index, collection/enrichment jobs and export | Cards render from real archive; search and maintenance jobs pass end-to-end |
| 11. Full acceptance | Security, performance, quotas, mobile browser, diagnostics, restore drill and side-by-side BiForge comparison | All four spaces meet parity matrix; no critical/high defects; owner acceptance |
| 12. Cutover (owner-gated) | Only after acceptance, schedule separate cutover and rollback plan | Explicit owner approval; BiForge remains available until Mosaic is proven in production |

## Current repository preparation state

- Existing GitHub Pages and GitHub Actions deployment remain available during migration.
- Existing GitHub Actions task worker and PAT-based runtime are transitional only; they must not be treated as the target backend.
- Do not dispatch interactive product traffic to the old Actions worker once Cloudflare runtime acceptance begins.
- Do not remove legacy adapters, database code or Pages deployment until Cloudflare feature parity and rollback are proven.
- Do not modify `ecooorg/bf`, its Render service, database, domain, secrets or workflows.
- `ecooorg/Mosaic-data` remains private. Do not put user data, secrets or provider credentials in public Mosaic.
- Do not create Cloudflare production resources, change DNS, or perform cutover as part of repository preparation.

## Required repository work before implementation

1. Add Worker source under `cloudflare/worker/` with a typed environment contract and health route first — done; selected APIs are now implemented.
2. Add `wrangler.toml` (or `wrangler.jsonc`) with placeholder resource IDs and explicit `dev` / `staging` / `production` environments. Never commit secrets.
3. Add D1 migrations under `cloudflare/migrations/`; start with health/task schema only, not a blind PostgreSQL dump.
4. Add queue producer/consumer and DLQ bindings; keep handlers small and resumable.
5. Add R2 object adapter and checksum/size limits.
6. Add GitHub Actions workflows to typecheck/test Worker, run local D1 tests, validate Wrangler config and deploy preview. Production deploy requires a separate manual environment gate.
7. Add contract tests proving browser API calls do not dispatch GitHub Actions.
8. Keep current frontend adapter behind an explicit transitional flag until the Cloudflare adapter passes end-to-end tests.
9. Add a feature-parity matrix and golden end-to-end tests for each workspace.
10. Update this plan after each phase with commit IDs, workflow run IDs, measured quotas and acceptance evidence.


## Cloudflare account preparation — completed 2026-12-16

The connected Cloudflare account was inspected using its authenticated account connection. No existing production resource was modified.

**Account:** Ecooorg Gmail account (account ID is recorded below for deployment configuration; it is not a credential).

**Created isolated EU staging resources:**

| Resource | Name | Identifier | State |
|---|---|---|---|
| D1 | `mosaic-staging-db` | `0e863f76-7fc4-4a94-952b-9e133d583c07` | Created, empty, EU jurisdiction, EEUR primary |
| Queue | `mosaic-tasks-staging` | `09feed3d01614609ba07f572496e6263` | Created, EU jurisdiction, 24-hour retention |
| Queue | `mosaic-dlq-staging` | `22bba2ec694b4927b43ae1c3ea51f8ab` | Created, EU jurisdiction, 24-hour retention |

**Account ID:** `52f2abf0a336145695b2e788580db529`  
**Workers subdomain:** `ecooorg.workers.dev`

**Existing resources observed, left untouched:**
- Worker `biforge` exists in this Cloudflare account. It was not read for source, updated, redeployed or otherwise modified.
- Worker `aether-chat-api` exists and has a KV binding named `AETHER_CHAT`. It was inspected read-only only; no changes were made. It is not assumed to be Mosaic's API.
- No D1 databases or Queues existed before this preparation.
- R2 was subsequently enabled by the owner. Created bucket `mosaic-staging-objects` in Western Europe (`WEUR`, standard storage, default jurisdiction) and bound it to the staging Worker as `RESULTS`. A first empty EU-jurisdiction bucket was created during testing, then deleted after Cloudflare's Worker binding API did not resolve jurisdiction-scoped buckets; no objects were written. The active staging bucket is the `WEUR` location-hinted default-jurisdiction bucket.

**Repository scaffold added:**
- `cloudflare/worker/src/index.ts`: TypeScript CI shim for the directly uploaded Worker entrypoint.
- `cloudflare/worker/worker.js`: deployed staging API with GitHub fine-grained PAT authentication, opaque D1 sessions, Workers AI Simple chat (`@cf/ibm-granite/granite-4.0-h-micro`) and Expert/Architect reasoning (`@cf/google/gemma-4-26b-a4b-it`), basic D1 Architect project CRUD, paginated ImmoGR canonical registry reads from R2, weather evidence via Open-Meteo, CORS restricted to Mosaic Pages/local development, and structured request diagnostics. Workers Logs and Traces are enabled at 100% sampling.
- Workers AI is using the Free plan's 10,000-neuron daily allocation; on Free, requests fail after the allocation is consumed. No paid billing method or paid Workers plan was enabled.
- The ImmoGR registry is lazily copied read-only from `ecooorg/bf` into private staging R2; the source repository is not modified. Cards are streamed to the browser in bounded pages.
- The Queue bindings exist but no consumer is attached. Long-running task orchestration, full Architect plans/approvals/code-build parity, ImmoGR live acquisition/enrichment and provider/search parity remain incomplete.
- `cloudflare/worker/tsconfig.json`: isolated Worker TypeScript settings.
- `cloudflare/worker/README.md`: staging and safety boundaries.
- `cloudflare/migrations/0001_initial.sql`: initial D1 identity/session/task/event/project/approval schema. Applied successfully to the empty staging D1 database; table inventory and runtime binding tests remain.

**Important:** the staging Worker now serves selected product APIs, but this is not production parity. The current frontend build is configured to use it for test traffic only. Direct external HTTP smoke testing from this environment was blocked by the network fetch layer; deployment metadata and bindings were verified through the Cloudflare API, while runtime acceptance is still pending. The staging database, bucket and queues are isolated from BiForge. Do not route BiForge traffic or production users to them.

### Owner actions still required

1. Enable R2 in the Cloudflare Dashboard (R2 Object Storage → enable/get started). Confirm that no paid plan or paid commitment is required before accepting any billing prompt; stop if Cloudflare requests a paid subscription.
2. Enable two-factor authentication on the Cloudflare account.
3. Create a GitHub OAuth App or, preferably, GitHub App for Mosaic staging after the callback URL is finalized. Do not send its client secret/private key in chat or commit it; add it only as a Cloudflare Worker secret after the Worker exists.
4. Decide whether the staging Worker should be deployed to the default `ecooorg.workers.dev` subdomain or a custom domain. No custom domain is required for staging.

### Next implementation sequence

1. Complete D1 schema tests and apply the initial migration to the empty staging database — done; Cloudflare reports six tables.
2. Deploy the staging Worker with D1/Queues/R2/Workers AI bindings and observability enabled — done; Worker is `mosaic-api-staging`.
3. Enable R2, create the staging bucket and bind it — done.
4. Implement GitHub App OAuth/session security before any private application API.
5. Implement durable task creation/status/results and queue processing; prove with synthetic tasks.
6. Complete the remaining Architect operations and asynchronous queue consumer, then run real end-to-end acceptance for all four spaces.


## Implementation snapshot — 2026-12-17 (source-backed; staging, not cutover)

The repository now contains a working staging surface beyond the original target sketch. The deployable entry point is cloudflare/worker/worker.js; cloudflare/worker/src/index.ts is a TypeScript boundary shim. The Pages workflow builds the React/Vite app with VITE_GITHUB_ONLY_MODE=true, VITE_CLOUDFLARE_API_URL=https://mosaic-api-staging.ecooorg.workers.dev, and the GitHub auth-broker URL. The full Node/Express/PostgreSQL application remains in the repository and is not yet retired.

### Implemented in Worker source / staging README

- D1-backed sessions and application state; R2 object/artifact storage; Queues for background tasks, configured with a consumer and dead-letter queue.
- Chat, Expert and Architect share the Worker AI Core; ImmoGR is a separate workspace route, not an additional agent.
- Current /api/login validates a GitHub fine-grained PAT against private ecooorg/Mosaic-data; the PAT itself is not stored in D1. This is not equivalent to the planned GitHub App OAuth browser flow. The separate auth-broker/Pages integration exists, but real signed-in browser acceptance is still unverified.
- Workers AI currently supplies Granite 4.0 H Micro for Simple and Gemma 4 26B A4B IT for Expert/Architect, with fallback between those two Workers AI models. External-provider fallback is not wired into this Worker.
- Architect persists project plans, approvals, tasks, decisions, budgets, events and versioned artifacts. Model-generated plans are scoped to the explicit project name and goal, are persisted as PENDING_APPROVAL, and require owner approval before task execution. Build jobs require a confirmed passport; approved passport constraints are passed into the queue payload.
- App Builder source generation produces a downloadable ZIP with static path/size/secret checks. It does not execute generated code or establish runtime correctness; result status remains PARTIAL until human execution and validation. Continue is limited to ZIPs generated by this Worker.
- ImmoGR has a read-only canonical-registry refresh path, bounded on-demand locality processing, and a three-hour Cron Trigger that processes five of 45 localities per cycle. Discovery leads are separate from verified canonical property cards and remain unverified pending human review.
- Web search and weather are bounded optional Worker features. Search uses Tavily or Brave according to configuration; search failure does not block ordinary generation. Weather requires a supported location and does not guess one.

### Explicitly not accepted as complete

Full OAuth sign-in in a real browser, full external model-provider parity, complete search-provider parity, full multi-stage App Builder planning/generation/runtime verification, complete ImmoGR portal-field extraction and automated owner/property identity verification, and four-workspace parity against ecooorg/bf are not established. The Cloudflare Worker is a staging runtime, not an authorized production cutover.

The detailed current status and exact ImmoGR manifest counters are maintained in CURRENT_STATE.md. Keep this section synchronized with cloudflare/worker/README.md, the Pages workflow and actual Worker source; do not infer deployed state from configuration alone.
