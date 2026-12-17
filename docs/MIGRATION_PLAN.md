# Mosaic migration programme

**Status:** PREPARATION FOR CLOUDFLARE + GITHUB — source transfer and audit work retained; the interactive GitHub Actions backend is transitional and is being replaced. Full migration and four-space acceptance are NOT complete.  
**Target:** `ecooorg/Mosaic`  
**Source (preserve unchanged):** `ecooorg/bf`  
**Objective:** retain all four workspaces and all on-demand external integrations while removing Render and Neon as required infrastructure. GitHub is the source-control/CI platform; Cloudflare is the application runtime and storage platform.

## Guardrails

1. Never modify `ecooorg/bf` during this migration.
2. Do not claim the target is functional until the full source, configuration contracts, tests, and runtime acceptance have been verified.
3. Preserve product capabilities, tests, data contracts, and governance unless a documented migration requires a change.
4. Keep API keys and credentials out of source, browser bundles, logs, and artifacts. External model/search/weather providers remain optional and on-demand.
5. No production cutover, source deletion/rename, or billing/hosting changes during preparation.
6. The target is public at present. Never put secrets or private operational data in it.

## Target architecture direction (superseded 2026-12-16)

The former GitHub-only backend direction below is retained in historical work-log entries only. The current target is documented in [CLOUDFLARE_GITHUB_ARCHITECTURE.md](CLOUDFLARE_GITHUB_ARCHITECTURE.md):

- **UI and CI/CD:** GitHub Pages and GitHub Actions.
- **Interactive backend/auth:** Cloudflare Workers.
- **Async execution:** Cloudflare Queues with checkpoints, bounded retries and dead-letter handling.
- **Relational state:** Cloudflare D1 after deliberate PostgreSQL-to-SQLite migration.
- **Files/artifacts:** Cloudflare R2.
- **Providers:** server-side optional integrations with secrets outside the browser and Git.
- **ImmoGR:** preserve its current archive-first user-facing locality search contract and separately controlled collection/enrichment workflows.

GitHub Actions is not the interactive API or task backend.

## Twelve execution stages

| # | Stage (translated from the owner DOCX) | Acceptance gate | Status |
|---:|---|---|---|
| 1 | Create the new Mosaic repository | Target repository exists and is writable; source remains unchanged | DONE — target created and source protected |
| 2 | Copy BiForge in full | Application source, workflows, tests, configuration, and all required runtime/operational data transferred; exclusions and checksums documented | DONE — selective migration by active code-path evidence; no full Git history or unused raw/history archive mirror |
| 3 | Inventory all Render and Neon dependencies | Full inventory of hosting, database, env vars, API routes, providers, storage, workflows, and secrets | IN PROGRESS — server/DB/startup, route, migration, workflow, and ImmoGR data audits recorded; verified source inventory now covers 58 tables, 579 columns, 261 constraints and 138 indexes; per-table classifications are documented; classified data export and application import remain |
| 4 | Design the new architecture | ADRs for GitHub-native backend, data model, task execution, Pages, auth, security, limits, and recovery | IN PROGRESS — public Mosaic/private Mosaic-data split, draft-release datasets, Git-CAS task state, Actions worker, GitHub App PKCE broker and Pages gate documented; App registration/installation and runtime limits/recovery ADR remain |
| 5 | Build the GitHub-native backend | Core backend APIs and persistence/execution interfaces implemented and tested without Render/Neon | IN PROGRESS — GitHub content/release storage, task envelope/state/CAS, broker upload, Actions dispatch, task status/result and integrity primitives implemented; full product-service ports remain |
| 6 | Transfer the database and storage mechanisms | All required database state/data migrated to the new storage contract with integrity, concurrency, and recovery tests | IN PROGRESS — refreshed authoritative snapshot run 49561515114 restored successfully into PostgreSQL 16 and stored as a private 7-day artifact; checksum/size verified; three approved datasets are preserved in a private draft Release; checksum/archive/row-count/stable-key round-trip passed and immutable manifest committed; isolated PostgreSQL 16 import of the bundle passed with exact row-JSON comparison (communes 100, localities 45, properties 164; run 49597092399); application-level import and recovery tests remain |
| 7 | Transfer background tasks | Durable task queue, bounded Actions workers, leases, checkpoints, retries, and recovery | IN PROGRESS — private request-envelope contract and validator added; initial durable worker, Git-CAS lease/heartbeat/result publication and brokered submission/status/result adapters implemented; ImmoGR locality-search handler (archive only) added and CI-tested; real browser-to-worker acceptance, automatic re-dispatch after runner loss and ImmoGR maintenance handlers remain |
| 8 | Publish the interface through GitHub Pages | Reproducible static build/deploy; routing, assets, and browser flows work | IN PROGRESS — Pages-origin API CORS and auth client contracts tested; Pages build workflow, /Mosaic/ base path, SPA fallback and route normalization implemented; Pages deployment is explicitly gated until GitHub auth and browser runtime acceptance pass |
| 9 | Transfer authentication | Reviewed GitHub App authorization, least privilege, token lifecycle, CSRF/replay and privacy tests | IN PROGRESS — OAuth broker, private task-upload route, PKCE runtime page and result reader implemented/tested; App registration, Worker deployment/config and real browser sign-in remain |
| 10 | Fully test all four modules | Feature-parity and regression acceptance for Chat, Expert, Architect, and ImmoGR | IN PROGRESS — existing provider-free CI suites pass; GitHub-native runtime parity not demonstrated |
| 11 | Verify all external integrations | Gemini, OpenAI-compatible providers, Groq, Serper, search, weather, Drive, and other optional integrations verified | IN PROGRESS — live Gemini generation passed 4/4; Gemini generation passed; Google Search grounding is not required. Worker uses Serper → Brave → Tavily; provider credentials and live search acceptance in Mosaic-data remain unverified; Jina is page extraction, not search |
| 12 | Compare against the working BiForge | Side-by-side feature, data, behavior, and recovery comparison with the preserved source | IN PROGRESS — source architecture and module contracts inventoried; parity gaps recorded below |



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

A recursive Git tree comparison at the start of this work found that the non-data application source was substantially present. The main remaining runtime gap was ImmoGR: the compact transfer bundle had been copied under a staging-only path (`data/immogr/archive-mosaic/`) instead of the original paths consumed by the application. The 137 payload blobs were all present in that bundle and matched their transfer manifest SHA values. They have now been restored to the original `data/immogr/...` paths; the staging copy was removed from the working tree after verification; the source manifest remains in `ecooorg/bf` as the preserved control record.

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


## 2026-12-15 execution log — runtime data restore and CI hygiene

The transfer report is maintained in this plan because repository documentation governance requires a flat `docs/` directory. The exact per-file source manifest remains in the preserved source repository at `data/archive_mosaic_flat/FLAT_TRANSFER_MANIFEST.json`.

- Commit `521f4495ebd630c479a4546dd6b98329be3ae594` restored all 137 payloads to the original runtime paths. A post-commit recursive-tree check verified **137/137** target blob SHAs against the source transfer manifest. The staging-only `data/immogr/archive-mosaic/` directory is absent from the target working tree.
- The runtime reader in `server/immogr/locality-archive.ts` returns `document.extractedText` before attempting the optional `textPath` fallback. The 1,135 standalone extracted text files were therefore excluded without losing the text content needed by locality search.
- Canonical property cards (`data/immogr/registry/properties.jsonl`), locality index, source inventory, and batch progress were already source-identical; they were not copied again.
- The GitHub Actions runs triggered by the restore commit reported failures in the documentation-integrity, archive-regression, and compact-render workflows. The first is explained by the temporary nested `docs/migration/` folder, which violated `scripts/docs-integrity.mjs`; that folder has been removed. The other two failures remain under investigation and are **not** treated as passed.
- Removed the empty placeholder workflow `.github/workflows/CI.yml`; it was an invalid empty workflow and had its own failing run. The real `.github/workflows/ci.yml` and `.github/workflows/core-ci.yml` remain.
- No secrets were read or written. No production host, database, billing setting, or repository visibility was changed.

## Stage 3 inventory — confirmed facts and open items

### Confirmed runtime dependencies

- Frontend: React 19 + Vite 8.
- Backend: Express 4, started from `server.ts` through `scripts/start.mjs`.
- Database: `server/database.ts` validates `DATABASE_URL`, dynamically imports `pg`, and checks the `schema_migrations` table plus `001_project_state`.
- Startup: `scripts/start.mjs` requires `APP_PASSWORD`, `SESSION_SECRET`, and `DATABASE_URL` when `ENABLE_PROJECT_MODE=true`; if `DATABASE_URL` exists it runs `scripts/migrate.mjs` before importing the server.
- AI/search integrations: `@google/genai`, OpenAI-compatible/Groq provider routes, Serper and other search paths are present. These remain optional/on-demand; no provider key may move into browser assets.
- Google Drive is a client-side OAuth integration and browser workspace data also uses IndexedDB.
- GitHub Actions already hosts several ImmoGR maintenance/regression workflows. They must be reviewed individually; a workflow is not automatically suitable as a user-facing backend job.

### Confirmed platform constraints

- GitHub Pages is static hosting; its official Actions publishing flow builds the site, uploads a Pages artifact, then deploys it with `pages: write` and `id-token: write` permissions.
- GitHub-hosted Actions jobs have a six-hour execution ceiling. Actions therefore remain bounded workers with checkpoints and resumability, not a permanent Express replacement.
- Actions artifact storage has plan-specific quotas and retention behavior; it cannot be assumed to be the durable project database.
- GitHub's own guidance recommends authorization-code flow with PKCE for browser apps and warns against casually enabling device flow for apps with a web interface. The GitHub App web flow still requires a client secret for token exchange. A pure static frontend cannot keep that secret confidential. The production auth design must therefore be resolved before private state or privileged Actions dispatch is exposed.

### Outstanding inventory

- Complete route/API and authorization matrix.
- Full environment-variable inventory classified as required, optional, deprecated, workflow-only, and secret.
- Every provider's call sites, fallback policy, timeout, budget, and secret source.
- All PostgreSQL tables, migrations, transactions, leases, and queries mapped to state classes.
- Existing workflow trigger/permission/secrets review and Pages deployment readiness.
- Runtime tests after data restore; current failed Actions runs remain open evidence.

## Next implementation sequence

1. Complete Stage 3 inventory and diagnose the outstanding Actions failures.
2. Finalize Stage 4 ADRs, including repository visibility, browser authentication, GitHub state semantics, locking, and recovery.
3. Implement Stage 5 persistence behind a compatibility adapter; keep PostgreSQL support only during migration tests, then remove mandatory dependency.
4. Implement Stage 6 event-driven execution and resumable task protocol.
5. Implement Stage 7 static Pages build/deploy.
6. Implement Stage 8 authorization only after the data-visibility decision is settled.
7. Run Stages 9–11 feature, integration, security, recovery, and cost/limit acceptance.
8. Stage 12 remains owner-gated; never cut over or retire the source automatically.


## 2026-12-15 continuation — private data plane and Stage 3/4 evidence

### Source basis

The 16-page owner-provided migration DOCX remains the baseline for the 12 stage names and the migration principles. It explicitly requires retaining all on-demand AI/search integrations, preserving the old BiForge independently, not treating Actions as a permanent server, and preserving all four product workspaces. The current product-agent distinction remains Chat, Expert, Architect; ImmoGR is a module.

### Private data repository

The owner created `ecooorg/Mosaic-data` and approved the split: public Pages/application, private user data. The connected GitHub App installation sees this repository and reports admin/maintain/push/pull permissions. The repository is confirmed private. It is initialized with:
- `README.md` — privacy boundary, allowed content, and no-secrets rules.
- `DATA_CONTRACT.md` — proposed data envelope, concurrency, task lifecycle, authorization, privacy, and migration acceptance requirements.

No user conversations, project data, provider keys, OAuth secrets, or access tokens have been written there. The new repository is a design boundary only until Stage 8 authorization and Stage 5 persistence are implemented and tested.

### Stage 3 inventory — new evidence

- Existing generated route inventory reports 117 routes; this is a prior generated artifact, not yet regenerated against current source.
- Existing generated environment inventory reports 90 variable names; it is stale (for example, it omits the confirmed `DATABASE_URL` use), so it is not a complete current contract.
- Target contains 50 numbered SQL migration files, including Project Mode and ImmoGR migrations. One migration (`061_restore_immogr_incomplete_research_leads.sql`) is approximately 608 KB and must be reviewed as data-bearing migration content before any database export/import.
- Target contains 17 non-placeholder GitHub Actions workflow files. Their triggers, permissions, secrets, concurrency, retention, and cross-repository access are not yet fully classified.
- CI at commit `e20fa08fb6adae4185a9708da3d587d0ccc89df7` failed in `Documentation and scripts integrity`; TypeScript, core tests, public-page smoke, and production build were skipped. This is not a product test failure and must not be represented as a passing build. The available job log reports README marker and docs allowlist/layout failures; those are being corrected and rerun.
- Private repository initialization completed in `ecooorg/Mosaic-data`: README commit `5406edceacdb4531a84c188f559923e97ee2ab3d`; data contract commit `c75b82f4ba456913ca937937b7cc2d21d56fb871`.

### Stage 4 — architecture/security constraints

GitHub's current guidance recommends authorization-code flow with PKCE for browser applications and advises against enabling device flow for applications with a web interface. GitHub also documents that a public client cannot keep its client secret confidential; the public client must be treated accordingly. Therefore, a browser-only Pages deployment must not be treated as a trusted server. The app must use least-privilege user authorization limited to the private data repository, avoid persistent exposure of tokens, and pass a dedicated threat review before production data is accessible. No device-flow shortcut is approved.

### Next actions

1. Correct and rerun the documentation-integrity gate; then capture the actual TypeScript, core-test, smoke, and production-build results.
2. Regenerate route and environment inventories from the current source, classify every variable and route, and map each SQL table/query/transaction to a persistence data class.
3. Review all 17 workflows for trigger permissions, cross-repository writes, secrets, concurrency, artifact retention, and public-log leakage.
4. Complete Stage 4 ADRs and threat model; decide whether GitHub App user authorization can meet the required browser security boundary without a persistent broker.
5. Only then implement Stage 5/6 storage and event execution adapters. Keep the PostgreSQL path available for migration/rollback tests until parity is proven.


## 2026-12-15 continuation — selective ImmoGR processor inputs and repository decoupling

### Additional source files restored

A second dependency audit found that the first 137-file runtime bundle covered locality search but did not include every input needed by the existing ImmoGR processing workflows. The following **40 additional files** were copied from the preserved source at exact original paths and verified by Git blob SHA:

- 35 non-empty locality `archive/<locality>/properties.jsonl` files — read by `server/immogr/archive-collector.ts` and `server/immogr/canonical-registry.ts` for property-card processing and canonical-registry aggregation.
- 3 root-level owner-supplied PDFs — `manual-upload-index.ts` scans root-level PDFs and includes locality-assigned uploads in locality archive search. Only the three files whose names map to supported localities were included.
- `data/immogr/registry/excluded-properties.jsonl` — canonical registry processing reads and preserves prior exclusions; using the older target copy could reintroduce aggregate false positives.
- `data/immogr/README.md` — source data dictionary and stewardship notes.

The source `.github/dependabot.yml` was also restored as repository maintenance configuration.

### Explicit exclusions from this selective copy

- The 1,135 extracted `.txt` files remain omitted because each document's text is already embedded in `documents.jsonl` as `extractedText`; the runtime reader consumes this field before its optional `textPath` fallback.
- 41 `official-registers/manual-exports.jsonl` files are not read by the current runtime locality reader or the inspected property-card processor; source registries, document indexes, manifests, and property staging files are retained.
- Per-locality `.gitkeep` placeholders are not runtime data.
- The two museum PDFs do not receive a locality from the current filename-only assignment function. PDFs in the nested `manual_uploads/other/` folder are not scanned by the current reader. CSV, SQLite, GeoJSON, raw backups, recovery snapshots, diagnostic runs, and historical reports are not required by the current locality-search or property-card processing paths examined. They remain in `ecooorg/bf` and are not deleted.
- `contact-enrichment-report.json` and `second-pass-enrichment-report.json` are reporting outputs, not inputs to the inspected runtime paths.

### Runtime repository defaults corrected

Four ImmoGR modules in Mosaic previously fell back to `ecooorg/bf` when the repository environment variable was absent. That would have left an implicit runtime dependency on the old repository. Their defaults now point to `ecooorg/Mosaic`:
- `server/immogr/locality-archive.ts`;
- `server/immogr/archive-collector.ts`;
- `server/immogr/batch-processing.ts`;
- `server/immogr/manual-upload-index.ts` (generated evidence URLs now point to Mosaic).

All 12 ImmoGR workflow definitions use `${{ github.repository }}` for repository context where applicable. The archive collector ran successfully in Mosaic after this change and committed its updated queue/budget state to Mosaic itself. The ImmoGR archive regression workflow passed. This is the first confirmed proof that the migrated collector writes to the new repository, not to `bf`.

### Tree audit and acceptance boundaries

