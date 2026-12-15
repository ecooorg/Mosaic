# Mosaic GitHub-native architecture — implementation baseline

**Status:** design baseline for Stages 3–7; no production cutover.  
**Repositories:** public `ecooorg/Mosaic`; private `ecooorg/Mosaic-data`; preserved source `ecooorg/bf`.

## 1. Observed starting point (2026-12-15)

- `Mosaic` is public, writable, default branch `main`; `Mosaic-data` is private, writable, default branch `main`; `bf` remains the public, writable control copy and must not be changed.
- `Mosaic-data` already contains its private-data README and a proposed data contract, but no production records or worker workflow implementation.
- The current app is still a combined React/Vite + Express application. `package.json` identifies Express and `pg` as dependencies; the start script requires `DATABASE_URL` when Project Mode is enabled and applies SQL migrations when it is set.
- `server/database.ts` lazily imports `pg` and fails without `DATABASE_URL`. Project, task, run, job, budget, plan, approval, artifact and diagnostic services issue SQL directly or through a thin pool abstraction.
- There are 50 SQL migration files: 001–019 and 031–061. The latter group contains extensive ImmoGR persistence, including discovery sessions, source outcomes, crawl checkpoints, locality and property state. This is a major migration surface, not a single projects table.
- The current frontend routes are rooted at paths such as `/project`, `/architect` and `/immogr`; `vite.config.ts` currently has no Pages base-path configuration and the UI still contains BiForge branding.
- The latest Core CI run observed during this audit (run 64, commit `c991054a`) completed successfully. This is a source/CI baseline only; it does not demonstrate GitHub-native runtime operation.

## 2. Runtime separation

The target is three planes:

1. **Public presentation plane — GitHub Pages**
   - React/Vite static assets only.
   - No Express process, database connection, provider secret, GitHub App private key, installation token, or privileged workflow credential in the bundle.
   - Browser code calls GitHub APIs only with the short-lived user token issued for the approved private data repository.
2. **Private state plane — Mosaic-data**
   - Canonical user-owned state, projects, conversations, task envelopes/events/checkpoints, approvals, budgets, artifact manifests and private small artifacts.
   - No provider secrets or GitHub App client secret stored in Git.
   - Per-user namespace keyed by immutable GitHub numeric user ID, not login.
3. **Execution plane — GitHub Actions in Mosaic-data**
   - Bounded, event-triggered workers run checked-out Mosaic code and use provider secrets from the private repository's Actions Secrets.
   - Workers checkpoint and commit durable state before reporting completion.
   - No infinite polling worker or assumption that an Actions runner is a web server.

External AI/search/weather/Drive providers remain optional, on-demand integrations. They are not part of the always-on infrastructure.

## 3. Persistence design direction

GitHub's Git data API is the persistence primitive, not Issues as a relational database:

- Each logical entity is a separate JSON document under an owner-scoped path.
- Append-only events use immutable, uniquely named records partitioned by date and entity.
- Binary outputs use Git LFS only if a separately verified contract supports it; otherwise small artifacts are stored as Git blobs and large artifacts are split/attached through a documented release/artifact policy. Actions artifacts are temporary transport, not the sole durable copy.
- Every record carries schema version, stable ID, owner GitHub ID, UTC timestamps, revision, and explicit parent references.
- Writes use a read-head → validate expected revision → create blobs/tree/commit → compare-and-swap ref update sequence. A rejected expected-head update is a conflict, not permission to force-push.
- Idempotency keys protect create/dispatch; task claims use expiring leases plus fencing tokens and recovery scans.
- The initial single-owner deployment still enforces owner IDs and repository/path allowlists. A private repository is not, by itself, user authentication or multi-tenant isolation.

No PostgreSQL table is removed until its reads, writes, constraints, transaction boundaries, indexes, and retention semantics have an explicit target mapping and passing parity tests.

## 4. Authentication profile — owner-approved with explicit risk

