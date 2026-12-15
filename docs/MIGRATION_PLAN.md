# Mosaic migration programme

**Status:** IN PROGRESS — selective source transfer verified; runtime architecture migration underway.  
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
| 2 | Transfer required source files and runtime data | Application source, workflows, tests, configs, and required runtime data present; selected payload SHA-verified; exclusions documented | DONE — selective migration; full Git history and non-runtime historical/raw assets are intentionally not mirrored |
| 3 | Inventory dependencies and runtime contracts | Dependency, route, env, provider, storage, schema, workflow, and data inventories | IN PROGRESS — initial baseline and ImmoGR data audit recorded; full route/env/provider inventory remains |
| 4 | Finalize GitHub-native architecture | ADRs for execution, state, auth, secrets, limits, recovery | IN PROGRESS — direction approved; implementation-level ADRs and security review being written |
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

## Transfer decision and verification

The owner manually copied the application source into Mosaic. The migration is intentionally selective rather than a byte-for-byte repository mirror: the old repository remains the control copy, while historical runs, backups, raw uploads, redundant extracted-text copies, and transfer-only staging files are not placed in the runtime tree unless a code path requires them.

A recursive Git tree comparison at the start of this work found that the non-data application source was substantially present. The main remaining runtime gap was ImmoGR: the compact transfer bundle had been copied under a staging-only path (`data/immogr/archive-mosaic/`) instead of the original paths consumed by the application. The 137 payload blobs were all present in that bundle and matched their transfer manifest SHA values. They have now been restored to the original `data/immogr/...` paths; the staging copy was removed from the working tree after preserving its manifest under `docs/migration/`.

The transfer deliberately excludes the 1,135 standalone extracted `.txt` files because the corresponding `documents.jsonl` records contain `extractedText`; `server/immogr/locality-archive.ts` returns that field first and only reads `textPath` as a fallback. No runtime text data is discarded. Raw PDFs, images, CSV/SQLite/GeoJSON uploads, historical backups, recovery snapshots, and diagnostic runs remain in `ecooorg/bf`; they are not copied without a demonstrated active runtime dependency.

The source repository has not been modified during this restoration. The source tree is not mirrored byte-for-byte and full Git history has not been imported; this is an explicit scope decision, not a claim of full-tree equivalence.

## Latest audit and work log — 2026-12-15

- Both repositories are reachable with read/write access; default branch is `main`.
- Source HEAD at audit: `66c507c6baf3f14f9231c7364627b35c3c843edb`; target HEAD before this restoration: `fab8203c85f3be99bb57128ed6fd530c0cd0b4c1`.
- Source recursive tree: 2,438 entries / 2,215 blobs. Target before restoration: 1,316 entries / 1,093 blobs. This difference is primarily the deliberately untransferred ImmoGR raw/history material and staging layout; it is not a full-tree parity result.
- 137 ImmoGR runtime payload files (15,075,261 bytes) restored using the manifest's `originalPath` and verified blob SHA: 43 locality `documents.jsonl`, locality manifests/source registries, three collector state files, two official GWR files, and the central registry manifest.
- `data/immogr/registry/properties.jsonl`, `data/immogr/archive/locality-index.json`, `data/immogr/archive/source-inventory-4localities.json`, and `data/immogr/archive/batch-processing-progress.json` already matched the source and were not recopied.
- The standalone text files were omitted only because `extractedText` is embedded in `documents.jsonl`; this behavior was verified in the runtime reader.
- The source `data/immogr` README identifies `registry/properties.jsonl` as the canonical property-card source; locality `properties.jsonl` is ingestion staging, not a runtime card fallback.
- `server/database.ts` still requires `DATABASE_URL` and dynamically imports `pg`; `scripts/start.mjs` still requires `DATABASE_URL` when Project Mode is enabled and runs migrations when it is configured. Render/Neon independence is therefore NOT implemented yet.

## Immediate next actions

1. Finish the complete dependency/runtime inventory (routes, env variables, provider contracts, data access, workflows, secrets, storage).
2. Record architecture decision records for GitHub Actions execution, persistence, authentication, secret handling, quotas, locking, and recovery.
3. Implement and test the persistence adapter before removing PostgreSQL code.
4. Design the event-driven backend and static Pages client; do not expose provider secrets or privileged GitHub tokens in browser assets.
5. Keep Stages 9–12 gated on feature parity, security, integration, and cutover acceptance.
