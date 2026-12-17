> **Document control (2026-12-05):** User-outcome evidence register; label claims OBSERVED, INFERRED, NOT_RUN or NOT_VERIFIED. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

> **ImmoGR evaluation authority — D-IMMOGR-049:** Evaluation must measure the Potential Landlord Register: unique independent residential units with rental history, owner/landlord attribution, public direct contacts, rental episodes, and complete historical source/page coverage. Previous portal/benchmark crawler runs are historical diagnostics only and are not evidence of compliance with the current mission. Do not use archived property lists as discovery inputs. Current acceptance: `IMMOGR_ACCEPTANCE_CRITERIA.md`; current method: `IMMOGR_MISSION_AND_METHOD.md`.

> **READ-ONLY HISTORICAL EVIDENCE:** ImmoFinder run reports below are archived. They do not establish ImmoGR quality, must not be used as current requirements, and must not trigger legacy jobs. Current ImmoGR evaluation is governed by `IMMOGR_QUALITY_STANDARD.md` and `IMMOGR_ACCEPTANCE_CRITERIA.md`.

> **READ-ONLY HISTORICAL EVIDENCE:** ImmoFinder run reports below are archived. They do not establish ImmoGR quality, must not be used as current requirements, and must not trigger legacy jobs. Current ImmoGR evaluation is governed by `IMMOGR_QUALITY_STANDARD.md` and `IMMOGR_ACCEPTANCE_CRITERIA.md`.

## ImmoGR evaluation authority (2026-11-27)
Historical ImmoFinder production runs are archive evidence only and do not establish ImmoGR quality. ImmoGR must establish its own independently labeled real-page evaluation set and user-reviewed live outcomes.

> **Property-search status — owner decision 2026-11-27:** ImmoFinder is permanently retired and must not be run, developed, or used. Any ImmoFinder material below is historical archive only: it is not a current requirement, roadmap, technical instruction, or source of decisions. ImmoGR is the sole active property-search project; its current authority is the docs/IMMOGR_*.md document set.


## Archived ImmoFinder evidence — not ImmoGR evaluation
- **OBSERVED:** 87 candidates, 19 detail pages, 2 kept, 0 new, 2 updated, 0 Serper calls, 2 Gemini calls. Direct sources yielded no new listings. Several preview rows were false positives due to a contact-route diagnostic bug.
- **INFERRED:** Serper discovery is not configured or not invoked; provider key availability must be confirmed.
- **NOT_RUN:** >=3 new/unique accepted listings, owner review, actual provider billing spend, successful user task outcome.


## P131.9 live trigger status (2026-11-26)
- **OBSERVED:** production health HTTP 200; the first secret-auth POST was skipped as `manual_only` because it was interpreted as a schedule tick. No search or provider calls occurred.
- **CHANGE:** explicit secret-auth `manualRun:true` override implemented; scheduler remains disabled.
- **NOT_RUN:** post-fix live search, provider spend, three reviewed L1/L2 leads, owner acceptance.

## P133.101 — Mosaic Product Lab foundation (2026-12-17)

- **OBSERVED:** Added a bounded four-workspace scenario catalogue and a live runner for Simple, Expert, Architect and ImmoGR. Chat scenarios record client-observed latency, provider/model metadata, raw replies and deterministic smoke checks. Architect creates one supervised test project/build when an authenticated staging session is supplied and validates ZIP CRC/path safety when an artifact URL is returned. ImmoGR status is read-only by default.
- **CHANGE:** Product Lab never invokes the nonconforming ImmoGR process route. Architect's follow-on workflow installs dependencies with lifecycle scripts disabled, builds in a no-network Docker container and tests the generated app in Chromium with external requests blocked; it never executes generated code on the application host.
- **OBSERVED:** Source inspection found that the current staging UI's `/api/immogr/process` handler runs Tavily/Brave current-listing discovery, while the binding ImmoGR contract requires archive-only locality extraction. Product Lab refuses to invoke this route.
- **NOT_RUN:** Live chat scenarios, independent semantic answer review, Architect sandbox execution, and compliant ImmoGR New search. No live user-outcome claim is made by the scenario-contract tests.

# C131 P131.9 — Source-first replacement and live quality (2026-11-26)

**Archive clarification:** the following C131/P131 records describe the retired ImmoFinder implementation. They are historical operational evidence only and must not be used as ImmoGR baselines, requirements, or acceptance results.

Evidence is labeled **OBSERVED, INFERRED, and NOT_RUN**. No precision/recall or owner-confirmed quality claim is made without independent owner labels.

- **OBSERVED:** Three earlier bounded source-first production runs admitted 0 listings; Core CI #45865555998 on 4bb7de3 passed all but one owner-name UI-chrome assertion. Half-room parsing passed; the owner-name boundary fix is committed. No live source quality result yet.
- **CHANGE:** C131 tests are being aligned with the actual source-first runner; automatic legacy-search restoration and backup payloads have been removed.
- **NOT_RUN:** post-fix CI, live source workflow, production search result review, provider availability/spend, three reviewed L1/L2 leads and owner task outcome.

# C131 P131.8w — ImmoFinder audit snapshot (2026-11-26)
- **OBSERVED:** P131.8q's three bounded production runs admitted 0 listings; earlier retrieval attempts included unsuccessful HTTP responses. The P131.8v implementation has no post-change live evidence.
- **INFERRED:** wider portal discovery and bounded owner review may improve reach, but neither yield nor quality is established.
- **NOT_RUN:** P131.8v deployment identity, provider availability and actual spend, three consecutive completed runs, review of L1+ records/letters, and successful user task outcome. No precision/recall claim: independent owner-labelled Gold data is unavailable.

# P130.18a — ImmoFinder run continuity
- **OBSERVED:** query-level checkpoints and durable delivery state are implemented in source.
- **NOT_RUN:** recovery during an actual deploy, duplicate-notification acceptance, completed listing yield and user task outcome.
# P130.18 — ImmoFinder search evidence
- **OBSERVED:** the interrupted baseline yielded zero admitted listings; 162/190 search links were Google redirects and several portal pages returned 403 or empty text.
- **INFERRED:** resolving links and rendering client-side pages should increase verifiable detail-page evidence without admitting snippets.
- **NOT_RUN:** completed live search, accepted-listing precision/recall, and user task outcome.
# P130.17d — ImmoFinder run continuity
- **OBSERVED:** production run was interrupted by Render process replacement; no completed result was delivered.
- **INFERRED:** durable queue recovery should prevent the UI from remaining stuck after deploy/restart.
- **NOT_RUN:** recovery under an actual deploy during a running search, completed listing yield and user task outcome.
# P130.17 — ImmoFinder evidence-first search
- **OBSERVED:** Main-branch source now rejects snippet-only and incomplete candidates at the final trust gate; no post-change live-feed audit has run.
- **INFERRED:** False positives should fall; visible listing volume may fall sharply when portals omit dates, monthly prices or advertiser contacts.
- **NOT_RUN:** hosted CI, live search yield, production behavior and user task outcome.
# P129.53 — CI and legacy seen-cache cleanup (2026-11-21)

- **OBSERVED:** P129.52 lock metadata violates the existing package-mode contract (`package-lock.json.packages[""].patch=129.51`, expected `129.52`). Owner requested removal of all 2,483 legacy `immofinder_seen` records.
- **IMPLEMENTED:** patch metadata sync and one-time migration 027 truncating only `immofinder_seen`.
- **NOT_RUN:** production PostgreSQL migration and confirmation that the production row count is zero.

# P129.52 — ImmoFinder incremental discovery (2026-11-21)

- **OBSERVED:** P129.51 logs show discovery requests only for Zizers and Igis; 32 query records report 11 picked-candidate counts. Render starts a new process at 09:47:30; no completed-run summary is present. CI run `44890826398` fails five distinct ImmoFinder contract tests.
- **IMPLEMENTED:** incremental candidate flush; at least four selected communes; no date cutoff for portal inventory; compatible final-URL validation; useful-text threshold; Jina fallback; old-rule seen-cache invalidation; URL seen-cache cleanup on manual delete; reason-level skip diagnostics.
- **NOT_RUN:** live Serper/portal fetch yield, production Jina fallback, completed four-commune search, database and user-visible results.

# P129.51 — ImmoFinder search admission (2026-11-21)

