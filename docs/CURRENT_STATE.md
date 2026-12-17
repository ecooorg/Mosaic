# Mosaic — verified repository state

**Snapshot:** 2026-12-17 (full audit)  
**Audited code:** `ee4f1e77f8bffb0544d28e0f771fa8ff2b5cad33` on `main`  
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
| Guest chat, Simple and Expert, including a follow-up | OBSERVED: Product Lab run 50112557690 |
| Sign-in with GitHub App (PKCE through the broker) | OBSERVED: D1 holds sessions for the owner login; full signed-in UI walkthrough NOT_VERIFIED |
| Architect source build: queue, ZIP, syntax check, browser check of a generated app | OBSERVED: Product Lab (service identity), 8/8 browser checks; 10 of 10 build jobs finished |
| ImmoGR local registry (563 canonical units, 45 localities, 270 staged records) | OBSERVED: private manifest generated 2026-12-17 16:54 UTC; lab returned cards for Chur |
| ImmoGR external search (flatfox API plus Tavily) | OBSERVED: live flatfox listings for Chur |
| ImmoGR collection, processing and enrichment writing only to `Mosaic-data` | OBSERVED: scheduled runs green, data commits in the private repository |
| Public `data/` tree removed | OBSERVED: removed in `f0b03b9`; **Git history was not rewritten** |
| CI: Core CI, diagnostics, Pages, Worker deploy, Product Lab | OBSERVED: green |

## 3. Gaps found by this audit

| # | Gap | User effect | Evidence |
|---|---|---|---|
| G1 | `POST /api/attach` is not implemented (501) and the chat routes ignore `attachments` | Files cannot be attached; their content never reaches the model | LOCAL |
| G2 | The 13 Expert analysis routes (`understand`, `expand`, `redteam-pair`, `synthesis`, …) return one generic text shape; the screens read structured fields | The step-by-step Expert analysis stays empty. An Expert conversation also enters this flow (`step: 'UNDERSTAND'`) | LOCAL (response shape), SOURCE (screens) |
| G3 | `POST /api/export-document` is not implemented; chat never returns a `document` | No document export | LOCAL |
| G4 | Project routes `code/manual`, `tasks/:id/gates*`, `tasks/:id/code/:codeId` are missing | Manual code delivery and quality gates fail | SOURCE |
| G5 | Architect plan → approval → task execution has never run on staging (0 plans, 0 tasks in D1). The owner account has 4 projects and no build | Main Architect workflow is unproven | OBSERVED |
| G6 | `diagnostics/all-logs` and `diagnostics/client-render` return 404; `projects/diagnostics/*` status is a hard-coded `PASS` | Diagnostics are partly missing and partly not real | LOCAL, SOURCE |
| G7 | The Pages build sets no `VITE_GOOGLE_CLIENT_ID` | Google Drive backup is unavailable on the published site | SOURCE |
| G8 | PostgreSQL export is preserved but not imported into D1 | Old server-side project data is not in Mosaic; whether it is still needed is an owner decision | OBSERVED (preservation record), SOURCE |
| G9 | Removed ImmoGR data, including contacts, remains in public Git history | Privacy exposure; rewriting history needs owner authorization | SOURCE |
| G10 | The app session token is kept in `sessionStorage`; the target design is a `Secure`/`HttpOnly` cookie | Weaker session protection; sign-in is lost when the tab closes | SOURCE |

Not verified: chat web search and weather on staging, cancellation and dead-letter handling live, recovery from backups, side-by-side comparison with BiForge.

Intentional: the canonical ImmoGR registry requires sign-in (it holds contact data).

## 4. Test coverage boundary

The Product Lab covers guest chat, one Architect build and ImmoGR search. It does not cover attachments, Expert analysis steps, export, plans and tasks, project delivery or a signed-in browser session. A green lab run says nothing about G1–G7.

## 5. Authority

`AGENTS.md` (conduct), `TECHNICAL_SPECIFICATION.md` (product), `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md` (target), `docs/MIGRATION_PLAN.md` (stages), `docs/IMMOGR_*.md` (ImmoGR). See `docs/DOCUMENTATION_HIERARCHY.md`.