The owner approved the GitHub App web authorization-code flow with PKCE S256, token restriction to repository ID `1497525425`, and in-memory-only token handling, including the fact that the public static client cannot keep its App client secret confidential.

GitHub's current documentation explicitly classifies a single-page web application as a public client: its client secret must ship in application code and cannot be treated as confidential. PKCE improves authorization-code binding but does not make the client secret secret or make a public client trustworthy. Accordingly:

- Client ID and the exposed client-secret value are public client material, not an authentication factor or security boundary.
- The user access token is the sensitive credential: keep it in memory only; never persist it in localStorage, IndexedDB, URL, logs, or artifacts.
- Request only the private Mosaic-data repository; validate authenticated user ID, repository ID, path prefix, operation and payload size before every operation.
- No provider secrets, GitHub App private key, or installation token enter the browser.
- Use strict CSP, no third-party scripts, dependency pinning/audits, origin/state validation, PKCE S256, short-lived expiring tokens, logout/clear-memory behavior and revocation handling.
- The private data repository remains single-owner. Do not add collaborators unless sharing all data is intended.
- If the App configuration cannot restrict the token to the one repository or the browser token must gain broader scopes, stop before enabling production access.

This is an accepted public-client risk, not equivalent to a confidential server-side OAuth design.

## 5. Stage-by-stage implementation sequence

### Stage 3 — complete inventory
- Map every SQL table/index/constraint and every database callsite.
- Map all HTTP routes to browser workflows and determine which can become local UI logic, GitHub API operations, or bounded Actions jobs.
- Refresh environment-variable inventory from actual code and classify public build values, Actions secrets, optional provider credentials and obsolete Render/Neon values.
- Identify file/blob size, rate-limit and Actions quota constraints.

### Stage 4 — architecture
- Finalize the data schema and transaction-to-commit mapping.
- Define job envelopes, worker protocol, lease/fencing/retry semantics, cancellation and recovery.
- Define the Pages route/base-path strategy and browser auth lifecycle.
- Define secret rotation, logging redaction, quotas, backup/export/restore and failure behavior.

### Stage 5 — GitHub-native backend
- Implement a typed GitHub-data adapter with strict path/owner validation, schema validation, expected-head writes and conflict handling.
- Implement a task dispatch/status API over GitHub Actions in the private repository.
- Keep legacy PostgreSQL adapters available behind an explicit compatibility boundary until parity acceptance; do not silently fall back to Neon/Render.

### Stage 6 — data transfer
- Build an export/import tool that reads a PostgreSQL snapshot, maps all entities, verifies counts/hashes/references, and supports rollback.
- Migrate only after a real source snapshot and target restore test are available. No credentials or production data are requested or exposed in this design phase.

### Stage 7 — workers
- Add bounded workflow_dispatch workers in Mosaic-data; checkout the pinned Mosaic revision.
- Add idempotent queue claims, leases/fencing, heartbeat/checkpoints, retry/backoff, concurrency controls and abandoned-run recovery.
- Use Actions Secrets for provider credentials and prevent private prompts/results from entering public logs/artifacts.

### Stages 8–12
- Publish Pages only after SPA paths, base URL, CSP and static asset checks pass.
- Enable authentication only after the GitHub App installation/permissions/callback configuration is independently verified.
- Run module-level parity, provider integration tests and side-by-side BiForge comparisons.
- Production cutover remains a separate owner decision; old Render/Neon resources are not modified by this migration work.

## 6. Current blockers and explicit non-claims

- PostgreSQL is still required by the current server and Project Mode; Render/Neon independence is not implemented.
- The 50 SQL migrations and direct SQL callsites have not yet been mapped in full.
- `Mosaic-data` is initialized but is not yet a tested persistence service.
- GitHub App configuration and installation have not been verified; approval of the design is not evidence of configuration.
- Pages is not yet deployed or validated.
- No production data has been migrated and no cutover has occurred.