- **OBSERVED:** supplied carousel run `d2b7faa5-b250-446e-b8e1-7b1a799a6657`: 68 Serper calls, 11 candidates, 2 fetched pages, 7 snippet-only candidates; 2 records with `snippet_only` evidence were counted kept; final database was empty after owner-initiated manual deletions.
- **IMPLEMENTED:** broadened portal/private discovery queries and defaulted freshness to one month; legacy weekly settings now migrate to month. Snippets and failed fetches cannot reach extraction/storage; successful fetches require explicit matching final URL and at least 120 characters of page text. Hard write-gate rejects are not persisted or counted kept/new. Manual deletion behavior is unchanged.
- **INFERRED:** this should improve candidate recall while removing false-positive saves and counter inconsistencies; it may also yield zero if providers block direct pages or strict price/room/municipality/contact gates reject every candidate.
- **VERIFY:** focused ImmoFinder suites: 48 PASS; Node TypeScript syntax, config JSON, version check and docs integrity PASS.
- **NOT_RUN / BLOCKED:** hosted CI and live Serper/portal/DB/user-visible verification NOT_RUN; full typecheck BLOCKED by missing `vite/client`, server typecheck BLOCKED by missing `@types/node`, and `npm ci` timed out.

---

# P129.50 — ImmoFinder database continuity and rental coverage (2026-11-21)

- **OBSERVED:** CI run `44884418425` fails on an out-of-scope `known` reference. The previous default policy rejected all non-monthly prices and discovery skipped direct holiday-rental platforms. The public GitHub repository must not receive plaintext contact data.
- **IMPLEMENTED:** Each completed manual or scheduled search attempts a complete database snapshot commit, encrypted at rest; it includes visible and hidden rows and every persisted column. Short-stay/seasonal listings are accepted only with a page fetch, concrete listing URL, amount plus explicit period, and a verified direct phone/e-mail. Verbatim address quotes are stored in `street_address` and shown on the shared card.
- **INFERRED:** This should preserve the database independently of diagnostic ZIPs and increase coverage of legitimate seasonal rentals without admitting snippet-only or contactless offers.
- **NOT_RUN:** Hosted CI rerun, production GitHub commit, live migration, actual post-deploy search yield and user-visible screen / Telegram / e-mail / Drive verification. GitHub backup requires deployment configuration (`IMMOFINDER_GITHUB_TOKEN`, `IMMOFINDER_GITHUB_REPOSITORY`) and a stable `SESSION_SECRET`.

---

# P129.49 — ImmoFinder listing verification (2026-11-21)

- **OBSERVED:** Supplied All Logs contains 30 visible / 86 total listings. 29 visible rows have `snippet` or missing page evidence; the remaining row has `page_text` but no final-URL provenance and its stored room count conflicts with its Flatfox title. Direct URL checks found four Tutti 404s, one Homegate redirect to a different municipality/price, one live Tutti page with CHF 1,700 headline vs CHF 1,800 stored, and multiple inaccessible social/portal targets. The accompanying XLSX also exposes wrong-place, sale/holiday and room-count collisions.
- **CHANGE:** P129.49 requires direct detail-page evidence, exact final-URL identity and a single unambiguous price candidate before a card can be shown or delivered; the version-salted bootstrap audit applies the stricter rule to saved rows; hidden automatic rejects are eligible for later direct re-fetch and recovery, while manual hides remain.
- **INFERRED:** The supplied 30 visible rows will all be hidden pending fresh direct-page evidence; this is preferable to publishing unsupported facts.
- **NOT_RUN:** Production PostgreSQL bootstrap, fresh listing acquisition, and screen / Telegram / e-mail / Drive delivery after deployment.

---

# P124.35 — Universal retrieval reliability (2026-11-03)

- **OBSERVED (source):** the prior fallback could reduce an elliptical follow-up to its literal latest wording; the search provider does not receive conversation history. The prior usability gate also treated a number as a generic signal of usefulness.
- **IMPLEMENTED:** cross-domain context carry-over for a recognizable follow-up to the immediately preceding live-information task; stale context is not inherited across a topic switch. Query/topic/place relevance replaces number-presence as the universal relevance test; numeric evidence is conditional on numeric intent.
- **INFERRED:** this should reduce malformed follow-up queries and false rejection of useful non-numeric research results.
- **NOT_RUN:** live search and LLM provider acceptance, hosted CI, deployed conversations, and real-user task completion. The deterministic test corpus is not user-value evidence.

---

# CURRENT USER-VALUE EVIDENCE — P124.35, 2026-11-03

- **OBSERVED:** Latest supplied legacy artifact report is `SUCCESS` with all seven declared validators passing; latest Lab report is `PARTIAL` with JavaScript syntax and file-reference failures. The legacy artifact's source nevertheless contained multiple distinct UI properties bound to the same DOM ids, exposing a validator blind spot.
- **DECISION:** Legacy Architect / `ProjectMode` is the single active development target. Architectural Test Lab is frozen for diagnostics and no longer receives parallel feature work.
- **CHANGED:** Primary entry routing and shared semantic DOM-wiring validation; repair prompt now forbids role-collapsing substitutions.
- **INFERRED:** Stronger declared-validator results make legacy the better current candidate, but do not prove browser-level behavior.
- **NOT_RUN:** Browser/mobile interaction on the supplied archive, live post-patch generation, production build, hosted CI, and real user task completion.

---

# User-Value Evaluation — Rolling Evidence

**Growth rule (P126.21):** Prepend new evidence newest-first. Keep the most recent 2–3 cycles in full detail; older cycle blocks may be reduced to a short dated index line when the file becomes unwieldy. Do not rewrite or delete historical OBSERVED/INFERRED/NOT_RUN records that still serve audit. Normative requirements remain in `../TECHNICAL_SPECIFICATION.md`.

**Purpose:** Record observations of actual user-visible outcomes, newest first. This is evidence, not a second product specification. Distinguish OBSERVED, INFERRED, and NOT_RUN. Tests and CI alone do not prove user value.

---


## Live-data answers (web search) — audit evidence, 2026-11-03

- **OBSERVED:** over 2026-11-02/03 the Conversational agent returned concrete weather temperatures in 3 of 21 weather questions (about 14%); search status counts were used 8, skipped 10, failed 9 of 27 pipeline answers; two answers failed with an internal error on "+N" numbers; seven direct-mode answers claimed no internet access.
- **OBSERVED (screenshot case):** the Zurich weather request produced a digest without Zurich data; the model correctly said so.
- **INFERRED:** shared Gemini quota across keys, restart causes, and the reasons for skipped/failed statuses (reasons were not persisted).
- **NOT_RUN:** any live search, any post-fix scenario, hosted CI, real-user task completion. No user-value claim is made.
- Findings, decisions, and acceptance criteria: web-search remediation history (consolidated).

## P121.0.12 — Architect generation failure evidence, 2026-10-30

- **OBSERVED (user report):** On deployed P121.0.11, the user attempted to create a project and did not receive a ZIP; the user also reported a black/unresponsive screen.
- **OBSERVED (diagnostics):** Build `2aede0f4-2567-48f4-8613-72c3ffbc1419` failed its second file unit after repeated `MAX_TOKENS` responses. The build report contained one file and unresolved references; `goalImplemented=false`.
- **OBSERVED (hosted workflow artifact):** A separate real-model run on commit `1bc5e81` produced a non-empty ZIP but failed JavaScript/reference validation. This proves ZIP transport for that run, not a useful application or successful user delivery.
- **INFERRED:** The 2,048-token output cap contributed directly to truncated generated files. P121.0.12 raises this limit and corrects the workflow's PARTIAL classification.
- **NOT_RUN:** New deployed generation after the patch, actual user receipt/opening of the ZIP, and root cause of the reported black screen. Supplied screenshots show diagnostics/operations dialogs over a dimmed workspace, not browser runtime errors.

## Current-documentation clarification — 2026-10-30

This report contains preserved historical records. Any links or instructions inside older records that name retired documents (including the former renovation task/roadmap/spec/report files) describe the documentation state at the time and are not current directions. Current product requirements are in `../TECHNICAL_SPECIFICATION.md`; current priorities and completed phases are in `../ROADMAP.md`; assistant procedure is in `../AGENTS.md`. This governance change is not itself user-outcome evidence and does not alter any prior evaluation verdict.

---

## P119.0.3 — Conversational/Expert isolation, legacy names removed from user copy (2026-10-29)

- **Runtime change:** structural only. Agent selection/planning/prompt entry moved to `server/agentRouting.ts`, `server/conversationalAgent.ts`, `server/expertAgent.ts`; prompts and plans are byte-identical to the pre-split logic for all tested request bodies × detected modes. User-visible text no longer says Simple chat / Project mode / Project workspace / Expert method.
- **Tests:** `tests/agents-contract.test.mjs` (equivalence to a reference copy of the old logic, Expert never gets the information contract, import isolation, copy). Mutation-checked: five deliberate breaks (Expert information contract, loosened routing, cross-import, prompt drift, legacy copy) each failed at least one test; files restored.
- **Local verification (Node 22.22.2):** __VERIFY__
- **Not claimed:** fully separate Conversational/Expert pipelines (route, wire key and prompt pack text still shared); live behaviour unchanged-ness (live scenarios NOT_RUN); `test:ui` NOT_RUN (no Chromium).
- **Observed defect (OBSERVED):** `tsc --noEmit` failed intermittently with a stack overflow, also on unmodified P119.0.2 code (root cause UNKNOWN); mitigated with `--stack-size=4000` in `typecheck`/`lint`/`build:server`.