A recursive source/target tree comparison confirms:
- no non-data application source file is missing; the only source-only non-data file found was the Dependabot config, now restored;
- exact path/hash parity is not the goal for intentionally customized Mosaic files (README, migration docs, governance scripts, and the four repository-default modules);
- expected data differences remain: omitted text duplicates, transfer-only staging, raw/manual exports, backups/recovery/reports, and collector state files updated by Mosaic's own successful run;
- all 35 non-empty locality property staging files, the excluded-property registry, the three locality-mapped PDFs, canonical registry, and the original 137-file locality runtime bundle are present in Mosaic.

The target is therefore a **selective runtime migration**, not a full Git mirror. The legacy repository remains the untouched control copy; the target's archive state will naturally diverge as its own workflows execute.

### CI evidence and outstanding failures

- ImmoGR archive regression: **PASS** on commit `e00f9933a906c0d21af42379ba94bc6563fe1e55`.
- ImmoGR scheduled archive collection: **PASS**; it committed updated operational state to Mosaic.
- Core CI run on `fdae1b932adf3a9832e53635fb1dce71a9e523f4`: repository copy/language policy and documentation/script integrity passed, TypeScript typecheck passed; core tests failed because `tests/governance-repo.test.mjs` did not yet allow `docs/MIGRATION_PLAN.md`. That allowlist has now been corrected in `tests/governance-repo.test.mjs`.
- A prior self-test failed because the empty `scripts/.gitkeep` placeholder was not on the scripts allowlist; the placeholder has been removed.
- Core CI has been rerun on the latest test/documentation changes. Its result is pending at the time of this update; no production build or end-to-end acceptance is claimed yet.

### Stage 3/4 status

Stage 3 is materially advanced but not complete: the 117-route and 90-environment-variable generated indexes are stale and must be regenerated; every environment variable, API route, provider call path, database table/query/transaction, workflow permission, and secret still needs classification. The 50 SQL migrations include Project Mode and ImmoGR; the 608 KB data-bearing migration `061_restore_immogr_incomplete_research_leads.sql` requires a dedicated review before any DB export/import.

Stage 4 has the owner-approved public/private repository split and a draft Git-backed persistence contract in `ecooorg/Mosaic-data/DATA_CONTRACT.md`. Authentication, cross-repository token exchange, concurrency, leases, recovery, quotas, and threat-model review remain open gates. No private user data is being written yet.

## Updated next actions

1. Confirm the latest Core CI result; fix only failures with reproducible evidence.
2. Complete the current-source route, environment, provider, PostgreSQL, and workflow inventories.
3. Finish Stage 4 ADRs and the GitHub App authorization threat model; no private data exposure before acceptance.
4. Implement Stage 5 persistence adapter with mock and integration tests against the private `Mosaic-data` repository; retain PostgreSQL for parity/rollback tests.
5. Implement Stage 6 bounded, idempotent, resumable Actions tasks with leases and recovery.
6. Implement Stage 7 Pages deployment after static-build and asset-path checks.
7. Implement Stage 8 auth only after the App credentials and token handling are approved.
8. Run Stages 9–11 acceptance; Stage 12 is the side-by-side comparison with the working BiForge; any production cutover after acceptance is a separate owner-approved action.


## Stage 3 — deeper route and database inventory (2026-12-15)

### HTTP/API surface — preliminary static count

A source scan of the main Express route modules found **121 literal route registrations** across:
- `server.ts`: 23 (including the catch-all);
- `server/projectRoutes.ts`: 60;
- `server/immogr/index.ts`: 26;
- `server/compatibilityRoutes.ts`: 3;
- `server/healthRoutes.ts`: 4;
- `server/authRoutes.ts`: 3;
- `server/opsRoutes.ts`: 2.

This is a preliminary registration count, not a finalized unique-route inventory: aliases, catch-all routes, parameter patterns, and middleware-mounted routers must be normalized. The generated route inventory previously reported 117 and is therefore not accepted as current evidence. Project Mode routes cover project CRUD/state, task/run queueing, approvals, plans/budgets, gates, code tasks/build jobs, artifacts, diagnostics, and ledger. ImmoGR exposes archive/locality search, manual reviews, saved cards, source-first operations, discovery, process jobs, and run event streams.

### Environment contract — preliminary

The generated inventory contains 90 environment-variable names but is stale and not yet classified. A direct scan of `server.ts` alone finds 58 distinct `process.env` names, including:
- Render/HTTP startup: `PORT`, `RENDER_EXTERNAL_URL`, `SERVICE_URL`, `TRUST_PROXY_HOPS`, `NODE_ENV`;
- mandatory Project Mode persistence/auth: `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `ENABLE_PROJECT_MODE`, `ENABLE_APP_AUTH`;
- PostgreSQL tuning: `PGSSLMODE`;
- AI/search providers: Gemini, Groq, Serper, Jina, Serp2, Cloudflare Workers AI;
- operational budgets, rate limits, worker lease/poll/heartbeat, model fallback, search limits, and webhook settings.

These variables must be classified from all call sites as required, optional/on-demand, workflow-only, deprecated/Render-only, or secret. The presence of `DATABASE_URL` in server source is confirmed; the old generated index omitting it is a known defect.

### PostgreSQL schema and transaction map

The target contains 50 numbered SQL migrations:
- `001–019`: core Project Mode, project state/version history, events/audit, artifacts, usage ledger, routes/model health, tasks/runs/events, jobs, budgets/plans/approvals, gates, code tasks, provider snapshots, diagnostics, build jobs, model request slots, and application logs.
- `031–060`: ImmoGR source/listing/property/review domain, communes/localities, evidence, discovery sessions/leads/crawl state, monitoring, UI snapshots, property identity/rental episodes, and public contact points.
- `061_restore_immogr_incomplete_research_leads.sql`: a roughly 608 KB data-bearing restoration migration that must be reviewed separately before database export/import.

The main database consumers include `projectRepository.ts`, `projectRoutes.ts`, `taskService.ts`, `queueService.ts`, `planService.ts`, `gateService.ts`, `codeTaskService.ts`, `artifactRepository.ts`, `modelHealth.ts`, `ledger.ts`, `opsRoutes.ts`, and `projectDiagnostics.ts`.

This is not a simple key/value persistence replacement. Current semantics depend on SQL transactions, `SELECT ... FOR UPDATE`, uniqueness constraints, partial unique indexes, advisory transaction locks, aggregate queries, ordered event sequences, leases, and idempotency keys. The replacement must model each invariant explicitly. A JSON-file-per-record design alone does not prove atomic multi-record operations or safe concurrent writers.

### Stage 3 completion checklist

- [x] Confirm `DATABASE_URL` is mandatory in Project Mode startup and PostgreSQL is dynamically loaded through `pg`.
- [x] Identify 50 numbered migrations and major domain/table families.
- [x] Identify core database-consuming service modules and transaction/locking patterns.
- [x] Identify major API route groups and produce a preliminary static registration count.
- [ ] Generate normalized route inventory from the current tree and include middleware/auth requirements.
- [ ] Generate current full environment-variable inventory from all source, scripts, and workflows.
- [ ] Complete provider call-site, fallback, timeout, budget, and secret-source matrix.
- [ ] Complete workflow trigger/permission/concurrency/cross-repository/secret review.
- [ ] Map every SQL table and query to an owner, data class, consistency level, and replacement operation.
- [ ] Review migration 061's data payload and determine the safe import procedure.

Stage 3 remains **IN PROGRESS** until the unchecked items are complete.


## 2026-12-15 — test-fixture preservation and Stage 4 authorization gate

The ImmoGR self-test exposed one more legitimate recovery dependency: `tests/immogr-canonical-registry.test.mjs` verifies that all 401 records in the historical recovery backup can be parsed and that 390 residential properties and 11 exclusions are recovered. The original source file was intentionally not copied into runtime `data/immogr/recovery/` because it is a historical backup, but the regression test requires its bytes. It has therefore been preserved as a dedicated test fixture at `tests/fixtures/immogr/PROPERTY_CARDS_ARCHIVE_401.original.md`, and the test now reads that fixture. This keeps the historical recovery asset out of the runtime data tree while preserving the recovery regression.

CI evidence:
- Core CI on `b7d23929aaf7d921cd61ed5a7371b389a5986e90`: **PASS** — repository/language policy, docs/scripts integrity, TypeScript, core tests, public-page smoke, and production build all passed.
- ImmoGR archive regression on `e00f9933a906c0d21af42379ba94bc6563fe1e55`: **PASS**.
- ImmoGR scheduled archive collection on `e00f9933a906c0d21af42379ba94bc6563fe1e55`: **PASS**, with operational state committed to Mosaic.
- ImmoGR self-test on `5572708d2589128aa17c3718c5ff6496ddb0e766`: **PASS** after moving the historical 401-card recovery file into `tests/fixtures/immogr/` and updating the test path. The prior missing-fixture failure is resolved.

### Stage 4 — final authorization choice requires owner confirmation

The recommended GitHub-only solution is a public SPA using GitHub App web authorization with PKCE S256 and a user token restricted to the single private repository `Mosaic-data`. The App would be installed only on `Mosaic-data`; production user-task workflows would also live there and check out the public Mosaic source read-only. This keeps the browser from receiving write access to the public source repository.

The unavoidable tradeoff is that GitHub requires a GitHub App client secret in the web authorization-code exchange. In a static public SPA, it cannot be kept confidential; it becomes visible in the built JavaScript bundle. PKCE and the one-repository token restriction reduce the risk, but do not make the client secret confidential. No server-side broker is available under the chosen GitHub-only infrastructure rule. Device flow is not selected for a browser UI.

**Owner decision required before implementation:** explicitly accept this public-client tradeoff, or authorize a trusted token broker (which would add another persistent service and depart from the GitHub-only rule). Until that decision is made, do not expose private data to the public Pages client and do not request or store App credentials.

If accepted, create `Mosaic Data Gateway` with:
- installation restricted to `ecooorg/Mosaic-data` only;
- `Contents: Read and write`, `Actions: Read and write`, `Metadata: Read-only`;
- no device flow, no webhooks, no organization permissions;
- homepage and callback: `https://ecooorg.github.io/Mosaic/`;
- expiring user authorization tokens enabled; do not request offline/refresh access.

Then provide the public Client ID and add the Client Secret to Mosaic's Actions Secrets as `VITE_GITHUB_APP_CLIENT_SECRET`. It will be embedded in the public bundle and must be treated as public client material; never paste it into chat or commit it. The browser token itself stays in memory only and is scoped to the private repository.


## 2026-12-15 — active ImmoGR enrichment workflow dependencies

The compact-card workflow exposed a small set of additional **active control/state files** that were not part of locality search but are read by the existing registry-maintenance workflow. These were audited and selectively restored:

- `data/immogr/enrichment/review/valuation-research-candidate-manifest.json` — status is `REVIEW_ONLY_NOT_CANONICAL`. The current 563-card registry already contains valuation review metadata at integration version 2 for all 563 records, so the integration script recognizes the candidate as already applied and exits before reading its 12 historical shards. The shards and large review datasets were therefore not copied.
- `data/immogr/enrichment/manual-research/progress.json` — durable cursor/history for the manual research workflow.
- `data/immogr/enrichment/manual-research/contact-discovery-2026-12-07-nocasa-advertising-correction.jsonl` — the single staged batch referenced by `progress.json:lastRun`; the workflow reads this file even when the batch is already marked APPLIED.
- `data/immogr/discovery/pending.json` — state is `APPLIED`, so the workflow does not need the historical discovery batch file.

This is a deliberate minimum set. The remaining historical manual-research batches, valuation candidate shards, GWR candidate review file, previous building overlay, and completed discovery batch are not required by the current workflow state because their results are already reflected in the canonical registry or the current durable cursor says they are applied. They remain in the source control copy.

### Latest verification

- ImmoGR self-test on `5572708d2589128aa17c3718c5ff6496ddb0e766`: **PASS** — archive regression tests, script allowlist, typecheck, and production client/server build all completed successfully.
- Core CI on `55695907b3d77fe84dc075ea4829af2c1806e757`: **PASS**.
- Compact-card render on `b16abfeb1f6c735c375dd7333229f856f468a450`: **PASS** after restoring the four active workflow state files. All integration, rendering, card presentation, type-safety, rebase, and atomic commit steps completed successfully.
- Core CI on `aa21b71b373a844c319bcf6ca33e1cc3cb87fd5b` is in progress after the final documentation update; no result is claimed until it completes.

The compact-render workflow is an important additional check: it proves that the canonical registry, manual research state, discovery state, and checked-in HTML derivative can be maintained together in Mosaic. Stage 2 remains a selective migration; no broad historical/review archive copy is authorized by this finding.


### Private data repository documentation update

The private repository `ecooorg/Mosaic-data` now has the initial data contract plus the selected single-repository GitHub App authorization profile. The private repository's `DATA_CONTRACT.md` now also documents the single-repository PKCE authorization profile. The repository remains private and currently contains documentation only; no private user records or credentials have been stored.


## Final selective-tree verification after active workflow restoration (2026-12-15)

Compared source `ecooorg/bf` at `66c507c6baf3f14f9231c7364627b35c3c843edb` with Mosaic at `8cc2fd8f2cc48b0f7f386168a89f35760c5569c2`:

- Source: 2,215 blobs; target: 964 blobs.
- **No source non-data file is missing** from Mosaic.
- 12 non-data paths differ by design: README/docs, governance allowlists, the two regression tests, three ImmoGR workflow triggers, and four ImmoGR repository-default modules. These changes are migration-specific and recorded above.
- The 1,429 source-only paths are data-only exclusions: transfer staging, duplicated extracted text, manual export history, unreferenced review shards/batches, raw/manual assets not read by the current code paths, backups/recovery/runs/reports, and other historical material. They remain in the source.
- The initial 137-file runtime payload was SHA-identical at restoration time. Four files have since diverged because Mosaic's own successful workflows updated them: `manual-download-queue.json`, `queue-summary.json`, `storage-budget.json`, and `registry/manifest.json`. This is expected target-owned operational state, not transfer corruption.
- All 44 additional selected files (35 locality property inputs, 3 locality-mapped PDFs, excluded-properties registry, ImmoGR README, and 4 active enrichment/discovery workflow state files) are present and SHA-identical to the source at this audit.
- The compact HTML derivative and some archive state also differ because Mosaic's own workflows generated/updated them.

No source repository file was modified. This is the verified selective migration boundary; no further source-only data is copied unless a live code path or failing acceptance test demonstrates the need.


## 2026-12-15 continuation — owner confirmed Stages 1–12

The owner confirmed the previously proposed authorization profile and directed continuation through all twelve stages. This confirmation is recorded as approval of the documented public-client tradeoff, not as proof that the GitHub App has been created or installed.

### Repository and runtime recheck
- `ecooorg/Mosaic`: public, default branch `main`, read/write access.
- `ecooorg/Mosaic-data`: private, default branch `main`, read/write access; initialized with README and DATA_CONTRACT, no production state yet.
- `ecooorg/bf`: remains the preserved source/control repository; no changes made.
- Latest observed Core CI run: run 64, commit `c991054a2a1f52316b00318124125dd7043a77fb`, conclusion `success`.
- Target package remains `version=133`, `patch=133.62`; this continuation has so far been documentation-only, so no product patch bump is applicable.

### Newly confirmed migration facts
- The app remains React 19 + Vite 8 + Express 4, with PostgreSQL `pg` in production dependencies.
- `server/database.ts` imports `pg` and throws when `DATABASE_URL` is absent.
- `scripts/start.mjs` requires `DATABASE_URL` when Project Mode is enabled and runs SQL migrations when configured.
- The migrations directory contains 50 SQL files (001–019 and 031–061). The ImmoGR migration range 031–061 is a substantial dynamic-data surface.
- `Mosaic-data` has the private data boundary and proposed contract but no worker workflows or production state.
- The current Vite config has no GitHub Pages base path, and the UI entry point still renders BiForge branding.
- The previous 90-variable environment inventory is not current enough to be treated as authoritative; a source-derived refreshed inventory is still required.

### Authorization risk clarification
GitHub's current documentation says a single-page application is a public OAuth client and cannot keep its client secret confidential; the value must ship in its code. PKCE S256 protects the authorization code but does not make the client secret confidential. The owner has explicitly accepted this documented tradeoff. The implementation must therefore treat the client secret as public material and protect the actual short-lived user token with memory-only handling, strict repository/path allowlists, least privilege, CSP, no third-party scripts, and revocation/expiry handling. This must not be described as equivalent to a confidential backend.

### Work completed in this continuation
- Reconnected and verified all three repositories and their visibility/permissions.
- Re-read the current migration plan, decisions, package manifest, DB adapter, startup script, worker, persistence services, key SQL migrations and private data contract.
- Confirmed the latest Core CI success and identified the current DB/Pages/branding gaps.
- Added `docs/MIGRATION_ARCHITECTURE.md` as the implementation baseline. This is documentation, not implementation or runtime acceptance.

### Updated status
- Stages 1–2: DONE.
- Stage 3: IN PROGRESS — DB/runtime facts reconfirmed; full route/env/table/callsite mapping remains.
- Stage 4: IN PROGRESS — architecture baseline written; detailed schema/worker/auth acceptance contracts remain.
- Stages 5–12: PENDING. No Render/Neon removal, Pages deployment, auth activation, data migration or production cutover is claimed.

