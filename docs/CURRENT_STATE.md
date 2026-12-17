# Mosaic — verified repository state

**Snapshot:** 2026-12-17 (full audit, then gap closure through P133.120)  
**Verified code:** `6ffba6c` on `main`, Product Lab run 50126200965  
**Purpose:** what exists and what was observed. It does not replace product contracts or architecture decisions.

Evidence labels: **OBSERVED** (seen in a live run, database, log or CI), **LOCAL** (Worker executed locally with a stubbed model), **SOURCE** (read in code only), **NOT_VERIFIED**.

## 1. Runtime topology

| Part | State | Evidence |
|---|---|---|
| Frontend (React/Vite) on GitHub Pages, `/Mosaic/` | Published | OBSERVED: deploy green |
| Worker `mosaic-api-staging` (D1, R2, Queue + DLQ, cron every 3 h) | Deployed automatically from `main` | OBSERVED |
| GitHub authorization broker Worker | Deployed | OBSERVED |
| Model provider | Gemini only, owner cascades, keys `GEMINI_API_KEY` + `_1`..`_5` | OBSERVED |
| Private data `ecooorg/Mosaic-data` | Live source for ImmoGR | OBSERVED |
| Legacy Node/Express/PostgreSQL backend (`server.ts`, `server/`, `appBuilder/`) | Still in the repository; not the Pages backend | SOURCE |
| `ecooorg/bf` | Unchanged reference; no cutover authorized | — |

The Workers AI binding `AI` is declared but not used for inference.

## 2. What works

| Capability | Evidence |
|---|---|
| Guest chat, Simple and Expert, including a follow-up, on the published page with its Content-Security-Policy | OBSERVED: Product Lab browser test |
| Sign-in with GitHub App (PKCE through the broker) | OBSERVED: D1 holds sessions for the owner login; signed-in UI walkthrough NOT_VERIFIED |
| Text and image attachments reaching the model | OBSERVED: lab checks `attach_*` |
| Expert analysis steps returning structured results | OBSERVED for `neutralize` and `understand`; the other 11 routes share the code (LOCAL) |
| DOCX and PDF export | OBSERVED: `export_docx`, `export_pdf` |
| Web search (with a source link) and weather in chat | OBSERVED: `web_search_in_chat`, `weather_in_chat` |
| Project state saved, stale writes refused, state reloaded | OBSERVED: `project_state_survives_reload` |
| Hand-off coding task: create, package, close | OBSERVED: `coding_task_package` |
| Returning code from a connected repository: result, checks, review, decision, repair | LOCAL: simulated GitHub, P133.124; not run against a real repository |
| Architect plan, approval, queued task, deliverable, completion | OBSERVED: `architect_plan_approval_task` (6 planned tasks, the first one executed) |
| Architect source build: queue, ZIP, syntax and browser check; cancellation stays cancelled | OBSERVED: Product Lab, `build_cancel` |
| Diagnostics with real checks and recorded errors | OBSERVED: `diagnostics` |
| ImmoGR registry, external search, collection and enrichment into `Mosaic-data` | OBSERVED: audit of 2026-12-17 |
| All registry cards in one compact HTML file in `Mosaic-data` | OBSERVED: 563 cards for 563 records, regenerated with the registry |
| ImmoGR Drive export (service account) | OBSERVED once (run 50131492780, Sheet only); switched off by owner decision of 2026-12-17 |
| D1 point-in-time recovery (Time Travel) | OBSERVED: restore rehearsed on a temporary database (rows deleted, then recovered), P133.125; the live database was not touched |
| Jobs the queue gives up on are marked failed | LOCAL: real queue retries and dead-letter delivery in workerd, P133.125 |

## 3. Open items

| # | Item | User effect | Needs |
|---|---|---|---|
| O1 | No repository is connected: the delivery code exists but is off until the GitHub App key and repository name are added | Delivery ends at the downloaded task package | Owner: settings listed in `cloudflare/worker/README.md` |
| O2 | Repository variable `GOOGLE_CLIENT_ID` is not set | Saving your own files to Google Drive from the app is unavailable | Deferred by the owner (2026-12-17) |
| O3 | The session token is in `sessionStorage`. A `HttpOnly` cookie would be a third-party cookie between `github.io` and `workers.dev`, which browsers block; it needs a common custom domain. Mitigation: two-hour idle and 12-hour hard expiry, Content-Security-Policy | Sign-in is lost when the tab closes | Owner: custom domain, if wanted |
| O4 | Git history was rewritten on 2026-12-17 to remove `data/`. Old commits stay reachable by SHA and through `refs/pull/*` until GitHub purges them | Privacy exposure | Owner: GitHub Support request |
| O5 | `ecooorg/bf` is public and holds the same data | Privacy exposure | Owner decision |
| O6 | Signed-in walkthrough in a browser | Signed-in screens are unproven | Owner |
| O7 | Side-by-side comparison with BiForge, cutover | Not accepted | Later, separately authorized |

The old PostgreSQL export is not imported: owner decision of 2026-12-17. Not verified on staging: dead-letter handling (verified locally).

Intentional: the canonical ImmoGR registry requires sign-in (it holds contact data).

## 4. Test coverage boundary

`scripts/product-lab.mjs` covers guest chat, one Architect build and ImmoGR search; `scripts/product-lab-features.mjs` covers the functions listed in section 2. Both use the Product Lab service identity: neither is a signed-in owner browser session.

## 5. Authority

`AGENTS.md` (conduct), `TECHNICAL_SPECIFICATION.md` (product), `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md` (target), `docs/MIGRATION_PLAN.md` (stages), `docs/IMMOGR_*.md` (ImmoGR). See `docs/DOCUMENTATION_HIERARCHY.md`.