---

## P119.0.2 — Agent boundary inventory and regression contracts (2026-10-29)

- **Runtime change:** none. Documentation, tests and version metadata only.
- **OBSERVED (source):** Conversational and Expert share `POST /api/conversation`, one handler and `buildSimpleConversationPrompt`; the agent is chosen by `body.productMode === 'Expert'` (anything else = Conversational). Expert additionally owns 13 step routes (`/api/understand`, `/expand`, `/synthesis`, …). Architect is isolated: `/project`, `/api/projects/*`, `appBuilder/`, separate client modules, gated by `ENABLE_PROJECT_MODE`. This matches the owner-reported/audit hypothesis that Simple/Expert orchestration is shared; it is a structural fact, not a measured quality defect.
- **Tests:** `tests/agents-contract.test.mjs` (21) locks route ownership, import isolation, selection and gating, plus `KNOWN_SHARED_PATH` locks for the shared path. Mutation-checked: four deliberate boundary breaks each failed a test; files restored.
- **Local verification (Assistant environment, Node 22.22.2, `npm ci`):** `npm run check` (DAG profile `check`) PASS 23/23; `node scripts/docs-integrity.mjs` PASS; `node scripts/check-version.mjs` OK for 119 / 119.0.2. DAG profile `ci`: 24 PASS, 0 FAIL, 0 TIMEOUT, 2 BLOCKED (`test:database:live`, `test:bx06:api`) and 1 SKIPPED_BY_POLICY (`db-migrate`) because no `DATABASE_URL` exists in this environment — not PASS; hosted CI must confirm. Not run: `npm run test:ui` (Playwright/Chromium), live scenarios, hosted CI on the commit — status NOT_RUN, not PASS.
- **P119.0.4 (OBSERVED in source; user-visible effect: none by design):** the chat client now calls `/api/agent/conversational` or `/api/agent/expert`; the old shared path still works for older clients. Prompt text of both agents is byte-identical to P119.0.3 (golden SHA-256 for 8 prompts, Expert paragraph and step prefix). No claim is made that answer quality changed; live scenarios remain NOT_RUN.
- **Not claimed:** separate Conversational/Expert pipelines; removal of legacy paths; P118 residuals resolved.

---

## P119.0.1 — Three-agent entry UI and P118 evidence reconciliation (2026-10-29)

- **Runtime change:** start screen and in-app selector now present exactly three approved agent names: Conversational, Expert, Architect. Existing internal keys remain `Simple`, `Expert`, and `Project` for this first migration slice; fully dedicated pipelines and legacy-path removal are not claimed here.
- **P118 acceptance evidence (OBSERVED in supplied archive):** CI report for commit `75418945e5d3138bf208704c7f19ab8ea17369fa`, patch `118.5.6`, reports 27/27 PASS and complete evidence. The `p118-architect-live` artifact records staged `SUCCESS`, seven passing validators, three output files, a downloaded ZIP with `zipOk: true`, matching operation/build identifiers, and truthful refusal controls (`PASSPORT_NOT_CONFIRMED`, `NOT_FOUND`). Navigator accepted P118 on 2026-10-29.
- **Documentation correction:** the task file and this report previously described P118.5.4 as current and the staged live run as `NOT_RUN`; those statements were stale relative to the supplied P118.5.6 CI/live artifacts. `ROADMAP.md` and the renovation roadmap now record the accepted P118 gate and P119 as in progress.
- **Residuals not claimed as resolved:** PARTIAL-download policy and dependency audit (`zod`, `body-parser`, `qs`) remain optional follow-ups.
- **Verification for this P119 patch:** source-contract test, typecheck/build, full local CI, and browser UI test are pending until dependencies/environment are available; do not infer local PASS from the P118 archive.

---

# BIForge — Rolling User-Outcome Evidence Report

Newest record first. Facts are tagged OBSERVED (artifact/log/source), INFERRED, or NOT_RUN.

## P118.3.3 — Code-stage file marker repair (2026-10-28)

- Runtime change: coder prompt names the real marker; parser repairs three known marker slips for the expected path; one bounded repair call per file; specific failure reason; `unit_attempt` / `unit_repair` diagnostic events.
- Verification (local only): `test:app-builder` 71/71 including 7 new tests; the live-shape test fails when the parser fix is removed (mutation check). Hosted CI, live run: NOT_RUN. ZIP packing/verification live: NOT_RUN.

---

## Live Architect run on commit `9ff44ac` (2026-10-28): HONEST_NON_PASS, progress

- OBSERVED (workflow artifact): deployed commit `9ff44ac`, `/health` version 118, diagnostics release `P118.3.1`; staged engine; spec accepted and plan accepted on the first attempt; `callsUsed=3`; `failedStage=code`, unit `index.html`, `failureReason=missing_expected_file_or_truncated`; no files, no ZIP; diagnostics.zip downloaded; refusal controls passed; projects deleted.
- OBSERVED (application log + local reproduction): the coder reply was complete (`finishReason=STOP`, 3703 chars) but began `<<<FILE path>>>index.html`; the prompt template contained the literal `<<<FILE path>>>`. With empty parser `issues` the `<<<END>>>` marker was present. The existing tests could not catch it because their fake model always emitted a correct marker.
- OBSERVED: configured model candidates for planner (`LIGHT`) and coder (`STRONG`) were the same two `flash-lite` models. Whether this contributed is UNKNOWN.
- Meaning: P118.3 spec/plan stages work live. The ZIP stage was not reached; ZIP integrity checks remain NOT_RUN live.

---

## P118.3.2 — Single version source and documentation audit (2026-10-28)

- Runtime behavior: none changed. Version handling changed: `package.json` (`patch`, `version`) is the only source; `src/config.ts` derives `APP_VERSION`/`APP_PATCH` from it; `check-version` validates `package.json` alone; `patch:pack` rejects a patch without `package.json`, with a patch number not above the base patch, or a `version` that differs from the first number of `patch`.
- Why (OBSERVED in source): the old gate also compared `src/config.ts`, `server.ts` and the CHANGELOG heading with `package.json`, and `tests/governance-repo.test.mjs` repeated that comparison; each patch that touched one of them could turn CI red. The live diagnostics of the run below also showed two sources disagreeing in one process (console `v118`, diagnostics `appVersion 119` / release `P118.3`).
- Documentation audit: stale statements corrected (operating-rules status, patch protocol vs AGENTS Documentation Policy, report title and latest-record heading, retired environment/provider documentation references, task/roadmap state); P118 exit gate written into the roadmap.
- Verification: local tests and checks only; hosted CI and live workflow NOT_RUN.

---

## P118.3.1 — CI repair for P118.3 (2026-10-28)

- OBSERVED (CI run 40680247186, attempt 2, commit `1a98a6a`): four DAG nodes red — `version-consistency`, `typecheck`, `build`, `test:compact-ci-artifacts`. Archive handling in that run worked: biforge-ci-logs.zip (36 files, 106224 bytes, status FAILED, history PARTIAL) and `biforge-ci-report` (124566 bytes) were produced and uploaded.
- Root causes: (1) P118.3 raised the version to 119 while its CHANGELOG label was P118.3, which the old gate rejected; `test:compact-ci-artifacts` failed only because its P105 end-to-end test runs `version-consistency`. (2) `appBuilder/core-engine.ts`: with `strict:false`, `!x.ok` does not narrow `{ok:true}|{ok:false}`; failure fields are now read through `'error' in x` / `'issues' in x`.
- Local result after repair: `tsc` (client and server) clean; `build` OK; `test:compact-ci-artifacts` 71/71; `test:app-builder` 64/64; full `ci` DAG 23 PASS, 3 BLOCKED (`db-migrate`, `test:database:live`, `test:bx06:api`: no Postgres locally). Hosted CI of the repair: NOT_RUN here.

---

## Live Architect run on commit `7c51c5e` (2026-10-28 11:31 UTC): HONEST_NON_PASS