### Next execution actions
1. Complete the SQL table/callsite and HTTP route/environment-variable inventories.
2. Define a lossless PostgreSQL-to-document mapping and test Git tree compare-and-swap writes before replacing any repository service.
3. Implement the private-repository workflow dispatch/status protocol and bounded worker.
4. Add Pages base-path/build/deploy only after the static-client integration contract is testable.
5. Continue documenting every implementation and verification result here; preserve `bf` and all production services until Stage 12 and explicit cutover approval.


---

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


## 2026-12-15 continuation — database schema inventory and Stage 5 foundation

### SQL schema inventory (all 50 migration files inspected)
The migration directory contains 50 SQL files (001–019 and 031–061). A static parse of all migration files found 57 distinct `CREATE TABLE` targets:

- Core/project/state: `projects`, `project_states`, `project_state_versions`, `project_events`, `audit_events`, `rate_limits`, `schema_migrations`.
- Usage/provider/diagnostics: `usage_ledger`, `connection_checks`, `route_decisions`, `model_health`, `provider_snapshots`, `monitor_alerts`, `project_diagnostic_events`, `project_diagnostic_artifacts`, `model_request_slots`, `application_diagnostic_logs`.
- Project execution and delivery: `artifacts`, `artifact_manifests`, `tasks`, `runs`, `task_events`, `jobs`, `budgets`, `project_settings`, `plans`, `plan_tasks`, `approvals`, `gate_evidence`, `gate_waivers`, `task_heads`, `code_tasks`, `app_build_jobs`, `app_build_unit_results`.
- ImmoGR: `immogr_sources`, `immogr_runs`, `immogr_source_pages`, `immogr_listings`, `immogr_owners`, `immogr_contacts`, `immogr_evidence`, `immogr_events`, `immogr_reviews`, `immogr_communes`, `immogr_localities`, `immogr_manual_reviews`, `immogr_ui_snapshots`, `immogr_discovery_sessions`, `immogr_source_crawl_state`, `immogr_discovery_leads`, `immogr_discovery_evidence`, `immogr_scheduled_source_monitor_state`, `immogr_scheduled_source_monitor_runs`, `immogr_discovery_page_progress`, `immogr_properties`, `immogr_rental_episodes`, `immogr_property_evidence`, `immogr_public_contact_points`.

Migrations 011–013 and many later ImmoGR migrations also alter existing tables, add constraints/indexes, and backfill data; table count alone is not a complete schema contract. Migration 061 is a large data restore into `immogr_properties` (its header describes 164 incomplete research leads). These records and their evidence/metadata must be included in a lossless data mapping.

### Stage 5 implementation started
Commit `f3feb8700a5c5415c136f7f932d0580a878b0888` added:
- `src/platform/githubData.ts`: a browser-side, typed JSON adapter fixed to `ecooorg/Mosaic-data`, numeric-owner path scoping, credential-field rejection, UTF-8 reads, bounded multi-record Git object commits, expected-head checking and non-force ref updates.
- `tests/github-data-store.test.mjs`: tests for Unicode reads, path isolation, credential rejection, stale-head rejection and concurrent ref conflicts.
- `test:github-data` is wired into `test:core`.
- Package patch advanced to `133.63`; package-lock and CHANGELOG updated in the same product commit.

This is deliberately an isolated persistence primitive. It is not yet integrated into project/task/artifact/ImmoGR services, and PostgreSQL remains the active runtime store.

### CI observations and correction
- A documentation-only CI run failed because the new standalone `docs/MIGRATION_ARCHITECTURE.md` was not on the repository's strict documentation allowlist. No TypeScript or product tests ran in that failed job.
- Corrected the governance violation by folding the architecture baseline into the approved `docs/MIGRATION_PLAN.md` and removing the unapproved standalone file.
- The adapter commit's Core CI and ImmoGR workflows were queued/in progress at the time of this update. Their final conclusions must be checked before marking the adapter verified.

### Current stage status
- Stage 3: IN PROGRESS — all 50 SQL migration files inspected and 57 table targets inventoried; callsite/route/env-variable and all ALTER/constraint semantics still need full mapping.
- Stage 4: IN PROGRESS — architecture and public-client risk documented in the approved migration plan and decisions.
- Stage 5: IN PROGRESS — isolated GitHub JSON persistence adapter committed; CI and runtime/API behavior not yet accepted.
- Stages 6–12: PENDING.


## 2026-12-15 continuation — route audit and adapter CI acceptance

### HTTP route surface
A fresh static inspection of the server entry point and all six registered route modules found 120 explicit route declarations (excluding the catch-all static `GET *`):
- `server.ts`: 22 direct API routes plus the catch-all.
- `server/healthRoutes.ts`: 4.
- `server/authRoutes.ts`: 3.
- `server/projectRoutes.ts`: 60.
- `server/immogr/index.ts`: 26.
- `server/opsRoutes.ts`: 2.
- `server/compatibilityRoutes.ts`: 3.

The earlier generated 117-route index is therefore stale. The route inventory is not complete until every route is classified by authentication, data reads/writes, provider calls, runtime duration, and target execution plane.

### Adapter CI acceptance
Core CI run 71 for commit `3ed9980712a4a8860d954460402fd882bdd978b4` completed with conclusion `success`. The run passed documentation/scripts integrity, TypeScript typecheck, the full Core test command (including `test:github-data`), source-first smoke and production build. The ImmoGR archive self-test and compact-card regeneration workflows for adapter commit `f3feb8700a5c5415c136f7f932d0580a878b0888` also completed successfully.

This accepts the adapter's compile/test/build baseline only. It does not accept production token handling, real GitHub API writes, persistence migration, workflow dispatch or removal of PostgreSQL.

### Data retention design risk
Git-backed JSON writes create new commits, so prior record contents remain in repository history even after a later commit overwrites or tombstones a file. A private repository protects access but does not provide immediate hard deletion or per-record retention expiry. Therefore the current Git-blob adapter must not yet be used for user content that requires guaranteed deletion or short retention. Stage 4/6 must choose and test a deletion-capable storage lifecycle (including backups, release assets or another GitHub-native object strategy) before migrating conversations, prompts or sensitive project artifacts. Do not describe a tombstone as erasure.

### Updated status
- Stage 3: IN PROGRESS — 50 migration files / 57 table targets inventoried; 120 route declarations counted; full per-route auth/data/provider classification and refreshed environment/secret inventory remain.
- Stage 4: IN PROGRESS — retention/deletion semantics added as an explicit design gate.
- Stage 5: IN PROGRESS — JSON adapter passes Core CI, typecheck, tests, smoke and production build; real API integration and task dispatch remain.
- Stages 6–12: PENDING.


## 2026-12-15 continuation — mutable data object strategy (proposal)

The Git-history retention gate is now explicit. A Git commit is suitable for versioned metadata and code, but not automatically suitable for mutable/deletable conversations or user artifacts: overwriting a file does not remove its earlier contents from history.

A GitHub-native candidate for mutable payloads is **private GitHub Release assets** in `Mosaic-data`, with only opaque pointers/manifests in Git:
1. Upload a new immutable asset with a unique generation name.
2. Verify its uploaded state, byte size and SHA-256 digest.
3. Compare-and-swap the small pointer manifest in the repository.
4. If the pointer commit conflicts, delete the newly uploaded unreferenced asset and retry only after reloading/revalidating.
5. After the new pointer is committed, delete the old asset; record cleanup failures for a bounded recovery workflow.
6. For deletion, first remove the active pointer, then delete the asset and verify that it no longer appears in the release asset list.

GitHub documents that release assets can be uploaded, listed and deleted with repository Contents write permission; a release can have up to 1,000 assets and each asset must be under 2 GiB. The upload API accepts raw binary data. These facts make Release assets a plausible GitHub-native object layer, but do not prove the browser upload/download CORS flow, rate-limit suitability, transactional guarantees or retention behavior. Those must be tested before selection.

**Current decision:** proposal only. Keep `src/platform/githubData.ts` as a tested Git-metadata primitive; do not write user conversations, prompts, sensitive project state or deletable artifacts through it. Stage 4/6 must compare Release assets with any other supported GitHub-native option and test the complete upload → pointer CAS → download → replace → delete → restore lifecycle.


## 2026-12-15 continuation — generated inventory integrity findings

The checked-in generated inventories are materially stale and must not be used as authoritative migration counts:
- `docs/generated-env-inventory.json` says `count: 90` but contains only 77 variable entries; it was generated 2026-11-21 and does not list the currently used `DATABASE_URL`.
- `docs/generated-route-inventory.json` was generated 2026-11-21 and says 117 routes; a fresh source scan of the entry point and registered route modules found 120 explicit route declarations excluding the catch-all.
- `docs/generated-migration-inventory.json` was generated 2026-11-21 and lists only 26 migrations through 026; the current repository contains 50 SQL migration files through 061.

Do not hand-edit these generated inventories as a substitute for their generator. The next Stage 3 task is to inspect `scripts/docsGenerateInventories.mjs`, update its discovery rules if necessary, run it against the current source tree in CI, and commit the regenerated inventories with the matching code-derived counts. The current 90-variable/117-route/26-migration figures remain historical only.


## 2026-12-15 continuation — CI repair and regenerated inventory acceptance

### Red CI diagnosis and repair
- Core CI run 49514708220 failed in tests/diagnostics-ops.test.mjs subtest 22. The failure was specific: refresh-inventories.yml must remain manual-only; an unintended push trigger violated the repository's workflow governance contract.
- Commit 5a90103ac3cdcef0ca701c370a8e81210499591b removed that push trigger. The maintenance workflow remains manually dispatched; Core CI retains its workflow_run hook to validate a manually refreshed inventory commit.
- Core CI run 49520212178 for 5a90103 completed success: repository/language policy, documentation integrity, TypeScript typecheck, Core tests, source-first public-page smoke, and production build all passed.
- ImmoGR archive self-test run 49520212161 and compact-card regeneration run 49520212265 also completed success.
- No test was disabled or weakened to obtain the passing result.

### Regenerated source inventories
The checked-in generator output is now refreshed from the current source:
- Environment inventory: 87 entries, with count matching variables.length.
- Route inventory: 121 entries, including server/immogr/index.ts and /api/immogr/localities.
- SQL migration inventory: 50 entries, including migration 061.
- docsCheckInventories.mjs validates structural consistency and required source coverage as part of docs:integrity.

The older figures (90/77, 117, 26) above are historical findings from before regeneration and must not be used as current totals. The route count is the generator's 121 explicit declarations; the earlier manual regex count of 120 used a different scan rule.

### Current stage status after CI repair
- Stage 1: DONE.
- Stage 2: DONE under the documented selective-transfer scope; this is not a full Git-history mirror.
- Stage 3: IN PROGRESS — current generated inventories are refreshed, but each environment variable, route, provider callsite, database access/transaction and workflow still needs its full operational/security classification.
- Stage 4: IN PROGRESS — data repository boundary and public-client threat constraints are documented; mutable object lifecycle and end-to-end authorization remain unproven.
- Stage 5: IN PROGRESS — GitHub JSON metadata adapter passes CI, but is not yet integrated into the product services and is not approved for user content requiring hard deletion.
- Stages 6–12: PENDING. No production database export/import, durable worker queue, Pages deployment acceptance, production authentication, complete module parity, provider integration acceptance, or source comparison has been completed.

### Next execution gates
1. Complete Stage 3 route/environment/provider/SQL/workflow classification before selecting the full replacement service surface.
2. Run a private Mosaic-data Release-asset lifecycle probe (create, upload, checksum, download, replace, delete, restore) before selecting mutable payload storage.
3. Evaluate PGlite against the actual 50 SQL migrations, extensions, functions, triggers, constraints and transaction behavior; do not infer compatibility from its PostgreSQL wire/API similarity.
4. Implement the selected backend and task protocol only after those tests; retain the old PostgreSQL path for migration and rollback tests until data parity is proven.
5. Stages 8–12 remain gated by real Pages, auth, module, integration and source-parity evidence. Production cutover remains a separate owner decision.


## 2026-12-15 continuation — PGlite migration and snapshot compatibility verified

### PGlite compatibility probe
Core CI run 49521586883 completed success at commit f7b8a909f1626e82f8e3e97b974cbd4a57bf8d66. The new isolated probe pinned PGlite 0.6.3 without adding it to the production dependency graph and verified:
- all 50 numbered SQL migrations apply in the same lexical order used by scripts/migrate.mjs;
- the resulting schema contains 58 public base tables;
- all 50 versions are recorded in schema_migrations and a second runner pass skips every migration;
- dumpDataDir('none') followed by PGlite.create({ loadDataDir }) restores the same ImmoGR property count and SHA-derived fingerprint, and retains the complete migration ledger.

This is meaningful evidence that the current migration SQL and PGlite's own snapshot/restore path are compatible on the pinned version. It is not yet proof of full runtime parity: the existing Express/pg services have not been run against a PGlite compatibility adapter; transaction interleavings, worker restarts, real database export/import, production dataset size, API rate limits and restore time remain untested.

### Architecture interpretation
PGlite is a promising **worker-local PostgreSQL engine**, not a drop-in always-on hosted database. It can execute the existing SQL schema inside a bounded GitHub Actions worker and produce a PGlite-specific data-directory snapshot. The snapshot format is intended to be reloaded by PGlite and must not be treated as a portable native-PostgreSQL backup. A static Pages client still needs a secure GitHub data API for user state; PGlite does not itself provide a persistent browser-to-server backend. The single-connection execution model also means worker concurrency must be controlled explicitly.

Candidate data flow for Stage 6/7:
1. Worker downloads the current private Release asset snapshot and verifies SHA-256/schema/version metadata.
2. Worker restores the snapshot into the pinned PGlite version.
3. Worker executes one bounded, leased task with checkpoints and explicit transaction boundaries.
4. Worker exports a new PGlite data-dir snapshot, verifies row counts/fingerprints, uploads a new immutable Release asset, then advances the Git pointer using non-force compare-and-swap.
5. After pointer commit, worker deletes the previous asset; a recovery workflow handles orphaned uploads and cleanup failures.

This remains a candidate until a worker can prove crash recovery, lease fencing, stale-writer rejection, large-snapshot restore performance and backup/export behavior against representative data.

### Updated stage status
- Stage 3: IN PROGRESS — generated inventories are current; detailed classification of all 121 routes, 87 environment variables, provider callsites, workflow permissions and SQL read/write/transaction callsites remains.
- Stage 4: IN PROGRESS — private Release asset API lifecycle probe and full PGlite migration/snapshot probe pass; browser CORS, real user-token auth, data volume, quota/rate-limit and recovery design remain open.
- Stage 5: IN PROGRESS — GitHub JSON metadata adapter and PGlite compatibility gate exist and pass CI; no application service has been migrated to them yet.
- Stage 6: PENDING — no production PostgreSQL snapshot has been exported/imported and verified.
- Stages 7–12: PENDING — worker queue, Pages deployment, auth implementation, module parity, optional provider tests and source comparison remain.



## 2026-12-15 continuation — PGlite Pool-shaped adapter and route security boundaries

### PGlite compatibility adapter
Commit `a5b7299` added `src/platform/pglitePool.ts`, a deliberately single-process, single-connection adapter exposing the subset of the node-postgres Pool shape used by service code: `query`, `connect`, `release` and `end`. An async mutex serializes all pool queries and holds the exclusive connection for the complete `BEGIN`/`COMMIT`/`ROLLBACK` client transaction. The adapter is not a multi-process lock and is not intended for a persistent web-server workload.

Commit `2747e8ba` wired three adapter tests into the pinned PGlite CI gate. Core CI run `49522450545` completed **success**: TypeScript, full Core tests, all 50 migrations, 58-table schema, second-pass migration ledger, PGlite snapshot restore with matching ImmoGR fingerprint, all three pool-adapter tests, source-first smoke and production build passed. The PGlite package remains an ephemeral CI install; it has not been added to the app's production dependency graph.

### Route authentication boundaries observed
The current generated inventory contains 121 declarations across seven source modules (120 explicit API route declarations plus the static `GET *` catch-all). Static source inspection confirms these shared boundaries:
- `server.ts` applies global authentication to `/api/*`, with explicit public exceptions for `/api/health`, `/api/session`, `/api/login` and `/api/logout`; a separate constant-time ImmoGR pilot token bypass is limited to the pilot POST path.
- `server/projectRoutes.ts` adds a second Project Mode boundary: feature must be enabled, app auth must be enabled and authenticated, mutating requests must be same-origin, `DATABASE_URL` must exist, and a database-backed per-IP rate limit must pass.
- `server/immogr/index.ts` has an owner-auth helper for private notebook routes. The active locality search uses `searchLocalityArchive` and reports `externalSearchProvidersInvoked: false`; the legacy external discovery and LLM URL-analysis routes return 410.
- `server/authRoutes.ts` owns session/login/logout; `server/healthRoutes.ts` owns public liveness/readiness and sanitized runtime health; compatibility routes retain 410 legacy responses; ops and diagnostics routes remain behind the global API boundary.

