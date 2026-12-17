# Mosaic — verified repository state

**Snapshot:** 2026-12-17  
**Repository:** `ecooorg/Mosaic` · default branch `main`  
**Inspected HEAD:** `27854eea854a7683d9fcb6e1f0844b70877a8788`  
**Purpose:** concise implementation snapshot. This file reports what is present in the repository; it does not replace product contracts, architecture decisions, or runtime acceptance evidence.

## 1. Product shape

Mosaic contains four user-facing workspaces:

1. **Chat / Simple** — conversational assistance.
2. **Expert** — structured analysis and decision workflows.
3. **Architect / Project** — project planning, owner-approved task execution, software generation and artifact delivery.
4. **ImmoGR** — a separate property-research module, not a fourth conversational agent.

The agent taxonomy remains exactly three agents: Chat, Expert and Architect. ImmoGR is a product workspace/module.

## 2. Repository and current application topology

- Frontend: React 19 + TypeScript + Vite 8; static build output is `dist/`.
- Legacy/full application backend still present: Node.js (>=22.12 <25), Express 4, TypeScript/tsx, PostgreSQL via `pg`; entry points include root `server.ts`, `server/`, and `appBuilder/`.
- GitHub Pages workflow builds the static app, runs typecheck and `test:core`, runs a Chromium browser smoke, uploads the compiled `dist` artifact and deploys Pages. The workflow sets `VITE_GITHUB_ONLY_MODE=true`, `VITE_CLOUDFLARE_API_URL` to the staging Worker and the GitHub auth-broker URL.
- GitHub Actions remains the source CI/CD, Pages publishing and scheduled maintenance platform. It is not the intended interactive task backend.
- Cloudflare Worker code is in `cloudflare/worker/worker.js`; `cloudflare/worker/src/index.ts` is a typecheck shim that imports that JavaScript entry point.
- The existing Node/Express/Postgres backend has not been removed. The Cloudflare target is a migration/staging path, not proof that the legacy backend has been fully ported or retired.

## 3. Cloudflare staging runtime — implemented surface

The Worker README and source currently describe/implement:

- D1-backed sessions and application/project state; R2-backed objects/artifacts; Queues for asynchronous tasks with a consumer and dead-letter queue.
- `GET /health`, `POST /api/login`, `GET /api/session`, `POST /api/logout`.
- Shared AI endpoints for Chat, Expert and Architect, plus ImmoGR endpoints. Workspace routing is `simple`, `expert`, `architect`, `immogr`.
- The current Worker login validates a GitHub fine-grained PAT against the private `ecooorg/Mosaic-data` repository and does not store the PAT in D1. Do not describe this as a completed GitHub App OAuth browser sign-in.
- The ImmoGR registry reader has been changed in source to read only the verified private `Mosaic-data` Release asset (manifest + byte-size + SHA-256 checks), cache it in R2, and fail closed without a public/legacy fallback. The registry route is no longer guest-accessible. The staging Worker secret `MOSAIC_DATA_GITHUB_TOKEN` is configured and the private-source reader is deployed to `mosaic-api-staging` (active Worker version 57). Authenticated runtime diagnostics are implemented at `/api/diagnostics`, `/api/diagnostics/run` and `/api/diagnostics/immogr`; the deep endpoint forces the private source-to-R2 refresh and returns sanitized GitHub error details. Live telemetry identified the previous 403 root cause as a missing `User-Agent` header on the actual private registry refresh path (the separate identity probe already sent one). The Worker now supplies `User-Agent: Mosaic-Workspace/1.0` for all GitHub diagnostic fetches, and the focused diagnostics regression workflow passes on main. A post-fix live deep refresh is still NOT_RUN; do not claim the private-source cutover is accepted until that live refresh succeeds. The ImmoGR diagnostics panel is committed in the frontend source, but the latest GitHub Pages build remains blocked by the repository's broader Core test suite. The separate auth-broker/Pages integration exists, but real signed-in browser acceptance remains unproven.
- Workers AI is used for inference: Granite 4.0 H Micro for Simple and Gemma 4 26B A4B IT for Expert/Architect; fallback is between the two Workers AI models. External AI-provider fallback is not wired into this staging Worker.
- ImmoGR scheduled discovery uses a three-hour Cron Trigger, processes five of 45 Graubünden localities per cycle, and stores discovery leads separately as unverified until human review. The on-demand Worker process is bounded.
- Worker CORS allows the Mosaic Pages origin and localhost development. Logs are structured and content-minimized.

**Staging limitations:** this is not a production cutover. Full external-provider parity, complete signed-in browser acceptance, complete App Builder parity, robust arbitrary-upload continuation, and full ImmoGR extraction/identity/availability verification are not established. Generated software ZIPs pass static checks only and remain `PARTIAL` until a person runs and validates them. Do not claim feature parity or production readiness.

## 4. Architect — latest workflow contract

The latest source/tests establish the following staging behavior:

1. A project is created with an explicit name and goal.
2. Architect may ask the model to draft a project-specific plan using only that project name and explicit goal; it does not inject the full persisted project JSON into that planning prompt.
3. The plan is persisted with `PENDING_APPROVAL`; an approval record is created. A plan is not runnable until the owner approves it.
4. Build requests require a non-empty goal and a confirmed project passport.
5. Build constraints are normalized from request constraints and confirmed passport fields (constraints, security data, success criteria, inputs/outputs) into the queued job payload.
6. Background work is queued. Generated source ZIPs receive path/size/secret checks and artifact persistence. Static validation is not runtime validation; the build result remains `PARTIAL` until human execution and validation.