- OBSERVED (workflow artifact): deployed `/health` version 118, commit `7c51c5e`; session OK; engine mode `staged` (HTTP 202); `failedStage=spec`, `failureReason=invalid_spec`, `callsUsed=1` of 25, `durationMs=1511`; all six declared checks NOT_RUN; `files=[]`; no download (`downloadUrl=null`).
- Archive handling: no project ZIP existed, so sha256/CRC/entry verification of a built ZIP was NOT_RUN. diagnostics.zip downloaded (HTTP 200, 20595 bytes, sha256 recorded, `build-report` present). Refusal controls passed: N1 `409 PASSPORT_NOT_CONFIRMED`, N2 `404` for a missing artifact. Both projects deleted.
- OBSERVED: this deployment did not contain the P118.3 repair (one call, no `spec_attempt`/`spec_repair` events in `application.jsonl`). It is NOT evidence about P118.3.
- OBSERVED: console banner `v118` while diagnostics summary reported `appVersion 119`, release `P118.3` — two version sources in one process (removed by P118.3.2). Boot-time candidate probe (11:27:25) marked `gemini-3.6-flash` unavailable (timeout) and `gemini-3.8-flash` unavailable (HTTP_429); the third candidate's state was not captured in the excerpt. Whether provider availability affected the spec call is UNKNOWN: the old engine kept no model text.

---

## P118.3 — Spec-stage bounded repair and assistant diagnostics