This is a module-level security classification, not yet the complete 121-row route matrix. Per-route read/write data classes, provider dependencies, rate limits, worker duration and replacement plane remain to be recorded before Stage 3 is accepted.

### Updated stage status
- Stage 3: IN PROGRESS — generated inventories current; module-level auth boundaries mapped; per-route/env/provider/SQL/workflow classification remains.
- Stage 4: IN PROGRESS — Release asset lifecycle, PGlite migration/snapshot and pool-adapter probes pass; browser CORS/user auth, production-size performance and crash/lease recovery remain.
- Stage 5: IN PROGRESS — Git metadata adapter and PGlite Pool-shaped adapter tested in CI; neither is wired into the product services or user-data workflows.
- Stage 6: PENDING — no source PostgreSQL snapshot or real data parity/restore acceptance.
- Stages 7–12: PENDING.



## 2026-12-15 continuation — GitHub Pages CORS preflight verified

The private Mosaic-data lifecycle probe was extended and completed successfully in run `49523041777`. It sent browser-style OPTIONS preflights with Origin `https://ecooorg.github.io` and the Authorization, Content-Type and X-GitHub-Api-Version headers, then verified allow-origin, allow-methods and allow-headers for:
- GET of private repository contents;
- POST to Git Data blobs;
- PATCH to Git refs;
- GET of private Release asset downloads.

This confirms the tested REST endpoints advertise the CORS preflight contract required by the default GitHub Pages origin. It is not a browser automation test, does not validate a custom domain, and does not validate the GitHub App user-token lifecycle or repository_id authorization restriction. The App/Pages end-to-end login and actual browser fetch/write flow remain Stage 8 acceptance gates. Release asset uploads are designed to run in Actions and do not require browser CORS on uploads.github.com.

Stage 4 now has positive evidence for private Release asset upload/download/checksum/replace/restore/delete, Git pointer non-fast-forward conflict handling, PGlite migration/snapshot restore, PGlite Pool adapter serialization, and GitHub Pages-origin CORS preflights. Production acceptance remains blocked on real browser/App authorization, representative data size, quota/rate-limit and crash/lease recovery tests.


## 2026-12-15 continuation — backend/auth primitives, CORS evidence and remaining gates

### Latest passing verification
Core CI run `49528067333` for commit `8e36e4fd` completed **success**. The run passed documentation/topology integrity, TypeScript typecheck, Core tests, the PGlite migration/snapshot/service-layer gate, source-first smoke and production build. The Core test command now includes the GitHub data-store, GitHub App PKCE, GitHub Actions dispatch-client and Cloudflare broker contract suites.

Private Mosaic-data lifecycle probe run `49525826822` completed **success** and left no draft Release or asset behind. It verified the private Release asset upload/download/checksum/replace/restore/delete cycle, Git pointer stale-writer rejection, and browser-style CORS preflights for contents GET, Git blob POST, Git ref PATCH, Release asset GET, Actions workflow dispatch POST, workflow run list GET and run cancellation POST from `https://ecooorg.github.io`.

The same probe established a negative but decisive auth result: `github.com/login/oauth/access_token` does not return an `Access-Control-Allow-Origin` header for the Pages origin. Direct browser token exchange is therefore not viable.

### Implemented, tested primitives (not yet product-integrated)
- `src/platform/githubData.ts`: Git-backed JSON metadata store with compare-and-swap and strict safe-record validation.
- `src/platform/pglitePool.ts` and `server/database.ts`: serialized single-process PGlite pool adapter and worker-only database pool injection. The probe runs the existing readiness check plus actual Project Mode create/read/state-update repository operations through this adapter.
- `tests/pglite-migration-compatibility.run.mjs`: all 50 migrations, 58 public tables, ledger skip on second pass, PGlite dump/restore and ImmoGR data fingerprint validation.
- `src/platform/githubActions.ts`: fixed-repository task dispatch/status/cancel client. Inputs are restricted to task ID, request asset ID, SHA-256 and expected revision; raw prompt/content fields are rejected. It references `mosaic-task-worker.yml`, which does not yet exist, so dispatch is not enabled.
- `src/platform/githubAppAuth.ts`: PKCE/state validation and memory-only user token handling; the exchange is injected from a broker rather than attempted directly from the browser.
- `src/platform/githubAuthBrokerWorker.ts`: un-deployed Cloudflare Worker candidate. It enforces exact origin, fixed callback, PKCE forwarding, repository ID 1497525425, private repository read/write permission checks, bounded request size and no-store responses. Tests cover the broker contract. It contains no production credentials and has not been deployed.

### Stage 3 — classification findings and remaining work
- Current generated inventories: 87 server-side environment variables, 121 route declarations (120 explicit API routes plus the `GET *` static catch-all), and 50 numbered SQL migrations.
- Module-level route security boundaries are mapped: global API auth exceptions in server.ts; Project Mode feature/auth/CSRF/DATABASE_URL/rate-limit gates; ImmoGR owner auth and archive-only foreground search; public health/readiness; auth/session routes; compatibility 410 routes; and protected ops/diagnostics.
- Workflow inventory contains 17 active workflow files. The contents-write workflows are the archive collector, archive processing, compact-card renderer, GWR enrichment, manual ZIP import and manual inventory refresh. Core CI is provider-free; the full Postgres-backed CI workflow is manual; answer-quality verification is manual and has optional provider credentials; CodeQL has security-events write; remaining archive/source-first workflows are read-only checks or artifact-only research.
- The generated server environment inventory does not yet cover all Vite/import.meta.env values or workflow-level secrets/vars. `.env.example` contains frontend OAuth configuration examples outside the 87 server-side count. The complete per-variable/per-route/provider/SQL/workflow classification is still required before Stage 3 can close.

### Stage-by-stage status
- Stage 1: DONE.
- Stage 2: DONE under selective-transfer scope only; no full Git-history mirror was created.
- Stage 3: IN PROGRESS — inventories and module/workflow boundaries mapped; full row-level classification and frontend/workflow variable coverage remain.
- Stage 4: IN PROGRESS — synthetic Release asset lifecycle, pointer CAS, PGlite migration/snapshot/service adapter and GitHub API CORS preflights pass. Representative production-size data, rate-limit/quota, real browser execution and crash/lease recovery remain.
- Stage 5: IN PROGRESS — persistence, embedded SQL and task-dispatch primitives pass contract tests; no product services/UI are yet wired to the GitHub data store or task client.
- Stage 6: PENDING — no real source PostgreSQL export/import, production data parity or rollback snapshot has been performed. No DATABASE_URL secret was read or used for a production transfer.
- Stage 7: PENDING — durable task ledger, worker workflow, leases/fencing, retry/recovery and idempotent task execution are not implemented. The task client is only a tested primitive.
- Stage 8: IN PROGRESS — PKCE/browser client and broker candidate are implemented and tested; broker hosting, rate limits, secrets and GitHub App callback are not configured or deployed. This requires explicit owner approval for Cloudflare Worker hosting.
- Stage 9: PENDING — GitHub Pages deployment and callback registration are not performed.
- Stage 10: IN PROGRESS — existing feature suites remain green, but complete user-visible feature parity on the new backend is not demonstrated.
- Stage 11: PENDING — no live optional provider credential tests were run; provider-free regression only.
- Stage 12: PENDING — no full source/target data and behavior parity report or cutover acceptance exists.

### Explicit blockers — do not bypass
1. Owner approval to deploy the Cloudflare auth broker and configure its origin, callback, rate limit, client ID and secret.
2. Access to an approved, exportable PostgreSQL snapshot or explicit authorization for a non-destructive production export; until then Stage 6 remains pending.
3. A complete request-asset ingestion protocol and durable worker workflow before enabling task dispatch.
4. A real Pages preview and browser automation run against the deployed broker and private repository permissions before sign-in is accepted.
5. Representative dataset performance, backup/restore, lease fencing, crash recovery and end-to-end feature parity before any production cutover.

No production cutover, hosting deployment, source deletion/rename, or production database mutation has been performed.


## 2026-12-15 continuation — independent source/target tree comparison

### Repository state checked
- Source `ecooorg/bf` `main` HEAD: `00ccd5d5950db6dae152b46c2fe0f3b0168e4c6e`.
- Target `ecooorg/Mosaic` `main` HEAD: `98d5c8c5a442256942d7423ae8aab5abb4d4bda0`.
- Both recursive Git trees were complete (GitHub reported no truncation).
- Latest target Core CI run `49528551017` for `98d5c8c5` completed successfully. This is code/test/build evidence for that commit, not migration acceptance.

### Blob-path comparison
The recursive tree comparison counts blobs only (directory/tree entries excluded):
- Source: 2,077 blobs.
- Target: 978 blobs.
- Same path and same blob SHA: 711.
- Same path but different blob SHA: 76.
- Source-only paths: 1,290; all are under `data/`.
- Target-only paths: 191.

The 1,290 source-only data blobs break down by extension:
- 1,135 `.txt` extracted-text files;
- 101 `.jsonl`, 13 `.json`, 13 `.md`, 8 `.log`;
- 7 `.pdf`, 6 `.jpg`, 4 `.csv`, 2 `.geojson`, 1 `.sqlite`.

The 1,135 `.txt` exclusion has an existing code-path justification: locality archive records embed `extractedText`, and the runtime reader prefers that field before its optional `textPath` fallback. The remaining 155 non-`.txt` omissions include manual official-register exports, research/enrichment candidates, backups/recovery material, diagnostic runs, and raw/manual uploads. This tree-level comparison does **not** prove that every omitted non-text file is inactive; the corresponding source paths must be checked against runtime readers and operational workflows before Stage 2 can be treated as fully audited. Do not bulk-copy them: first establish whether each file is a canonical runtime input, a reproducible staging artifact, or an intentionally source-only backup.

### Same-path differences and interpretation
The 76 different-SHA paths require a semantic comparison rather than an automatic overwrite. They include changed source/configuration/docs/data paths; the target also contains migration-only adapters and tests absent from the source. A matching path with a different SHA is not inherently a regression, and a source-only path is not inherently required runtime data.

The current comparison is a reproducible structural baseline only. It does not compare database contents, live provider behavior, UI outcomes, authorization, concurrency, or recovery. Stage 12 therefore remains **NOT ACCEPTED**.

### Stage-numbering clarification
The canonical 12-row stage table at the beginning of this document is authoritative: Stage 8 is GitHub Pages publishing and Stage 9 is authentication. Some later continuation notes accidentally reverse those two numbers. Future status updates should use the canonical table and distinguish implementation, deployment, and acceptance.

### Work that remains gated
- Stage 2: audit the 155 omitted non-text data blobs against runtime and workflow references; retain source unchanged.
- Stage 3: complete the per-route, per-environment-variable, provider-callsite, SQL-access and workflow-permission classifications.
- Stage 4: complete production-scale retention, quota, browser authorization, lease fencing and crash-recovery decisions.
- Stages 5–7: integrate and validate product persistence, real data transfer and durable bounded task execution. The production database export remains blocked pending an approved snapshot or explicit non-destructive export authorization; the worker remains blocked on a complete request-asset protocol.
- Stages 8–9: Pages deployment and authentication acceptance remain blocked on the approved broker hosting/configuration, real browser flow and GitHub Pages configuration. No deployment or secrets were changed.
- Stages 10–11: complete module feature parity and live optional-provider checks. Provider-free CI is not evidence that external credentials or live integrations work.
- Stage 12: rerun a semantic source/target comparison after Stages 2–11 have acceptance evidence; do not infer cutover readiness from tree counts.

No source repository files, production database, production hosting, billing settings, repository visibility, or secrets were changed during this comparison.

## 2026-12-15 continuation — private task request contract

### Repository and CI recheck
- Target Mosaic remains public and writable; private Mosaic-data remains private and writable. The source/control repository `ecooorg/bf` was not modified.
- Mosaic `main` HEAD is `9e2646c2ed4404db784d8f7664f32dd34fd8ecd0`. Core CI run `49531474427` for this exact commit completed with conclusion `success`.
- Mosaic package identity is `version=133`, `patch=133.84`. This continuation adds no Mosaic product-code change, so no product patch bump is applicable.

### Stage 7 — request asset contract foundation
Added to private `ecooorg/Mosaic-data`:
- `DATA_CONTRACT.md`: immutable task request asset envelope v1, opaque workflow dispatch inputs, SHA-256 verification, owner/task/revision binding, UTC expiry, bounded asset references, credential/URL rejection, and explicit separation of validation from task execution.
- `scripts/task-envelope.mjs`: strict UTF-8/JSON envelope validator with size, checksum, schema, owner, revision, idempotency, task type, expiry, and asset-reference checks.
- `scripts/task-envelope.test.mjs`: regression coverage for valid requests, checksum tampering, task/revision mismatch, expiry, unsupported task types, credential/URL fields, duplicate asset references, unknown fields and size bounds.
- `.github/workflows/task-envelope-contract.yml`: read-only Node test workflow, triggered only by relevant contract changes or manual dispatch.

Private Mosaic-data commits:
- `a1b98befe6005d59dae59133c4400e0b35105564` — request envelope contract.
- `418286527b7fe8d0dcfc0810c777ac56f9e16d5e` — validator.
- `dbaa4e1c2358f49f4c4e2046d8dfc2fb21bc3df5` — tests.
- `6335a54e08c15a61eea12088de1bbd908ba5b690` — CI workflow.
- Contract workflow run `49531990391` was in progress at the time of this record; its result must be checked before claiming the contract suite passed.

This is a contract gate only. It does not claim a task, execute user work, implement leases/fencing/checkpoints, or enable the browser dispatch client. The existing `src/platform/githubActions.ts` continues to reference the not-yet-installed `mosaic-task-worker.yml`; that workflow was deliberately not created before the executor and durable task-state protocol exist.

### Current stage status — canonical numbering
- Stages 1–2: DONE under the documented selective-transfer boundary; no full Git history mirror.
- Stage 3: IN PROGRESS — inventories exist, but full route/environment/provider/SQL/workflow classification is incomplete.
- Stage 4: IN PROGRESS — synthetic Release asset lifecycle, PGlite migration/snapshot, pool adapter and Pages-origin CORS probes pass; production-size recovery/performance and deployed browser authorization remain open.
- Stage 5: IN PROGRESS — persistence, PGlite, Actions-client and auth-broker primitives have test coverage; product-service integration and production runtime remain incomplete.
- Stage 6: PENDING — no approved production PostgreSQL snapshot/export, import, parity check or rollback restore.
- Stage 7: IN PROGRESS — request-envelope contract gate added; durable queue, worker, leases/fencing, execution, checkpoints and recovery remain unimplemented.
- Stage 8: IN PROGRESS — static build/deploy, SPA routing, CSP and real browser flow not accepted.
- Stage 9: PENDING — GitHub App configuration/installation and deployed broker are not verified; Cloudflare hosting, rate limiting, secret configuration and callback setup remain explicit approval/configuration gates.
- Stage 10: IN PROGRESS — current Core CI is green, but feature parity on the migrated backend is not demonstrated.
- Stage 11: PENDING — no live optional-provider credentials or provider acceptance runs.
- Stage 12: PENDING — source/target structural baseline exists; semantic/data/behavior comparison must be repeated after Stages 2–11 acceptance.

### Work skipped because prerequisites are unavailable or separately gated
- Production PostgreSQL export/import: no approved snapshot or production export authorization/credential was available.
- Cloudflare broker deployment and production GitHub App configuration: no Cloudflare hosting/rate-limit/secret setup or App installation evidence was available; no production secret was requested or changed.
- Pages deployment and sign-in acceptance: the broker is not deployed and the real browser authorization flow is not available.
- Live provider tests: no authorized live provider credential was made available.
- Production cutover and source retirement: remain outside migration preparation and were not attempted.

No Render/Neon resources, production data, billing settings, repository visibility, secrets, or source repository files were changed.


## 2026-12-15 continuation — task envelope validation gate accepted

### Verification
- Private Mosaic-data task-envelope contract workflow run `49532269532` completed **success** for commit `b344df0d3fe3916fbcd8b7f5ab149467f46f6d5e`. It ran all seven Node tests, including checksum tampering, task/revision binding, expiry, unsupported task types, credential/URL/path rejection, strict asset references, duplicate references, unknown fields and size bounds.
- The preceding contract run `49532181138` correctly exposed a test expectation mismatch: the validator rejected an asset URL earlier at the general payload boundary than the asset-reference validator. The assertion was corrected to match the stricter rejection point; no validation was weakened.
- Mosaic Core CI run `49532068961` completed **success** for the migration-plan update commit `f582d5927c16d3e216789b8d6cd20136cfd9b6a3`. Documentation/scripts integrity, TypeScript, Core tests, PGlite migration/pool compatibility, source-first smoke and production build passed.

### Stage 7 status
The private request-asset envelope and its independent CI contract gate are now **IMPLEMENTED / TESTED**. The following remain **OPEN** and the browser task client remains disabled:
- workflow-dispatch worker `mosaic-task-worker.yml`;
- private Release asset download and checksum verification inside the worker;
- durable task state, idempotency ledger, lease/fencing and stale-revision claim;
- bounded PGlite task execution, checkpoints, cancellation and retry/recovery;
- sanitized terminal status and output-manifest publication.

