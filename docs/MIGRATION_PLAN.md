# Mosaic migration programme

**Status:** BLOCKED at source transfer; preparation and source audit underway.  
**Target:** `ecooorg/Mosaic`  
**Source (preserve unchanged):** `ecooorg/bf`  
**Objective:** retain all four workspaces and all on-demand external integrations while removing Render and Neon as required infrastructure. GitHub is the only always-required external platform.

## Guardrails

1. Never modify `ecooorg/bf` during this migration.
2. Do not claim the target is functional until the full source, configuration contracts, tests, and runtime acceptance have been verified.
3. Preserve product capabilities, tests, data contracts, and governance unless a documented migration requires a change.
4. Keep API keys and credentials out of source, browser bundles, logs, and artifacts. External model/search/weather providers remain optional and on-demand.
5. No production cutover, source deletion/rename, or billing/hosting changes during preparation.
6. The target is public at present. Never put secrets or private operational data in it.

## Target architecture direction

- **UI:** retain React + Vite as a static frontend, published with GitHub Pages through GitHub Actions.
- **Execution:** event-triggered GitHub Actions for bounded background work. Actions are not a persistent web server or always-on worker; long tasks need checkpoints, resumability, concurrency controls, and truthful status.
- **Persistence:** remove mandatory PostgreSQL only after defining and testing a GitHub-native persistence contract. Issues/PRs/commits/releases/artifacts have different semantics and quotas; they are not a relational database. Choose storage per data class with explicit retention, locking, recovery, and privacy rules.
- **External services:** retain Gemini, OpenAI-compatible providers, Groq, Serper, search, weather, Google Drive, and other existing integrations where supported. Invoke them only when needed. Secrets belong in GitHub Actions secrets or an explicitly approved user-managed secret mechanism, never in the static frontend.
- **Authentication:** design and test secure browser-to-GitHub authorization before exposing private data or privileged Actions dispatch. Never put a GitHub token in browser storage or static assets. A static Pages site has no confidential server-side OAuth secret; this is a design gate.
- **ImmoGR scope rule:** preserve the module's current product contract. In particular, its user-facing locality search reads the selected locality's checked-in archive only; external search-provider calls are not allowed from that button. Separately approved source collection/enrichment workflows retain their own bounded provider policies. Shared search integrations remain available to other modules.

## Twelve execution stages

| # | Stage | Acceptance gate | Status |
|---:|---|---|---|
| 1 | Confirm target and protect source | Target writable; source unchanged | DONE — repositories inspected |
| 2 | Transfer source intact | Full Git history/tree, binaries, and data preserved; tree verified | BLOCKED — no clone/import/push/archive-upload operation in available connector |
| 3 | Inventory dependencies and runtime contracts | Dependency, route, env, provider, storage, and data inventory | IN PROGRESS — baseline audit: React/Vite, Express, PostgreSQL, 90 discovered env-variable names |
| 4 | Finalize GitHub-native architecture | ADRs for execution, state, auth, secrets, limits, recovery | PENDING |
| 5 | Replace mandatory PostgreSQL persistence | Durable tested adapter and migration/rollback plan | PENDING |
| 6 | Replace persistent Express/Render execution | Event-driven orchestration, queue, leases, checkpoints, recovery | PENDING |
| 7 | Publish static frontend with Pages | Reproducible build/deploy; routes and assets work | PENDING |
| 8 | Secure authentication and authorization | Reviewed browser-to-GitHub flow; least privilege; CSRF/replay protections | PENDING |
| 9 | Preserve all four workspaces | Feature parity and acceptance evidence for Chat, Expert, Architect, ImmoGR | PENDING |
| 10 | Preserve external integrations | Provider/search/weather/Drive contracts and graceful optional failures verified | PENDING |
| 11 | Full verification and rehearsal | Tests, CI, security, recovery, browser/mobile smoke, limits/cost checks | PENDING |
| 12 | Cutover and make Mosaic primary | Owner-approved cutover; source recoverable until post-cutover acceptance | NOT STARTED |

## Initial source audit (observed)

- Source default branch: `main`.
- Recursive source tree: 2,293 entries (2,076 blobs; not truncated).
- GitHub reports repository size of approximately 296,847 KiB.
- Source package: React 19 + Vite 8 frontend; Express 4 server; PostgreSQL `pg`; TypeScript/tsx; extensive tests and governance scripts.
- Model dependency includes `@google/genai`; search routing includes connector, Serper, and Gemini paths; OpenAI-compatible/Groq model routes and optional integrations exist server-side.
- Generated source environment inventory lists 90 variable names. This is a static discovery inventory, not a statement that all 90 are required.
- Existing operations documentation identifies Render as primary host and PostgreSQL via `DATABASE_URL`.
- Existing architecture says the client does not call model providers directly; the server owns authentication, budgets, search, and generation.
- Google Drive is a retained client-side OAuth integration; browser workspace data also uses IndexedDB.
- ImmoGR includes substantial archival datasets and binary assets; these must not be silently omitted.

These observations describe source structure, not a successful runtime build or live production behavior.

## Critical blocker: repository transfer

The available GitHub connector supports reading repository metadata, trees, files, and creating individual blobs/trees/commits. It does not expose repository fork/import, Git clone/push transport, or binary archive upload. A file-by-file transfer of 2,076 blobs and a roughly 297 MB repository (including large binary assets) is not a safe substitute for a faithful Git transfer.

**Required unblock:** provide a Git-capable execution path with access to both repositories (for example, a connected local/desktop Git environment where `git clone` and `git push` are available), or enable a GitHub repository import/fork workflow. Copy full history where possible, then verify tree/blob checksums and file counts. Do not proceed with an incomplete approximation.

## Next actions after transfer is unblocked

1. Verify source HEAD and copy full Git history into this repository.
2. Compare recursive trees, blob IDs/sizes, file counts, and repository metadata.
3. Run source baseline checks in a reproducible environment and record actual results.
4. Complete route, provider, secret, storage, schema, data, and workflow inventories.
5. Create architecture decision records and implementation milestones before changing runtime behavior.