The plan-draft and approval behavior has a focused test in `tests/cloudflare-architect-immogr.test.mjs`. This source/test evidence is not the same as end-to-end acceptance in a real signed-in browser.

## 5. ImmoGR — canonical register and latest data snapshot

ImmoGR's user-facing product contract remains archive-first and locality-scoped; its current mission is in `docs/IMMOGR_MISSION_AND_METHOD.md`. The New search action works against already captured archive material for the selected locality; scheduled collection and other separately controlled research/enrichment paths remain distinct. It is not an ordinary portal-first rental search.

The canonical card source is:

- `data/immogr/registry/properties.jsonl` — only canonical user-facing property-card registry in the current public source snapshot; removal is gated on the private-source Worker cutover and pipeline migration.
- `data/immogr-properties-compact.html` — derived compact HTML projection; retained publicly until Pages and dependent workflows no longer publish/read it.
- A verified private preservation bundle now exists in `ecooorg/Mosaic-data` (`migration/public-mosaic/latest.json`): 424 files from `data/`, 39,087,938 source bytes, archive and per-file checksums verified, plus a standalone private registry Release asset. The bundle is a preservation copy (`preserved_pending_runtime_cutover`), not yet the live source of truth.
- `data/immogr/archive/<locality-id>/` — source and locality staging/provenance material, not a fallback card store.
- `data/immogr/recovery/` and `excluded-properties.jsonl` — recovery/audit material; not a second source for UI cards.

The checked-in `data/immogr/registry/manifest.json` reports:

| Manifest field | Snapshot value |
|---|---:|
| Generated at | 2026-12-17 03:34:24 UTC |
| Localities | 45 |
| Staged property records | 270 |
| Canonical residential units | 563 |
| Canonical property fields | 45 |
| Audit-ledger records | 216 |

The 270 staged records and 563 canonical units are different populations; do not add them together or describe the staged count as the total register. The manifest's audit-ledger count is not a count of cards hidden from the user. Preserve every canonical `propertyId`; similarity is a review signal, not permission to merge or suppress distinct IDs. Enrichment is additive only for the exact same ID.

The 2026-12-17 contact-enrichment report covers 270 staged cards: 248 have an address, 120 a phone, 81 an email and 122 at least one contact; it records zero newly added addresses, phones or emails in that pass. These are archive-enrichment counters, not proof that all 563 canonical units have complete contacts.

Latest ImmoGR code areas include `server/immogr/` (archive collection, canonical registry, discovery, extraction, source intelligence, page fetch/parse, diagnostics), `src/immogr/` (display/types/local page inspection), `src/ImmoGR.tsx` (workspace), dedicated tests under `tests/immogr-*.test.mjs`, and scheduled/manual workflows under `.github/workflows/immogr-*.yml`.

Recent ImmoGR implementation changes include:
- filtering portal search/category/agency/matching-list URLs so they are not persisted as property detail pages;
- preserving direct listing URLs and portal-specific identifiers;
- expanding Homegate/ImmoScout result filtering and associated regression coverage;
- persisting enriched canonical residential registry and regenerating compact HTML/report artifacts;
- repeated archive captures that update source evidence without changing the product's canonical identity contract.

A successful scheduled archive-collector run was observed on 2026-12-17 at 03:34–03:36 UTC for commit `7365dd3f585cd04237dd40bb7276eb09372d5f7f`. This does not prove that every latest `main` commit has passed Core CI, Pages deployment, or user-value acceptance.

## 6. CI, deployment and verification boundaries

- `.github/workflows/core-ci.yml` runs repository-copy/language checks, documentation/scripts integrity, TypeScript typecheck, `test:core`, PGlite migration/pool compatibility checks, a non-blocking registered-source smoke and production build.
- `.github/workflows/pages.yml` builds and deploys the static Pages artifact; a scheduled build runs twice hourly to recover from data commits that use `[skip ci]`.
- ImmoGR has dedicated scheduled/manual archive, collection, processing, discovery, enrichment and compact-render workflows. Check each workflow's trigger and latest run before claiming it is active or green.
- Source presence, a successful individual workflow, hosted Core CI, Pages deployment, Cloudflare staging deployment, real browser sign-in, and product/user-value acceptance are separate evidence categories.
- No production cutover from `ecooorg/bf` is authorized by this snapshot. Preserve `ecooorg/bf` unchanged until full four-workspace parity and separate owner authorization.

## 7. Documentation authority

Use `docs/DOCUMENTATION_HIERARCHY.md` to find canonical contracts. In brief:

- `AGENTS.md`: repository conduct and authorization.
- `TECHNICAL_SPECIFICATION.md`: cross-product requirements for the three agents (legacy ImmoGR clauses are historical).
- `docs/ARCHITECTURE.md`: cross-product architecture.
- `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md`: Cloudflare/GitHub target and migration boundary.
- `docs/MIGRATION_PLAN.md`: migration stages and remaining acceptance gates.
- `docs/IMMOGR_MISSION_AND_METHOD.md`: ImmoGR mission and user-facing workflow.
- `docs/IMMOGR_ARCHITECTURE.md`, `docs/IMMOGR_DATA_MODEL.md`, `docs/IMMOGR_DECISIONS.md`, `docs/IMMOGR_ACCEPTANCE_CRITERIA.md`: ImmoGR implementation/data/decision/acceptance contracts.

When documentation conflicts with source, tests or observed runs, preserve the product requirement and record the implementation gap. Never convert an unobserved deployment or user outcome into PASS.