The contract gate intentionally validates structure only; it does not consume real user requests or execute user content.

### Current verification boundary
- Core product build/test evidence: PASS for commit `f582d5927c16d3e216789b8d6cd20136cfd9b6a3`.
- Private task-envelope contract: PASS for commit `b344df0d3fe3916fbcd8b7f5ab149467f46f6d5e`.
- Live browser authorization, production data transfer, worker execution, provider credentials and cutover: NOT_RUN / BLOCKED as described above.


## 2026-12-15 continuation — Stage 12 structural comparison refresh

A fresh recursive Git tree comparison was run against the current default branches:
- Preserved source `ecooorg/bf` HEAD: `00ccd5d5950db6dae152b46c2fe0f3b0168e4c6e`.
- Mosaic target HEAD at comparison time: `753cb7074b61f57e593f745ef3db9c24920b8539`.
- Both recursive trees were complete; neither response was truncated.
- Source: 2,077 blobs. Target: 978 blobs.
- Same path and same blob SHA: 711.
- Same path, different blob SHA: 76.
- Source-only paths: 1,290; all 1,290 are under `data/`. There are **zero source-only non-data paths**.
- Target-only paths: 191, including migration-specific adapters, tests, documentation, and selected runtime data.

This reproduces the prior structural baseline. It is not Stage 12 acceptance: the 155 source-only non-text data paths still need semantic runtime/workflow reference classification, and the comparison does not prove data contents, feature behavior, authentication, provider execution, transaction parity, or crash recovery. Stages 3–11 are not accepted, so Stage 12 remains **PENDING**. The source repository remains unchanged.


## 2026-12-15 continuation — final contract hardening and migration CI

- Private Mosaic-data contract workflow run `49532533705` completed **success** for commit `3ac5944bad7b3d88308c0bcc50a5fe6caf46f0e6`. The final seven-test suite additionally covers generic token/secret fields and URL-bearing field names; credential, path and arbitrary-URL rejection remains enforced.
- Mosaic Core CI run `49532446939` completed **success** for commit `92c8bfff0a7a06ebac472fe3c9d9b754e23b163e`. Documentation/scripts integrity, TypeScript, Core tests, PGlite migration/pool compatibility, source-first smoke and production build all passed.
- The successful CI runs validate the current code and migration documentation gates only. They do not change the outstanding production data, worker, Pages/auth, live provider, module-parity or cutover gates.


## 2026-12-15 continuation — external infrastructure automation

### Verified source configuration
- Read the non-secret `ecooorg/bf/.env.example` and current runtime references. Safe baseline defaults identified: `MODEL_CASCADE_LIGHT=gemini-3.5-flash-lite,gemini-3.1-flash-lite`, `MODEL_CASCADE_STRONG=gemini-3.5-flash-lite,gemini-3.1-flash-lite`, `ENABLE_EXTERNAL_MODEL_FALLBACK=false`, `GROQ_BASE_URL=https://api.groq.com/openai/v1`, `GROQ_FALLBACK_MODEL=openai/gpt-oss-120b`, and `CLOUDFLARE_WORKERS_AI_MODEL=@cf/meta/llama-3.1-8b-instruct`.
- Optional secret names identified from the source: `GEMINI_API_KEY`, `GEMINI_API_KEY_1` through `GEMINI_API_KEY_10`, `GROQ_API_KEY`, `SERPER_API_KEY`, `JINA_API_KEY`, and Cloudflare Workers AI credentials. No secret values were retrieved or copied.
- A direct `OPENAI_API_KEY` provider adapter is not present in the current BiForge/Mosaic runtime. Groq uses an OpenAI-compatible endpoint; that is not a direct OpenAI integration. Do not treat an OpenAI key as usable until a first-party adapter is implemented and tested.

### Stage 6 — source snapshot automation
Added private workflow `ecooorg/Mosaic-data/.github/workflows/source-postgres-snapshot.yml`:
- Explicit manual boolean confirmation is required.
- Reads only `SOURCE_DATABASE_URL`; creates a custom-format `pg_dump`; verifies the archive and attempts restore into an isolated PostgreSQL 16 service.
- Uploads the dump and non-sensitive schema inventory as a private Actions artifact with one-day retention, including the artifact when restore compatibility fails.
- No source database URL has been configured, no workflow has been dispatched, and no production snapshot has been read. Import/mapping into the target remains a separate task.

### Stage 9 — OAuth broker deployment automation
Updated the Cloudflare Worker broker:
- Rate limits repeated authorization-code use (3 attempts/60s) and verified GitHub users (10 requests/60s); deliberately avoids IP-based limits to prevent shared-NAT lockouts.
- Both rate-limit bindings fail closed when missing or unavailable. Cloudflare's bindings are approximate and location-local; they are not a strict global quota.
- Added `.github/workflows/deploy-github-auth-broker.yml`. It deploys with Wrangler 4.68.0 and writes the GitHub App Client ID/Secret as Cloudflare Worker secrets.
- Automatic push deployment is gated by repository variable `MOSAIC_CLOUDFLARE_DEPLOY_ENABLED=true`; manual dispatch is available after the four required secrets are configured.
- Cloudflare account, token, GitHub App registration, callback configuration and installation are not available through the repository connector and remain owner setup tasks. The Worker has not been deployed. The main UI/callback route is not yet wired to the broker.

### Stage 11 — provider acceptance automation
Added private workflow `ecooorg/Mosaic-data/.github/workflows/provider-live-acceptance.yml`:
- Requires explicit `run_live_provider_calls=true` because tests make billable external requests.
- Uses a full immutable Mosaic commit SHA (default `c448b09a14383454f3363a622b72d1f1cb219f73`, Core CI green) rather than a moving `main` branch while private provider secrets are present.
- Tests Gemini, optional Groq, Serper/Gemini Search and optional Jina Reader. OpenAI direct and Cloudflare Workers AI are not part of this smoke test yet.
- Provider credentials have not been added and no live provider calls have been made.

### CI and repository heads
- Mosaic Core CI run `49537430897` completed **success** for `c448b09a14383454f3363a622b72d1f1cb219f73`; TypeScript, Core tests (including broker rate-limit tests), PGlite compatibility, source-first smoke and production build passed.
- Current Mosaic head at this update: `c448b09a14383454f3363a622b72d1f1cb219f73`.
- Current private Mosaic-data head at this update: `79d2bb94e559f6bcd82e0758e8388caee42cb86f`. The task-envelope contract suite previously passed in run `49532533705`; the new snapshot/provider workflows have not been run.

### Owner actions still required
See `docs/INFRASTRUCTURE_SETUP.md` for exact secret names and UI paths:
1. Create a least-privilege Cloudflare Workers API token and add the Cloudflare account/token and GitHub App client ID/secret as Mosaic repository Actions secrets.
2. Register the GitHub App under `ecooorg`, set the exact Pages callback, grant Contents and Actions read/write, and install only on private `Mosaic-data`.
3. Add `SOURCE_DATABASE_URL` to private Mosaic-data Actions secrets; dispatch the guarded export workflow with confirmation.
4. Add desired provider keys to private Mosaic-data Actions secrets; dispatch the live provider workflow with confirmation.
5. Connect the Neon and Render integrations if direct source-service inspection is preferred over manually configuring the database URL.

No source repository files, Render/Neon resources, production database contents, GitHub secrets, Cloudflare settings, billing settings or production services were changed.

### Updated stage status
- Stages 1–2: DONE under the documented selective-transfer boundary.
- Stage 3: IN PROGRESS — non-secret environment/config inventory extended; live Render/Neon service inventory remains unavailable until a service connector or source URL is provided.
- Stage 4: IN PROGRESS — broker and rate-limit security contract implemented and tested; deployed account configuration pending.
- Stage 5: IN PROGRESS — backend/persistence primitives exist; product runtime integration remains incomplete.
- Stage 6: IN PROGRESS — guarded snapshot workflow added; no source snapshot/export/import performed.
- Stage 7: IN PROGRESS — immutable task-envelope contract gate passes; durable worker, leases/fencing, checkpoints, execution and recovery remain open.
- Stage 8: IN PROGRESS — Pages deployment, SPA callback routing and browser acceptance remain open.
- Stage 9: IN PROGRESS — OAuth broker code/deploy pipeline ready; Cloudflare/GitHub App setup and UI integration remain open.
- Stage 10: IN PROGRESS — Core CI is green; four-module migrated-backend parity is not demonstrated.
- Stage 11: IN PROGRESS — guarded live provider acceptance workflow added; no provider secrets or live test evidence yet.
- Stage 12: PENDING — structural source comparison exists; semantic data/behavior parity depends on Stages 3–11.


## 2026-12-15 continuation — durable task lease state machine

Added a private data-layer state transition engine:
- `ecooorg/Mosaic-data/scripts/task-state.mjs`
- `ecooorg/Mosaic-data/scripts/task-state.test.mjs`
- Extended `.github/workflows/task-envelope-contract.yml` to run both envelope and task-state suites.

It implements queued/running/terminal states, 90-second default leases, monotonically increasing fencing tokens, heartbeat renewal, expired-lease reclaim, stale-worker rejection, result-asset metadata and sanitized failure codes. Task state records are explicitly metadata-only and reject user content or unknown fields.

Verification: private contract workflow `49537960895` completed **success**; all 16 tests passed (7 envelope + 9 lease-state tests).

This is a tested state machine, not yet an end-to-end durable worker. The GitHub Contents/Git Data CAS persistence adapter, release-asset download/publication, heartbeat loop, execution handlers, cancellation/retries and recovery workflow remain open. No `mosaic-task-worker.yml` was added until these integration pieces are connected; the browser task dispatch path remains disabled.

Stage 7 remains **IN PROGRESS**. Its contract and lease-transition foundation is now tested, but no task has been executed by GitHub Actions.


## 2026-12-15 continuation — ImmoGR data parity and task-store CAS

### ImmoGR data comparison (source → Mosaic public tree)
A fresh complete recursive tree comparison was run between BiForge `00ccd5d5950db6dae152b46c2fe0f3b0168e4c6e` and Mosaic `65b29b4c6d546a4df4395351523f8a9005515938`:
- Source `data/`: 1,555 blobs (251,423,679 bytes).
- Mosaic `data/`: 424 blobs.
- Same path and same blob SHA: 215.
- Same path, different blob SHA: 50.
- Source-only: 1,290; target-only: 159. All 159 target-only files are empty `.gitkeep` directory placeholders.
- Source-only breakdown: 1,201 archive/staging files, 62 enrichment/review files, 16 diagnostic run files, 5 reports, 3 recovery files, 2 backups, 1 discovery file.
- Source-only extensions: 1,135 extracted `.txt`, 101 `.jsonl`, 13 `.json`, 13 `.md`, 8 `.log`, 7 `.pdf`, 6 `.jpg`, 4 `.csv`, 2 `.geojson`, 1 `.sqlite`.

The runtime canonical registry is present in Mosaic. A semantic JSONL comparison of source and target `data/immogr/registry/properties.jsonl` found:
- 563 records on each side; all 563 `propertyId` values match.
- Identical 45-field schema and consistent top-level record shape.
- Only two records differ at byte/JSON ordering level; both differences are solely the ordering of `contacts` arrays, with zero contact entries added or removed.
- The manifest is semantically identical (including 563 canonical residential units); only `generatedAt` differs.
- The compact HTML is a generated derivative and differs in generated output bytes.

This confirms that the canonical ImmoGR runtime property registry has been transferred semantically. The 1,290 omitted source-only files are ingestion/provenance/review/recovery/run artifacts rather than the canonical property-card source. The source README also marks original binaries as subject to reuse rights and manual uploads as owner-supplied source material. They were deliberately not copied wholesale. The private `Mosaic-data` repository currently contains no `data/` payload; the public canonical ImmoGR registry remains in Mosaic. A future privacy redesign may move public listing data to private storage, but it is not required to preserve the current canonical registry.

### Stage 7 — Git-backed CAS persistence primitive
Private Mosaic-data now includes `scripts/task-state-store.mjs` and its tests. It reads a task metadata file at a specific branch head, applies the lease transition, and commits through `GitHubDataStore.commitJsonBatch` with the same expected head SHA. Non-force ref updates provide the compare-and-swap boundary; bounded conflicts are retried by re-reading the winning state.

Private contract workflow run `49538308725` completed **success** with 21 tests passing: 7 request-envelope, 9 lease-state and 5 CAS-store tests. Task records remain metadata-only. This is still not a task worker: request asset download/verification, heartbeat loop, task handlers, result asset publication, workflow cancellation/retry/recovery and browser integration remain open.


The 180 per-locality archive metadata files actually required by `readLocalityArchive()` (`manifest.json`, `source-registry.json`, `documents.jsonl`, `properties.jsonl` for each of 45 localities) are already present in Mosaic. The remaining omitted archive payload is primarily extracted text files referenced by `textPath`, large manual-export staging JSONL/CSV, and owner-supplied/manual original PDFs/JPGs. The main ImmoGR canonical property-card search reads the 563-record registry and remains available; per-locality full-text evidence search and owner-supplied manual-upload enrichment are not yet fully migrated. No original binary or manual upload was copied.


## 2026-12-15 continuation — OpenAI credential smoke and latest CI

The private provider acceptance workflow now also performs an optional direct OpenAI Responses API reachability test when `OPENAI_API_KEY` is configured:
- Uses `gpt-6-luna` by default (override with private-repository variable `OPENAI_MODEL`).
- Sends a minimal test request with `store:false`; logs only model and pass/fail metadata, never response text or key material.
- This verifies the API credential and endpoint only. A direct OpenAI provider adapter is still not present in the BiForge/Mosaic runtime and is not enabled for product routing.
- Gemini/Groq, OpenAI, and Serper/Gemini Search/Jina probes run independently; a failure in one provider does not prevent the other probes from running. The workflow aggregates outcomes at the end.
- The provider workflow is pinned to immutable Mosaic source commit `33b9ac4ac8dba662865b1aae6b387336d3fc5a73`, which passed Core CI.

Verification:
- Mosaic Core CI run `49539856155` completed **success** for `33b9ac4ac8dba662865b1aae6b387336d3fc5a73`, including the offline OpenAI smoke unit tests.
- No live provider call was made; `OPENAI_API_KEY`, Gemini, Groq, Serper and Jina secrets have not been configured in Mosaic-data.
- Private task-contract/YAML validation run `49539780209` completed **success** before the latest provider workflow pin update; a new validation run was queued for the updated workflow commit.

Current Mosaic code head at this checkpoint: `33b9ac4ac8dba662865b1aae6b387336d3fc5a73`.


## 2026-12-15 continuation — live Render/Neon inventory (read-only)

The Render and Neon connectors are now available and the connected accounts were inspected. This is a live infrastructure inventory; no service, database, branch, environment variable, secret, billing setting, or production data was modified.

### Render

- Workspace: `X's workspace` (`tea-dc8m8ni9lscs738mc1a0`).
- Web service: `forge` (`srv-dc8m9lvlot8c73b79s40`), Node web service, free plan, Ohio, currently not suspended.
- The service is configured to deploy from `https://github.com/ecooorg/bf`, branch `main`, with `npm install && npm run build` and `npm run start`. It is **not** configured to deploy Mosaic.
- The service's directly configured environment-variable key inventory contains only `IMMOGR_RENDER_COLLECTOR_ENABLED`; environment-group variables are not included by this API and therefore remain unverified. No values were read.
- Render Postgres: `forge` (`dpg-dc8mb7jrjlhs73fpd7sg-a`), PostgreSQL 18, Ohio, free plan, available, public IP allowlist `0.0.0.0/0`. The instance reports an expiry date of **2027-01-02**. Treat this as a temporary/expiring resource and do not rely on it as the long-term migration destination.
- Read-only database inspection: database `forge_mgjj`, PostgreSQL 18.7, 58 public base tables, 50 rows in `schema_migrations`, latest migration `061_restore_immogr_incomplete_research_leads`.
- Selected row counts: `projects=0`, `tasks=0`, `runs=0`, `immogr_listings=0`, `immogr_properties=164`, `immogr_runs=0`.
- No database URL, password, or secret value was retrieved.

### Neon

- Project: `biforge` (`summer-water-00793093`), PostgreSQL 18, AWS us-east-2, free organization plan.
- Default branch: `production` (`br-empty-moon-b53a9ntw`), currently ready. It was previously observed archived during the initial list call, then the read-only describe call showed it ready; the latest observed state is ready.
- Read-only database inspection: `neondb`, PostgreSQL 18.7, 41 public base tables, 28 rows in `schema_migrations`, latest migration `028_immofinder_run_diagnostics`.
- Selected row counts: `projects=0`, `tasks=0`, `runs=0`, `immofinder_listings=38`, `immofinder_runs=260`.
- The Neon schema/data footprint is not identical to Render: it has the older `immofinder_*` domain tables and only migrations through 028, while Render has the `immogr_*` schema and migrations through 061. Do not assume Neon is a current replica or substitute for Render.
- No database URL, password, or secret value was retrieved.