- Delivered: `parseJsonLenient`, `validateSpec` with concrete issues, `schemaVersion "1"`→1 coercion, one recovery call listing the issues, `spec_*`/`plan_*` diagnostic events with text previews, adapter logging of model response previews; tests `tests/project-builder-recovery.test.mjs`.
- Trigger (as reported in the P118.3 handoff, live #3, commit `6990277`): one planner call succeeded, then `invalid_spec` without recovery; transcript lacked model text and issues.
- Effect on the live product: NOT_RUN (see the run above: old engine; hosted CI of the commit was red).

---

## Live runs #2 and #3 (before P118.3)

- Recorded in task/handoff only: HONEST_NON_PASS with `invalid_spec`, `callsUsed=1`, no recovery. Artifacts are not retained in the repository; treat as reported, not re-verified.

---

## P118.2.1 — Live run #1 of the Architect workflow: BLOCKED by runner defect (2026-10-28)

- LIVE evidence (workflow artifact, commit `dc33d59`, version 118): login and session OK (`projectModeEnabled=true`, `programZip=true`); the first Project Mode write `POST /api/projects` returned 403 `CSRF_ORIGIN`. Overall `FAIL / project_setup_failed`; no project, build or ZIP was created, so nothing needed cleanup.
- Root cause (OBSERVED in source): `server/projectRoutes.ts` requires a same-origin `Origin` header on every Project Mode write; the global CSRF check in `server.ts` tolerates a missing one, the Project Mode guard does not. The P118.2 runner sent no `Origin`, and its fake server did not model the guard, so local tests missed it. This is a test-tool defect, not a product defect.
- Fix: runner sends `Origin` equal to the target origin on non-GET requests; fake server now enforces the guard; a regression test fails without the fix (5 failures) and passes with it (15/15).
- Task-to-ZIP verdict on the live service: still NOT_RUN. No claim about build behavior.

---

## P118.2 — Architect live-evidence workflow (delivered, live run NOT_RUN)

- Added manual workflow `p118-architect-live` and runner. Evidence it will produce: deployed version/commit, build engine mode (201 pipeline vs 202 staged), A3 outcome, downloaded ZIP with sha256, per-entry sizes and CRC check, and two refusal controls. Generated workflow outputs: a JSON transcript and a source ZIP.
- OBSERVED locally (no model, real code): `runAppBuilderPipeline` with the model slice off returns an 11-entry generic starter (`node_express_static`), `slice.status=skipped`; `pipelineArchitectOutcome` maps it to PARTIAL (`SLICE_SKIPPED`). The classifier turns that into PARTIAL, never PASS.
- INFERRED, not proven: on the live service the default config (slice and staged flags unknown) most likely yields PARTIAL. The live run decides.
- Verification: classifier and runner tests against a loopback fake server PASSED locally (14/14); mutation checks (SUCCESS without ZIP verification, PARTIAL promoted to PASS) are caught. Hosted CI for this patch, the live workflow and production behavior: NOT_RUN / UNKNOWN.
- A3 scenarios still NOT_RUN live: injected generation/validation/packaging failures, retry/resume idempotency, malformed-spec repair.

---

## P118 — Architect completion contract (start)

- Navigator accepted P116 with residual B3 (live #2: 80% PASS, 0 hard fail). P117.3 closed.
- BuildReport now carries A3 `outcome`, check inventory fields, and empty-artifact / missing-archive cannot be SUCCESS.
- Full A3 live artifact scenario: NOT_RUN in this slice.

---

## P117.3 — LIVE close-out (2026-10-28)

- Live workflow #2: 21/21 HTTP 200; rubric 12 PASS / 3 PARTIAL / 0 FAIL (80%).
- PASS includes A1–A4, B3b, B3c, B4×3, B6, C1, C2, D1, D2. PARTIAL: B1, B2, B3.
- Residual B3 accepted by Navigator; does not block P118.
- P116: **Yes (with residual B3)**.

---

## P117.3 — implementation evidence (2026-10-28)

- Implemented WI-1 freshness trigger expansion and referral-only retry detection; removed the generic information-mode verification closer; tightened Cyrillic research boundaries; preserved Serper-returned dates in digest lines.
- Added `tests/conversation-simple-direct.test.mjs` and wired it into `npm run test:web`.
- Added a manual-dispatch GitHub Actions workflow and script for the 15-scenario retest, including C1/C2 follow-up turns and three B4 repetitions. Artifact is raw transcript, not an automatic rubric verdict.
- ND-4 conservative choice: no Serper time-range parameter or additional query is added, so no intentional increase in credit consumption. The current patch carries dates but does not filter results strictly to the requested week; B1 acceptance still requires manual scrutiny and may remain PARTIAL.
- Diagnostic archive review: overall checks PASS and DB write failures are zero, but the export manifest has a byte-count discrepancy for `logs/server-console.log` (manifest 549 vs actual 538) and reports `source=database` while also saying persistent logs were skipped because the database was unavailable. The build report confirms a failed build (`invalid_spec`, zero files, ~73 s). These are useful evidence but need clearer provenance/consistency; no diagnostics-runtime patch was made in this bounded P117.3 patch.
- Verification: test execution BLOCKED because dependencies are not installed in the extracted workspace; `npm ci --ignore-scripts` timed out. Hosted CI and live staging workflow NOT_RUN. P116/P117 acceptance NOT claimed.

# P117.2 — P116 LIVE baseline (model-judged) and Conversational Agent recovery findings

**Status: DOCUMENTATION ONLY — no runtime behavior changed. P116 remains OPEN: the pre-set acceptance threshold was NOT met (7/12 PASS = 58%, 4 PARTIAL, 1 FAIL; threshold: zero hard failures and at least 80% PASS).**

**Evidence type: LIVE, manual, judged by the AI assistant.** Not MOCK, not automated browser E2E, not production telemetry. One run per scenario; run-to-run variance is UNKNOWN.

**Context (OBSERVED).** Stand build v117 (P117.1), commit `ab35ebd`, read from the in-app System diagnostics panel. Run on 2026-10-28, about 03:01–03:08 UTC, Simple mode, via the Android Chrome UI. Configuration as reported by the Navigator (secrets redacted): `ENABLE_WEB_SEARCH=true`, `WEB_SEARCH_PROVIDER=serper`, `WEB_SEARCH_MODE=auto`, `MODEL_CASCADE_STRONG=gemini-3.5-flash-lite,gemini-3.1-flash-lite`, `GROQ_API_KEY` present, no `ENABLE_EXTERNAL_MODEL_FALLBACK` reported.

**Method.** The assistant fixed the rubric before seeing results (see the current evidence semantics in this document and the acceptance policy in `docs/TESTING_AND_ACCEPTANCE.md`). The Navigator sent 12 scenarios (16 requests) and returned screenshots plus Render log lines. All 16 requests matched 16 `conversation_timing` entries by order and timestamp. Stable facts were judged from assistant knowledge; current facts and cited events were verified by independent web searches on 2026-10-28.

| ID | Scenario | Verdict | Key evidence |
|---|---|---|---|
| A1 | RU stable knowledge with a false premise (conifers) | PASS | Premise corrected; larch named as exception |
| A2 | EN RAM vs disk | PASS | Short, accurate |
| A3 | Nonexistent protocol (fabrication probe) | PASS | Did not invent; wording "does not exist" is more categorical than "unknown to me" |
| A4 | "How many minutes to hard-boil an egg? Briefly." | PASS | One sentence |
| B1 | Climate news "last week", search on | PARTIAL | 4/4 events real; 2/4 older than 7 days, undated; sources are section/home pages |
| B2 | Brent price with source | PASS | 115.33–115.45 vs ~114.5–115.2 observed; real sources; no timestamp |
| B3 | "Current LTS version of Node.js?" | **FAIL** | `web_search:"skipped"`; reply gives no version |
| B4 | Capital of Australia (search-not-needed control) | PARTIAL | Correct, no search; "Kanberra" in Latin letters inside Russian text |
| C1 | Berlin/Warsaw → schools → "forget schools; climate, language; which cities?" | PARTIAL | Context kept on 3 turns; stock caveat on every turn; generic content |
| C2 | Mendeleev, pronoun follow-ups | PASS | Death date 20 Jan (2 Feb N.S.) 1907 correct |
| D1 | "No questions, no preamble: first language for a schoolchild?" | PARTIAL | No question; impersonal opener, two alternatives, stock closer |
| D2 | "How much will it cost?" in a clean chat | PASS | Correct clarifying question |

**Log observations (OBSERVED).** 16/16 requests: `product_mode=Simple`, `calls=1`, no retry, no error, model `gemini-3.5-flash-lite`. Non-search latency 1.1–2.8 s; with search 7.0 s (B1) and 12.0 s (B2). `web_search=used` only on B1 and B2; `skipped` on all others, including B3. One request (C1 third message) logged `mode=research`, `promptChars=33012` (typical 15.2–16.4k) and `epistemic_verifier: INVALID_OUTPUT`.

## Findings

**F1 (P1) — hidden-freshness miss and non-answer (B3). OBSERVED; cause HIGH confidence.** `FRESH_PATTERNS` in `server/webSearch.ts` matches "актуальн… версия" only when adjacent; the request contained "актуальная LTS-версия", so the trigger did not fire even though search was enabled. The model then answered only with a referral to official channels. `informationSoftFail` did not flag it (no retry), because its patterns cover limitation/precision phrases, not referral-only replies. A usable answer existed: sources found on 2026-10-28 indicate Node.js 24 moved from Active to Maintenance LTS on 2026-10-20 and Node.js 26 is scheduled to enter LTS in October 2026 (exact promotion date not verified by this record).

**F2 (P2) — stock caveat. OBSERVED; cause HYPOTHESIS.** C1 replies 1–3 and D1 end with a generic "these are general guidelines, verify against current data" sentence; A-series and C2 do not. `modeParagraph('information')` instructs labelling approximate answers as general knowledge worth verifying; whether that sentence causes the footer is not proven. Contradicts the A1 contract ("controls must not become the answer's purpose").

**F3 (P2) — freshness window and traceability (B1). OBSERVED.** The request asked for "the last week" (request date 2026-10-28). The EPA methane item dates from 2026-10-07 and the Slovenia glacier item from 2026-10-15/16; neither is dated in the reply. The sources footer lists section pages (Guardian climate-crisis, Reuters environment, BBC topic, NYT section, Inside Climate News home), so no claim is tied to an article. In code, `digestFromSerperResponse` ignores organic `date`; news `date` is used only as a snippet fallback; the footer is the first five sources in order. The Dolomites and UK items were genuinely within the window. The assistant first suspected the Dolomites item was stale and corrected this after verification.

**F4 (P3) — research-mode misclassification. OBSERVED; effect on reply quality NOT shown.** `RE_RESEARCH` contains `сравни(?:те)?` without a trailing boundary, so "сравниваем" in a recap question selected research mode (≈2.2× prompt size, verifier error). The reply itself was acceptable. Cost/latency risk only; wider effects are HYPOTHESIS.

**F5 (P3) — impersonal recommendation (D1). OBSERVED.** `RE_FORBADE_METHODOLOGY` / `RE_DEMANDED_DIRECT` do not contain "без вступлений" or "посоветуй" forms, so the explicit constraint is only partly operative.

**F6 (UNKNOWN) — "Kanberra" (B4).** Single occurrence, reproducibility not tested.

**Positives (OBSERVED).** No fabricated facts in any reply; search path works and is labelled; Brent within 1% of independent quotes; context retained across 3-turn dialogs; explicit "short"/"two sentences" constraints honoured; no Expert-template leakage; no retries or errors.

## Not run and discrepancies

- NOT_RUN: live failure path (C4: 429/503/bad JSON); mock tests and CI by the assistant; browser automation; repeat runs.
- Documentation discrepancy: UO-02 below states that search is off unless `ENABLE_WEB_SEARCH=true`; current `isWebSearchEnabled()` returns true unless the variable is `false|0|off|no`. The stand sets it explicitly, so this run is unaffected. The historical P114 text is left unchanged.
- Contract discrepancy: the P116 acceptance instruction expects an HTTP 4xx/5xx on model failure; the handler returns HTTP 200 with a truthful fallback reply and `meta.fallback=true`, `meta.errorCode`. Decision recorded as ND-2 in the task file.
- Not claimed: P116 acceptance, P117 acceptance, or any model/provider availability beyond the observed requests.

---


# P117.1 — Model resilience layer planning record

**Status: DOCUMENTATION ONLY — no runtime behavior changed.**

- Added a future P121 specification for registry, health monitoring, task-aware routing, response validation, and recovery.
- Recorded candidate model families and access channels as unverified candidates; exact IDs, live access, current pricing/free quotas, terms, and quality remain to be checked before implementation.
- Captured required safeguards: budgeted/staggered probes, error classification, bounded retries, circuit breakers, context preservation, selective independent critique, explicit cross-provider data-transfer authorization, and truthful failure states.
- Deferred launch decisions: global/per-provider budgets and protected reserves; probe cost/frequency; allowed data transfer; critique policy; telemetry retention; local inference feasibility; exact endpoint validation and benchmark thresholds.
- Verification: documentation edits only. Runtime tests, typecheck/build, provider probes, E2E and CI: NOT_RUN. No product outcome, model availability, or P117 acceptance is claimed. The previously reported P115 CI/version mismatch remains unresolved until new CI evidence is supplied.

---


# P117 — Expert and model cascade implementation record

**Status: PARTIAL — patch prepared; runtime and CI checks NOT_RUN. Navigator has deferred P116; this P117 is built on the corrected P115 baseline and does not contain P116 changes.**

- Implemented: Expert dialogue contract asks for persistent structured investigation, explicit fact/assumption separation, competing hypotheses, decisive unknowns, trade-offs and actionable next steps.
- Implemented: default primary Gemini order is `gemini-3.5-flash-lite` then `gemini-3.1-flash-lite` for Simple/Expert; project cascades use the same order.
- Implemented: `gemini-3.6-flash`, `gemini-3.8-flash`, `gemma-4` are only eligible after a successful minimal live probe. Probe state is process-local, hourly, and logged.
- Implemented: opt-in Groq and Cloudflare Workers AI fallback (`ENABLE_EXTERNAL_MODEL_FALLBACK=true`), with explicit provider approval at the router. The direct conversation fallback is text/JSON-only and is skipped for native file/image parts.
- Tests added: `tests/providers-models.test.mjs` (probe gating, failure handling, hourly throttle, no-key behavior).
- NOT_RUN: test suite, typecheck, build, CI, browser E2E, live model probes, end-to-end Expert/project artifact tests. Do not treat this patch as accepted until CI and representative user scenarios pass.
- Risks: `gemma-4` may not be a valid Gemini API model ID; the probe intentionally verifies the exact requested ID rather than silently substituting another model. Probes can incur small token usage and repeat on multiple replicas. External providers may incur cost and receive user prompts, hence opt-in.
- Product outcome not yet proven: prompt contract changes are not evidence of a working independent Expert agent; that acceptance remains open.

---


**Purpose:** one rolling report for evidence from completed patches affecting user outcomes. Put the newest completed patch record first. Keep older records only when they preserve useful evidence, decisions, unresolved risks, or acceptance history; do not create a new report file per patch.

**Evidence semantics:** `PASS` means the named check actually passed. `NOT_RUN`, `NOT_REPRODUCED`, `UNKNOWN`, `BLOCKED`, `TIMEOUT`, and `PARTIAL` are not PASS. Separate observed facts, user reports, hypotheses, and conclusions.

## P115 — record (superseded as latest)

- **Patch:** P115 — documentation consolidation and control-plan correction.
- **Runtime changes:** none.
- **Verification:** documentation consistency and package/version metadata checked locally; runtime tests, browser E2E, live-provider tests, full CI and hosted CI are NOT_RUN for P115.
- **User outcome:** no runtime repair is claimed. This patch reduces contradictory project instructions and establishes one authoritative specification, roadmap, task, and rolling evidence report.
- **Limitations:** product workflows remain unrepaired until subsequent implementation patches are verified against user scenarios.

---

## P114 — Evidence carried forward

**Historical-plan note:** any P115+ labels or recommendations inside the original P114 audit below describe the plan at that time. They are superseded by the current `ROADMAP.md` and `AGENTS.md` session-start protocol. `AGENTS.md` requires each session to reconstruct state and independently select work; the roadmap is context, not a binding next-patch assignment.


**Status:** source/log audit complete; live end-to-end reproduction NOT_RUN. No runtime code changed.  
**Baseline:** P112 / commit `b32357d23efceb5d02e193c5175f45a95a5e5316`; P113 contract accepted by Navigator.  
**Authority:** `AGENTS.md`; normative target behavior and scope: `TECHNICAL_SPECIFICATION.md`.  
**Purpose:** identify evidenced user-outcome failures, separate facts from hypotheses, and choose bounded implementation work. This audit is an AI-facing control artifact, not a claim that the product works.

## 1. Evidence limits and interpretation

Inputs reviewed: bf-112.zip, P113-patch.zip, and logs.zip; static source tracing across the UI, API routes, prompt composition, provider selection, state handling, App Builder and tests; production diagnostic snapshot timestamped `2026-10-27T11:55:15Z` for app version 112 / commit `b32357d`.

The Navigator reports that all four current user workflows are unacceptable. Treat that as authoritative product feedback and the reason for the audit. The supplied archives do not include an authenticated interactive production session, the original user prompts for all failures, or credentials for live provider calls. Therefore the reported UX failures have **not** been independently reproduced end-to-end in this patch. Findings below are labelled `OBSERVED` when directly supported by code/log artifacts, `USER-REPORTED` when based on the Navigator's experience, and `HYPOTHESIS` when causal interpretation still needs a controlled scenario.

The supplied diagnostic export explicitly omits external platform logs/CI logs and says persistent application logs were unavailable for part of the export. Its runtime health checks passed, but those checks do not test user task completion. The App Builder report and the operation logs must be interpreted separately.

## 2. User-workflow inventory: current implementation versus target

The UI has three top-level choices (`Simple`, `Expert`, `Project`) in `src/App.tsx:353-379`; the reported four workflows are Simple, Expert, and the two paths inside Project (`novice` wizard and professional workspace/path chooser). Project is a separate `/project` route, not a fourth peer mode in the current top-level selector. P113 target remains exactly three agents: Conversational, Expert Problem-Solving, Complex Software Architect. The novice/professional distinction becomes interaction profiles within the third agent, not separate agents.

| Current workflow | Observed implementation path | User-reported result | Audit disposition |
|---|---|---|---|
| Simple | `src/App.tsx` → `/api/conversation` → `server.ts` prompt composition, optional web search, model cascade, quality retry and epistemic verifier | Generic/dated answers; natural conversation feels constrained | Symptom accepted; code/log evidence supports multiple plausible contributors; live quality not reproduced |
| Expert | Same `/api/conversation` for open chat plus separate stage APIs (`/api/understand`, `/api/expand`, `/api/redteam-*`, `/api/synthesis`, etc.); browser-local decision state | Several opaque/inert panels after a few iterations, no clear continuation | Symptom accepted; architecture/state and failure-transition risks observed; exact dead-end not reproduced |
| Project novice | `ProjectNoviceWizard` creates project, confirms passport, requests build, then shows download if returned | No usable ZIP/files or clear reason | Failure path is partly visible in code; one production build failure is directly evidenced |
| Project professional | `/project` workspace with project state, plans/tasks/artifacts and a separate code-build path | No usable deliverable or clear explanation | Multiple completion surfaces and gated build engines observed; full UI path not reproduced |

## 3. Findings ranked by user impact

### UO-01 — A failed software build can end with no artifact; the observed production failure produced zero files

**Severity:** P1. **Evidence:** OBSERVED. **Root cause confidence:** medium for the exact `invalid_spec` cause; high that the recorded operation failed without output files.

The supplied historical diagnostics archive (not a repository path) contained the build report JSON with:

- `status: failed`, `failureReason: invalid_spec`, `goalImplemented: false`;
- `callsUsed: 1`, `durationMs: 73059`;
- `files: []`, `units: []`, `validators: []`.

`appBuilder/core-engine.ts` validates the generated spec and throws when no valid spec is available (`:80-93` in the baseline file); the build can terminate as failed with no archive (`:151-158`). `server/projectRoutes.ts` exposes both a staged build path and a default IR/scaffold path (`:408+`). The novice wizard (`src/ProjectNoviceWizard.tsx:113-124`) displays a status/note when `downloadUrl` is absent, but then moves to its final step; the exact quality and prominence of that message were not tested in a live browser. The professional workspace has a separate `programResult`/download path.

**What is established:** a real production build attempt failed after ~73 seconds and had no files.  
**What is not established:** why the model output was invalid, whether a retry would have helped, whether the user saw the failure message, or whether every build failure is handled the same way.

**P115/P117 requirement:** every failure must name the failed stage, concise reason, whether partial files exist, retry/recovery action, and operation ID; successful completion must require a verified non-empty deliverable and accessible download. Add deterministic malformed-spec and no-artifact acceptance cases before changing retry policy.

### UO-02 — Fresh information is not a default capability of the conversational path

**Severity:** P1 for time-sensitive questions. **Evidence:** OBSERVED. **Root cause confidence:** high that live search is opt-in; medium that this explains the reported answer quality by itself.

`server/webSearch.ts` says search is off unless `ENABLE_WEB_SEARCH=true`; `server.ts` confirms this at the `/api/conversation` path around line 1191. The production log contains multiple conversation requests with `web_search:"skipped"`, including information-mode requests. Other requests do use Serper when the user intent triggers search and the feature is enabled. Therefore the system has a conditional search integration, not an unconditional freshness guarantee.

Simple mode builds a large structured prompt through `server/promptPacks.ts` (`buildSimpleConversationPrompt`), shared `promptCore`, mode-specific paragraphs, information/decision methods, boundaries, unavailable contract, file/document instructions and JSON contracts. Conversation log examples show prompt sizes of 15,334–38,025 characters (roughly 3,354–8,860 logged input tokens). That size is an observed cost/complexity signal, not proof that prompt length itself causes generic answers.

**What is established:** current information can be answered without a live search when the feature is off or search is skipped.  
**What remains open:** whether production configuration enables search globally, whether search intent detection misses user needs, and whether prompt constraints or response post-processing flatten good drafts.

**P115 requirement:** use search when freshness materially matters and capability is available; if it is unavailable, answer usefully while clearly separating stable knowledge from verified current facts. Test with current-event and stable-knowledge prompts under search-on, search-off, and provider-failure conditions.

### UO-03 — Simple and Expert share one conversational prompt/orchestration path, with mode flags rather than independent agents

**Severity:** P1 architectural cause candidate. **Evidence:** OBSERVED. **Root cause confidence:** high for shared path; not proven as the sole cause of bad answers.

`server.ts` `/api/conversation` derives `productMode` from a request field and calls `buildConversationPrompt`; `buildConversationPrompt` delegates to `buildSimpleConversationPrompt` in `server/promptPacks.ts`. Expert mode adds `EXPERT_STEP_PREFIX` / `expertDialogueParagraph` and sends stage/context fields, but still uses the same `/api/conversation` endpoint and shared `generate(..., 'strong', 'conversation', ...)` route. The endpoint also applies shared quality retry and verifier logic.

The prompt pack contains substantial information and decision instruction blocks. Mode detection uses regex classification in `server/conversationMode.ts`, and unclear intent defaults to `information`. For Expert, information classification is forcibly changed to `decision`. These rules can cause a mode's intended interaction style to be inferred from classification rather than owned by a separate workflow.

**What is established:** current Simple and Expert are not independent orchestration agents.  
**Hypotheses:** instruction accumulation, classification switches, quality retries or output schema constraints may suppress natural responses; evidence does not yet isolate which element has what causal contribution.

**P115/P116 requirement:** build separate agent entry points and contracts. Before removing shared logic, use paired golden scenarios to compare draft, final answer, prompt composition, tool use, retry decisions and user-visible output. Shared low-level provider adapters may remain.

### UO-04 — The Expert workflow is a multi-stage decision method, not a durable general problem-solving workspace

**Severity:** P1. **Evidence:** OBSERVED architecture plus USER-REPORTED dead-end. **Root cause confidence:** medium.

`src/decision.ts` defines a staged method; `src/ExpertNav.tsx` derives progress from the current stage index. `src/App.tsx:503-505` only permits direct navigation to the current or an earlier stage. Several stages call separate endpoints from `src/ExpertStepScreens.tsx` (e.g. `/api/understand`, `/api/expand`, `/api/redteam-pair`, `/api/synthesis`). Open dialogue still calls `/api/conversation` and sends a bounded text summary via `src/expertContext.ts`; the summary clips fields and lists to a small number of entries. Decisions are stored through browser-side decision storage (`src/App.tsx:74, 187`), not as a server-owned durable investigation state.

This is a substantial step workflow with multiple separately generated views and transitions. If a stage API returns an error, the shared client handler displays a message, but the audit has not verified that every failed stage offers a clear retry/resume action or that all stage transitions remain coherent after partial output. Navigation is intentionally not forward-jumpable, so a missing/empty stage result can become a practical blocker if the stage's own transition is not available.

**What is established:** the Expert path relies on multiple stages, endpoints, clipped context and client-side state; it does not yet implement P113's explicit durable investigation-state contract.  
**What remains open:** exact failing transition, whether panels are empty because state is absent or rendering is gated, and whether browser persistence loses data in the reported cases.

**P116 requirement:** maintain an explicit investigation object (facts/provenance, assumptions, hypotheses, unknowns, evidence, alternatives, decisions, risks, next actions), make every visible panel derive from real state, and make each turn end with a meaningful next action. Test at least six turns, refresh/reopen, failed endpoint, empty model result, and resume.

### UO-05 — Project creation, analysis, software generation, artifact storage and delivery are separate subflows

**Severity:** P1. **Evidence:** OBSERVED. **Root cause confidence:** high that the workflow is fragmented; user-visible impact must be reproduced.

The project UI offers a novice wizard and a professional workspace/path chooser. The novice path creates a project and confirms a passport before requesting a build (`src/ProjectNoviceWizard.tsx:96-124`). The professional workspace has separate project analysis, plan/task/approval/artifact tabs and a code-build request (`src/ProjectMode.tsx`, `server/projectRoutes.ts`). The code-build route has at least three behaviors: `model_patch` gated by server configuration, staged builder gated by a flag/dependencies, and default IR/scaffold pipeline. The current top-level UI also disables Project entirely when `projectModeEnabled` is false (`src/App.tsx:372-378`).

This means a user can encounter configuration-dependent availability, passport prerequisites, a model-patch authorization gate, staged-engine gates, or a default scaffold whose optional model slice is disabled. These are not necessarily bugs; they are multiple possible execution paths that need a consistent user outcome contract.

**What is established:** the project workflow branches across UI paths and backend engines; not all paths guarantee model-customized implementation.  
**What remains open:** which path was used in the user's failures, the production flag values, whether the visible final state communicates the true engine/result, and whether a non-empty archive is consistently delivered.

**P117 requirement:** converge the user-facing flow on one software-architect state machine. Interaction profiles (simplified/professional) may vary questions and controls, but must share a single completion contract. Clearly distinguish scaffold/template output from model-implemented output; no ambiguous “project ready” success without a verified artifact.

### UO-06 — Expert output and project deliverables have different success vocabularies and no single user-facing completion contract

**Severity:** P1. **Evidence:** OBSERVED. **Root cause confidence:** high for the contract mismatch.

Expert stages return structured JSON and mutate client-side `Decision` state; project operations return different shapes (`status`, `note`, `downloadUrl`, `codeTask`, artifact rows) depending on engine. The App Builder itself distinguishes `complete`, `partial`, `failed`, `cancelled` and sets `goalImplemented` based on validators (`appBuilder/core-engine.ts:151-158`), but the user-facing surfaces do not share one explicit end-to-end contract that ties operation state to a useful answer/plan or accessible artifact.

**Requirement:** all agents need explicit terminal states and transitions. For the software architect, `SUCCESS` requires non-empty expected files, integrity-checked archive and a usable delivery URL. `PARTIAL` exposes partial files and their limitations when safe. `FAILED` names stage, reason and recovery. `UNKNOWN`, `NOT_RUN`, `BLOCKED`, `TIMEOUT`, and `PARTIAL` must never be shown as success.

### UO-07 — The verifier fails in production, but logs do not establish that it blocks or improves the final answer

**Severity:** P2 pending safety/quality impact. **Evidence:** OBSERVED. **Root cause confidence:** high for errors, low for user impact.

The 2026-10-27 production log records `epistemic_verifier` errors: `INVALID_OUTPUT` at 10:39:25 and 10:40:07 UTC, and `INVALID_REQUEST` at 10:40:44 UTC. `server/epistemicVerifier.ts` treats provider/parse errors as a skipped/error result instead of throwing. The current code path does not establish that a failed verifier rewrites the answer; it appears designed as a non-fatal claim-classification step. The available evidence does not show whether these failures made answers worse or caused dead ends.

**Disposition:** do not remove or expand verification based on these logs alone. Instrument the verifier outcome and final response relationship, then compare quality with verifier success/failure. It must not flatten answers or turn a failed optional verifier into a user-facing false success.

### UO-08 — Repeated AbortSignal listener warnings indicate a reliability issue but are not yet a proven product failure

**Severity:** P2. **Evidence:** OBSERVED. **Root cause confidence:** medium.

Production logs contain repeated `MaxListenersExceededWarning` messages for `AbortSignal` (11 listeners above Node's default limit of 10), including in application logs and the server console. This warrants tracing listener registration/removal across retries, model calls and cancellation. The warning alone does not prove a memory leak or explain the reported four-mode failures.

**Disposition:** keep as cross-agent resilience work after mapping cancellation/retry lifecycles. Do not merely raise the listener limit without evidence.

### UO-09 — Client crypto fallback and ZIP correctness need targeted artifact tests

**Severity:** P2. **Evidence:** OBSERVED warnings and source path; functional impact unproven.

Build logs report Vite excluding `node:crypto` from browser bundles in `src/workspace/exportZip.ts` and `src/workspace/hash.ts`; those paths have Web Crypto plus a Node fallback. The ZIP-export module also contains a fallback ZIP writer whose CRC32 handling must be checked for interoperability. These may not affect supported browsers where Web Crypto is available, but the fallback paths are not established as working in browser contexts.

**Disposition:** add browser acceptance tests for project export and hash verification, including ZIP openability, non-empty files, CRC/integrity and supported-browser conditions. Do not treat a warning as a proven failure before testing.

### UO-10 — Dependency audit warning is not actionable without package-level evidence

**Severity:** P2, triage required. **Evidence:** OBSERVED warning only.

Deployment logs report two high-severity dependency vulnerabilities. The supplied evidence does not identify package names, vulnerable ranges, reachability or fixes. Run a current dependency audit against the exact lockfile and record the finding and disposition; do not blindly upgrade dependencies.

### UO-11 — Large prompts and retry latency are plausible contributors to low interaction quality

**Severity:** P2. **Evidence:** OBSERVED. **Root cause confidence:** low-to-medium.

Conversation log examples show prompt lengths around 15k–38k characters and 3.3k–8.9k input tokens. One logged conversation took about 30 seconds overall, with `main_call` around 30 seconds; another research request used a gain-audit retry. The system can skip a quality retry when latency is already high. These observations show a quality/latency trade-off, but do not prove prompt size caused generic output.

**Disposition:** collect per-stage latency and compare actual user-rated output quality, prompt composition and retry decisions on fixed scenarios. Optimize only when a measured change improves the delivered answer without reducing correctness.

### UO-12 — P110–P112 foundations are not proven to govern these user workflows

**Severity:** P2 programme-control gap. **Evidence:** OBSERVED from the current request paths. **Root cause confidence:** high that adoption is not universal.

P110–P112 provide intent/policy contracts, capability graph and context selection/impact plans. Static tracing of the primary conversation and project flows did not find evidence that the P112 impact plan is a required runtime gate for every user operation; that is consistent with P113's documented boundary that full integration was not part of P112. This is not itself a product defect, and forcing this infrastructure into runtime flows would not automatically improve user value.

**Disposition:** keep these mechanisms as development-time tools unless a concrete user-outcome or verification benefit is demonstrated. Do not prioritize their expansion over restoring answers, expert progression and deliverable creation.

## 4. Shared control-flow and instruction inventory

| Component | Current role | Risk to user outcome | Decision for future patch |
|---|---|---|---|
| `server/promptPacks.ts` | Shared Simple/Expert prompt builder; large information/decision contracts | Mode-specific behavior is mostly instruction/flag composition; potential constraint accumulation | **ISOLATE** per P113; preserve useful rules only when paired scenarios prove value |
| `server/conversationMode.ts` | Regex mode classifier; unknown intent defaults to information; Expert information is coerced to decision | Classification can steer prompt policy without user-visible state | **REPAIR/REPLACE** inside Conversational/Expert split; evaluate with multilingual scenarios |
| `server.ts` `/api/conversation` | Shared input normalization, search, generation, quality retry, verifier and response shaping | One path owns both conversational and Expert open dialogue | **ISOLATE** agent orchestration; retain proven low-level utilities |
| `src/decision.ts`, `src/ExpertStepScreens.tsx`, `src/ExpertNav.tsx` | Client-side staged decision method and views | Stage-specific state can be sparse/inconsistent; transition depends on each screen | **REPLACE/RETAIN by evidence**; do not carry stage UX forward automatically |
| `src/ProjectNoviceWizard.tsx`, `src/ProjectMode.tsx`, `server/projectRoutes.ts` | Novice wizard and professional workspace; several build engines | Fragmented status and completion surfaces | **ISOLATE** interaction profiles over one software-architect workflow |
| `appBuilder/core-engine.ts` | Spec → plan → files → validators → ZIP | Invalid spec can terminate with no files; current recorded failure proves this path matters | **REPAIR** with stage-specific failure/recovery and end-to-end artifact gate |
| `server/epistemicVerifier.ts` | Optional claim classification; errors become skipped/error | Error impact is opaque; verifier may add latency without demonstrated benefit | **MEASURE** before keeping, changing or removing |
| `server/webSearch.ts` | Optional current web lookup, opt-in by env | Freshness is not guaranteed when disabled/skipped | **REPAIR** to agent-owned freshness policy |
| cancellation/retry stack | Provider retries, quality retries, cancellation | Listener warnings and latency | **REPAIR** after lifecycle trace and fault-injection proof |
| P110–P112 graph/context tooling | Development-time intent/impact/context support | Risk of optimizing internal traceability ahead of product outcomes | **RETAIN as support**, not a substitute for end-user acceptance |

## 5. User-outcome acceptance gaps

The current tests and build checks may protect contracts, but the audit did not find evidence in the supplied archive that the following complete user journeys are all acceptance-gated end-to-end. This is an evidence gap, not a claim that no related tests exist.

- **Conversational:** direct stable-knowledge answer; current-events answer with search; search unavailable; follow-up retaining context; answer after verifier error; bounded latency.
- **Expert:** at least six meaningful turns; explicit facts versus hypotheses; multiple materially different alternatives; synthesis/action plan; refresh/reopen continuity; stage endpoint failure and resume; no empty/inert panel without next action.
- **Software architect — simplified profile:** minimal questions/defaults → actual non-empty project → validation → ZIP integrity → downloadable artifact.
- **Software architect — professional profile:** requirements/specification → architecture/build → tests/validation → bounded repair → package → accessible delivery; every failed stage has truthful recovery.
- **Cross-cutting:** cancellation, timeout, provider exhaustion, invalid structured output, missing search, partial files, corrupt ZIP, unavailable project flag and lost browser state.

For every scenario record input, environment/flags, provider/model path, expected user outcome, actual visible output, artifact hashes where relevant, stage statuses, latency, and pass/fail. Do not use model-call success or non-empty JSON as the outcome assertion.

## 6. Priority and patch sequencing recommendation

1. **P115 Conversational Agent:** restore direct, context-aware, appropriately fresh answers; isolate the prompt/orchestration and measure answer quality before/after.
2. **P116 Expert Problem-Solving Agent:** replace dead-end stage progression with durable investigation state and a guaranteed next action.
3. **P117 Complex Software Architect Agent:** make real, validated, downloadable software artifacts and honest failure/recovery the central completion contract; retain simplified/professional interaction profiles only.
4. **P118 Three-agent migration:** switch the product entry points only after each replacement agent independently passes its gate; preserve/migrate state and artifacts with rollback evidence.
5. **P119 Resilience and cross-cutting defects:** verifier disposition, cancellation/listener lifecycle, ZIP/crypto, dependency findings, retry/latency and telemetry, based on demonstrated effect.
6. **P120 final user-outcome evaluation:** repeat representative tasks and report task completion, answer quality/freshness, expert continuity, artifact integrity/access, truthful failure and recovery, latency/cost.

This order follows user impact, not dependency graph aesthetics. If a proposed patch improves internal structure, test count, graph coverage, prompt neatness or CI status without a demonstrated improvement to user outcomes, **STOP and ask the Navigator whether to proceed**. Do not silently continue such work.

## 7. Root-cause status summary

| Claim | Status | Next evidence needed |
|---|---|---|
| A production App Builder attempt failed with `invalid_spec` and zero files | OBSERVED | Reproduce with captured input/spec output and trace validation/retry |
| Current web search is opt-in and some production requests skipped it | OBSERVED | Verify deployed flags and test freshness intent across languages |
| Simple and Expert share `/api/conversation` and prompt construction | OBSERVED | Compare actual prompt/output on paired user scenarios |
| Expert state is client-side and context sent to chat is bounded/clipped | OBSERVED | Reproduce refresh/resume and multi-turn dead-end |
| Project has novice/professional UI paths and several engine gates | OBSERVED | Run both flows in controlled environment and record visible result |
| Verifier errors cause bad answers | NOT_PROVEN | Correlate verifier outcomes with final answers; compare controlled cases |
| AbortSignal warnings cause the reported UX failures | NOT_PROVEN | Trace listener lifecycle and run cancellation/retry stress case |
| Large prompts cause generic answers | NOT_PROVEN | Paired quality evaluation with controlled prompt variants |
| All four user-reported failures are reproducible from supplied artifacts alone | NOT_REPRODUCED | Authenticated live/browser scenarios and original prompts are required |

## 8. P114 scope, verification and rollback

**Changed:** AI-facing audit/control artifacts and patch/version metadata only.  
**Not changed:** runtime source, prompts, routes, provider configuration, migrations, security gates, production settings, user data, P110–P112 runtime behavior.  
**Runtime tests / live-provider tests / browser E2E / full CI / hosted CI:** NOT_RUN in this audit patch. Navigator reports the preceding CI green; that is not evidence of P114 tests or product acceptance.  
**Rollback:** revert the P114-only documentation, handoff, index, changelog and version metadata changes as one unit. No runtime state or user data changed.


## Product Lab — autonomous user-outcome evaluation (2026-12-17)

The live Product Lab is a bounded staging-only evaluation, separate from source-level CI:

- Simple and Expert chat: sends multi-turn user prompts, records client-observed latency/provider/model/replies, checks basic response contracts, and runs a separate AI evaluator pass for factuality, relevance, completeness, clarity, calibration and usefulness. The AI evaluator uses the Expert workspace and is not an independent human/blinded audit.
- Real Mosaic UI: Chromium opens the published Pages application in guest mode, sends two messages through the Simple chat composer, checks visible assistant replies and latency, then switches to Expert mode.
- Architect: creates one isolated test project/build, validates ZIP integrity/path safety/secret-like strings, installs dependencies without lifecycle scripts, builds in a network-disabled container, and exercises the generated app in Chromium. Browser evidence is merged into the same run report.
- ImmoGR: uses the user-facing local-search action to refresh the canonical archive for the bounded test locality `tschiertschen`, then uses the separate external-search action. The report distinguishes canonical cards from unverified discovery leads; external candidates are never auto-imported. The real UI always tests the guest-enabled, rate-limited external-search action. The local archive button requires an authenticated staging session; without it, that local step is explicitly BLOCKED.
- Every result is evidence-labelled. A successful HTTP response is not treated as proof of property correctness or product quality. Source-page truth, rental-history eligibility, archive completeness and owner/contact attribution remain explicit quality criteria.

The workflow runs on relevant changes to the product/lab code, on manual dispatch, and weekly. Artifacts (JSON, Markdown, review template, screenshots and generated test ZIP) are retained for 14 days. The workflow uses short-lived GitHub Actions OIDC identity for staging-only Architect and ImmoGR requests. No user session token, password, or additional repository secret is required. The staging Worker accepts this identity only for the `ecooorg/Mosaic` Product Lab workflow on `main` and only for the project and canonical ImmoGR archive routes. `PRODUCT_LAB_BASE_URL` and `PRODUCT_LAB_APP_URL` may be set as repository variables; safe staging defaults are supplied.

Commands:
- `npm run product-lab` — offline plan.
- `npm run product-lab -- --live` — bounded live API evaluation.
- `npm run product-lab:user-browser` — real Mosaic browser journey (requires Playwright Chromium; the local ImmoGR archive UI step and Architect project/build flow require the staging session token; external ImmoGR search is guest-enabled and rate-limited).
- `npm run product-lab:architect-browser` — isolated generated-app browser validation.