### Migration implications

1. The Render web service currently runs the preserved source repository `bf`; Mosaic is not yet the deployed application.
2. The Render Postgres instance is the only inspected database with the complete 50-migration target schema. It contains 164 ImmoGR property rows but no Project Mode project/task/run records. This is a metadata observation, not proof that all product data has been inventoried.
3. Neon contains a distinct/older schema and 38 listing plus 260 run records in its `immofinder_*` tables. Its records must be separately classified and reconciled before any migration.
4. Both inspected databases have zero rows in the core `projects`, `tasks`, and `runs` tables. This does not prove that no user data exists elsewhere (artifacts, events, ImmoGR tables, browser IndexedDB, or external stores).
5. Render's free Postgres expiry is a schedule risk. Preserve it and Neon unchanged while a verified snapshot and target restore procedure are prepared. No cutover, shutdown, or deletion is authorized by this inventory.
6. The service's directly configured environment-variable list is incomplete by design because Render environment groups are omitted. A complete secret-name inventory still requires inspecting linked environment groups and source/workflow references.

### Current verification checkpoint

- Latest observed Mosaic commit: `38b8e5792c7dfba8d0998486a8e8cd2708941cba`.
- Core CI run `49540603600` (run 156) for the latest observed commit: **SUCCESS**.
- The private task-envelope workflow and its 21-test CAS/lease contract remain the last documented private acceptance evidence; no production worker execution is claimed.

### Stage status after live inventory

- Stage 3: **IN PROGRESS** — Render and Neon live resources and schema differences are now recorded; linked Render environment groups, complete variable/route/provider/workflow inventories and full table/data classification remain.
- Stage 4: **IN PROGRESS** — architecture decisions remain subject to the documented GitHub-only constraints and acceptance tests.
- Stage 5: **IN PROGRESS** — persistence primitives exist; product runtime still depends on PostgreSQL.
- Stage 6: **BLOCKED** — no authorized snapshot has been exported or restored into an isolated target. Render expiry makes this time-sensitive, but no destructive action is appropriate.
- Stage 7: **IN PROGRESS** — task envelope, lease state machine and Git-CAS primitives are tested; the end-to-end worker is still absent.
- Stage 8: **IN PROGRESS** — Vite currently has no GitHub Pages `base` path; Pages build/deploy and browser acceptance remain.
- Stage 9: **PENDING** — owner-approved public-client tradeoff is documented, but GitHub App registration, broker deployment and browser integration are not verified.
- Stage 10: **IN PROGRESS** — CI is green; four-module migrated-runtime parity is not demonstrated.
- Stage 11: **PENDING** — provider credentials and live acceptance are not configured.
- Stage 12: **PENDING** — comparison is structural/partial; semantic runtime parity and recovery acceptance remain open.


## 2026-12-15 continuation — fresh cross-repository Stage 12 comparison

A new recursive Git-tree comparison was run against the current observed branch heads (not the earlier checkpoint):

- Preserved source `ecooorg/bf`: `b7adbc943ccc4889a2a46cbe92e1c15b8334e73f` — 2,296 tree entries / 2,079 blobs; GitHub reports the tree is not truncated.
- Target `ecooorg/Mosaic`: `96536c9962595a386951dc7da832a5784c2a2f91` — 1,200 tree entries / 982 blobs; GitHub reports the tree is not truncated.
- Same path and same blob SHA: 705.
- Same path but different blob SHA: 82.
- Source-only: 1,292; all 1,292 are under `data/`. No source-only non-data application path was found.
- Target-only: 195, comprising 159 data paths (all empty `.gitkeep` placeholders) and 36 non-data migration additions (broker/auth/persistence primitives, tests, migration documentation, workflows and placeholders).
- The 82 same-path differences include 28 non-data paths (migration-specific code/governance/docs/config/workflow changes) and 54 data paths (target-owned operational state, generated output, archive placeholders and selected locality content). This is a structural comparison only; it does not imply all differences are semantically equivalent.

### Current canonical ImmoGR registry semantic check

The current source and target `data/immogr/registry/properties.jsonl` files were fetched and parsed independently:

- Source: 563 records / 563 unique `propertyId` values.
- Mosaic: 563 records / 563 unique `propertyId` values.
- Source-only IDs: 0; target-only IDs: 0.
- 561 records are structurally identical after JSON object-key normalization.
- Two records differ only in their `contacts` arrays; no other top-level property fields differ.
- In both records, Mosaic currently has one more occurrence of an already-present phone value than the source: `supplied-20261203-b2-010` has 21 vs 20 occurrences of `081 250 70 30`; `supplied-20261203-b2-056` has 32 vs 31 occurrences of `+41 81 911 11 05`.
- These are duplicate contact occurrences, not missing property IDs. They are recorded for review and are not automatically removed in this migration pass. The source repository remains unchanged.

The earlier note that the two contact-array differences were only ordering differences is superseded by this current semantic comparison. The present target contains one additional repeated phone entry in each of the two records.

### Stage 12 conclusion

Stage 12 remains **PARTIAL / NOT ACCEPTED**. The current structural and canonical-ID comparison is stronger than the previous checkpoint, but full feature/behaviour parity, the two duplicate-contact discrepancies, omitted historical/raw data classification, and Stages 3–11 acceptance gates remain open. No source deletion, production cutover or service retirement is authorized by this comparison.

### Verification state for this checkpoint

- Commit `96536c9962595a386951dc7da832a5784c2a2f91` records the live Render/Neon inventory.
- Core CI run `49546104419` (run 157) for that commit was observed **IN PROGRESS** at the time of this comparison; no result is claimed here.
- Render's current live deployment remains on source commit `00ccd5d5950db6dae152b46c2fe0f3b0168e4c6e`; the service is still configured to build `ecooorg/bf`, not Mosaic.


## 2026-12-15 continuation — latest CI and authorization installation recheck

- Mosaic Core CI run `49546104419` (run 157) for commit `96536c9962595a386951dc7da832a5784c2a2f91` completed **SUCCESS** after the live infrastructure inventory was recorded.
- The subsequent commit `cba037bce7db75279e0e864ea0cf1df98c340c56` changes only this migration documentation; no push-triggered Core CI run was returned for that docs-only commit.
- Private Mosaic-data contract workflow run `49540028580` (run 21) for commit `3befbe60322f97bd7a458244f42c08f66daf3047` completed **SUCCESS**. Its job confirms workflow YAML parsing and the private task envelope/state/CAS test command completed successfully.
- GitHub installation inventory currently returns the ChatGPT Codex Connector installation (`184321744`) on the `ecooorg` account with repository selection `all`. It does **not** establish that the separate owner-designed `Mosaic Data Gateway` GitHub App has been registered or installed on `Mosaic-data`. The custom App remains **NOT_VERIFIED / PENDING**; the connector installation must not be misrepresented as the product OAuth App.
- No GitHub App credentials, Cloudflare secrets, provider credentials, database connection strings or secret values were read.


## Owner clarification — GitHub-only runtime; no Render or Neon fallback

The owner explicitly confirms that the desired end state is **GitHub-only**, not a Render-to-Neon migration:

- Render PostgreSQL is the current source of truth for the latest database state.
- Neon is not an acceptable destination, fallback, replica, or required runtime dependency.
- After the migration and acceptance gates, the agent must operate using GitHub Pages + private `Mosaic-data` + bounded, resumable GitHub Actions workers. No Render service, Render PostgreSQL, Neon project, or other hosted PostgreSQL service may be required at runtime.
- GitHub Actions are finite workers, not an always-on HTTP server. The product must use an event/dispatch control plane, durable task metadata, leases/fencing, checkpoints, retries and recovery. Static Pages serves the UI; private GitHub storage holds approved data classes. GitHub storage limitations, version retention, deletion semantics, quotas and API rate limits must be explicit and tested.
- Existing PGlite compatibility evidence is a possible bounded-worker technique, not a persistent database replacement. Do not introduce a Neon/Render fallback to hide missing GitHub-native persistence.
- Keep Render and Neon unchanged only as temporary read-only migration sources until all required data has been exported, independently verified, restored into the GitHub-native data contract, and accepted. Only then may the owner separately authorize retirement. No cutover or deletion is implied here.

### Owner-requested work and current hard blockers (2026-12-15)

1. **Source PostgreSQL snapshot:** a manual, read-only export workflow already exists at `ecooorg/Mosaic-data/.github/workflows/source-postgres-snapshot.yml`. It requires private Actions secret `SOURCE_DATABASE_URL` and a manual workflow-dispatch boolean `confirm_source_export=true`. The connected GitHub tool can read/write repository contents but does not expose workflow_dispatch, repository-secret management, or a Render native snapshot/export operation. Therefore the workflow cannot be run/configured from this session. Do not substitute a Neon snapshot: the authoritative source is Render.
2. **Cloudflare OAuth broker:** Worker code, Wrangler config, tests and deploy workflow already exist in Mosaic. Actual deployment requires owner-provided Cloudflare account credentials and a created GitHub App's client ID/secret. None can be created or inferred from the repository connector. The Worker is not deployed or production-ready until the required secrets are configured and deployment/browser acceptance passes.
3. **Mosaic Data Gateway:** this is a separately registered GitHub App, not the ChatGPT GitHub connector installation. It must be created by the owner in GitHub Developer Settings and installed only on private `ecooorg/Mosaic-data` with the least-privilege permissions in `Mosaic-data/DATA_CONTRACT.md`. The current connector cannot create/register that App or retrieve its private credentials.
4. **Durable Worker:** tested envelope, lease/fencing state machine and Git-CAS metadata-store primitives exist in Mosaic-data, but no end-to-end `mosaic-task-worker.yml` worker is present. A production worker must be implemented and tested before browser dispatch is enabled. The private live-provider acceptance workflow already maps `GEMINI_API_KEY` through `GEMINI_API_KEY_9` and also checks the optional `GEMINI_API_KEY_10`; keys must be configured as Actions secrets in **Mosaic-data**, because that is where this workflow executes. The user's stated ten-key set matches the base key plus suffixes `_1` through `_9`.
5. **No secrets were read, copied, or changed.** A secret's presence in one repository does not make it available to another repository's workflow.

The above are blockers, not completed implementation claims. Stage 6 remains blocked pending the actual Render source export; Stages 7 and 9 remain blocked pending the worker and account configuration; Stages 8 and 10–12 remain gated on deployment and end-to-end acceptance.


## AI assistant autonomy — mandatory project operating rule

See [AI assistant autonomy and owner-interruption policy](AI_ASSISTANT_AUTONOMY.md). This is a project-level requirement: the assistant performs the maximum feasible work independently, including repository edits, commits, tests, CI diagnosis, and iterative fixes. Owner actions are reserved for critical operations that cannot safely or technically be completed by the assistant (for example inaccessible credentials, production cutover, destructive changes, legal approval, or material spending). When blocked, the assistant must continue all independent work and ask only for the smallest unavoidable action. This rule applies throughout Stages 1–12 and does not weaken the migration guardrails.


## 2026-12-15 owner update — source export and Google credentials

- The owner reports that the corrected source PostgreSQL snapshot workflow now completes with a green status. Record this as owner-reported success; the assistant has not independently inspected the new run's job summary or artifact manifest in this session.
- The owner reports that ten Google/Gemini API keys have been added to the private repository. Secret values are not accessed, copied, logged, or included in this documentation.
- The corrected restore validation is designed to strip only the PostgreSQL 17+ `SET transaction_timeout = 0;` session line before replaying the SQL into PostgreSQL 16; all other restore errors remain fatal.
- Stage 6 can advance from BLOCKED once the successful run's restore-verification outcome and private artifact integrity are independently confirmed. A green export workflow should include successful restore verification, not merely successful dump creation/upload.
- Stage 11 live provider acceptance is prepared in `.github/workflows/provider-live-acceptance.yml`. It performs live Gemini calls and may consume paid quota. Do not dispatch it until the owner explicitly authorizes the billable live requests; configured credentials alone are not authorization to incur usage.


## 2026-12-15 continuation — independently verified source snapshot and first live provider probe

### Stage 6 — source PostgreSQL export now independently verified

The private workflow run `49558781566` completed **SUCCESS** on commit `944f008e71db8d20536bb6924931b84bfbc066ff`. All steps succeeded, including:
- PostgreSQL custom-format dump creation;
- restore into an isolated PostgreSQL 16 service;
- non-sensitive schema inventory;
- upload of the short-lived private artifact; and
- the final hard gate requiring restore success.

Artifact `16887823191` (`mosaic-source-postgres-snapshot-49558781566`) was downloaded for integrity verification. The archive contains only the expected dump, SHA-256, byte-count and safe manifest files. Independently recomputed checks:
- PostgreSQL restore outcome in manifest: `success`;
- dump size: 235,060 bytes; manifest size matches;
- dump SHA-256: `ca072ef0152317fd291ea3e7d9d6ec1d4b1f536be4c3f8f6dcfdf1e234b6be09`; matches the embedded checksum;
- artifact archive digest reported by GitHub: `7dc607b7a91ca5a7d8c438b922e7e359581733ee6ede98a6ad7e123db26462ea`.

The dump was not unpacked into SQL or exposed in logs; the temporary local ZIP was removed after integrity verification. The snapshot artifact is private and expires 2026-12-16 14:07 UTC. Preserve it through the approved import/verification work. Stage 6 advances from BLOCKED to **IN PROGRESS**; the actual GitHub-native import, full data-class reconciliation, and restore/recovery acceptance are still outstanding.

### Stage 11 — first owner-authorized live provider run

The owner explicitly authorized live API tests. Since the connected GitHub tool does not expose workflow dispatch, the private provider workflow gained a narrow push trigger on a dedicated sentinel path; the original manual workflow-dispatch entry remains. No credentials were read or changed.

First live run `49559578249` used immutable Mosaic source `d60ea16249094a736310e8ab63d6f3d30d69dfb7`:
- Gemini model generation smoke: **PASS**, 4/4 samples across `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`, latency 582–1,642 ms.
- OpenAI: **NOT_CONFIGURED** (optional check skipped successfully).
- Groq, Serper, Jina and weather: not configured/available in this run.
- Gemini Google Search: **FAIL**, HTTP 429 quota exceeded for the one primary key passed to the search smoke. This is a search quota/billing configuration issue, not a Gemini generation failure.
- The workflow correctly returned overall failure because the configured search provider did not pass.

To make use of the owner's ten configured Google keys, Mosaic commit `80f34515e6337c1a23af6492ac6bf112d1070b16` changes the search smoke to try the configured key slots sequentially, record only slot indices and sanitized status metadata, and stop on the first usable result. The private workflow now passes `GEMINI_API_KEY` plus `GEMINI_API_KEY_1` through `GEMINI_API_KEY_10` into this search probe. A second live run `49559989240` completed against that immutable Mosaic commit. It again passed Gemini generation 4/4, but the search probe received HTTP 429 quota errors from all ten configured key slots (base plus `_1` through `_9`); `_10` is not configured. Search therefore remains **NOT ACCEPTED**. The report recorded one very-slow Gemini generation sample (11,428 ms) and three fast samples (708–1,006 ms).

The live provider workflow and trigger changes are confined to private `Mosaic-data`; provider credentials remain private. The push trigger is limited to `.github/run-live-provider-acceptance` and is not a general trigger for routine commits.


### Follow-up — multi-key live probe result and CI hygiene

- Live provider run `49559989240` completed **FAILURE** at the aggregate acceptance gate. Gemini generation remained **PASS** (4/4 samples, both configured models responded). The live search probe tried all ten configured key slots; all ten returned quota-exceeded HTTP 429 responses. This demonstrates that the configured key pool is present in the workflow, but the Google Search grounding quota/billing entitlement is not currently usable for this project/key pool. No more repeated calls were made after confirming the same quota response across all slots.
- Optional OpenAI and Groq credentials were not configured; those checks were skipped/not configured. Serper and Jina were also not configured. Do not claim these integrations passed.
- The multi-key fallback implementation is in Mosaic commit `80f34515e6337c1a23af6492ac6bf112d1070b16`; the matching private workflow wiring and rerun are in Mosaic-data commit `cfcd360028055a8e4611e0ba48f1a80b4601f88f`.
- Core CI on Mosaic commit `80f34515e6337c1a23af6492ac6bf112d1070b16` initially failed in the documentation integrity step because the newly required `docs/AI_ASSISTANT_AUTONOMY.md` was missing from the repository's docs prose allowlist. This was a migration hygiene issue, not a runtime/test failure. Added the file to the allowlist in commit `e1f9d57094f4b669c8fbcc21866d1da0c9eebe72`; Core CI run `49560328100` is pending at this update. All downstream typecheck/tests/build steps were skipped on the earlier failed run and must be re-observed after the fix.


### Stage 6 / Stage 3 — verified relational schema and row-count inventory

Private workflow `Inventory verified source PostgreSQL snapshot`, run `49560905695`, completed **SUCCESS**. It downloaded the exact private snapshot artifact, verified its embedded SHA-256 and size, restored it again into isolated PostgreSQL 16, and generated a sanitized relational inventory artifact `16889946688` (`mosaic-source-postgres-relational-inventory-49560905695`). No table row contents or secret values were queried or exported.

Inventory totals:
- 58 public application tables;
- 579 column definitions;
- 261 constraints;
- 138 indexes;
- 7 tables contain rows and 51 tables are empty.

Non-empty table counts:
- `application_diagnostic_logs`: 922
- `audit_events`: 52
- `immogr_communes`: 100
- `immogr_localities`: 45
- `immogr_properties`: 164
- `rate_limits`: 6
- `schema_migrations`: 50

This confirms the Render source snapshot contains more than the ImmoGR property registry: operational diagnostic and audit records also exist and require explicit retention/classification decisions. It is not safe to migrate only the 164 property rows or to treat all empty tables as disposable. The inventory is structural metadata, not a semantic mapping or data migration. Stage 3 is advanced with the relational schema/count inventory; data ownership/sensitivity mapping and full service/secret inventory remain. Stage 6 remains **IN PROGRESS**: snapshot and restore are verified, but table-by-table transformation into the GitHub-native data contract, asset lifecycle, reconciliation, and recovery acceptance are not complete.

### Latest Core CI after governance allowlist fixes

Mosaic Core CI run `49560815064` for commit `4125be23ba43b359d849a87830b48f25a64ba038` completed all listed steps successfully: repository policy, documentation integrity, TypeScript typecheck, 250 core tests, PGlite migration/pool compatibility, source-first browser smoke, and production build. This includes the corrected allowlists for `docs/AI_ASSISTANT_AUTONOMY.md` in both the documentation integrity script and governance test. The workflow run was still transitioning to its terminal status when this note was written; every job step reported success.


### Snapshot refresh and latest schema inventory — 2026-12-15

To avoid the first one-day artifact expiring before the migration work advances, the source export workflow now supports a narrowly scoped owner-authorized push trigger and retains private snapshots for seven days. Refresh run `49561515114` completed **SUCCESS**: PostgreSQL 16 restore verification, schema inventory, artifact upload and final restore gate all passed. Private snapshot artifact `16891445978` expires 2026-12-22 14:20 UTC.

The read-only relational inventory was rerun against that refreshed snapshot in run `49561682313`, also **SUCCESS**. It downloaded the exact snapshot artifact, verified the checksum and size, restored it into isolated PostgreSQL 16, and uploaded sanitized schema metadata as artifact `16891301264` (seven-day retention). No source row contents were read or emitted.


### Data classification and bounded task worker implementation — 2026-12-15

The downloaded sanitized inventory was parsed locally and corrected the earlier table-count summary: the source snapshot contains **58 tables**, not 59; seven contain rows and 51 are empty. Totals remain 579 columns, 261 constraints and 138 indexes. The 58-table count is authoritative for this checkpoint.

Private `Mosaic-data/DATA_CLASSIFICATION.md` now records a per-table decision:
- migrate 100 `immogr_communes` rows as public reference data;
- migrate 45 `immogr_localities` rows as internal configuration;
- preserve all 164 `immogr_properties` rows, including JSONB metadata, only in a private restricted dataset because that metadata may contain personal/contact information;
- exclude 922 diagnostic log rows and 52 audit events from runtime import pending redaction/retention policy;
- reset 6 rate-limit rows rather than replay ephemeral counters;
- recreate the 50-row migration ledger by replaying reviewed SQL migrations;
- preserve all 51 empty table schemas from the application migrations.

Private export workflow `source-postgres-classified-export.yml` run `49563336076` is executing against the verified 7-day snapshot. It verifies the dump, restores into isolated PostgreSQL 16, exports only the three approved data tables as JSONL, computes checksums, and creates a private **draft** Release asset. No source table contents are emitted to logs. This is a preservation export, not yet an accepted runtime import; checksum/row-key reconciliation and consumer integration remain.

Stage 7 now has the first end-to-end worker implementation in private `Mosaic-data`:
- `scripts/mosaic-task-worker.mjs` downloads the request asset from the fixed private repository, verifies SHA-256 and envelope, claims the durable task with a Git-CAS lease/fencing token, heartbeats, executes Gemini-backed Chat/Expert/Architect requests, publishes a result as a private draft Release asset, and completes/fails the task with metadata-only state.
- Search fallback is independent of Google Search grounding: Serper → Brave → Tavily, using only configured secrets. No Google Search API is called. Jina remains a page-reader/extractor, not a search-engine fallback.
- Workflow `mosaic-task-worker.yml` is dispatchable with only opaque metadata inputs and uses bounded Actions execution; prompts and results never enter workflow inputs or logs.
- Private contract CI run `49563327023` completed **SUCCESS** and ran 25 tests (all passed), including worker search fallback and Gemini request contract tests.
- Current worker handlers intentionally support Chat, Expert and Architect only. ImmoGR locality-search/maintenance and product-specific orchestration are not yet implemented; unsupported types fail closed. This is an initial real execution path, not full four-module parity.

The worker has not yet been invoked with a real user request: the browser-side task submission still requires request-asset creation and dispatch integration against the authenticated private repository. Authentication and Pages remain gated on the GitHub App/broker setup and security acceptance.

### GitHub-only worker, provider routing, classified data and Pages/auth preparation — 2026-12-15

#### Search provider decision

Google Search grounding is removed from the required search acceptance path. Gemini remains a generation provider only. The private worker's independent web-search chain is **Serper → Brave Search API → Tavily**, trying the next configured provider on errors/quota exhaustion and using no Google Search grounding. Jina Reader is kept as a URL-to-text extraction tool, not a search engine. The live provider smoke's previous Gemini 429 result is now informational and not a migration blocker. Serper/Brave/Tavily keys must be present in the private `Mosaic-data` Actions secrets used by the worker; this session has not independently confirmed those secrets. No secrets were copied from Render or exposed.

#### Classified data export

Private `DATA_CLASSIFICATION.md` records 58 source tables, seven populated and 51 empty. Three tables (100 communes, 45 localities, 164 property rows) are the approved preservation export. Diagnostic logs (922), audit events (52), ephemeral rate-limit state (6), and the migration ledger (50) are excluded from runtime import for documented reasons. The first private draft Release bundle was created in run `49563336076` (zip asset SHA-256 `a7a31def40f47d3b721b6ad643bf34c8202eaab679d2ce384e87e79ec628c001`, 51,006 bytes). Its workflow succeeded through upload but predated the post-upload round-trip verification step, so this asset remains **preservation-only / not yet accepted**.

The round-trip gate was added to the export workflow to download the private draft Release, verify the sidecar SHA-256, unzip the archive, parse each JSONL file, verify exact row counts and stable-key uniqueness, and validate the restricted-data classification manifest. Two subsequent attempts exposed shell interpolation/token wiring errors; those were corrected. Run `49564395187` failed because the `GH_TOKEN` expression was malformed, not because of data or checksum mismatch. A third run is queued against the corrected workflow and must pass before the dataset is accepted.

#### Durable task execution

Private `Mosaic-data` now has `scripts/mosaic-task-worker.mjs` and `.github/workflows/mosaic-task-worker.yml`. The worker verifies the immutable request asset checksum and envelope, atomically claims task metadata with Git-CAS/fencing token, heartbeats, executes Gemini-backed Chat/Expert/Architect requests, optionally obtains web context from Serper → Brave → Tavily, publishes an immutable private result asset, and records metadata-only completion/failure. It has bounded 30-minute Actions execution and 90-second leases with 30-second heartbeat.

Public Mosaic now has:
- `src/platform/githubAuthBrokerWorker.ts`: a server-side `/task-request` endpoint that checks exact Pages Origin, short-lived user token, immutable GitHub user ID, private repository identity and write permission; validates the request; stores bytes in a private draft Release; and returns only opaque asset ID + SHA-256.
- `src/platform/githubTaskSubmission.ts`: broker upload followed by opaque-only Actions dispatch.
- `src/platform/githubTaskRuntime.ts`: metadata status read and result asset download with SHA-256 verification.
- Offline tests for broker upload, no-secret payloads, opaque dispatch, task status and result integrity.

Private contract run `49563327023` passed 25 envelope/state/CAS/worker tests. The newest public Core CI is rerunning with brokered upload and runtime-reader tests. These modules are still adapters, not yet wired into App/ProjectMode/ImmoGR user interactions; no real user task has been dispatched. ImmoGR and maintenance task handlers remain unimplemented and fail closed.

#### GitHub Pages

Added a pinned Pages build workflow, Vite `/Mosaic/` base path, 404 fallback, and route normalization for Project/ImmoGR paths. The workflow builds, runs core tests, scans the static bundle for credential-like strings, and uploads the Pages artifact. The deploy job is gated by `MOSAIC_PAGES_DEPLOY_ENABLED=true`; it is intentionally not enabled while the existing UI still calls the legacy Express `/api/*` endpoints and GitHub App authorization is not wired into the app shell. Publishing this incomplete client as a working GitHub-only application would be misleading and could expose a broken auth boundary.

The OAuth broker and deployment workflow are implemented, but the separate Mosaic GitHub App has not been verified as registered/installed and Cloudflare/App secrets are not confirmed. The Pages build is preparatory; no claim of live GitHub-only application deployment is made.
### Verified classified data bundle, runtime preview and latest build gates — 2026-12-15

#### Stage 6: private dataset preservation is now independently accepted

Classified export run `49567434351` completed **SUCCESS**. It downloaded the exact seven-day source snapshot (`49561515114`), reverified dump SHA-256/size, restored PostgreSQL 16, exported only the three approved tables, uploaded a private draft Release, downloaded both Release assets again through authenticated GitHub API redirects, checked the sidecar SHA-256 and ZIP CRC, parsed the JSONL rows, checked exact counts and source stable-key uniqueness, validated the restricted-data manifest, and committed an immutable manifest.

Private draft Release: `mosaic-data-migration-49567434351-1` (release ID `483389356`). Bundle asset ID `885594941`, 51,006 bytes, SHA-256 `b0669ea304017fe98a1233d72a348aabe878f46614ebd014799b64b938cc429c`; sidecar asset ID `885594944`. Manifest: `Mosaic-data/migration/source-postgres/run-49567434351-1.json`. Exact verified counts: 100 communes, 45 localities, 164 property records. Property uniqueness is checked using the source composite key `(locality_name, property_key)`. No log/audit/rate-limit rows or secrets are included. The release remains **draft/private**, and the manifest status is `preserved_pending_runtime_import`: preservation is complete, but application data consumption, restore-from-bundle recovery and semantic parity are not yet accepted.

#### Stage 7/9: browser-to-worker vertical slice implemented

Added `src/GitHubRuntimePage.tsx` at `/Mosaic/runtime` with PKCE GitHub App sign-in, Simple/Expert/Project selector, prompt and optional web search input, task status polling, and result rendering. Added `src/platform/githubTaskSubmission.ts` (brokered request upload + opaque Actions dispatch) and `src/platform/githubTaskRuntime.ts` (private state read + result SHA-256 validation). The auth broker's `/task-request` route checks exact Origin, token identity, private repository identity/write access, token-fingerprint rate limiting, bounded request size/time, payload field safety, and uploads request assets server-side. No prompt or result is passed as workflow input or logged.

Worker execution is implemented for `chat.respond`, `expert.respond`, and `architect.execute`; ImmoGR/maintenance tasks remain explicitly unsupported and fail closed. The private contract suite run `49567190174` passed all 25 tests. Public tests now cover the broker, opaque dispatch, task status and result integrity. The runtime preview is not yet wired into the existing full application flows; it is a limited vertical slice.

Search routing is independent from Google Search grounding: Serper → Brave → Tavily; Jina is page extraction only. Gemini is used for generation. The private Actions workflow accepts `SERPER_API_KEY`, `BRAVE_SEARCH_API_KEY`, and `TAVILY_API_KEY`; their presence has not been confirmed in Mosaic-data secrets. The Render `forge` service inspected read-only still points to `ecooorg/bf`; it was not modified, and its direct environment-variable listing contained only `IMMOGR_RENDER_COLLECTOR_ENABLED` (linked environment groups are not included by that listing).

#### Stage 8: Pages build passes; deployment remains gated

Pages build run `49567290123` completed **SUCCESS** through typecheck/core tests, static Vite build with `/Mosaic/` base, SPA 404 fallback, credential-pattern scan and Pages artifact upload. The deploy job was **SKIPPED** because `MOSAIC_PAGES_DEPLOY_ENABLED` is not enabled. A separate GitHub-managed `pages build and deployment` workflow also ran successfully, but that is not evidence that the new Vite Pages artifact was deployed. `docs/GITHUB_PAGES.md` documents required public variables and exact callback URL.

The GitHub App client ID, deployed Cloudflare broker URL, client secret, callback binding and rate-limit binding are not independently available in this session. The broker deploy workflow is safely skipped until its enablement variable and required server-side credentials are configured. The Pages deploy gate stays closed; the new runtime route clearly shows a configuration message when public variables are absent. Do not publish it as a working authenticated application until end-to-end browser acceptance passes.

#### CI status

Private workflow YAML/task contract run `49567190174`: **SUCCESS**, 25/25 tests. Pages build run `49567290123`: **SUCCESS**, artifact uploaded, deploy skipped. Latest public Core CI and Pages build are being rerun after aligning UI mode labels and correcting governance allowlists; no final status is claimed until those runs complete.
### Stage 12 — initial read-only source/target parity audit

Read-only inspection of `ecooorg/bf` confirms the preserved source is an Express 4 + React/Vite application with PostgreSQL `pg`, `@google/genai`, Simple conversation, Expert reasoning, Project/Architect orchestration, ImmoGR, provider routing, file/document handling, diagnostics, approvals, budgets, project artifacts, and background task services. Its current Render service `forge` still deploys `ecooorg/bf` on the free plan; it was inspected only and not changed.

| Capability | Source BiForge | Current GitHub-only Mosaic target | Parity state |
|---|---|---|---|
| Simple conversation | Express `/api/conversation`, Gemini key pool, search decisions, conversation state, files and diagnostics | Private Actions worker `chat.respond` with Gemini generation and optional independent web search; no file attachments or conversation-history persistence | PARTIAL |
| Expert | Dedicated Expert agent/contracts, staged reasoning, validation and evaluation suites | `expert.respond` handler uses a single bounded Gemini generation prompt; source multi-step reasoning/validation not ported | NOT PARITY |
| Project / Architect | Extensive Project routes, project repository/state versions, appBuilder pipeline, code tasks, plans, approvals, budgets, artifacts and diagnostics | `architect.execute` is a bounded one-shot response; no Project domain store, builder pipeline, approval lifecycle, code execution, or artifact versioning in GitHub worker | NOT PARITY |
| ImmoGR | Archive-only locality search plus PostgreSQL manual reviews, run diagnostics, batch processing and scheduled source workflows | Checked-in archive exists; source PostgreSQL dataset is preserved privately; GitHub worker has no ImmoGR handlers and manual-review/runtime data is not imported | PARTIAL / NOT PARITY |
| Search/providers | Serper or Gemini Google Search, optional OpenAI-compatible/Groq, Jina, weather, carousel/circuit breaker | New task worker search chain Serper → Brave → Tavily; Gemini generation; Jina not wired to worker; OpenAI/Groq/weather/Drive not ported | PARTIAL |
| Authentication | Existing password/session-cookie auth and role checks | PKCE GitHub App broker and private task asset upload route implemented; no deployed App/broker config or browser acceptance | NOT ACCEPTED |
| Persistence | PostgreSQL schema, operational logs/audit, project state, artifacts and migration history | GitHub CAS task metadata + private Release dataset/result assets; only source datasets preserved, not yet read by product runtime | PARTIAL |
| Background execution | Express in-process worker/task services plus GitHub scheduled/dispatch workflows | Bounded Actions task worker with leases, heartbeat, fencing, result assets and sanitized status; no ImmoGR/Project resumable task handlers | PARTIAL |
| Files/documents | Upload parsing, native file cache, DOCX/PDF export, Project artifacts and ZIP workflows | Not yet ported to GitHub-only task worker/runtime preview | NOT PARITY |

This comparison is a static code/contract audit, not a live behavioral equivalence test. Stage 12 remains open until each module has source-vs-target acceptance scenarios, dataset/recovery parity, and real browser workflows. The old Render source remains available as the comparison baseline and must not be cut over or modified during this stage.
### Latest data and runtime reader checkpoint — 2026-12-15 15:15 UTC

Private classified export run `49572332386` completed **SUCCESS** with individual private JSONL assets for all three approved tables, plus ZIP archive, sidecar and classification manifest. It re-downloaded every Release asset, byte-compared each against the source export, verified ZIP CRC, exact counts and stable keys, and committed immutable manifest `migration/source-postgres/run-49572332386-1.json` plus `migration/source-postgres/latest.json` pointer. The private Release is `mosaic-data-migration-49572332386-1` (ID `483423443`); the three table assets are `885695173` (communes, 100), `885695175` (localities, 45), and `885695171` (restricted properties, 164). Exact hashes and sizes are in private `Mosaic-data/DATA_CONTRACT.md` and the manifest.

Public Mosaic now has `src/platform/githubDatasetClient.ts`, which reads the latest private manifest and per-table Release assets with a short-lived GitHub token, verifies SHA-256, row counts and stable keys, and refuses `RESTRICTED_PERSONAL_DATA` unless the caller explicitly sets `includeRestricted: true`. The GitHub runtime preview has a read-only ImmoGR reference-data panel: it loads communes/localities and reports the preserved property count without downloading property rows. Public Core CI and Pages build run `49571717361` / `49571717311` both completed **SUCCESS**; Pages deployment was skipped by the deliberate deployment gate.

An isolated PostgreSQL 16 import/reconciliation workflow (`source-postgres-bundle-restore.yml`) has been added to restore the source schema, import the classified bundle into a separate empty database, and compare exact row JSON for the three tables. The first attempt `49572638296` failed at private Release asset download with HTTP 403 before touching either database. A diagnostic retry `49573153604` is in progress; no target data is considered imported until exact comparison passes.

### Worker and provider follow-up

The private task worker now rotates the configured Gemini key slots and two model IDs with a maximum of ten attempts per task. All configured slots are passed through private Actions environment; key values never enter URLs, task envelopes or logs. The private contract tests include 429 key/model fallback. Worker handlers remain Simple/Expert/Project only; ImmoGR mutation and maintenance tasks remain fail-closed.

Live provider run `49569960116` (Mosaic source `13dd67f90ca2232be3d2778d7a1bed866b0bb68c`) reported Serper search as successful in the earlier run `49568154532` (6 results; 3 queries). In `49569960116`, Gemini generation was intermittent (1/4 samples; one model had no successful sample), Groq returned `INVALID_REQUEST`, and the aggregate gate failed. Jina Reader returned HTTP 402 in the prior live search probe. OpenAI, Brave and Tavily credentials were not configured in Mosaic-data. This is why the worker now has bounded key/model fallback; no search path uses Gemini Google Search grounding by default. Serper remains the only independently live-confirmed search provider.

### Verified isolated dataset restore, worker hardening and ImmoGR handler — 2026-12-15 17:20 UTC

**Stage 6 — isolated import verified.** The restore runs `49590797553` and `49590824023` failed before any job started because an earlier workflow edit had corrupted `source-postgres-bundle-restore.yml` (a duplicated block and a truncated `grep` pattern made the YAML invalid, so GitHub rejected it). The file was repaired in private Mosaic-data and the guard that parses every workflow now catches such corruption. The next run, `49596762919`, passed the schema restore and the communes/localities load but failed on `immogr_properties`: text-format `COPY` unescaped backslashes inside JSON strings. The load now uses CSV-mode `COPY` with control-character quote/delimiter bytes and a guard that the JSONL contains none of them. Run `49597092399` passed end to end: source schema restored into PostgreSQL 16, the classified bundle (checksums and ZIP verified) imported into a separate empty database, and every row compared as JSON against the restored source — communes 100/100, localities 45/45, properties 164/164, no differences. The source is the owner-verified Render snapshot; no production data was touched. This proves that the preserved bundle is a lossless carrier of those three tables; the application still has to read them (the dataset client already does for the reference tables).

**Stage 7 — worker.** In private Mosaic-data: `immogr.locality-search` is now executed by the worker. It runs the pinned Mosaic commit `b1725304ef73c716c90008e1b3d61be3b0a823bc` (sparse checkout of `server/immogr` and `data/immogr`) and calls `searchLocalityArchive`. The archive reader prefers a live read of Mosaic `main` and only falls back to the local files when that request throws, so the worker disables network access for the duration of the call and answers from the pinned files only (`externalSearchProvidersInvoked: false`). Inputs are validated (locality ID pattern, query ≤ 500, limit 1–200); unknown locality maps to `TASK_INPUT_INVALID`, missing checkout to `EXECUTOR_NOT_IMPLEMENTED`. Gemini calls now have a 60 s per-attempt timeout, a 20-minute task deadline (`TASK_TIMEOUT`), back-off on 5xx/network errors, and every key/model pair is tried (previously only the first ten attempts, i.e. five key slots). Search provider calls have a 15 s timeout. Private contract run `49597920086`: 35/35 tests passed, including a real search of the Chur archive. `immogr.maintenance` remains fail-closed.

**Client.** `src/GitHubRuntimePage.tsx` has an ImmoGR mode (locality + optional terms) and lists returned cards; the task runtime client accepts the structured `data` field after SHA-256 verification. Patch 133.85. Typecheck, the task runtime/submission suites, docs integrity, governance tests and the Vite production build pass locally; hosted CI for this commit is not claimed here.

**Still open (not claimed):** a real dispatched task through the browser (GitHub App and broker are not configured); automatic re-dispatch when a runner is lost (the lease expires after 90 s and a repeated dispatch reclaims it, but nothing re-dispatches on its own); a task result is published before completion is recorded, so a crash in between can leave an unreferenced draft release; Gemini generation was intermittent in the last live provider run and Groq returned `INVALID_REQUEST`; Expert, Project/Architect and file handling remain single-shot or unported (Stage 12 parity table).

### Owner decisions and GitHub-only sign-in — 2026-12-15 (evening)

The owner approved replacing the GitHub App + Cloudflare broker with a fine-grained personal access token restricted to private `Mosaic-data` (Contents and Actions read/write), memory-only in the browser. Classic tokens are refused; the repository must be the expected private repository (ID 1497525425) with push permission. The owner also confirmed that Neon is not a source (the latest BiForge ran on Render only) and that the ImmoGR registry data is public. Without the broker the browser cannot upload release assets, so the task request is committed to `users/<owner>/requests/<taskId>.json` and the worker reads it from its checkout (dispatch with `request_asset_id=0`; SHA-256, single match and owner-namespace checks apply). Consequence recorded as a design limit: request text remains in the private repository history. The App/broker code stays in the tree as an optional multi-user path and is not deployed. Patch 133.86. Not yet run: real sign-in and a real dispatched task, which need a token created by the owner.


## Stage 12 parity note: dialogue prompts

Simple (`chat.respond`) and Expert (`expert.respond`) tasks in the private worker now build their prompts with the pinned Mosaic source builders (`detectConversationMode`, `planExpertTurn`/`buildExpertPrompt`, `planConversationalTurn`/`buildConversationalPrompt`), with search results passed as the attachments block. Without a source checkout the worker falls back to the generic stub prompts. `architect.execute` remains single-shot and the staged Expert workflow endpoints and the large Project pipeline are not ported yet. Verified by private contract run 49603998262 (44 tests, including real-checkout prompt assertions); no live provider run was performed.

## Stage 5/10 status: real interface on GitHub Pages

The published root now runs the real BiForge interface; `/runtime` keeps the preview page. A browser adapter (`src/platform/githubApiAdapter.ts`) answers the session routes locally (the sign-in secret is a fine-grained GitHub token) and sends every other allowed `/api/...` call as one private `api.proxy` task. The Actions worker starts the pinned real server code without a database, signs in locally and returns its status and JSON unchanged, so Simple, Expert and the Expert stage routes keep the BiForge handlers and prompts. Private end-to-end run 22/22 PASS (sign-in, Git-carried request, dispatch, worker, result for ImmoGR, Simple, Expert, Architect and the interface path). Each interface call takes roughly 40 to 60 seconds. Not available yet: Project routes (no database), file attachments, document export and diagnostics. NOT_RUN: a browser walkthrough of every screen.

## Architecture decision superseding the GitHub-only backend — 2026-12-16

**Owner decision:** Mosaic will use **Cloudflare + GitHub**, not GitHub Actions as an interactive application backend. This decision supersedes the earlier GitHub-only execution/persistence direction recorded in this document and in historical work-log entries. Historical entries remain as evidence of what was attempted; they are not the target architecture.

### Target

- GitHub: source control, CI/CD, static frontend hosting and controlled maintenance workflows.
- Cloudflare Workers: application API, authentication, authorization and task orchestration.
- Cloudflare Queues: asynchronous agent execution, bounded retries and dead-letter handling.
- Cloudflare D1: relational application state, after a deliberate PostgreSQL-to-SQLite schema/repository migration.
- Cloudflare R2: uploads, documents, large results and generated artifacts.
- External AI/search/weather providers: server-side secrets only, optional/on-demand and subject to provider quotas/costs.
- `ecooorg/Mosaic-data`: private migration snapshots and controlled exports, not the interactive task backend.
- `ecooorg/bf`: immutable BiForge reference and live service; no changes, reconfiguration, cutover or shutdown until Mosaic passes full acceptance and the owner separately authorizes a cutover.

### Why the architecture changes

The GitHub-only browser adapter currently submits each API call as a private GitHub Actions task and polls GitHub repository state for task status/results. That is a transitional transport, not a persistent API server. It introduces runner startup/queue latency and makes application availability depend on Actions dispatch, private repository permissions and artifact/state operations. The observed user errors (task submission rejected and private task status unavailable) are consistent with failures in this transport path; they are not evidence that individual agent prompts alone are the root cause.

Cloudflare will own the interactive request/task lifecycle. GitHub Actions will remain for tests and deployments only. The browser will not submit interactive product requests to Actions after Cloudflare acceptance.

### Preparation completed in this commit series

- Added [CLOUDFLARE_GITHUB_ARCHITECTURE.md](CLOUDFLARE_GITHUB_ARCHITECTURE.md), defining the topology, responsibilities, task lifecycle, D1/R2 data boundaries, GitHub App authentication, diagnostics, free-tier limits, phased migration and acceptance gates.
- Updated the root README to stop describing GitHub Actions as the target backend and to make BiForge preservation explicit.
- No Cloudflare account resources, DNS, secrets, production services, databases or provider credentials were changed.
- No change was made to `ecooorg/bf` or its Render service.
- Existing GitHub Pages/Actions runtime remains transitional and is not declared production-ready.

### Immediate implementation order

1. Complete the route, environment, PostgreSQL query and data-class inventory; define the BiForge golden scenarios for Simple, Expert, Architect and ImmoGR.
2. Add a health-only Cloudflare Worker scaffold, Wrangler configuration with non-secret placeholders, local test harness and CI validation.
3. Create isolated staging D1, R2 and Queue resources only after the owner completes Cloudflare account setup; do not point production traffic at them.
4. Implement and test GitHub App OAuth in the Worker; remove browser-held GitHub PAT as the production authentication design.
5. Port persistence deliberately from PostgreSQL to D1 and binary storage to R2; do not mechanically convert the 50 existing SQL migrations.
6. Implement the task state machine and Queue consumer with idempotency, leases, checkpoints, retry/backoff, cancellation and DLQ.
7. Port and prove Simple, Expert, Architect and ImmoGR one at a time against real backend/provider calls.
8. Run full browser-to-Worker-to-Queue-to-provider-to-D1/R2-to-browser acceptance, quota tests, failure recovery and side-by-side BiForge comparison.
9. Only after all gates pass, prepare a separate rollback-capable cutover proposal for owner approval. BiForge stays live until then.

### Free-tier constraints

Free tiers are bounded and can suspend or reject work when quotas are exhausted. At the date of this decision, official Cloudflare documentation lists Workers Free at 100,000 requests/day and 10 ms CPU/request; Queues Free at 10,000 operations/day and 24-hour message retention; D1 Free at 500 MB/database and 5 GB/account storage with 7-day Time Travel. Queue consumer wall time is bounded to 15 minutes. These are infrastructure allowances, not free AI inference. Re-check current limits and R2 terms before creating resources or estimating capacity. See the linked official limits in the architecture ADR.

### Current status — do not overclaim

This repository is **prepared for the architecture transition**, not yet migrated to a working Cloudflare backend. The Cloudflare Worker, production authentication, D1 schema/repositories, R2 adapter, Queue consumer, four-space API parity and real browser end-to-end acceptance are still to be implemented. Existing GitHub-only errors are not considered fixed by this documentation decision. Mosaic is not yet a replacement for BiForge.



## Cloudflare staging setup — 2026-12-16

Authenticated Cloudflare access is available and has been used to inspect the account and create isolated resources. See [CLOUDFLARE_GITHUB_ARCHITECTURE.md](CLOUDFLARE_GITHUB_ARCHITECTURE.md) for IDs and full details.

- Created EU D1 `mosaic-staging-db` (`0e863f76-7fc4-4a94-952b-9e133d583c07`), empty.
- Created EU Queues `mosaic-tasks-staging` and `mosaic-dlq-staging`, each with 24-hour retention.
- Added health-only Worker scaffold and initial D1 schema in the public Mosaic repository; applied migration and Cloudflare reports six tables.
- Deployed `mosaic-api-staging` with D1, Queues and R2 bindings. Observability logs and traces are enabled at 100% sampling.
- Owner enabled R2. Created `mosaic-staging-objects` in WEUR and bound it to the staging Worker. A temporary EU-jurisdiction test bucket was deleted empty after Worker binding validation exposed an API limitation.
- Existing Cloudflare Workers `biforge` and `aether-chat-api` were not changed. `aether-chat-api` was inspected read-only; it is not presumed to be the Mosaic runtime.
- No Worker deployment, OAuth setup, secret changes, DNS changes, production routing or BiForge changes have occurred.

Next: owner smoke-test the Pages-to-Worker integration, then complete the durable queue consumer and remaining Architect/ImmoGR operations. No production traffic is to be routed to staging.


## Current architecture reconciliation — 2026-12-17

This status note supersedes stale implementation descriptions in earlier migration work-log sections where they imply that the interactive GitHub Actions backend is still the selected target. The current target is Cloudflare Workers + Queues + D1 + R2, with GitHub Pages/Actions for the static frontend and CI/CD; see CLOUDFLARE_GITHUB_ARCHITECTURE.md.

The repository now contains a Cloudflare staging Worker with D1/R2/Queues, Workers AI, Chat/Expert/Architect routes and a separate ImmoGR path. The Pages workflow is configured to build against that staging Worker and the auth-broker URL. However:
- the legacy Node/Express/PostgreSQL backend remains present;
- the Worker login route currently validates a GitHub fine-grained PAT against private ecooorg/Mosaic-data, rather than completing the target GitHub App OAuth browser flow;
- external AI-provider fallback and full provider parity are not implemented in the Worker;
- Architect ZIP generation has static checks but no Worker-side execution/runtime validation;
- real signed-in browser acceptance and four-workspace parity are not established;
- no production cutover from ecooorg/bf is authorized or established.

Accordingly, migration stages for backend, data, task execution, authentication, Pages runtime and product parity remain IN PROGRESS until their individual gates have current evidence. The current source-backed summary and ImmoGR registry counters are in CURRENT_STATE.md. A successful individual scheduled ImmoGR workflow is not a substitute for Core CI, Pages deployment or product acceptance.


## 2026-12-17 — private Mosaic data preservation and ImmoGR source cutover gate

A private preservation run was added and executed in `ecooorg/Mosaic-data` against the immutable public Mosaic source commit `90902f9a210d173aaf1a6fc1ff9db089b14f88c2`.

- Private workflow run: `49982930487` — **SUCCESS**.
- Source scope: all 424 tracked files under `data/`, 39,087,938 source bytes.
- Private draft Release: `mosaic-public-data-preservation-49982930487-1` (ID `485876370`).
- Archive asset: ID `894151837`, 9,623,017 bytes, SHA-256 `09da615884131009ca9a1b875aaeeea3502213a546a095773e08d34469b2fbd0`.
- Standalone canonical ImmoGR registry asset: ID `894151838`, 7,827,851 bytes, SHA-256 `576919d1a825bbc49c421b5b9ed38575701eb9ad9d9cc8a8611b61fa9051a9f4`.
- The workflow downloaded the private assets again, verified the archive checksum/size, extracted the archive, checked every per-file SHA-256 entry, and byte-compared the standalone registry asset with the pinned public source file. No row payloads or contact values were emitted to workflow logs.
- Machine-readable pointer: `ecooorg/Mosaic-data:migration/public-mosaic/latest.json`. Status remains `preserved_pending_runtime_cutover`.

The public Cloudflare Worker source has now been changed to read the canonical ImmoGR registry from that private manifest and Release asset, validate its fixed path, asset ID, byte size and SHA-256, and cache the verified bytes in private R2. The old public Mosaic URL and `ecooorg/bf` fallback were removed. The property registry route was removed from guest access because the dataset includes property addresses and contact details. Regression tests were added for guest denial, missing-secret fail-closed behavior, and private asset verification.

**Cutover is not complete yet.** Before deployment, configure Cloudflare Worker secret `MOSAIC_DATA_GITHUB_TOKEN` with a fine-grained token restricted to `ecooorg/Mosaic-data` and `Contents: Read-only`. Then deploy `mosaic-api-staging` and verify authenticated ImmoGR reads, guest denial, registry row counts, R2 cache metadata, and Pages/browser behavior.

Do not delete the public `data/` tree yet. Existing scheduled ImmoGR collection, archive, enrichment and compact-render workflows still operate on public repository paths; those writers and their credentials must be moved to the private data plane before public cleanup. The public copy is retained as a rollback source until that migration and staging acceptance pass. Git history rewrite/purge is a separate, owner-approved operation and has not been performed. The earlier PostgreSQL classified export remains a separate preservation bundle with its own `preserved_pending_runtime_import` status; it is not interchangeable with this ImmoGR file archive.
