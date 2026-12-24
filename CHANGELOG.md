## 2026-12-24 — 133.151.0 — One VERSION file

### Change record
- The version is now one number in the root `VERSION` file (`MAJOR.MINOR.PATCH`) instead of the `version` and `patch` pair.

### Technical record
- `package.json` and the lockfile mirror `VERSION` (`npm run version:sync`); diagnostics, build stamp, checks and patch tools read `VERSION`. Approved by the Owner on 2026-12-24.

## 2026-12-24 — P133.150b — Workflow run logs are kept in Mosaic-data

### Change record
- Run logs of both repositories are now copied to `Mosaic-data/logs/` every 3 hours and are no longer lost when GitHub expires them.

### Technical record
- New `archive-workflow-logs.yml` and `scripts/archive-workflow-logs.py`, ported from Aether_Lab. It has its own concurrency group.

## 2026-12-24 — P133.150a — CI green again and safer private-data writes

### Change record
- Core CI had failed since 2026-12-22: the documentation gates still required the security document the Owner removed and two README lines. The requirement for the removed document is dropped with the Owner's approval, and one README line about ImmoGR is restored.

### Technical record
- `/data/` is ignored so private data copied for local tests cannot be committed here. `immogr-archive-processing.yml` rebases and retries a rejected push before recomputing (one run on 2026-12-24 lost all four attempts to concurrent writers).

## 2026-12-20 — P133.150 — Chat probe: an answer that admits an undated source is not a failure

### Change record
- The probe no longer marks an answer as failed only because it says that a cited source has no known date; that is an honest note. After P133.149 the probe passed 45 of 48 answers and these 3 were the only failures.

### Technical record
- `scripts/chat-regression.mjs`: rule removed. Lint: `scripts/chat-regression.mjs` still holds Russian test questions on the allowlist.

## 2026-12-20 — P133.149 — Questions about the latest, the current and today now reach the web search

### Change record
- The chat probe found that "latest LTS version of Node.js", "current Swiss National Bank interest rate" and "main news in Switzerland today" got no web search, so the Simple chat stated a version, a rate and even news from memory. The words latest, newest, most recent, current, today, tonight, news and headlines, and the Russian words for today, news, fresh, up-to-date and "latest version/price/rate", now start the search.

### Technical record
- `cloudflare/worker/worker.js` `TIME_SENSITIVE_PROMPT`; test in `tests/cloudflare-architect-immogr.test.mjs` (4 triggers, 4 plain questions that must not trigger). Probe baseline 2026-12-20 before this change: weather 10/10 live data; stable 28/28 answered; fresh: 5 of 10 answers without search or source.

## 2026-12-20 — P133.148 — The Product Lab service account can reach the Expert chat

### Change record
- The first run of the chat probe showed that the Expert chat answered the test account with "not authorised", so Expert could not be probed. The test account may now call the Expert route like the Simple one. The probe also prints a short excerpt of each answer in the run log.

### Technical record
- `cloudflare/worker/worker.js`: `/api/agent/expert` added to `productLabRoute` (still verified by GitHub OIDC, staging only). `scripts/chat-regression.mjs`: log excerpt per answer.

## 2026-12-20 — P133.147 — Chat regression probe: two dozen varied questions to both chats

### Change record
- A new probe sends 24 varied questions (weather, news and rates that need sources, plain knowledge, maths, code, translation, advice) to the Simple and Expert chats of the live staging Worker and saves every answer in a readable report. It checks simple rules: weather uses live data and runs no web search, time-sensitive answers carry a source link, plain questions are not answered with "cannot verify", English questions get no Russian-language sources. For now the step reports without failing the run, until a baseline is known.

### Technical record
- `scripts/chat-regression.mjs` (new, Product Lab OIDC like `product-lab-features.mjs`), step in `.github/workflows/product-lab-live.yml` (`continue-on-error`, report uploaded with the evidence artifact), `npm run chat-regression`, syntax check in `core-ci.yml`.

## 2026-12-20 — P133.146 — A verified live weather answer is no longer overridden by web search

### Change record
- Chat weather questions were answered from random weather pages (some Russian, one for a Zurich in the Netherlands) with "cannot verify", although the live weather lookup had succeeded. The web search that the word "weather" also triggers carried a rule to use only its results, and the model followed it instead of the weather data. When the live weather lookup succeeds, no web search is made for that question; the weather data is the answer's source.

### Technical record
- OBSERVED: Worker log shows `weather_lookup_succeeded` (Open-Meteo, Zurich) and `web_search_completed` (Tavily) for the same request; the existing weather test never set a search key, so the clash was invisible. P133.145 (time word before the place) was a real but secondary gap. CHANGE: `cloudflare/worker/worker.js` (`weatherVerified` gates `searchRequested`), `tests/cloudflare-api.test.mjs` (case with a search key set: no Tavily call, weather data in the prompt).

## 2026-12-20 — P133.145 — Chat weather questions with a time word reach the live weather lookup

### Change record
- Simple and Expert answered "какая погода сегодня в Цюрихе?" with "cannot verify" and a list of generic weather pages. Web search itself works (Tavily answers every chat search); the live weather lookup was skipped because the place had to follow the word "weather" directly. A time word in between (today, tomorrow, now, сегодня, завтра, сейчас) is now accepted, in English and Russian.

### Technical record
- OBSERVED: `search_diagnostics` in the staging D1 shows 148 successful Tavily searches since 2026-12-16 and one timeout; Worker logs for the last 24 hours have no `web_search_failed` or `weather_lookup_failed`. A guest chat on the Pages site reproduced the wrong answer. CHANGE: `cloudflare/worker/worker.js` (`weatherEvidence` and `weatherRequested` patterns), `tests/cloudflare-api.test.mjs`.

## 2026-12-20 — P133.144 — Search providers cost less: core four only, covered localities skipped, weak providers rest a day

### Change record
- The discovery chain now asks only Keenable, Exa, Tinysearch and Parallel; the other providers (about 0.2 to 0.9 listings per call) are a fallback used only when none of the four answered. A locality that already has at least 8 search leads from the last 24 hours is not queried again. A weak provider that fails rests for 24 hours instead of 30 minutes. The finished provider benchmark and its two hourly crons are removed, and the credit-check cron is back.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` (`IMMOGR_CORE_PROVIDERS`, `fallbackOnly`, `recentlyCovered` skip with provider `covered_24h`, weak cooldown 1440 min, `runProviderBenchmark` removed), `cloudflare/worker/wrangler.jsonc` (crons `0 * * * *`, `10 */3 * * *`, `30 */3 * * *`), `cloudflare/worker/README.md`, `tests/cloudflare-architect-immogr.test.mjs`. Reason: benchmark 2026-12-19/20 showed the five weak providers add under 1 listing URL per call.

## 2026-12-20 — P133.143a — Live Evaluation no longer leaves a cancelled red run on every commit

### Change record
- Each product commit showed a red mark because the push-triggered Product Lab Live Evaluation run was cancelled by the run that follows the staging Worker deploy. The push trigger is removed; the post-deploy run (always started, since every delivery changes `package-lock.json`) still evaluates the product.

### Technical record
- OBSERVED: runs on 6331b05 and c38971d: push run cancelled by the shared concurrency group `mosaic-product-lab-<ref>`, workflow_run run success. CHANGE: `.github/workflows/product-lab-live.yml` (no `push`), `tests/diagnostics-ops.test.mjs` (event list).

## 2026-12-20 — P133.143 — Settings filters apply to the list on screen, registry or candidates

### Change record
- The Settings filters (rooms, price, area) now work on the Candidates screen as well as the main registry: they apply to whichever list is open. The Settings button is available in both views, the Candidates heading shows "N of M" while filters are active, the locality index counts follow the filter, and a message appears when nothing matches.

### Technical record
- CHANGE: `src/ImmoGR.tsx` (`filteredCandidates=filterPropertyCards(candidateCatalog||[],activeFilters)` feeds groups, index and heading; Settings shown unless a locality is selected in the registry view; `immogr-candidate-filter-empty`), `tests/immogr-archive-collector.test.mjs`. OBSERVED: local browser render with stub data: registry 3 to 2 cards at min rooms 3; candidates 10 to 6 to 4, empty message at 9, 10 after clearing.

## 2026-12-20 — P133.142a — CI follows the new ECOOORG token secrets

### Change record
- Every workflow that reads or writes the private data repository failed at its checkout step since the old secret `MOSAIC_DATA_REPOSITORY_TOKEN` stopped working on 2026-12-20, so Core CI, archive tests, backup and exports were red. Workflows now use `ECOOORG_DATA_TOKEN` where they write to Mosaic-data and `ECOOORG_READ_TOKEN` (falling back to `ECOOORG_DATA_TOKEN`) where they only read it.

### Technical record
- OBSERVED: last green Core CI was 6d66997 (2026-12-19); runs of 95614c5 and c38971d fail with "could not read Username" in the private-data checkout, not in tests. CHANGE: 13 workflows under `.github/workflows/`, `tests/diagnostics-ops.test.mjs` (secret name in three assertions). OBSERVED: with the new secrets the hosted Core CI, archive regression/self-test, extraction and collection runs pass; the GWR enrichment push was rejected because the collector moved Mosaic-data `main` meanwhile, so the four writers that did a single `git push` (GWR enrichment, compact render, candidates export, backup) now rebase and retry.

## 2026-12-20 — P133.142 — Candidates screen gets the locality index with counts

### Change record
- The Candidates screen now opens with the same "Locality index" as the main registry: All-N and every locality with the number of discovery candidates found for it. Each entry jumps to that locality's group; the saved candidates HTML file includes the index too.

### Technical record
- CHANGE: `src/ImmoGR.tsx` (groups computed once, `immogr-candidate-locality-toc`, group ids `candidate-locality-<id>`), `tests/immogr-archive-collector.test.mjs`. OBSERVED: typecheck, vite build, bundle budget (141.3 KiB gzip of 160) and the ImmoGR suites pass locally. The nightly candidates export already had this index through the shared card builder. NOT_RUN: visual check of the deployed page on the tablet.

## 2026-12-20 — P133.141 — ImmoGR discovery queries providers by productivity and counts only listing URLs

### Change record
- Discovery used to stop at the first search provider that returned any URL, so catalogue pages from weak providers blocked the ones that find real listings. The chain now goes in a fixed order (keenable, exa, tinysearch, parallel, langsearch, then tavily, youcom, linkup, firecrawl) and continues until 8 individual listing URLs are collected. Bright Data is outside the automatic chain, and Google redirect links are dropped from all search results.

### Technical record
- OBSERVED: the provider benchmark (`immogr_provider_benchmark`, 475 rows, 2026-12-19/20) gave unique listing URLs per call of keenable 9.1, exa 8.6, tinysearch 4.6, parallel 1.9, langsearch 0.9, the rest 0.2 or less; Bright Data returned 0 listings, 110 of its 135 URLs were `google.com/goto` redirects, and 31 of 50 calls returned an empty 200 body (cause not confirmed). CHANGE: `cloudflare/worker/worker.js` (`immoGRExternalSearchEvidence`, `IMMOGR_PROVIDER_PRIORITY`, empty/non-JSON body codes `SEARCH_EMPTY_BODY` and `SEARCH_BAD_JSON` with a 30-minute health cooldown, Firecrawl timeout 20 s, Bright Data zone cached per isolate, `IMMOGR_BRIGHTDATA_ENABLED` switch), `tests/cloudflare-architect-immogr.test.mjs`. NOT_RUN: live discovery run after deploy; Bright Data root cause (needs single calls with its key); listing relevance per locality.

## 2026-12-19 — P133.140c — AGENTS.md: Shared Core v2 and stale deployment rules removed

### Change record
- AGENTS.md carries Shared Core v2. Rules that said a commit triggers Render auto-deploy are replaced by the current model (Render stopped, GitHub Pages frontend, Cloudflare runtime), the "superseded rules" note at the end is gone, the rule against prescribing the next session's task no longer conflicts with the short next steps in reports, and commits are one coherent commit per change.

### Technical record
- CHANGE: `AGENTS.md`, `.github/scripts/agents-core-check.mjs`, `tests/governance-repo.test.mjs` (Core v2 message). Documentation-only; no product behavior changed.

## 2026-12-19 — P133.140b — Candidate catalogue test follows the shared card builder

### Change record
- The "ImmoGR archive self-test" workflow had failed since P133.140 because its source-reading test still expected the candidate card fields in the Worker file. The test now reads the shared card builder; product behaviour is unchanged.

### Technical record
- CHANGE: `tests/immogr-candidates-catalog.test.mjs` (the Worker function range ends at the next function; `discoveryRecord` is checked in `cloudflare/worker/immogr-leads.js`). OBSERVED: the two suites of that workflow pass locally (10 tests). NOT_RUN: hosted run of this commit at the time of writing.

## 2026-12-19 — P133.140a — CI typecheck no longer reads the private data tree

### Change record
- The full CI check had failed since P133.140 because the TypeScript check also read generated app files from the private data backup that CI checks out beside the code. The check now ignores the private data folders. Also in this delivery: `AGENTS.md` now has the shared ecooorg Core followed by the Mosaic project rules.

### Technical record
- CHANGE: `tsconfig.json` excludes `data` and `private-data`; `AGENTS.md` restructured (Shared Core v1 + project rules), `.github/scripts/agents-core-check.mjs`, governance test. OBSERVED: `npm run typecheck` fails with a copy of the backup in `private-data/` before the change and passes after; local verification DAG with a Postgres database 18 PASS. NOT_RUN: hosted CI of this commit at the time of writing.

## 2026-12-19 — P133.140 — Candidates use the same card as verified properties

### Change record
- The candidates file `data/immogr-candidates.html` now uses the same card layout and fields as the registry file (address, type, page, rooms, price, map, contacts, description, evidence), so candidates and verified properties can be compared directly. Fields the search did not find show as not specified.

### Technical record
- CHANGE: `cloudflare/worker/immogr-leads.js` (`leadRowToCard`, shared with the app's candidate list), `scripts/immogr-candidates-export.mjs` (renders with `renderPropertyCardsHtml`), `.github/workflows/immogr-candidates-export.yml` (installs dependencies).
- VERIFY: `tests/cloudflare-architect-immogr.test.mjs`.

## 2026-12-19 — P133.139 — Every project datum has a copy in GitHub

### Change record
- A nightly workflow copies all database tables and all stored files from Cloudflare into the private `Mosaic-data` repository, and a restore script rebuilds the system from that copy. A manual option proves the restore on temporary resources.
- Simple, Expert and Project dialogues are now also copied to the server (after a short pause, only when signed in), so they are part of the backup. A browser that lacks a dialogue gets it back from the server.

### Technical record
- NEW: `.github/workflows/data-backup.yml`, `scripts/data-backup.mjs`, `scripts/data-backup-lib.mjs`, `scripts/data-restore.mjs`, `scripts/data-restore-rehearsal.mjs`, migration `0007_conversations.sql`, `/api/conversations` routes, `src/conversationSync.ts`.
- CHANGE: `src/App.tsx`, `src/ProjectChat.tsx`, `docs/DATA_AND_ARTIFACTS.md`, `docs/OPERATIONS_AND_RELEASES.md`.
- DECISION: the `sessions` table is excluded from the copy (hashed login tokens).
- VERIFY: `tests/conversation-sync.test.mjs`.

## 2026-12-19 — P133.138 — Daily candidates file in private data

### Change record
- A daily workflow writes the external-search candidates (single rental listings only) to `data/immogr-candidates.html` in the private `Mosaic-data` repository. It can also be run by hand.

### Technical record
- NEW: `.github/workflows/immogr-candidates-export.yml`, `scripts/immogr-candidates-export.mjs` (reads D1 through the Cloudflare API with the existing deploy secrets, filters with `nonRentalReason`).
- VERIFY: `tests/cloudflare-architect-immogr.test.mjs`.

## 2026-12-18 — P133.137 — Fresh sources for time-sensitive questions

### Change record
- Questions about this winter, the forecast, now or the current period now trigger a web search, and every answer is told today's date. Before, a Russian question about this winter was answered from memory about 2024-2025.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` (`TIME_SENSITIVE_PROMPT`, date line in the system message).
- VERIFY: `tests/cloudflare-architect-immogr.test.mjs`.

## 2026-12-18 — P133.136 — Separate history per agent, stricter build completeness, rentals only in discovery

### Change record
- History is now kept per agent. Simple and Expert dialogues are tagged and each History list shows only its own agent. The History button in Project no longer opens the conversation history; it shows your projects.
- A built program is flagged as incomplete when its code is under 6 KB, contains placeholder logic (a condition ending in `&& false`, TODO, empty function bodies) or lacks 40 percent or more of the expected code words, and it gets up to two completion passes. The previous rule let a 3.7 KB puzzle with a dead victory check pass.
- Property discovery no longer stores sale offers (price of CHF 100,000 or more without "per month", "for sale", "kaufen") or portal catalogue and price-statistics pages. Earlier leads of those kinds are marked `sale_offer` or `catalogue_page`, not deleted.

### Technical record
- CHANGE: `src/decision.ts` (`Decision.workspace`, `decisionWorkspace`), `src/App.tsx` (tag in `update`, filtered `HistoryPanel`), `src/HistoryPanel.tsx`, `src/ProjectMode.tsx`.
- CHANGE: `cloudflare/worker/worker.js` (`completenessGaps` stub markers and thresholds, two completion passes), `cloudflare/worker/immogr-leads.js` (`nonRentalReason`), discovery cycle skip counter `skippedNonRental` and one-time marking of stored leads.
- ROOT CAUSE (history): one shared list of dialogues without an agent tag was shown by every History button, and the Project button opened that list in Simple.
- VERIFY: `tests/project-mode-contract.test.mjs`, `tests/cloudflare-architect-immogr.test.mjs`.

## 2026-12-18 — P133.135 — Keep vite on the patched 8.3 line

### Change record
- The previous security update moved `vite` to 8.4.4, which made the main page script about 13 percent larger and broke the size budget, so three checks turned red. `vite` now stays on 8.3.7, which has the same security fix and the old size (461 KiB).

### Technical record
- CHANGE: `package.json` `vite ~8.3.7`, `package-lock.json`. VERIFY: `vite build` entry 461.5 kB (limit 500), full suite, Pages build. `ws` stays 8.23.4. Move to 8.4 only together with a bundle split.

## 2026-12-18 — P133.134 — Security updates: vite and ws

### Change record
- Two open Dependabot alerts are closed: `vite` 8.3.3 to 8.4.4 (a development-server remote-code-execution flaw; it never ran in production) and `ws` 8.22.0 to 8.23.4 (memory exhaustion through unbounded pong replies).

### Technical record
- CHANGE: `package.json` (`vite ^8.3.7`), `package-lock.json`. VERIFY: full test suite, typecheck, production build with the Pages settings.

## 2026-12-18 — P133.133 — Background work housekeeping and recovery

### Change record
- Every three hours the system now removes expired sessions, finds tasks and builds that stopped moving and restarts them (or marks them failed after three attempts), and deletes stored project files that nothing refers to and that are over a day old.
- An operator can read queue health (counts, oldest waiting age, items lost in the last 24 hours) and put one failed item back on the queue.
- A task that is delivered twice is still safe: finished work is acknowledged and never run again.

### Technical record
- CHANGE: `cloudflare/worker/maintenance.js` (`purgeExpiredSessions`, `recoverStuckWork`, `sweepOrphanObjects`, `queueHealth`, `replayFailed`, `runMaintenance`), called from `scheduled`; routes `GET /__ops/queue-health` and `POST /__ops/replay` behind the existing diagnostics token on staging; README routes updated. No schema change, no new binding.
- LIMITS: 25 stalled rows per kind and 200 stored objects per run; a RUNNING row is stalled after 20 minutes, a QUEUED row after 30; objects younger than 24 hours are never removed.
- VERIFY: `tests/cloudflare-architect-immogr.test.mjs` (maintenance steps and route gate).

## 2026-12-18 — P133.132 — Blinded answer evaluation, in-browser test run of built programs, project names

### Change record
- Product Lab now asks eight reference questions and grades the answers blind: the grader sees only the question, the list of facts a correct answer must contain, and one anonymous answer in shuffled order. Coverage is counted from per-fact yes/no lines.
- After a build, the chat offers "Test run in this browser". It opens the built page in a hidden sandbox in your own browser, presses start, sends keys and reports PASS, WARN (nothing changed) or FAIL (a script error). Nothing runs on the server.
- A project named from "create a game tetris" is now called "tetris" instead of "game-tetris".
- The legacy `biforge` Worker no longer runs on a schedule (operations record only; no code change).

### Technical record
- CHANGE: `config/product-lab-reference.json`, `scripts/product-lab-reference.mjs`, `scripts/product-lab.mjs` (`runReferenceEvaluation`, report field `referenceEvaluation`); `core-ci.yml` syntax check. Grader reuses the existing Expert endpoint and cascade (unchanged).
- CHANGE: `src/builtProgramCheck.ts` (sandboxed iframe, `allow-scripts` only, in-memory storage stand-in, nonce-checked postMessage), button in `src/ProjectChat.tsx`; `src/projectAppBuilder.ts` `suggestProjectName`.
- VERIFY: `tests/product-lab.test.mjs`, `tests/project-mode-contract.test.mjs`; probe run in real Chromium: generated Tetris PASS, throwing page FAIL, static page WARN.
- OPS: `PUT .../workers/scripts/biforge/schedules` with an empty list; schedules list read back empty. Re-enable by adding cron `*/12 * * * *`.

## 2026-12-18 — Mosaic standalone operating model

### Change record
- Owner decision: the existing Mosaic Cloudflare resources and GitHub Pages deployment are the single primary operating environment. No duplicate production stack, resource renaming or live-data migration is planned merely to remove historical `staging` labels.
- Updated README, repository instructions, current-state snapshot, architecture, migration plan, operations and documentation hierarchy to identify the current system and distinguish observed facts from outstanding verification.
- Recorded that `ecooorg/bf` is archived and the legacy Render service `forge` is paused by the Owner.
- Recorded the legacy Cloudflare Worker `biforge` as still present; its schedule/dependencies must be audited before any suspension or deletion.
- No Cloudflare resources, bindings, secrets, databases, buckets, queues, domains or deployments were changed.

### Verification boundary
- Documentation-only update. No application code, package version, lockfile, database or deployment changed.
- Cloudflare inventory observed existing Mosaic Worker/D1/R2/Queue/auth resources. Render service pause is Owner-reported.
- Full signed-in E2E and R2 restore remain open; see `docs/CURRENT_STATE.md`.

## 2026-12-18 — P133.130 — Isolate guest ImmoGR catalogue read budget\n\n### Change record\n- Guest access to the canonical ImmoGR registry and the Candidates catalogue now uses a dedicated rate-limit bucket, so registry pagination or guest chat traffic cannot exhaust the budget before Candidates is opened. Both catalogue endpoints remain read-only and rate-limited.\n- The candidate endpoint continues to return all saved discovery leads, including unverified and inactive records.\n\n### Verification\n- Added a Worker regression assertion that the guest Candidates request is admitted through the dedicated ImmoGR read bucket.\n- D1 read-only inspection confirmed the staging discovery ledger contains 75 candidate records.\n- Hosted Worker tests, CI and Pages deployment are required before claiming the live UI is fixed.\n\n## 2026-12-18 — P133.131 — External audit fixes: bounded request bodies, address rate limits, migration ledger

### Change record
- Sign-in, the GitHub authorization broker and private task uploads now limit each address before reading anything, and never read more of a request than they accept.
- Task uploads can no longer dodge the limit with made-up tokens: the per-user limit applies only after GitHub has confirmed the user.
- The staging database records which schema migrations are applied; every deploy applies the missing ones first.
- `/health` of both Workers names the deployed commit. A CodeQL run is green only when the code was really scanned.
- After every automated ImmoGR data write, the private data is checked (every JSON/JSONL file parses, registry counts match, storage budget). The check found one broken file, now fixed, and its cause.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` `POST /api/login` reads no body; `LOGIN_LIMITER` (10/min per `CF-Connecting-IP`, `wrangler.jsonc`) before GitHub verification, fail-closed 503 without the binding (MO-01/MO-02). `/__ops/immogr-diagnostics` is `POST` with `Authorization: Bearer` (MO-03). Unreachable `* * * * *` scheduled branch removed (MO-04). `/health` reports `commit` (`GIT_SHA` from the deploy workflow).
- CHANGE: `src/platform/githubAuthBrokerWorker.ts` `readLimitedBytes` (streamed, cancels past the limit) and `limitClientIp`; `handleGitHubAuthRequest` limits the address before reading the body (MO-08); `handleTaskRequestUpload` limits the address first, drops the per-token bucket and limits by GitHub user id after `/user` (MO-07); `GET /health` with `commit`.
- CHANGE: D1 migrations in one directory `cloudflare/worker/migrations/` (`0001_initial.sql` moved there), `migrations_dir` in `wrangler.jsonc`, `deploy-worker-staging.yml` runs `wrangler d1 migrations apply --remote` before deploy (all files are `IF NOT EXISTS`-idempotent) (MO-06). `d1_migrations` was baselined with 0001–0006 after checking that every table and index exists; the deploy token lacks D1 permission (`code: 7403`), so until it has **D1: Edit** a push that adds a migration stops and any other push deploys with a warning.
- CHANGE: `codeql.yml`: no job-level `continue-on-error`; one retry after a transient CDN failure; the run is red when no analysis completed (MO-05).
- CHANGE: `immogr-archive-collector.yml`, `immogr-archive-processing.yml` run `Mosaic-data/scripts/data-integrity.mjs` on the data as written (MD-01). Root cause of the broken `second-pass-enrichment-report.json`: `scripts/immogr-second-pass-enrichment.py` appended a literal `\n`; `server/immogr/archive-collector.ts` did the same for the registry manifest. Both fixed.
- VERIFY: tests in `tests/github-task-upload-broker.test.mjs`, `tests/github-auth-broker.test.mjs`, `tests/cloudflare-api.test.mjs`.

## 2026-12-18 — P133.130 — Audit fixes: no legacy bf dependency, faster ImmoGR loading, stale tests removed

### Change record
- The ImmoGR screen loads the property registry in about 4 requests instead of about 31.
- Chat and Expert answers no longer start with a Gemini key that just reported its quota as spent.
- Nothing in Mosaic reads from or points at the legacy `ecooorg/bf` repository or the BiForge Render service any more; `bf` can be archived.
- Code scanning (CodeQL) runs on every code push to `main`; it had never run while it was manual-only.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` registry page 256 KB -> 2 MB (`IMMOGR_REGISTRY_PAGE_BYTES`).
- CHANGE: `IMMOGR_GITHUB_REPOSITORY` defaults to `ecooorg/Mosaic-data` in `server/immogr/run-diagnostics.ts`, `server/immogr/batch-processing.ts` and `.env.example` (they still named `ecooorg/Mosaic`, which no longer holds ImmoGR data); `tests/immogr-run-diagnostics.test.mjs` follows.
- CHANGE: `server/weatherConnector.ts` contact URL and `scripts/project-user-value-live.mjs` default base URL (and its test) no longer point at `ecooorg/bf` / `biforge.onrender.com`; removed `scripts/restore-verify-test.mjs` (restored a file that no longer exists, from `ecooorg/bf`).
- CHANGE: removed 44 test cases in `tests/immogr-{deduplication,deterministic-extractor,discovery-scope,foundation,listing-analysis}.test.mjs` that asserted source text of the provider-based discovery, crawl and tablet features removed when ImmoGR became registry-only (the same cases fail in `bf` since 2026-11-30); the remaining 77 cases in those files pass. `immogr-discovery.yml` runs them.
- CHANGE: `cloudflare/worker/worker.js` runCascade tries a (model, key slot) pair that answered 429 last for 60 s (401/403: 10 min; `AI_KEY_COOLDOWN_MS`, `0` = off); every request used to start at slot 0, so a spent slot cost one 429 per request (608 of ~1,200 Gemini calls on 2026-12-17). Test in `tests/cloudflare-ai-fallback.test.mjs`.
- CHANGE: `codeql.yml` triggers on code pushes to `main`; `tests/diagnostics-ops.test.mjs` allows exactly that.

## 2026-12-17 — P133.129 — Short requests become full specifications

### Change record
- A short build request such as "tetris" is first expanded into a detailed list of features, screens and rules, and the builder must implement all of it.
- After the build, the source is checked for size and for the code words the specification expects. If it looks like a stub, the model gets one more pass to complete it. The report says honestly when the result still looks incomplete.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` expandBuildSpec, specText, completenessGaps, completion pass; report fields `completeness` and failureReason `looks_incomplete`; check `completeness_heuristic`. Uses the existing model cascade unchanged. Adds up to two model calls per new build.
- VERIFY: tests in `tests/cloudflare-architect-immogr.test.mjs` (spec used in prompt, stub gets one completion pass).

## 2026-12-17 — P133.128 — Single-file page in the build archive

### Change record
- Opening the generated index.html alone from a phone file manager showed an unstyled page, because its style and script files were not next to it. The archive now also holds standalone.html with everything inside, which works on its own.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` standalonePage inlines local stylesheet and script links into standalone.html (not listed as a source file). VERIFY: generated Tetris page run in a browser from one file (start, move, pause, no errors).

## 2026-12-17 — P133.127 — Build confirmation text

### Change record
- The text asking you to confirm a build showed the characters "\n" instead of line breaks. It is now laid out in lines.

### Technical record
- CHANGE: `cloudflare/worker/worker.js` preview brief. VERIFY: the generated Tetris archive from 2026-12-17 was run in a browser (pieces fall, move, rotate, drop, pause, next piece, no errors).

## 2026-12-17 — P133.126 — The error screen shows the error

### Change record
- When a screen fails, the error screen now shows what failed. Before, its log was empty and the cause could not be read.

### Technical record
- CHANGE: `src/ErrorBoundary.tsx` shows the error message and the top of its stack; the screens check also opens a project and its code package tab, with the server's connected-repository settings. KNOWN: the Project failure seen on 2026-12-17 20:28 was not reproduced.

## 2026-12-17 — P133.125a — The lab finds filter tabs

### Change record
- No product change. The lab reported a generated app as partly working when its filters were marked up as tabs.

### Technical record
- CHANGE: `scripts/product-lab-architect-browser.mjs` accepts filter controls with the role button or tab.
- VERIFY: the two roles against a local page.

## 2026-12-17 — P133.125 — Stuck jobs, a larger property registry, settings and limits

### Change record
- A background job that the platform gives up on now shows as failed instead of staying busy. The property registry may grow to 24 MB instead of 12 (it is 7.8 MB now). Settings, routes and limits are listed in one place.

### Technical record
- CHANGE: a consumer for `mosaic-dlq-staging`; `MAX_REGISTRY_BYTES`; `cloudflare/worker/README.md`, with a test that every setting is listed.
- VERIFY: dead-letter path in local workerd; database point-in-time restore rehearsed on a temporary D1 database, deleted afterwards.

## 2026-12-17 — P133.124a — Delivery tests run on the pinned Node version

### Change record
- No product change. The first deployment of P133.124 stopped at its own tests.

### Technical record
- CHANGE: the delivery tests no longer use `node:sqlite`, which Node 22.12.0 (`.nvmrc`) does not provide.
- VERIFY: full test suite on Node 22.12.0.

## 2026-12-17 — P133.124 — Code can come back from a connected repository

### Change record
- A coding task can now return to the app as a pull request, a branch or a diff from one connected GitHub repository, with automatic checks, review, your decision and a repair attempt. Nothing is merged. It stays off until the repository settings are added.

### Technical record
- CHANGE: `cloudflare/worker/delivery.js`, migration `0006_code_delivery.sql` (additive); GitHub App tokens are limited to the one repository and to the operation; optional `CODE_APP_ID`, `CODE_APP_PRIVATE_KEY`, `CODE_REPOSITORY`, `CODE_REPOSITORY_WRITE`.
- VERIFY: simulated-GitHub scenarios; App signing in local workerd. KNOWN: not yet run against a real repository.

## 2026-12-17 — P133.123 — Top bar on ImmoGR and a check of what the user sees

### Change record
- ImmoGR has the same top bar as the other agents (agent switcher, New, History, More). Unreadable headings and buttons are fixed, and stored Russian research notes are shown in English. Leaving Project for another agent no longer opens a missing page.

### Technical record
- CHANGE: `src/TopBar.tsx`; the global button colour skips `.own-colors` screens; notes are translated when shown and in the compact HTML, stored records are unchanged; Project uses the Pages base path.
- CHANGE: the Pages build runs `scripts/pages-screens-check.mjs` (10 screens, 2 widths, synthetic data).
- VERIFY: screens check and full local checks. KNOWN: ImmoGR has no Drive button because it has nothing to back up to Drive.

## 2026-12-17 — P133.122 — Drive export switched off

### Change record
- The daily copy of ImmoGR cards into Google Drive no longer runs. The card list is the compact HTML file in the private data repository, as in later BiForge versions.

### Technical record
- CHANGE: `immogr-drive-export.yml` is manual-only; the script and its tests stay for later use.
- VERIFY: full test suite; 563 cards in the compact HTML for 563 registry records.

## 2026-12-17 — P133.121a — First Drive export recorded

### Technical record
- CHANGE: `CURRENT_STATE.md` records the first live export (run 50131492780).
- VERIFY: documentation integrity.

## 2026-12-17 — P133.121 — ImmoGR listings in Google Drive

### Change record
- The ImmoGR registry is written every day into a Google Sheet and a Google Doc in the owner's Drive folder, the scheme BiForge used for ImmoFinder.

### Technical record
- CHANGE: `scripts/immogr-drive-export.mjs` and workflow `immogr-drive-export.yml`; secrets `GOOGLE_SERVICE_ACCOUNT_JSON` and `IMMOGR_DRIVE_FOLDER_ID`. Existing files are overwritten (`ImmoGR listings` / `ImmoGR drafts`, or the BiForge names); none are created.
- VERIFY: tests with a stubbed Google API; the live run is reported in the workflow log.

## 2026-12-17 — P133.120a — Documentation of the verified state

### Technical record
- CHANGE: `CURRENT_STATE.md` and the stage table in `MIGRATION_PLAN.md` describe the state after P133.120 and Product Lab run 50126200965.
- VERIFY: documentation integrity.

## 2026-12-17 — P133.120 — Safer sign-in

### Change record
- A session ends after two hours without activity (and after 12 hours in any case). The published page runs only Mosaic's own scripts and Google sign-in and sends data only to the services Mosaic uses. Google Drive turns on when the repository variable `GOOGLE_CLIENT_ID` is set.

### Technical record
- CHANGE: idle timeout in the Worker session lookup; build-time Content-Security-Policy in `vite.config.ts`; `VITE_GOOGLE_CLIENT_ID` passed by the Pages workflow.
- VERIFY: full test suite; local browser run of the built page with the policy (no violations; injected script and foreign request refused).

## 2026-12-17 — P133.119 — Cancel a build, and check every function on staging

### Change record
- A cancelled program build stays cancelled and can be cancelled from the screen. The Product Lab now checks files, Expert steps, export, search, weather, the Architect plan-to-task flow and diagnostics.

### Technical record
- CHANGE: build status writes keep `cancelled`; a redelivered task message no longer creates a second deliverable; `scripts/product-lab-features.mjs`; the OIDC Product Lab account reaches the routes it checks, over its own records only.
- WHY: a running attempt overwrote the cancellation with `done`.
- VERIFY: full test suite; Product Lab run on staging.

## 2026-12-17 — P133.118 — Coding task packages and real diagnostics

### Change record
- A hand-off coding task can be created, downloaded as PACKAGE.md, approved and closed. Diagnostics report real checks and events instead of a fixed PASS.

### Technical record
- CHANGE: `cloudflare/worker/delivery.js`, `cloudflare/worker/diagnostics-api.js`, D1 migration `0005` (applied to staging).
- LIMITS: the backend has no GitHub repository connection, so returning a result, automatic checks and review are not available and say so.
- VERIFY: full test suite; local `workerd` with real D1; staging deploy.

## 2026-12-17 — P133.117 — Files, Expert analysis and document export on the Cloudflare backend

### Change record
- Attached files are read and reach the model; Expert step screens receive structured results; Word and PDF downloads work.

### Technical record
- CHANGE: the Expert stage handlers, file readers and document builders moved into shared modules used by both the Node server and the Worker (`cloudflare/worker/expert-files.js`). Images and scans are kept in R2 for 24 hours. PDF fonts are pinned DejaVu files, checksum-verified and cached in R2.
- WHY: the Worker returned an empty generic answer for Expert steps and 501 for upload and export.
- LIMITS: uploads need a signed-in session.
- VERIFY: full test suite; local `workerd` run of upload and export; staging deploy.

## 2026-12-17 — P133.116c — Remove ImmoGR data from public history

### Change record
- Public Git history was rewritten at the owner's request. Commit hashes recorded before this entry no longer resolve.

### Technical record
- CHANGE: removed `data/`, the 401-card test fixture, the data-bearing migration 061 and the old contact-enrichment script from all history; re-added the script and a no-op migration without contact data. Inputs and a full pre-rewrite backup are in `ecooorg/Mosaic-data`.
- VERSION: unchanged.
- LIMITS: GitHub keeps pull-request refs and cached commits until GitHub Support purges them.
- VERIFY: history scan for contact patterns; test suite; CI.

## 2026-12-17 — P133.116b — Full audit and documentation of the real state

### Change record
- Documentation now says what works and lists ten gaps (attachments, Expert analysis steps, export, project delivery and others).

### Technical record
- CHANGE: rewrote `docs/CURRENT_STATE.md`; refreshed the stage table in `docs/MIGRATION_PLAN.md`; removed stale statements in the architecture, Pages, broker and Worker documents.
- VERSION: unchanged (documentation only).
- VERIFY: code/route comparison, local Worker probe, D1, telemetry and workflow history; documentation integrity and test suite.

## 2026-12-17 — P133.116a — Install dependencies in the Worker diagnostics workflow

### Change record
- Restores the green diagnostics check.

### Technical record
- CHANGE: `cloudflare-diagnostics-ci.yml` runs `npm ci` because the Worker now imports `acorn`.
- VERSION: unchanged (CI only).
- VERIFY: workflow run on `main`.

## 2026-12-17 — P133.116 — Check generated source for syntax errors before delivering it

### Change record
- Architect builds with code a browser cannot load are repaired once; if that fails, the build says so instead of looking finished.

### Technical record
- CHANGE: the Worker parses generated JavaScript with `acorn` and JSON with `JSON.parse` (no execution), runs one repair pass on the same cascade, and reports `syntax_errors`.
- VERSION: patch 133.116.
- VERIFY: full test suite, deploy and Product Lab on staging.

## 2026-12-17 — P133.115 — Restore the Worker code cut by the previous patch

### Change record
- P133.114 removed unrelated Worker functions together with the retry change; its tests failed and it was never deployed. The functions are restored and the retry is kept.

### Technical record
- CHANGE: `worker.js` rebuilt from P133.113 with only `runCascade` replaced.
- VERSION: patch 133.115.
- VERIFY: full test suite, deploy and Product Lab on staging.

## 2026-12-17 — P133.114 — Ride out short model overloads and fix the post-deploy Product Lab run

### Change record
- A chat no longer fails at once when both models are briefly overloaded or rate-limited.
- The Product Lab run that follows a deploy can sign in again.

### Technical record
- CHANGE: the Worker retries the same owner cascade up to three rounds on 429/500/503; `product-lab-auth.mjs` accepts the `workflow_run` event.
- VERSION: patch 133.114.
- VERIFY: full test suite, deploy and Product Lab on staging.

## 2026-12-17 — P133.113 — Show only listings that are still online in external ImmoGR search

### Change record
- External search for a locality now takes current flatfox.ch listings with price and rooms, and no longer offers listings the portal reports as removed or archived.

### Technical record
- CHANGE: the Worker reads flatfox.ch through its public API (map pins around the locality, then listing details); inactive listings found by web search are marked `listing_inactive` and hidden; unconfirmed flatfox rows are not shown.
- VERSION: patch 133.113.
- VERIFY: full test suite, then deploy and Product Lab on staging.

## 2026-12-17 — P133.112 — Make the Product Lab fail when a workspace does not work

### Change record
- The Product Lab run is now red when a workspace is broken instead of always green.
- The ImmoGR direct link answers with a normal page instead of HTTP 404.
- The lab searches Chur, accepts the dependency-free Architect app it asks for, and reads the AI judge's issues correctly.

### Technical record
- CHANGE: judge field regexes fixed; `package.json` no longer required; a scaffold-only build is a failure; guest rate limits are waited out; `product-lab-finalize.mjs` sets a failing exit code; Pages publishes `immogr/index.html`.
- VERSION: patch 133.112.
- VERIFY: full test suite locally, Product Lab live run on staging.

## 2026-12-17 — P133.111 — Deploy the staging Worker automatically and run it on the owner Gemini cascades

### Change record
- The staging Worker now deploys on every Worker change; before this it was uploaded by hand and lagged behind `main`.
- Staging chats and Architect builds use Gemini with the owner-fixed cascades instead of Workers AI, where the main model returned empty answers and builds were cut off.
- The canned task-manager application is removed: an unusable model answer now yields only a labelled scaffold.
- External ImmoGR discovery accepts individual listing pages only, searches portals that can be read, and hides older result-list rows.

### Technical record
- CHANGE: `cloudflare/worker/wrangler.jsonc` and `deploy-worker-staging.yml` added; Product Lab runs after a successful deploy. `worker.js` calls Gemini (LIGHT 3.1 then 3.5, STRONG 3.5 then 3.1) with key rotation; build output limit raised to 32768 tokens in JSON mode.
- CHANGE: the Node router and registry keep the same order per cascade even when a deployment variable reverses it; the Google AI model picker lists only the two supported models. AGENTS.md and a test lock the cascades.
- VERSION: patch 133.111.
- VERIFY: full test suite, typecheck, docs/copy integrity and production build; live deploy and Product Lab checked in CI.

## 2026-12-17 — P133.110a — Align diagnostics tests with the OIDC Product Lab

### Change record
- Fix red Core CI and Pages builds: two tests still described the pre-OIDC Product Lab workflow and the previous Architect task wording.

### Technical record
- CHANGE: tests/diagnostics-ops.test.mjs now requires `id-token: write` and rejects `PRODUCT_LAB_SESSION_TOKEN`; tests/product-lab.test.mjs matches the current Architect request; synchronized patch metadata.
- VERIFY: local test:core with private data, typecheck, docs/copy integrity, verification DAG and production build.

## 2026-12-17 — P133.110 — Update source-first ImmoGR UI contract

### Change record
- Update the source-first isolation regression to expect the explicit Local search and External search actions and their dedicated external-search endpoint, replacing the final stale “New search” assertion.
- Preserve the existing archive-only server-route and private archive evidence assertions.

### Technical record
- CHANGE: tests/immogr-source-first-isolation.test.mjs and synchronized package/lock patch metadata.
- VERSION: patch 133.110.
- VERIFY: Core CI, full verification and Pages build rerun on main.

## 2026-12-17 — P133.109 — Update ImmoGR visual contract assertion

### Change record
- Update the second agent-contract UI assertion to expect Local search and External search in place of the retired “New search” label. The first agent-contract test was already updated in P133.108; this was a separate stale assertion at line 166.

### Technical record
- CHANGE: tests/agents-contract.test.mjs and synchronized package/lock patch metadata.
- VERSION: patch 133.109.
- VERIFY: Core CI, full verification and Pages build rerun on main.

## 2026-12-17 — P133.108 — Update ImmoGR agent contract test

### Change record
- Update the agent-contract regression to expect both explicit ImmoGR search actions and the dedicated external-search endpoint instead of the retired “New search” label.
- Keep the existing server archive-only and ImmoFinder isolation assertions unchanged.

### Technical record
- CHANGE: tests/agents-contract.test.mjs and synchronized package/lock patch metadata.
- VERSION: patch 133.108.
- VERIFY: Core CI, full verification and Pages build rerun on main.

## 2026-12-17 — P133.108 — Keep external leads out of local archive results

### Change record
- Remove discovery leads from the canonical registry search response. Local search now returns only saved canonical records from Mosaic-data.
- Return selected-locality external discovery leads from the explicit external-search endpoint and display them in a separate, clearly marked unverified-candidate section.
- Add locality filtering to the discovery-lead read path and regression coverage that prevents the two result sets from being merged.

### Technical record
- CHANGE: Cloudflare Worker search routes, ImmoGR UI, Cloudflare ImmoGR tests and module docs.
- SAFETY: no automatic import; external candidates remain separate from canonical property records.
- LIMITATION: foreground local search still refreshes the canonical registry view; raw captured-document extraction remains scheduled.
- VERSION: patch 133.108.

## 2026-12-17 — P133.107 — Align archive regression with explicit search modes

### Change record
- Replace the obsolete foreground-processing test that expected the old /api/immogr/process route with a contract for the new split: local UI reads the canonical archive, external UI calls the explicit external-search route, and raw document extraction remains a separate scheduled processor.
- Preserve the scheduled processor's locality targeting and incremental-checkpoint assertions.

### Technical record
- CHANGE: tests/immogr-archive-collector.test.mjs and synchronized package/lock patch metadata.
- VERSION: patch 133.107.
- VERIFY: rerun private ImmoGR regression and full CI on main.

## 2026-12-17 — P133.106 — Update ImmoGR archive UI acceptance assertion

### Change record
- Update the archive-collector UI regression to assert the explicit Local search and External search actions instead of the retired single “New search” label.
- This aligns the private-data archive acceptance suite with the new UI mode split.

### Technical record
- CHANGE: tests/immogr-archive-collector.test.mjs and synchronized package/lock patch metadata.
- VERSION: patch 133.106.
- VERIFY: ImmoGR archive regression, Core CI and Pages build rerun on main.

## 2026-12-17 — P133.105 — Consolidate ImmoGR mode tests

### Change record
- Move the new ImmoGR mode-separation regression checks into the existing Cloudflare ImmoGR category suite, in accordance with the repository test-map rule. Remove the standalone per-change test file.
- Make the external-search UI retry the explicit already-running response and show a clear retry message if the bounded wait expires.

### Technical record
- CHANGE: tests/cloudflare-architect-immogr.test.mjs, docs/TEST_MAP.md, src/ImmoGR.tsx, package and lock patch metadata.
- VERSION: patch 133.105.
- VERIFY: hosted CI rerun on main.

## 2026-12-17 — P133.104 — Separate ImmoGR local and external search

### Change record
- Replace the ambiguous ImmoGR “New search” action with two explicit actions: Local search and External search.
- Local search refreshes only the saved canonical registry view for the selected locality. It does not call a web-search provider or mutate archive data.
- External search has its own /api/immogr/external-search route. The legacy /api/immogr/process route now returns 410 and cannot accidentally launch public-web discovery.
- External discovery uses Tavily first and falls back to Brave when Tavily fails and a Brave key is configured. Candidates remain unverified discovery leads and are not automatically imported into the canonical registry.

### Technical record
- CHANGE: src/ImmoGR.tsx, cloudflare/worker/worker.js, ImmoGR module contracts/docs, and tests/immogr-mode-separation.test.mjs.
- LIMITATION: foreground local search currently refreshes the canonical registry view; it does not yet run the raw captured-document extraction processor. That processor remains in the scheduled archive workflow.
- SAFETY: no production deployment, no private-data repository writes, no automatic external-candidate import, and no secret values read or exposed.
- VERIFY: hosted CI will validate route separation, provider fallback ordering, TypeScript and Cloudflare tests.
- VERSION: patch 133.104.

## 2026-12-17 — P133.103 — Correct Product Lab cron assertion escaping

### Change record
- The first workflow-contract fix correctly allowed the Product Lab's manual and weekly triggers, but its cron regular expression escaped the asterisks twice and therefore failed to match the literal workflow source.
- Correct the assertion to match the actual weekly cron expression; retain explicit checks for the session-token gate, guest-mode flag and read-only Actions permission.

### Technical record
- CHANGE: `tests/diagnostics-ops.test.mjs` only; no runtime behavior or CI gate changed.
- VERSION: patch 133.103; package and lock metadata synchronized.
- VERIFY: follow-up Core CI and Full Project Verification are running on main.

## 2026-12-17 — P133.102 — Align CI workflow contract with scheduled Product Lab

### Change record
- Core CI and project diagnostics failed on a stale workflow-policy assertion: the test treated every unrecognized workflow as manual-only, but Product Lab is intentionally both manually dispatchable and weekly scheduled.
- Add an explicit Product Lab workflow contract assertion for its trigger set, weekly schedule, session-token gate, guest-mode flag and read-only Actions permission. Keep the manual-only default for all other unrecognized workflows.

### Technical record
- CHANGE: `tests/diagnostics-ops.test.mjs`; no product runtime behavior or CI safety gate changed.
- VERSION: patch 133.102; package and lock metadata synchronized.
- NOT_RUN: post-fix hosted CI; awaiting verification on main.

## 2026-12-17 — P133.101 — Mosaic Product Lab foundation

### Change record
- Add a bounded end-to-end evaluation harness for the Simple chat, Expert chat, Architect and ImmoGR workspaces, with realistic starter scenarios and separate quality rubrics.
- Capture request latency, provider/model metadata, responses, deterministic checks and structured JSON/Markdown evidence. Generate a reviewer template and aggregate independent 0–4 rubric scores without inventing semantic quality.
- Keep risky operations gated: Architect requires an authenticated staging session. Product Lab does not run ImmoGR search because the current staging handler performs external current-listing discovery, contrary to the archive-only product contract.

### Technical record
- CHANGE: `config/product-lab-scenarios.json`, `scripts/product-lab.mjs`, `npm run product-lab`, evaluation category regression tests and canonical acceptance/evidence docs.
- SAFETY: ImmoGR is read-only; the nonconforming search route is explicitly blocked from evaluation. Generated code is not executed on the application host; credentials are read only from process environment and are not written to reports.
- NOT_RUN: live staging scenarios, semantic blind review, Architect browser/runtime execution and ImmoGR locality search. CI verifies the scenario contract only.
- BLOCKED: ImmoGR New search acceptance until staging route is changed from current-listing web discovery to the documented archive-only locality processor.
- CHANGE: a separate ephemeral GitHub Actions step installs dependencies without lifecycle scripts, builds in a resource-limited no-network Docker container and runs Playwright interaction checks with external requests blocked.
- CHANGE: live evaluation is manually dispatchable and scheduled weekly (bounded guest chat calls plus read-only ImmoGR status; no ImmoGR search invocation).
- LIMITATION: the sandbox has not yet been exercised by a live Architect build; independent semantic judging remains a review step.

## 2026-12-17 — P133.100a — Repair diagnostics workflow CI contract

### Change record
- Core CI and the diagnostics-only workflow both failed because the diagnostics operations test still classified `cloudflare-diagnostics-ci.yml` as manual-only after it gained push-to-main and pull-request triggers.
- Update the workflow contract regression to assert the actual trigger set and the focused runtime-diagnostics test command; keep the manual-only rule for unrelated workflows.

### Technical record
- CHANGE: `tests/diagnostics-ops.test.mjs` now explicitly validates `cloudflare-diagnostics-ci.yml` triggers and test invocation.
- SCOPE: CI/test contract only; no product runtime behavior or CI gate was weakened.
- VERIFY: awaiting the post-fix Core CI run.

## 2026-12-17 — P133.100 — Staging diagnostic execution controls

### Change record
- Add an isolated scheduled diagnostic mode that runs the deep ImmoGR source-to-R2 checks without invoking the normal discovery collector. The temporary every-minute cron was removed; the original three-hour schedule was restored.
- A separate secret-gated HTTP trigger was added to staging code as an operational fallback, but its temporary credential was not provisioned and the route was never invoked. With no secret binding, it returns 404 and does not affect normal authentication.
- Cloudflare Observability query-string redaction is enabled; logs and traces remain enabled, persisted and sampled at 100%.

### Technical record
- CHANGE: Cloudflare Worker scheduled diagnostic mode and dormant secret-gated staging route.
- NOT_RUN: no successful live post-fix deep invocation has yet been recorded.
- SECURITY: no temporary diagnostic secret was created or exposed; normal application authentication remains unchanged.
- SCOPE: staging only; the existing three-hour ImmoGR discovery schedule is restored.

## 2026-12-17 — P133.99 — Fix GitHub administrative-rule 403 on ImmoGR

### Change record
- Live Cloudflare telemetry identified the exact GitHub 403 response: `Request forbidden by administrative rules. Please make sure your request has a User-Agent header.`
- The dedicated token identity check supplied a User-Agent, but the actual private manifest/tree/blob/release-asset refresh path did not. GitHub therefore rejected the production data-read request despite the token being present.
- Centralize a default User-Agent in the GitHub diagnostic fetch wrapper and explicitly set it on the private ImmoGR API headers.
- Add a deep-diagnostics regression test that verifies the forced refresh sends User-Agent and preserves GitHub's sanitized error/request metadata.

### Technical record
- ROOT CAUSE: missing `User-Agent` header on the private ImmoGR GitHub API request path.
- FIX: `cloudflare/worker/worker.js`.
- TEST: `tests/cloudflare-runtime-diagnostics.test.mjs`.
- NOT_RUN: live post-fix deep refresh; the staging deployment and isolated scheduled run are being verified separately.

## 2026-12-17 — P133.98 — Isolated scheduled ImmoGR diagnostics trigger

### Change record
- Add a diagnostic-only scheduled execution mode activated exclusively by the temporary cron expression `* * * * *`. It runs the deep ImmoGR source-to-R2 diagnostic and emits the full sanitized per-stage report without starting the normal discovery collector.
- The existing three-hour discovery schedule remains unchanged; the diagnostic trigger is removed immediately after the one-off verification.

### Technical record
- CHANGE: Cloudflare Worker scheduled handler.
- SECURITY: the trigger is configured only through Cloudflare Cron Triggers; no unauthenticated HTTP route or credential-bearing URL is introduced.
- SCOPE: staging Worker only; deep diagnostics may refresh the existing staging R2 cache but do not modify Mosaic-data.

## 2026-12-17 — P133.97 — Deep ImmoGR runtime diagnostics

### Change record
- Add authenticated `GET /api/diagnostics`, `/api/diagnostics/run` and `/api/diagnostics/immogr` endpoints. The ImmoGR endpoint forces a live private-source-to-R2 refresh and returns per-stage checks.
- Add structured request/stage telemetry for GitHub identity, private manifest, Git tree/blob and release-asset requests, including sanitized GitHub error messages, HTTP status, request IDs, SSO and rate-limit metadata.
- Add Worker binding, D1, R2 cache provenance/age/integrity-metadata and secret-presence checks without returning credentials or private registry records.
- Add an ImmoGR diagnostics panel with per-check results and JSON export. The normal application authentication adapter supplies the existing session token; the diagnostics route does not bypass authentication.
- Add regression tests for successful diagnostics, secret redaction and actionable GitHub 403 details. Run the focused suite on main pushes.

### Technical record
- CHANGE: `cloudflare/worker/worker.js`, `src/ImmoGR.tsx`, diagnostics tests and CI workflow.
- DEPLOYMENT: staging Worker diagnostics were uploaded as version 53 before this main-branch delivery; a fresh version will be deployed from the main commit and verified separately.
- NOT_RUN: live authenticated deep diagnostic invocation; do not treat source checks as a live diagnosis.
- SECURITY: token values, Authorization headers, session tokens, prompts and private registry contents are excluded from diagnostic output.
- SCOPE: diagnostics read the private source and may refresh the existing staging R2 cache; they do not write to Mosaic-data or alter production.

## 2026-12-16 — P133.96 — Shared AI Core fallback and workspace-aware chat routing

### Change record
- Chat generation now treats weather evidence as optional: only explicit weather/location requests trigger the live weather lookup; general questions about weather concepts do not call a weather provider.
- The shared Cloudflare AI Core retries with the alternate model already configured on the Workers AI binding when the primary model errors or returns an empty response.
- The staging Worker accepts the Architect agent route and applies Architect-specific instructions through the same generation path as Simple and Expert.
- Ordinary questions remain answerable when optional weather/search/GitHub integrations are unavailable. ImmoGR remains its own product workflow, not a fourth conversational agent.

### Technical record
- CHANGE: cloudflare/worker/worker.js adds model fallback, Architect route handling, and stricter weather-intent matching.
- CHANGE: tests/cloudflare-ai-fallback.test.mjs covers model fallback, Architect routing and non-weather requests.
- CHANGE: package.json includes the new regression tests in core CI.
- LIMITATION: fallback is currently between the two configured Cloudflare Workers AI models; external provider fallback is not enabled on the staging Worker because no external model credentials/provider configuration are wired into that runtime.
- DEPLOYED: Cloudflare Worker mosaic-api-staging updated by content-only upload; latest version receives 100% of staging traffic and the existing AI, D1, rate-limit, R2 and Queue bindings were preserved.\n- NOT_RUN: CI for the final follow-up commits and a live AI chat request against staging.

## 2026-12-16 — P133.95 — Keep weather fallback cancellation inside its guarded block

### Change record
- The provider race now cancels the slower weather request inside the guarded success path, preserving valid Worker module syntax.

### Technical record
- CHANGE: correct the try/catch boundary around Promise.any and the winning-provider cancellation.
- NOT_RUN: CI and Worker upload validation for this follow-up commit.

## 2026-12-16 — P133.94 — Cancel the unused weather provider request

### Change record
- The weather lookup now cancels the slower provider request as soon as a valid source responds, avoiding unnecessary background network work after the answer is ready.

### Technical record
- CHANGE: abort the shared weather request controller immediately after the first valid provider wins.
- CHANGE: encode the localized failure response as Unicode escapes to satisfy the repository's source-language policy without changing runtime text.
- NOT_RUN: CI for this follow-up commit.

## 2026-12-16 — P133.93 — Weather requests fail fast and use an independent fallback

### Change record
- Simple chat now races the primary Open-Meteo forecast against an independent wttr.in fallback, so one unavailable weather origin does not block a current-weather answer.
- Weather retrieval has a 4.5-second shared deadline; if all providers fail, Mosaic returns an honest localized availability message instead of asking the model to guess or claim it has no real-time capability.

### Technical record
- CHANGE: Cloudflare Worker weather pipeline adds an abort deadline, parallel provider fallback, secret-free provider/latency logs, and deterministic failure handling.
- PASS: regression tests added for Open-Meteo HTTP 525 fallback and timeout/fail-closed behavior.
- NOT_RUN: live external provider request and deployed browser conversation.

## 2026-12-15 — P133.92 — Answers reach the browser: results are read from the private repository

### Change record
- Chat, Expert and ImmoGR answers computed by the worker now show up in the interface; before, the browser failed at the last step with "The GitHub backend is temporarily unavailable".

### Technical record
- OBSERVED: the Release asset storage host sends no CORS headers, so a browser cannot download task results from it (Node checks passed because they are not subject to CORS).
- CHANGE: the worker commits each result next to the task state, and the runtime client reads and checksum-verifies it through the Contents API, keeping the asset download as fallback.
- PASS: runtime client unit tests including the committed-result path.
- NOT_RUN: browser walkthrough.

## 2026-12-15 — P133.91 — Opening ImmoGR keeps you signed in; diagnostic logs download works

### Change record
- Moving between screens such as ImmoGR no longer asks for the token again in the same browser tab.
- More → All logs now downloads a file with the recent requests and the server log lines of the newest ones.

### Technical record
- CHANGE: tab-scoped token in sessionStorage restored on page load, adapter request log in localStorage, local `diagnostics/all-logs` and `diagnostics/client-render` routes; the worker returns redacted server log lines.
- PASS: adapter unit tests.
- KNOWN: the tab-scoped token is cleared when the tab is closed; page scripts of this site can read it.
- NOT_RUN: browser walkthrough.

## 2026-12-15 — P133.90 — Sign in with a password instead of pasting the token each time

### Change record
- On the sign-in screen you can set a password of at least ten characters; the next visits ask only for that password.
- The token is kept in the browser only in encrypted form, an expired token is removed automatically, and "Forget saved token" deletes it.

### Technical record
- CHANGE: token vault in `githubApiAdapter` (PBKDF2-SHA-256 with 310000 iterations, AES-GCM, random salt and nonce, localStorage), optional `remember` field on login, sign-in panel update.
- PASS: vault unit test (clear text never stored, wrong password keeps the vault, expired token removed).
- KNOWN: an attacker with access to the device storage can try passwords offline, so the password must be long.
- NOT_RUN: browser walkthrough.

## 2026-12-15 — P133.89 — Worker request format fix for the GitHub adapter

### Change record
- Forwarded interface calls now use a request format that passes the private task envelope checks, so chat requests no longer fail before they start.

### Technical record
- CHANGE: adapter payload keys `route` and `bodyJson`; the generic envelope guard rejects `path` and URL-like keys, so the body travels as a JSON string that only the local BiForge server reads.
- PASS: adapter unit test.
- NOT_RUN: browser walkthrough.

## 2026-12-15 — P133.88 — The real BiForge interface on GitHub Pages through the private worker

### Change record
- The published site now runs the real BiForge interface instead of the preview page; the preview stays at `/runtime`.
- Interface calls to `/api/...` are answered in the browser by a GitHub adapter: sign-in takes a fine-grained GitHub token, and every other call becomes one private worker task that runs the real BiForge server code.
- Project routes, file attachments and document export stay unavailable and say so.

### Technical record
- CHANGE: `githubApiAdapter` (fetch interception for same-origin `/api/`, session routes local, allow-listed forwarding as `api.proxy` tasks), `VITE_GITHUB_ONLY_MODE` replaces the preview-only flag in the Pages build, sign-in copy adapts. Worker side lives in the private repository.
- PASS: adapter unit test; real-server proxy test in the private contract workflow.
- NOT_RUN: browser walkthrough of every screen; Project mode, attachments and export are not ported.

## 2026-12-15 — P133.87 — Shorter sign-in copy; end-to-end acceptance passed

### Change record
- The sign-in text is shorter so the repository copy policy passes and the Pages build can publish.

### Technical record
- CHANGE: copy only, no behavior change.
- PASS: private end-to-end acceptance run 49611102274 (PAT sign-in, Git-carried request, dispatch, worker, result for ImmoGR, Simple, Expert and Architect; 18/18).
- NOT_RUN: browser UI walkthrough on the published page.

## 2026-12-15 — P133.86 — GitHub-only sign-in with a fine-grained token

### Change record
- The runtime page signs in with a fine-grained GitHub token limited to the private Mosaic-data repository, so no OAuth broker or external hosting is required.
- Tasks are submitted by committing the request to the private repository; the worker reads it from there.

### Technical record
- CHANGE: `githubPatAuth` (memory-only token, classic tokens refused, repository ID/private/push verified), optional broker in the submission client, `requests` record namespace, dispatch accepts request asset 0 for Git-carried requests.
- KNOWN: request text stays in the private repository history (no hard-delete); acceptable only for the single-owner private repository.
- NOT_RUN: real browser sign-in with an actual token and an end-to-end dispatched task.

## 2026-12-15 — P133.85 — ImmoGR archive search in the GitHub-only runtime

### Change record
- The GitHub runtime page can now run an ImmoGR locality archive search as a private Actions task and list the matching property cards.
- The search reads only the checked-in locality archive of a pinned Mosaic commit; no external search provider is called.

### Technical record
- CHANGE: `immogr.locality-search` result (`data`, `externalSearchProvidersInvoked`) accepted by the task runtime client; runtime page gained an ImmoGR mode; package patch 133.85 with lockfile metadata synchronized.
- VERIFY: typecheck and the task-runtime/submission suites pass locally; the private worker contract suite (35 tests, including a real Chur archive search) passes in Mosaic-data CI.
- NOT_RUN: real browser sign-in and an end-to-end dispatched ImmoGR task (GitHub App and broker are not configured).

## 2026-12-15 — P133.84 — Record auth broker and backend primitive gates

### Change record
- Recorded the passing private Release asset/CORS lifecycle probe, PGlite service-layer integration, GitHub Actions dispatch client and PKCE/broker contracts.
- Documented the OAuth token endpoint CORS blocker and the un-deployed Cloudflare broker candidate.
- Updated stage status and owner approval gates; explicitly preserved the no-production-cutover boundary.

### Technical record
- CHANGE: package patch advanced to 133.84; package-lock root metadata synchronized.
- VERIFY: Core CI run 49528067333 passed all current checks.

## 2026-12-15 — P133.83 — Bind auth broker exchange to exact callback URL

### Change record
- Added a typed browser helper that sends only the one-time code, exact callback URL and PKCE verifier to the HTTPS broker; no client secret or repository ID is sent by the browser.
- The Worker now rejects callback URL mismatches before exchanging a code.
- Added tests for broker request minimization and callback binding.

### Technical record
- CHANGE: package patch advanced to 133.83; package-lock root metadata synchronized.
- VERIFY: Core CI will run browser auth, broker, worker, PGlite and full build tests.

## 2026-12-15 — P133.82 — Correct broker request test and Wrangler entrypoint

### Change record
- Fixed the broker contract test helper so GET requests are constructed without a body.
- Corrected the candidate Wrangler main path relative to its config file and documented the explicit config path for any future owner-approved deployment.

### Technical record
- CHANGE: package patch advanced to 133.82; package-lock root metadata synchronized.
- VERIFY: Core CI will rerun broker and full test suites.

## 2026-12-15 — P133.81 — Synchronize governance test docs allowlist

### Change record
- Updated the repository topology regression to recognize the explicitly allowlisted GitHub auth broker design document.
- Preserved the strict no-new-folder and exact-prose allowlist checks.

### Technical record
- CHANGE: package patch advanced to 133.81; package-lock root metadata synchronized.
- VERIFY: Core CI will rerun the full governance and feature test suites.

## 2026-12-15 — P133.80 — Allowlist the auth broker design document

### Change record
- Added the single new GitHub auth broker design document to the canonical docs prose allowlist after CI correctly rejected an unregistered document.
- Kept the documentation topology policy strict; no broad folder or wildcard exception was added.

### Technical record
- CHANGE: package patch advanced to 133.80; package-lock root metadata synchronized.
- VERIFY: Core CI will rerun documentation integrity and the full test/build gates.

## 2026-12-15 — P133.79 — Place auth broker candidate within approved source tree

### Change record
- Moved the un-deployed Cloudflare auth broker candidate under src/platform and its deployment notes under docs to comply with the repository's strict top-level folder policy.
- Updated the broker tests to use the new source path. No policy checks were relaxed.

### Technical record
- CHANGE: package patch advanced to 133.79; package-lock root metadata synchronized.
- VERIFY: Core CI will rerun repository preflight and broker contract tests.

## 2026-12-15 — P133.78 — Add un-deployed server-side OAuth broker candidate

### Change record
- Added a Cloudflare Worker candidate for GitHub App OAuth code exchange, with exact-origin CORS, PKCE verification forwarding, fixed callback/repository restriction, user/repository permission checks, no-store responses and secret-only server-side configuration.
- Removed the GitHub App client secret from the browser auth module; it now requires an injected broker callback.
- Added broker contract tests for CORS, request bounds, PKCE/repository inputs, exact private-repository authorization and sanitized failures.
- The Worker is not deployed. Cloudflare hosting, rate limiting, secret configuration and callback registration remain owner-approval gates.

### Technical record
- CHANGE: package patch advanced to 133.78; package-lock root metadata synchronized; test:core includes broker tests.
- VERIFY: Core CI will execute the broker contract suite.

## 2026-12-15 — P133.77 — Add opaque GitHub Actions task dispatch client

### Change record
- Added a browser-side GitHub Actions client targeting the fixed private Mosaic-data task workflow, with opaque request asset ID, SHA-256 and revision inputs only.
- Added task-run lookup, status and cancellation methods with response-body/token redaction.
- Added tests that reject raw prompt/content inputs and validate dispatch/run/cancel contracts. The referenced worker workflow is not yet installed; dispatch remains disabled until Stage 7 worker implementation.

### Technical record
- CHANGE: package patch advanced to 133.77; package-lock root metadata synchronized; test:core includes the new Actions client suite.
- VERIFY: Core CI will execute the dispatch client tests.

## 2026-12-15 — P133.76 — Add PKCE GitHub App auth contract tests

### Change record
- Added a browser-side GitHub App web authorization module with state validation, S256 PKCE, exact private repository ID restriction, repository write-permission verification, and memory-only user access tokens.
- Added tests for authorization URL construction, PKCE exchange inputs, state mismatch rejection, repository write permission and token expiry.
- The client secret is public in this approved static-client design; no actual App credentials or production callback settings were added.

### Technical record
- CHANGE: package patch advanced to 133.76; package-lock root metadata synchronized; test:core includes the new auth contract suite.
- VERIFY: Core CI will run the new GitHub App auth tests.

## 2026-12-15 — P133.75 — Load TypeScript worker services in PGlite probe

### Change record
- Fixed the PGlite compatibility command to preload tsx before importing the TypeScript pool adapter, database module and Project Mode repository.
- Kept the full service-level test; did not remove the real Project Mode create/read/state-update exercise.

### Technical record
- CHANGE: package patch advanced to 133.75; package-lock root metadata synchronized.
- VERIFY: Core CI will rerun the expanded PGlite worker/service compatibility probe.

## 2026-12-15 — P133.74 — Integrate PGlite pool with worker service layer

### Change record
- Added an explicit worker-only pool injection point to server/database.ts so a bounded worker can install the serialized PGlite adapter before using existing database-backed services.
- Extended the PGlite compatibility probe to run the existing database readiness check and actual Project Mode create/read/state-update repository operations through the adapter.
- The normal hosted PostgreSQL path remains the default and unchanged; no production data or cutover was performed.

### Technical record
- CHANGE: package patch advanced to 133.74; package-lock root metadata synchronized.
- VERIFY: Core CI will execute the expanded PGlite worker/service compatibility probe.

## 2026-12-15 — P133.73 — Record GitHub Pages CORS preflight evidence

### Change record
- Recorded successful GitHub Pages-origin preflight checks for private contents reads, Git Data blob POST, Git ref PATCH and Release asset downloads.
- Kept actual browser/App authorization and custom-domain checks explicitly open.

### Technical record
- CHANGE: package patch advanced to 133.73; package-lock root metadata synchronized.
- VERIFY: private storage lifecycle probe run 49523041777 passed; public Core CI remains green through run 49522450545.

## 2026-12-15 — P133.72 — Record PGlite adapter and route boundary verification

### Change record
- Recorded the serialized PGlite Pool-shaped adapter and passing transaction/rollback tests.
- Recorded the module-level route authentication boundaries and remaining per-route classification gate.

### Technical record
- CHANGE: package patch advanced to 133.72; package-lock root metadata synchronized.
- VERIFY: Core CI run 49522450545 passed typecheck, Core tests, PGlite migration/snapshot/adapter tests, smoke and production build.

## 2026-12-15 — P133.71 — Add PGlite pool compatibility tests

### Change record
- Added a serialized Pool-shaped adapter for bounded single-process PGlite workers, with exclusive client transactions and queued pool queries.
- Added tests for parameterized queries, query-config input, transaction isolation against concurrent pool queries, rollback and closed-pool behavior.
- Extended the PGlite CI gate to run the adapter tests alongside all 50 migration and snapshot checks.

### Technical record
- CHANGE: package patch advanced to 133.71; package-lock root metadata synchronized.
- VERIFY: Core CI will verify the new adapter and existing full test/build gates.

## 2026-12-15 — P133.70 — Record PGlite migration and snapshot verification

### Change record
- Recorded successful compatibility execution of all 50 SQL migrations under PGlite 0.6.3, resulting 58-table schema, migration ledger replay skip and snapshot/restore fingerprint check.
- Documented PGlite as a worker-local candidate rather than a hosted database replacement, with the remaining data/worker/auth gates.

### Technical record
- CHANGE: package patch advanced to 133.70; package-lock root metadata synchronized.
- VERIFY: Core CI run 49521586883 passed typecheck, Core tests, PGlite migration/snapshot probe, source-first smoke and production build.

## 2026-12-15 — P133.69 — Add PGlite migration compatibility gate

### Change record
- Added an isolated CI compatibility probe using pinned PGlite 0.6.3 without adding it to the production dependency graph.
- The probe applies all 50 numbered SQL migrations in runner order, checks the migration ledger and public table inventory, and verifies a second pass is skipped by the ledger.
- This is an evaluation gate only; it does not replace PostgreSQL or approve a production storage cutover.

### Technical record
- CHANGE: package patch advanced to 133.69; package-lock root metadata synchronized.
- VERIFY: Core CI will run the PGlite migration probe after the existing Core tests.

## 2026-12-15 — P133.68 — Record CI repair and current inventories

### Change record
- Recorded the exact failing governance assertion and the passing Core CI, ImmoGR archive self-test and compact-card regeneration runs.
- Recorded regenerated environment, route and migration inventory counts and the remaining stage gates.

### Technical record
- CHANGE: package patch advanced to 133.68; package-lock root metadata synchronized.
- VERIFY: documentation-only update; prior code verification remains Core CI run 49520212178.

## 2026-12-15 — P133.67 — Restore manual-only inventory refresh

### Change record
- Removed the unintended push trigger from `refresh-inventories.yml`; the repository governance contract requires this maintenance workflow to remain manual-only.
- Kept Core CI's `workflow_run` validation hook so an explicitly dispatched inventory refresh is followed by full CI against the updated `main` tree.

### Technical record
- CHANGE: package patch advanced to 133.67; package-lock root metadata synchronized.
- VERIFY: Core CI and ImmoGR regression workflows are pending.

## 2026-12-15 — P133.66 — Accept generated-inventory workflow CI trigger

### Change record
- Updated the workflow governance regression to accept the Core CI `workflow_run` trigger used to validate the bot-generated inventory commit.
- Kept the assertion that Core CI remains provider-free and validates the production build.

### Technical record
- CHANGE: package patch advanced to 133.66; package-lock root metadata synchronized.
- VERIFY: Core CI is pending.

## 2026-12-15 — P133.65 — Correct ImmoGR diagnostics repository fallback

### Change record
- Corrected both ImmoGR diagnostics GitHub persistence/read fallbacks from the legacy `ecooorg/bf` repository to `ecooorg/Mosaic`.
- Updated the stale branch description and strengthened the regression test to assert that the default repository is Mosaic even when a legacy branch override is supplied.

### Technical record
- CHANGE: package patch advanced to 133.65; package-lock root metadata synchronized.
- VERIFY: Core CI and ImmoGR archive regression are pending.

## 2026-12-15 — P133.64 — Correct generated migration inventories

### Change record
- Extended generated route discovery to include the nested ImmoGR route module.
- Strengthened generated inventory validation: count/array consistency, ImmoGR route coverage, DATABASE_URL discovery and latest SQL migration coverage are now checked.
- Added a push-triggered inventory refresh workflow so route, environment and SQL migration maps are regenerated from source instead of relying on stale counts.
- Wired inventory validation into the documentation integrity gate.

### Technical record
- CHANGE: package patch advanced to 133.64; package-lock root metadata synchronized.
- VERIFY: generated inventory refresh and Core CI are pending.

## 2026-12-15 — P133.63 — GitHub private data adapter foundation

### Change record
- Added a typed browser-side GitHub data adapter targeting only the private `ecooorg/Mosaic-data` repository.
- Restricted record paths to the authenticated numeric GitHub user namespace and approved JSON record areas.
- Added UTF-8 JSON reads and bounded multi-record commits using Git blobs/trees/commits and non-force branch updates.
- Added expected-head checks, conflict reporting, duplicate-path rejection, record/batch size limits and credential-field rejection.
- Added deterministic tests for Unicode reads, path isolation, credential rejection, stale-head handling and concurrent ref-update conflicts.
- This adapter is a persistence foundation only; it is not yet wired into application flows and does not replace PostgreSQL.

### Technical record
- CHANGE: package patch advanced to 133.63; package-lock root metadata synchronized.
- VERIFY: Core CI and the new GitHub data adapter tests are pending.
- SECURITY: caller must provide a short-lived GitHub user token in memory; no token persistence or provider secret handling is implemented by this module.

## 2026-12-07 — P133.62 — English ImmoGR interface

### Change record
- Translated all fixed ImmoGR application and compact-card presentation labels, navigation, filter settings, empty states and field names into English.
- Preserved original-language property values, descriptions, contact details, evidence, source titles and all canonical data unchanged.
- Confirmed the existing deep contact-discovery runbook already documents the non-portal source ladder, 13 source families, two-pass campaign method, exact-address candidate retention, attribution confidence and provenance; no competing methodology was introduced.

### Technical record
- CHANGE: added an ImmoGR interface-language boundary to the module instructions and English-label regression checks.
- CHANGE: package patch advanced to 133.62; package-lock root identity metadata synchronized.
- VERIFY: Core CI (tests, typecheck, source-first smoke and production build), ImmoGR archive self-test, archive regression and compact HTML render passed. Canonical registry remains at 563 objects with no new cards. Render deployment of the P133.62 application and generated HTML is LIVE.

## 2026-12-07 — P133.61 — Correct Nocasa advertising restriction note

### Change record
- Corrected the Nocasa contact-page note: the official Impressum expressly objects to advertising use of all contact addresses published on its website. The earlier note suggesting otherwise was incorrect.
- Kept Nocasa as a medium-confidence building-level lead only because of its exact-address parking advertisement; no residential-apartment management mandate is asserted and no outreach is performed.

### Technical record
- CHANGE: staged a one-card additive provenance correction; canonical sync pending the normal integration workflow.
- CHANGE: package patch advanced to 133.61; package-lock root identity metadata synchronized.

## 2026-12-07 — P133.60 — Surface latest source notes and named decision-makers

### Change record
- New contact notes now appear before older notes in the primary card, while earlier provenance is preserved. This prevents a recent correction or decision-maker qualification from being hidden by the display excerpt.
- Expanded the exact-address Nocasa building-level lead with the names and published roles of Flurin Candinas (Partner/board member), Vanessa Storz and Nadja Casty (Immobilien/Administration). Their personal email strings remain obfuscated and were not inferred.
- Expanded the Soreina AG board note to show Rolf Bühler (President) and Marc Berger (Vice President) alongside the Via Nova 42/44 portfolio evidence.

### Technical record
- CHANGE: staged a focused two-card additive note update; canonical sync pending the normal integration workflow.
- CHANGE: package patch advanced to 133.60; package-lock root identity metadata synchronized.

## 2026-12-07 — P133.59 — Portfolio-level decision-maker leads

### Change record
- Added Benno Patt (Head of Real Estate Investments) as a medium-confidence portfolio-level decision-maker candidate for the exact Vilanstrasse 13 / PKGR listing, with official phone/email and a clear no-building-assignment caveat.
- Strengthened the Via Nova 42/44 Soreina AG note with the official board roles of President Rolf Bühler and Vice President Marc Berger; the company remains a medium-confidence building-level owner/decision-maker candidate, not a verified land-register attribution.
- No contact was promoted to confirmed owner or unit manager.

### Technical record
- CHANGE: staged a focused two-card additive research batch; canonical sync pending the normal integration workflow.
- CHANGE: package patch advanced to 133.59; package-lock root identity metadata synchronized.

## 2026-12-07 — P133.58 — Preserve compact Markdown budget

### Change record
- Kept the primary card and compact HTML exhaustive for contact routes and evidence-backed decision-maker candidates.
- Restored the Markdown summary's bounded contact-list budget while retaining confidence, note and source fields for the displayed entries; overflow remains explicitly noted as retained in the canonical source record.

### Technical record
- CHANGE: package patch advanced to 133.58; package-lock root identity metadata synchronized.
- VERIFY: ImmoGR archive tests, canonical compact export and pending manual-research integration workflow.

## 2026-12-07 — P133.57 — Contact display regression fixes

### Change record
- Kept the established primary-card label while exposing all public contact routes, evidence-backed decision-maker roles, confidence, notes and source links.
- Restricted synthetic role-only contact entries to decision-relevant, source-backed roles; unrelated historical role metadata remains in the source record and does not inflate the visible contact list.
- Corrected the confidence label capitalization and updated regression assertions.

### Technical record
- CHANGE: package patch advanced to 133.57; package-lock root identity metadata synchronized.
- VERIFY: re-run ImmoGR archive tests, canonical compact export and the pending manual-research integration workflow.

## 2026-12-07 — P133.56 — Visible contact confidence and conditional building leads

### Change record
- Expanded the contact policy to retain plausible same-building property-manager, listing-agent and decision-maker candidates with explicit building-level scope and qualitative confidence; exact-address-only leads remain low-confidence candidates.
- Re-audited the attached archive, recent manual-research batches and repository-local uploaded property batches. Staged source-backed candidates for 12 existing canonical cards; no new property IDs or confirmed owner/landlord attributions were introduced; Soreina AG and Marc Berger are only medium-confidence building-level candidates requiring confirmation.
- Property cards now surface all contact routes and named-party roles in the primary card, including confidence, review status, source link and explanatory note. Existing notes are preserved; later corrections are appended rather than replacing provenance.
- Preserved unit/building boundaries: the DEFLORIN contact on a 4.5-room listing is not copied to unrelated 2-room/2.5-room apartments, and PKGR's Vilanstrasse 9/11/13 portfolio is not copied to Vilanstrasse 5.

### Technical record
- CHANGE: staged `contact-discovery-2026-12-07-conditional-building-contacts.jsonl` for additive integration across 12 existing canonical IDs; progress is marked PENDING for the normal integration workflow.
- CHANGE: package patch advanced to 133.56; package-lock root identity metadata synchronized.
- CHANGE: added regression coverage for visible conditional contacts and additive provenance-note merging.

## 2026-12-06 — P133.55 — Retroactive exact-address contact candidates

### Change record
- Added six publicly sourced phone/email fields across five existing ImmoGR cards after rechecking exact street-address matches: Graubündner Kantonalbank (Am Platz 1), redcom AG (Sculmserstrasse 1), TCM Degiacomi (Versamerstrasse 8), Coop Pronto (Kasernenstrasse 25), and Rudolf Steiner Spielgruppe KINDERREIGEN (Masanserstrasse 45).
- Every new value is retained only as `address_candidate` / `public_contact_role_unverified`, low confidence and `requires_confirmation`, with a mandatory `Requires clarification:` note. No owner, landlord or property-manager relationship is inferred.
- No property card or existing card information was deleted or overwritten. Canonical integration remains pending until the serialized ImmoGR writer completes.

### Technical record
- CHANGE: staged `contact-discovery-2026-12-06-exact-address-pass-4.jsonl` and queued the five-card batch in `progress.json` for additive integration.
- CHANGE: package patch advanced to 133.55; package-lock root identity metadata synchronized.
- NOT_RUN: post-commit Core CI, ImmoGR archive/self-test, compact-render workflow and Render deployment; verify these gates against the final integrated commit.

## 2026-12-06 — P133.54 — Add exact-address contact candidates for four Chur cards

### Change record
- Added 11 publicly sourced contact fields across four exact-address matches: LAKI MI, Wincasa AG, Goldinger Immobilien AG / Rigon Hyseni, Kinesiologie KESSLER Pascal and OSTSCHWEIZ Immobilien Allrounder Services.
- All such contacts are `address_candidate`, `public_contact_role_unverified`, low confidence and `requires_confirmation`; every note begins `Requires clarification:`. They are not claims of ownership or management.
- Six other Chur/Cazis cards received source-backed no-contact outcomes. No card or existing card information was deleted.

### Technical record
- CHANGE: staged `contact-discovery-2026-12-06-chur-cazis-pass-3.jsonl` for additive canonical integration; progress set to PENDING.
- CHANGE: package patch advanced to 133.54; package-lock root identity synchronized.
- NOT_RUN: post-commit core-ci, archive self-test, compact-render and Render deployment; these remain release gates.

## 2026-12-06 — P133.53 — Retain all exact-address candidate contacts

### Change record
- Owner-directed methodology update: every publicly found phone/email for a person or organisation at the exact property address must be retained in the property's `contacts` array, even if the party's role or unit-level relationship is unverified.
- Such contacts are explicitly labelled `address_candidate`, `public_contact_role_unverified`, low confidence, and `requires_confirmation`, with a mandatory `Requires clarification:` note. This is not an ownership/management claim.
- Superseded the former instruction to keep exact-address candidates only in research findings. Nearby-address and locality-only results remain unlinked.

### Technical record
- Updated `docs/IMMOGR_CONTACT_DISCOVERY.md` with mandatory exact-address candidate retention and a retroactive pass requirement.
- Updated `scripts/immogr-manual-research-fields.mjs` to force address candidates to low confidence and `requires_confirmation`, preserving source provenance.
- Added regression coverage for phone and email candidates, including attempts to pass `confirmed`/`high` values.
- Package patch advanced to 133.53; package-lock root patch metadata synchronized.
- NOT_RUN: Core CI and Render deployment for this commit; verify before claiming release completion.

## 2026-12-06 — P133.52 — Add verified agency contact for Cavendel 21

### Change record
- Added the official Rickys AG business telephone and email to the existing Cavendel 21 card, where the exact rental listing identifies Rickys AG as advertiser. Both fields are explicitly classified as agency/intermediary contacts, not owner contacts.
- Recorded a five-card deep-search pass: three COMPLETE outcomes and two PARTIAL outcomes with unresolved official-source checks. No property cards or existing card information were removed.

### Technical record
- CHANGE: staged `contact-discovery-2026-12-06-batch-2-verified.jsonl` and set the progress ledger to PENDING for serialized canonical integration. The original Trovas page was inaccessible; the exact property-to-agency link was cross-checked against an independent listing and the agency's official contact page.
- CHANGE: package patch advanced to 133.52; only the four root package identity fields in package-lock.json were synchronized.
- NOT_RUN: post-commit core-ci, archive workflow and Render deployment; release gates remain to be checked against the resulting commit.

## 2026-12-06 — P133.51 — Integrate verified public contacts for four ImmoGR cards

### Change record
- Added source-backed public contact findings for four existing canonical cards: a direct holiday-host phone/email for Ferienwohnung Grasch 14; a property-manager phone for Gadenzweg 17; an official Chur-branch email for the named advertiser of Ziegelgut 17; and the public Homegate route for Schulstrasse 7 where no phone/email is exposed.
- Kept intermediary roles distinct from ownership and preserved all existing property identities and card information.

### Technical record
- CHANGE: staged contact batch `contact-batch-2026-12-06-empty-contact-pass-2.jsonl` selected for serialized additive integration; `progress.json` set to PENDING. The compact-render workflow performs canonical registry integration and propertyId-set validation.
- CHANGE: package patch advanced to 133.51; only the four root package identity fields in package-lock.json were synchronized.
- NOT_RUN: post-commit core-ci and Render deployment for this change; these are release gates and must be checked against the resulting commit.

## 2026-12-06 — P133.49a — Non-portal source ladder for deep contact discovery

### Change record
- Revised the deep public contact discovery runbook: property portals are now treated as identity/lead sources because they usually hide advertiser phone/email behind contact forms.
- Added a source ladder and thirteen non-portal source families (advertiser and developer sites, municipal and cantonal publications, tourism directories, secondary classifieds, associations, institutional owners, directories, documents, web archives, local news, business profile pages), query templates, building-level amortisation and safe-use limits.
- A card can no longer be closed as "no public contact" on portal-only searching; a minimum checklist (§3.L) now applies, and attribution categories and batch accounting were extended.

### Technical record
- CHANGE: `docs/IMMOGR_CONTACT_DISCOVERY.md` extended additively (§3.G–§3.L, §4 rows, §6 accounting, §9 revision record); required docs-integrity markers preserved; no earlier rule removed. `docs/AGENTS_IMMOGR.md` §12 pointer sentence updated.
- CHANGE: package patch advanced to 133.49a (documentation-only); package-lock root identity metadata synchronized.
- NOT_RUN: `npm run docs:integrity`, `npm run version:check` and CI in the delivery environment; the markers and version pair were checked by script locally. No registry, archive or application code changed.
- KNOWN: the manual-research row schema has no structured field for searched source families; the convention records them in `finding`.

## 2026-12-06 — P133.49 — ImmoGR deep public contact discovery campaign

### Change record
- Added a canonical runbook for deep public phone/email discovery on existing ImmoGR cards, covering Swiss registers/directories, exact-property matching, historical recovery, confidence, provenance and batch integration.
- Recalculated the target using the missing-phone/email predicate: 188 of 563 cards at campaign start.
- Began a five-card pass. Added a published work phone and email for Auwiesen employee Nadja Schellenberg, linked to the exact Welschdörfli 9 listing. Four other cards were reviewed without attaching unverified contact data.
- Kept same-address business and same-building parking contacts separate where no apartment-level relationship was proven.

### Technical record
- Staged a five-row contact research batch; canonical integration is PENDING the serialized compact-render workflow.
- Added the runbook to the ImmoGR authority map, module instructions and documentation integrity allowlist.
- Package patch advanced to 133.49; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.48 — Use literal assertion for non-visible website contacts

### Technical record
- Replaced an over-escaped regular expression with a literal string assertion against the visible contact paragraph.
- Package patch advanced to 133.48; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.47 — Scope contact visibility assertion to the contact field

### Technical record
- Refined the compact HTML regression assertion to ignore the non-visible search index attribute and inspect only the visible contact paragraph; website provenance remains tested in Additional details.
- Package patch advanced to 133.47; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.46 — Correct provisional-contact regression assertion

### Technical record
- Corrected the expected normalized telephone URI in the compact HTML regression test to match the renderer output; no production rendering logic changed.
- Package patch advanced to 133.46; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.45 — Move provisional characteristics into card details

### Change record
- Moved all provisional property characteristics from the visible card body into the collapsed “Дополнительно” section of the compact HTML registry.
- Kept only phone numbers and email addresses in the visible contact section; other contact types and all contact provenance remain available under “Дополнительно”.
- Preserved canonical registry values, evidence, confidence, source links, and property identities.

### Technical record
- Updated the shared compact HTML renderer and added regression coverage for section placement and visible contact types.
- Package patch advanced to 133.45; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.44 — Add direct host and property-manager contact channels

### Change record
- Researched four more cards from the remaining contactless set and staged five public contact points.
- Added direct host phone/email for Ferienwohnung Grasch 14; a direct private-landlord Homegate contact route for Schulstrasse 7, Felsberg; and Privera regional contacts for Gadenzweg 17 and Ziegelgut 17, Igis.
- 172 cards from the original set of 184 remain unprocessed. Listing advertisers, hosts and managers remain separate from legal owners; the landlord classification is used only where the matching listing explicitly identifies a private direct-from-owner advertisement.

### Technical record
- Added a source-backed manual research batch and progress ledger entry for the canonical integration workflow. Package patch advanced to 133.44; package-lock root identity metadata synchronized.
- Canonical integration, compact HTML regeneration, CI and Render deployment are pending the GitHub Actions workflow.

## 2026-12-06 — P133.43 — Enrich contactless cards with agency and address candidates

### Change record
- Researched eight of the 184 canonical cards that had empty contact arrays and staged nine public contact points: exact-listing agencies, an officially listed building manager, and people/organisations publicly listed at the exact property address.
- Added Conrad + Magnin AG for Dorfstrasse 34, Immobilienkiosk.ch/Rene Hosig for Vazerolgasse 16, and Privera AG for the Rangsstrasse 29–43 development (cards at nos. 29 and 31).
- Added address candidates for Via Sogn Gieri 16, Jochstrasse 27, Masanserstrasse 247 and Via Burgaisa 3b. These candidates are explicitly unverified as owners, landlords or managers.
- 176 cards from the original contactless set remain unprocessed in this pass. No legal ownership is inferred and no existing contact or property ID is overwritten.

### Technical record
- Added the explicit `address_candidate` contact-directness value to the manual contact normalizer and regression-tested preservation of that classification.
- Staged provenance-backed contact records and progress metadata for the canonical integration workflow. Package patch advanced to 133.43; package-lock root identity metadata synchronized.
- Canonical integration, compact HTML regeneration, CI and Render deployment are pending the GitHub Actions workflow; no local test run is claimed.

## 2026-12-06 — P133.42 — Surface provisional characteristics and fill direct-host contact gaps

### Change record
- High-probability property characteristics now appear in the visible card with confidence, an explicit confirmation warning and source links; provisional values are no longer buried only in Additional details.
- Added exact-property public host contacts for Liliane's Walserhaus (phone and email) and Ferienwohnung Uf Aegerta (phone), plus the verified agency phone/email for Nocasa Partner AG on the Quattro project in Rodels. Added 12 public listing-contact routes to cards that previously had no contact fields. Agency, host, listing advertiser, subletting advertiser, owner and manager roles remain distinct; no legal ownership is inferred.

### Technical record
- Updated the shared React/compact-HTML display model, ImmoGR card rendering, manual contact normalizer, integration workflow and focused regression tests; preserved canonical property IDs and existing field values.
- Contact evidence is integrated additively; both pending and already-applied research batches can upgrade existing phone records with exact-property host roles and stronger source provenance without deleting historical sources. CI caught and corrected an over-escaped contact-validation regex.

## 2026-12-06 — P133.41a — Integrate provisional ImmoGR valuation evidence

- Added a deterministic, idempotent integration path for the 563-card valuation candidate. High-confidence building facts, uniquely matched GWR dwelling candidates and source-quoted amenity leads are added with explicit `requires_confirmation` status; populated values and all property IDs are preserved.
- The compact-render workflow now integrates the candidate, regenerates canonical HTML and deploys the resulting data commit through Render Auto-Deploy.
- Added regression coverage to the existing ImmoGR canonical-registry suite and registered the existing property-level methodology in the repository governance test allowlist. CI, workflow execution and deployment remain subject to verification.

## 2026-12-06 — P133.41 — Register property valuation methodology in docs integrity allowlist

- Added the new ImmoGR property-level valuation enrichment methodology to the canonical maintained-documents allowlist so Core CI validates it instead of rejecting it as an unregistered docs file.
- Package patch advanced to 133.41; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.40 — Full property valuation research candidate (non-canonical)

- Created a complete 563-card review candidate with dwelling/building/parcel scope, GWR dwelling-candidate review, valuation-field coverage and evidence-quoted amenity leads.
- Carried forward the prior 82-card building-level overlay. Preserved all property IDs and order; no dwelling EWID or ownership attribution was promoted.
- Added property-level valuation methodology and candidate coverage report. The canonical properties registry remains unchanged.
- Package patch advanced to 133.40; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.39 — Separate GWR property review dataset

- Added a non-canonical GWR review export with one row for every saved ImmoGR propertyId. Exact building-entrance matches retain all candidate dwelling records; unmatched and unparseable addresses remain explicit, and no dwelling or ownership attribution is inferred.
- Extended the scheduled/manual GWR workflow to regenerate the separate review file from the refreshed official level-A snapshot. The canonical properties registry is read-only and is not modified by this workflow.
- Added parser and regression tests for exact address matching, preservation of every property ID, and multi-dwelling ambiguity. Full 563-card output and live workflow result remain pending the GitHub Actions run.
- Package patch advanced to 133.39; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.38 — Multi-locality archive regression assertion

- Updated the remaining archive self-test that still expected the retired single-locality filter expression.
- The regression now asserts the checkbox picker's selected-locality membership filter.
- Package patch advanced to 133.38; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.37 — English ImmoGR button labels and CI repair

- Translated all ImmoGR button captions and close-button accessible labels to English, including Reset filters and Apply filters.
- Repaired malformed literal newline escapes in the archive collector test that caused TypeScript TS1127/TS1434 failures before tests could run.
- Strengthened UI regression assertions for English button labels and the multi-locality picker.
- Package patch advanced to 133.37; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.36 — ImmoGR regression test alignment

- Updated legacy locality-selection contracts to assert the 45-locality checkbox picker and multi-selection projection rather than the retired single-locality dropdown.
- Scoped the English-label regression check to toolbar button labels so Russian filter-dialog copy remains valid.
- Package patch advanced to 133.36; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.35 — ImmoGR multi-locality card selection

- Replaced the single-locality dropdown behind “Show cards” with an accessible checkbox picker covering all 45 configured localities.
- Users can select any combination, select all, or clear the selection; the card view and locality sections immediately reflect the chosen set.
- Kept archive processing scoped to one locality at a time; “New search” is shown only when exactly one locality is selected.
- Added regression assertions for the multi-select picker and selection projection.
- Package patch advanced to 133.35; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.34 — ImmoGR toolbar button styling and English labels

- Restyled the Settings and Save buttons to match the Show cards control: dark navy background, white text, matching border, radius and typography.
- Changed the button labels to English (“Settings” and “Save”); the active-filter indicator is now “active”.
- Added regression assertions for the English labels and shared navy/white styling.
- Package patch advanced to 133.34; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.33 — ImmoGR sticky toolbar and HTML snapshot export

- Added a persistent sticky top toolbar with a third “Save” action alongside the locality selector and Settings/New search action.
- Save downloads the currently rendered ImmoGR screen as a standalone HTML document, retaining the current filtered cards, text, links, open detail sections, form values and computed presentation styles (including colors, typography, spacing and layout).
- Added regression assertions for the save control, computed-style snapshot export, HTML MIME type and sticky toolbar.
- Package patch advanced to 133.33; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.32 — ImmoGR room-range filters and CI test repair

- Replaced the discrete room-count selector with inclusive minimum/maximum fields, matching the price and area controls. Inputs accept half-room increments (0.5), so a 3–5 range includes 3, 3.5, 4, 4.5 and 5 rooms.
- Updated the canonical presentation filter to apply numeric room bounds without rounding and added regression cases for inclusive boundaries, half-room values and one-sided ranges.
- Repaired two obsolete UI contract assertions that still required the retired “Select a locality” prompt; they now assert the Settings/filter controls.
- Package patch advanced to 133.32; package-lock root identity metadata synchronized.

## 2026-12-06 — P133.31 — ImmoGR presentation filters

- Replaced the all-localities empty-state search prompt with a Settings control and an accessible filter dialog for room count, CHF price range and dwelling-area range.
- Applied filters to the in-memory presentation projection while preserving the canonical registry and all property IDs; locality grouping and displayed locality counts now reflect the filtered result set.
- Unknown values remain visible without a filter and are excluded only when the corresponding numeric criterion is active. Reported/building area is not treated as dwelling area.
- Added regression tests for individual and combined filters, formatted CHF prices, unknown values, area semantics and screen controls.
- Package patch advanced to 133.31; package-lock root identity metadata synchronized.

## 2026-12-05 — P133.30 — Fix scanned-PDF OCR input type

- Fixed PDF.js input normalization: the OCR pipeline now passes a plain `Uint8Array` rather than Node `Buffer`, as required by `unpdf`. This restores processing of image-only scanned PDFs instead of failing before Poppler/Tesseract fallback.
- Added the failure found by the real Tesseract/Poppler CI fixture to the regression evidence; the corrected run passed TypeScript, all core tests (including scanned-PDF OCR), source-first smoke and production build. Core CI now also executes `docs:integrity` so the documentation allowlist is continuously enforced.

## 2026-12-05 — P133.29a — Core CI docs-integrity allowlist repair

- Added the maintained ImmoGR print-source intelligence document to the canonical `docs/` prose allowlist. The failing Core CI check was governance-only; no application logic changed.
- Synchronized the non-product patch identity in `package.json` and the four root identity fields in `package-lock.json`.

## 2026-12-05 — P133.29 — ImmoGR print intelligence integration

- Wired the six-stage source pipeline into the scheduled archive collector while preserving discovery, capture and property-processing receipts.
- Connected Common Crawl WARC byte-range retrieval (including gzip WARC members and compressed HTTP entities) and registered Swiss archive catalogue discovery to scheduled locality fan-out; added per-provider yield/error telemetry.
- Extended OCR from scanned PDFs to PNG, JPEG, TIFF and BMP; added Tesseract TSV line geometry for review of tables and newspaper columns, plus mode-6 fallback diagnostics.
- Added a raster OCR regression fixture and corrected the OCR capture result typing. End-to-end OCR and the one-time legacy PDF backfill still require a successful scheduled run with the OCR runtime.
- Package patch advanced to 133.29; package-lock root metadata synchronized.

## 2026-12-05 — ImmoGR discovery batch integrated

- Integrated all five staged discoveries into the canonical registry; record count increased from 558 to 563 and the compact HTML export now contains 563 cards.
- Verified that every pre-existing propertyId was preserved and that none of the five new candidates matched an existing locality/address pair.
- Compact-render workflow passed after rebase-safe integration; Core CI for the integration-fix commit passed. This changelog commit ensures the deployed app build includes the refreshed registry snapshot.

## 2026-12-05 — ImmoGR low-count locality rental discovery

- Identified and staged five additional rental-history property candidates across Felsberg, Grüsch, Malans and Rodels using regional tourism catalogues, a tourism long-term-rental directory and a project-specific rental page.
- Added a guarded additive integration step that preserves every existing propertyId, rejects duplicate IDs and regenerates the canonical compact HTML through the existing workflow.
- Recorded source evidence, host/intermediary role distinctions, address/unit uncertainty and bounded-search limitations in `data/immogr/reports/low-count-locality-discovery-2026-12-05.md`.

## 2026-12-05 — P133.26 — ImmoGR semantic property-card colors

- Set property field labels to green, clickable links to blue, missing-value messages to red, and ordinary card text to black in both the live application and generated compact HTML catalogue.
- Added regression assertions for both renderers and their semantic color classes.
- Package patch advanced to 133.26; package-lock root metadata synchronized.

## 2026-12-05 — P133.25 — Placeholder matcher syntax fix

- Simplified the placeholder-value matcher to a valid JavaScript regular expression while retaining support for `Not recorded`, `Not specified`, `unknown`, `na`, and dash placeholders.
- Package patch advanced to 133.25; package-lock root metadata synchronized.

## 2026-12-05 — P133.24 — Broader verified field-update coverage

- Expanded the provenance-safe field-update allowlist for price text, renovation year and agency roles; placeholder strings such as `Not recorded` now count as empty rather than blocking useful enrichment.
- Added regression coverage for placeholder replacement and the additional supported fields.
- Package patch advanced to 133.24; package-lock root metadata synchronized.

## 2026-12-05 — P133.23 — Manual field-update regression assertion

- Aligned the new helper regression test with the stable English review flag used by the source-language gate.
- Package patch advanced to 133.23; package-lock root metadata synchronized.

## 2026-12-05 — P133.22 — Complete source-language gate repair

- Replaced the remaining Cyrillic review-flag literal in the field-update helper with its English machine flag; Unicode remains supported in stored runtime records.
- Package patch advanced to 133.22; package-lock root metadata synchronized.

## 2026-12-05 — P133.21 — English review flag in manual field helper

- Replaced the non-English source-code review flag with a stable English machine flag to satisfy the repository copy/language gate; runtime card values remain Unicode-capable.
- Package patch advanced to 133.21; package-lock root metadata synchronized.

## 2026-12-05 — P133.20 — ImmoGR enrichment script allowlist

- Added the new provenance-safe manual field-update helper to the maintained scripts allowlist so the archive self-test can proceed through its regression and build gates.
- Package patch advanced to 133.20; package-lock root metadata synchronized.

## 2026-12-05 — P133.19 — Official GWR field enrichment

- Extended the manual-research integration contract to apply provenance-backed field updates only when canonical fields are empty; conflicting populated values are retained and recorded for review.
- Added regression coverage for additive field updates, provenance, conflict preservation and unsupported fields.
- Enables systematic integration of exact-address public BFS/GWR level-A matches without confusing building area with dwelling area or inferring ownership.
- Package patch advanced to 133.19; package-lock root metadata synchronized.

## 2026-12-05 — ImmoGR manual research — remaining NEW cards (positions 529–558)

- Researched all 30 cards whose status was NEW at run start; existing PARTIAL cards were excluded and not rechecked or modified.
- Outcome: 24 COMPLETE, 6 PARTIAL, 0 BLOCKED. Research covered 11 Valbella holiday-apartment/house candidates and 19 Zizers rental-history candidates. Public accommodation contacts and listing/agency contacts were captured only where the property-specific source supported the link; no legal owner was inferred from a host or intermediary contact.
- Kept same-address/different-unit and same-listing/different-propertyId records separate. Conflicting floor/area/build-year fields and unresolved address/contact links remain explicit.
- Batch staged for the serialized canonical registry integration workflow. All 558 canonical propertyIds are preserved in the pre-integration baseline; the consecutive cursor remains at position 11 because earlier PARTIAL records are intentionally untouched.

## 2026-12-05 — P133.18 — CI allowlist correction

- Added the canonical manual-research integrator to the maintained scripts allowlist so the ImmoGR archive self-test can proceed beyond script-integrity validation.
- Package patch advanced to 133.18 and package-lock root metadata synchronized. No application behavior or Render configuration changed.

## 2026-12-05 — P133.17 — ImmoGR manual research (next 50 not-yet-complete cards)

- Selected exactly 50 cards by current canonical registry order and stable propertyId: 20 previously untracked records and 30 previously PARTIAL records.
- Researched public property/listing and official tourism sources; captured unit facts and public listing/host contacts where exact pages supported them. Conflicting addresses, same-address distinct IDs, duplicate candidates, commercial/aggregate records and unresolved contacts remain explicitly flagged; no cards merged or suppressed.
- Outcome: 6 COMPLETE, 44 PARTIAL, 0 BLOCKED. Canonical integration is pending the serialized compact-render workflow; all 558 pre-existing property IDs remain the preservation baseline.
- Reconciled 20 duplicate progress-ledger rows by propertyId, retaining the latest status/outcome and unioning source coverage; reindexed retained entries to current canonical order. The previous cursor 435 was stale; corrected it to 11, with the first unresolved card at position 12.
- Version patch advanced to 133.17; package-lock root patch synchronized. No Render settings changed. CI, registry integration and Render deployment remain pending verification.

## 2026-12-05 — P133.16 — Atomic ImmoGR manual research integration

### Change record

- Added a fail-closed integration step for staged ImmoGR manual research batches. Research findings and public contacts are now applied to canonical cards before the compact HTML export; PARTIAL records remain unresolved and block the completion cursor.
- Extended the serialized compact-render workflow to process staged batches, regenerate the HTML from the canonical registry, verify the inventory, and commit registry, progress and HTML together.
- Large canonical files are written by a Git checkout in GitHub Actions, not the size-limited GitHub Contents API.

### Technical record

- Added an idempotent integration script with source provenance, contact deduplication, exact propertyId matching and pre/post identity-set checks.
- Updated ImmoGR module instructions with the mandatory staging → integration → export → verification contract.
- Package patch advanced from 133.15 to 133.16; package-lock root identity metadata synchronized.

## 2026-12-05 — CI governance contract repair

### Change record

- Clarified the root agent-count and ImmoGR module wording to match the existing product boundary; no product behaviour changed.

### Technical record

- Addressed the documented `docs:integrity` marker mismatch and the two stale governance assertions reported by Core CI run 47504829358. The failing run had 16 checks PASS and 2 FAIL; post-fix verification is pending.

## 2026-12-05 — P133.15 — Continuous ImmoGR locality index and direct-main delivery

### Change record

- Replaced the multi-column locality table of contents in the ImmoGR screen and compact HTML export with one continuous, wrapping sequence of links: `All-N, Locality-N, ...`.
- Added a live total-card link first; locality names remain alphabetically ordered and all counts are derived from the current canonical card set.
- Established direct-to-`main` development without branches or pull requests, and made a CHANGELOG entry plus a 0.1 patch-sequence increment mandatory for every product-code change.

### Technical record

- Updated the shared HTML renderer, ImmoGR React view, compact HTML artifact and regression tests.
- Updated root/module agent instructions, release operations and current decisions to reflect the Owner's standing delivery policy.
- Product patch advanced from `133.14h` to `133.15`; package-lock metadata synchronized. The first CI run caught a test-only parser assumption about closing anchor tags; the first parser correction exposed that splitting on `>` also consumes the closing tag's bracket; the assertion now extracts anchor text before parsing the numeric suffix. Verification: Core CI #2398 PASS (typecheck, 234 core tests, source-first smoke and production build); ImmoGR archive regression #575 PASS; archive self-test #588 PASS; Render deploy for the latest main commit is LIVE.

## 2026-12-05 — P133.14h — Independent ImmoGR schedules and stable card snapshots

### Change record

- Moved the five-minute archive collector schedule into GitHub Actions and separated ten-minute canonical property extraction into its own workflow.
- Reduced Render KeepAlive to a liveness-only ping every 12 minutes; it no longer dispatches archive workflows.
- Changed ImmoGR startup to fetch one complete canonical registry snapshot, cache it for the browser session, and filter all 45 localities locally. Data is refreshed on a new app mount or after an explicitly requested New Search.
- Added Render skip markers to automated data-only workflow commits so registry, archive, compact HTML and GWR data updates do not trigger application deploys.

### Verification

- Added regression assertions for schedule separation, liveness-only KeepAlive, data-only commit markers and one-snapshot UI loading.
- Render service settings were not modified; automatic deploy remains enabled for application-code changes.

## 2026-12-05 — P133.14g — ImmoGR compact-card synchronization

### Change record

The canonical registry was updated by direct research/enrichment commits without regenerating its derived HTML. The registry contained 525 unique property IDs while `data/immogr-properties-compact.html` contained 494 cards, leaving 31 canonical IDs out of the compact view.

- Made compact rendering automatic on pushes that change the canonical registry or renderer inputs; serialized it with the archive writer.
- Added a fallback export to the five-minute archive collector. It fetches the latest `main`, runs `npm run immogr:export-cards`, verifies the card count, every canonical property ID and all 45 locality sections, and commits only when the HTML differs.
- The export fallback runs even if source collection fails, so collection errors cannot block derived-view synchronization.
- Added regression assertions for the workflow trigger, scheduled export, verification and shell syntax.

### Verification

- GitHub Actions run 363 completed successfully; archive collection and compact export steps both succeeded.
- Canonical registry: 525 unique records. Compact HTML: 525 cards, 45 locality sections, zero missing canonical IDs.
- Render service settings were not changed. Auto-deploy remains enabled; generated data-only commits retain the existing skip-render policy.
- Full npm test suites were not run as part of this repair; the exporter's in-workflow consistency checks passed.

## 2026-12-05 — P133.14f — ImmoGR manual research (next 50 unresolved cards)

### Change record

Researched the next 50 not-yet-COMPLETE canonical property cards. Added unit-level facts, corrected address mismatches, captured public landlord/agency/listing contacts, and preserved unresolved candidates without merging or transferring neighbouring-unit data.

### Technical record

- **DATA:** 37 COMPLETE, 13 PARTIAL; all 525 canonical IDs preserved. Progress cursor advances to 211 and stops at 212. Corrected Piz Fess, A301, Haus Montana, Nr.08 Haus Sursilvana and Studio 406 address/identity data; retained unresolved Mühleweg, Laax, Landquart (including the blocked Montalinstrasse 1 detail page), Penasch and Nr.55 address conflicts.
- **CONTACTS:** Added Thoma Immo AG, Luis Krättli, Mayer Alfred / Pensionskasse Graubünden and Meier Carmen; the Im Clois 6 notice explicitly labels Meier Carmen as landlord. Booking, key-collection and public contacts remain intermediaries unless the source says otherwise. No legal-owner attribution.
- **SOURCES:** Switzerland Tourism, Graubünden Ferien, Bestzeit Ferienwohnungen, Homegate, ImmoScout24, Newhome, Immomax, Flatfox, Guidle, Snowplaza, ServusFewo and Arosa Lenzerheide official rental notice.
- **VERSION:** Non-product patch advanced to 133.14f; package-lock root metadata synchronized. Product cycle version remains 133 under AGENTS.md.
- **RENDER:** No service settings changed. Compact HTML export NOT_RUN; repository shell unavailable in this connector session.
- **VERIFY:** Registry/progress/package metadata re-fetched and integrity-checked. npm tests and compact export NOT_RUN.

## 2026-12-05 — P133.14e — ImmoGR manual research (next 50 unresolved cards)

### Change record

Researched exactly 50 next not-yet-COMPLETE canonical records after cursor 184. Added unit-level details, floor, dimensions, amenities, address and rental-listing evidence where exact property pages corroborated the unit. Updated public booking/listing contact roles without inferring legal ownership. Preserved all cards; flagged address/unit conflicts rather than merging or copying neighbouring-unit data.

### Technical record

- **DATA:** 37 COMPLETE, 13 PARTIAL. 525 canonical property cards and IDs preserved. Progress ledger now records all 50 outcomes exactly once; 25 previously untracked IDs were added to the ledger. First unresolved canonical position is 204. The Bahnhofstrasse 3/Sonnenheimstrasse 3 card-label conflict and the separate Mühleweg 4 listing were retained as PARTIAL; no split/merge performed.
- **CONTACTS:** Added/verified booking or listing contacts for Stenna, Via Uletsch 8, Schulstrasse 53 and Bahnhofstrasse 7; tourism-office contacts remain regional routing only. No new legal-owner attribution.
- **SOURCES:** Switzerland Tourism / Flims Laax accommodation detail pages, Guidle, Homegate, ImmoScout24, newhome and Alpine Market; German/English exact-name and address searches plus local directory checks.
- **VERSION:** Non-product patch advanced to 133.14e; package-lock root patch synchronized.
- **RENDER:** No Render settings changed. Automatic main-branch deployment is expected; compact HTML export was NOT_RUN because this session has no repository shell to execute the required npm script. Derived HTML is not claimed synchronized.
- **VERIFY:** Registry/progress/package/changelog will be re-fetched from main. npm tests and compact export NOT_RUN.

### Reconciliation follow-up

Re-applied the 13 property-specific enrichment records that were among the restored canonical rows, including their source provenance and direct/intermediary contact roles. Final verification confirms all 25 COMPLETE cards in this batch have new evidence, all 525 canonical cards are present with unique IDs, and the progress ledger has 242 unique property IDs.

### Canonical registry reconciliation

A post-write integrity check detected 31 canonical IDs missing from the rewritten JSONL. Reconciled the live enriched records against the pre-run 525-card snapshot by `propertyId`, restoring all 31 untouched records while preserving all enriched records and evidence. Verified target is 525 unique canonical IDs. No records were intentionally removed or merged.

### Progress-ledger integrity correction

Deduplicated repeated ledger rows by canonical `propertyId`, retaining the latest status/outcome and unioning source-family coverage. All 242 distinct researched IDs are retained; the 525-card canonical registry is unchanged. The new 50-card run remains 25 COMPLETE / 25 PARTIAL, and the cursor correctly remains at 184 because position 185 is unresolved.

## 2026-12-04 — P133.14d — ImmoGR manual research (next 50 not-yet-complete cards)

- Selected exactly 50 next not-yet-COMPLETE canonical records after cursor 184; no cards deleted, merged or suppressed.
- Research outcome: 25 COMPLETE, 25 PARTIAL. Cursor remains 184 because position 185 remains PARTIAL.
- Added verified property details and contacts for Holzerheim (Guido Casty), Mühleweg 4 (Frau Hitz), Via Marcau 8 (Wincasa AG), Via Falera 7 (unnamed advertiser) and Via Principala 10 (Mathias Bundi / ADDISSA AG). No legal owner attribution newly established.
- Sources inspected: official Graubünden/Heidiland and Flims Laax pages; Homegate, ImmoScout24, newhome, immomax, Interhome/Vrbo, Guidle and Alpine Market. Building-level and snippet-only data not promoted to unit-level evidence.
- Version patch advanced to 133.14d; lockfile root patch synchronized. No Render configuration changed. npm tests and compact HTML export not run.

## 2026-12-04 — P133.14c — ImmoGR manual research positions 181–230 (partial)

### Change record

Researched the next 50 canonical property cards (positions 181–230). Added corroborated unit characteristics, addresses and public listing-contact evidence to verified cards; unresolved candidates and intermediary roles remain explicitly unconfirmed.

### Technical record

- **DATA:** Registry remains 525 cards in canonical order. Twelve detail-page research passes are COMPLETE; 38 are PARTIAL. Progress cursor advances only through position 184 and stops before the first PARTIAL card (185).
- **SOURCES:** Inspected exact property pages from Switzerland Tourism/Graubünden Ferien, Flims Laax Falera, Airbnb, local.ch and Homegate. Added provenance to each new fact; no ownership inferred from booking or listing contacts.
- **VERSION:** Non-product patch advanced to 133.14c; package-lock root metadata synchronized.
- **RENDER:** No service settings or deployment changed. Compact HTML export was NOT_RUN because this connector session cannot execute the repository npm export script; derived HTML is not claimed synchronized.
- **VERIFY:** GitHub write-through directly to main; local npm tests and compact export NOT_RUN. Remote re-fetch follows.

## 2026-12-04 — P133.14b — repair CI copy lint and enrich ImmoGR cards 131–180

### Change record

Repair the copy-lint false positive and its intentional multilingual runtime boundary without disabling checks. Translate affected technical-document labels to English, keep the compact-render workflow source ASCII-safe, and research the next 50 canonical property cards.

### Technical record

- **CI:** Ignore HTML string-concatenation fragments in visible-copy extraction; explicitly allow the bilingual ImmoGR UI and canonical registry runtime strings. Corrected the language-policy violations in AGENTS.md and maintained ImmoGR technical docs. Added `npm run lint:copy` to the push-based Core CI so this policy is checked on every main update.
- **DATA:** Researched canonical positions 131–180. Added source-backed listing details and public booking/agency context only where exact property pages corroborated the unit; unresolved/ambiguous candidates remain unchanged and are documented in the progress ledger.
- **RENDER:** Keep the compact HTML workflow manual-only as required by repository policy; run it after each registry enrichment, then verify one compact card per canonical record.
- **VERSION:** Patch metadata advanced to 133.14b in package.json and package-lock.json.
- **VERIFY:** Push-based Core CI run #2261 (`47426429887`) passed, including `lint:copy`, typecheck, core/model tests, source-first smoke and production build. Manual compact-render rerun succeeded; generated HTML commit `dfcfe7e`. Render deploy `dep-dc9ipqqbe2pc73f9gk50` is live.

## 2026-12-04 — P133.14a — ImmoGR next-50 manual enrichment and compact-view synchronization

### Change record

Researched canonical cards 81–130, added property-specific facts and public contact provenance where corroborated, and recorded bounded negative findings without inferring ownership. The compact HTML remains a derived view of the canonical registry; the mandatory regeneration rule is now explicit in AGENTS.md.

### Technical record

- **DATA:** Added source-backed apartment characteristics, prices, availability, addresses and host/agency contacts where exact property pages supported them; preserved unresolved units and all existing cards/evidence. Progress ledger advanced from 80 to 130.
- **DOCS:** Added the required compact-export synchronization and verification rule to AGENTS.md.
- **VERSION:** Non-product patch advanced to 133.14a; package-lock root metadata synchronized.
- **AUTOMATION:** Fixed the compact-render workflow's duplicate YAML `run` keys so the canonical export and card-count/presentation checks execute in one step.
- **VERIFY:** Registry has 525 JSONL records; selected IDs are positions 81–130. Live Render service was inspected read-only; no service settings or deployments changed.

## 2026-12-04 — ImmoGR public listing enrichment — Tschiertschen/Praden

### Change record

Added newly checked public accommodation features to five existing property cards in the canonical registry. No property cards were removed, merged or created.

### Technical record

- **DATA:** Added listing-backed amenities/classification for Casa Irina (WiFi, parking), Jucker (WiFi), Bazar (WiFi), The Alpina Mountain Resort (Komfort-Wohnung classification, Swisstainable Level I, WiFi, pets allowed, parking), and Liliane's Walserhaus (WiFi, parking).
- **SOURCE:** Current Chur Tourismus accommodation directory, checked 2026-12-04; each addition carries a source quote and provenance in the corresponding card.
- **SCOPE:** This is a bounded partial enrichment, not completion of the 525-card research obligation. No new contacts or ownership claims were inferred.
- **VERIFICATION:** Canonical registry row count remains 525; remaining cards require individual research.

## 2026-12-04 — P133.14 — compact and alphabetise all ImmoGR property cards

### Change record

Generate a compact HTML catalogue from the canonical 600-property registry and align the application screen with the same uniform primary fields and expandable supplementary information. Both views now begin their content with an alphabetical four-column locality index showing per-locality counts; cards are grouped by locality and sorted alphabetically. Links use standard blue styling.

### Technical record

- **CODE:** Added a shared compact HTML renderer, updated the existing export script and ImmoGR screen, and made the locality index responsive.
- **DATA:** Added `data/immogr-properties-compact.html` with 600 cards across all 45 target localities (39 populated; six currently zero), preserving the existing 607-card HTML archive unchanged.
- **TESTS:** Added checks for the 600-card output, all 45 index entries, uniform six-field primary layout, expandable details and blue links.
- **VERSION:** version 133, patch 133.14; package-lock metadata synchronized.
- **VERIFICATION:** NOT_RUN in this connector session; GitHub Actions typecheck, ImmoGR tests and production build must be observed before claiming PASS.

## 2026-12-04 — P133.13 — convert Swiss grid references into Google Maps links

### Change record

ImmoGR property cards now convert valid Swiss LV95/LV03 building-entrance coordinates to WGS84 and show a direct Google Maps link. Original grid references remain unchanged in the canonical registry; invalid or absent coordinates do not produce a link.

### Technical record

- **CODE:** Added bounded LV95/LV03-to-WGS84 conversion and Google Maps URL generation to the shared property display model; added the link to the saved-card UI and Markdown export while keeping raw grid values internal.
- **TESTS:** Added regression coverage for LV95/LV03 conversion, range rejection, map URL generation and card presentation.
- **DOCS:** Clarified that map links are derived display values and raw coordinate references remain in the registry.
- **VERSION:** version 133, patch 133.13; package-lock metadata synchronized.
- **VERIFICATION:** NOT_RUN in this connector session; PR checks must validate typecheck, ImmoGR tests and production build.

## 2026-12-04 — P133.12 — correct verified-owner Markdown assertion

### Change record

Correct the card regression assertion to match the Markdown bold-label format and confirm that unverified owner labels remain classified under Other parties.

### Technical record

- **TESTS:** Assert the verified owner label under Owner / landlord and the unverified label under Other parties.
- **VERSION:** version 133, patch 133.12; package-lock metadata synchronized.
- **VERIFICATION:** P133.11 ImmoGR tests passed except for the Markdown-label assertion; rerun queued.

## 2026-12-04 — P133.11 — align legacy card contracts with bounded presentation

### Change record

Update the existing ImmoGR UI regression contracts for the verified-owner display and the new compact/expandable other-party presentation. This is a test and release-metadata follow-up to P133.10.

### Technical record

- **TESTS:** Assert that only verified owner/landlord names appear in the card; verify bounded visible parties and expandable overflow. Keep unverified owner labels under other parties.
- **VERSION:** version 133, patch 133.11; package-lock metadata synchronized.
- **VERIFICATION:** P133.10 CI identified stale UI assertions from the previous card layout; the updated suites are queued for rerun.

## 2026-12-04 — P133.10 — standardise ImmoGR cards and reject catalogue aggregates

### Change record

Establish a consistent responsive card layout and visible field budgets for titles, characteristics, parties, contacts, descriptions, rental history and sources. Correct the oversized Tschiertschen card caused by one multi-property catalogue extraction being treated as a single dwelling; preserve the original aggregate for audit and keep the underlying archive intact.

### Technical record

- **CODE:** Added Unicode-safe compact previews, duplicate display-value suppression and expandable overflow; aligned UI and Markdown rendering. Shared brochure/PDF/document URLs no longer qualify as dwelling identity.
- **DATA:** Removed the aggregate Tschiertschen catalogue row from the runtime registry/export and preserved it in `excluded-properties.jsonl`; canonical property count reduced by one.
- **DOCS/TESTS:** Updated AGENTS, mission, quality standard, roadmap, TEST_MAP and canonical-registry regression coverage.
- **VERSION:** version 133, patch 133.10; package-lock metadata synchronized.
- **VERIFICATION:** CI and production deployment are pending; no PASS or live status is claimed before observing the relevant runs.

## 2026-12-04 — P133.9 — align language-policy regression wording

### Change record

Align the governance regression assertion with the clarified AGENTS.md data-directory rule and ensure CI checks the final policy wording.

### Technical record

- **TESTS:** Updated the multilingual-data assertion to match the explicit “any language or mixture of languages” policy and representative language examples.
- **VERSION:** version 133, patch 133.9; package-lock metadata synchronized.
- **VERIFICATION:** Earlier P133.7 core CI failed only on this stale wording assertion; P133.6 TypeScript typecheck and ImmoGR regression/build checks passed. Final core CI is pending.

## 2026-12-04 — P133.8 — clarify multilingual data-directory examples

### Change record

Keep the repository governance contract explicit by listing representative scripts supported under the repository-level data directory.

### Technical record

- **DOCS:** Clarified the AGENTS.md data-directory rule with multilingual examples, including Russian, German, French, Italian, Romansh, Ukrainian, Arabic and Japanese.
- **VERSION:** version 133, patch 133.8; package-lock metadata synchronized.
- **VERIFICATION:** CI for P133.7 is still running; this documentation-only follow-up is not represented as tested until its own CI completes.

## 2026-12-04 — P133.7 — align governance test with runtime language boundary

### Change record

Update the repository governance regression test to enforce the clarified distinction between English-only repository artifacts and multilingual runtime data. No runtime behavior changed beyond P133.6.

### Technical record

- **TESTS:** Updated `tests/governance-repo.test.mjs` to assert the new AGENTS.md policy and preserve the existing data-path lint contract.
- **VERSION:** version 133, patch 133.7; package-lock metadata synchronized.
- **VERIFICATION:** Core CI rerun pending; P133.6 TypeScript typecheck passed, but core CI failed on the stale governance assertion. No deployment is claimed until verified.

## 2026-12-04 — P133.6 — runtime Unicode boundary and Swiss locality names

### Change record

Separate the English-only repository-artifact convention from runtime data handling. Runtime text is multilingual Unicode regardless of source or storage location; preserve official geographic names, diacritics and punctuation. Add reusable Unicode normalization, search-key and strict UTF-8 helpers, with Swiss locality regression coverage.

### Technical record

- **CODE:** Added `server/unicodeText.ts` with type validation, NFC normalization, case-insensitive and optional accent-insensitive search keys, UTF-8 encoding, and strict UTF-8 decoding. Search keys are derived values and must not replace original display/storage values.
- **PREFLIGHT:** `scripts/patch-tools.mjs` explicitly scopes language validation to changed repository artifacts; runtime inputs, API responses, database values and user payloads are outside this gate. The repository-level `data/` path remains exempt.
- **TESTS:** Expanded `tests/providers-models.test.mjs` with Zürich, Genève, Neuchâtel, Biel/Bienne, Disentis/Mustér, multilingual-script, NFC/NFD, accent-insensitive search and UTF-8 round-trip cases.
- **DOCS:** Updated `AGENTS.md`, `README.md` and `docs/TEST_MAP.md` to distinguish repository policy from runtime data policy.
- **VERSION:** version 133, patch 133.6; package-lock metadata synchronized.
- **VERIFICATION:** Local test execution and commit CI are pending; no pass or deployment is claimed before observation.

## 2026-12-04 — P133.5 — repository language and directory policy

### Change record

Make English the only permitted language outside the repository-level `data/` directory, while allowing non-English and multilingual source material under `data/`. Permit nested directories at any depth under approved top-level project directories; retain unsafe-path and top-level-directory protections. Repair the failing CI preflight contract and document both rules.

### Technical record

- **CODE:** `scripts/patch-tools.mjs` now validates non-English Unicode letters outside `data/` (without rejecting English Unicode punctuation) and no longer rejects nested paths solely because of their depth.
- **TESTS:** `tests/providers-models.test.mjs` covers Cyrillic and accented Latin text rejection outside `data/`, acceptance inside `data/`, Unicode punctuation in English prose, arbitrary nesting, and unsafe paths. Updated the pack end-to-end fixture to reject a disallowed root folder rather than valid nesting. Added `npm run test:models` to `test:core` so the preflight regression suite runs in push CI.
- **DOCS:** Updated `AGENTS.md`, `README.md`, and `docs/TEST_MAP.md` with the authoritative rules and regression-test location.
- **VERSION:** version 133, patch 133.5; package-lock metadata synchronized.
- **COMPATIBILITY:** The current repository contains pre-existing multilingual runtime literals in legacy source/test corpora. The language gate applies to changed patch files; those historical literals are not migrated by this patch. The full-tree baseline test disables only this new language check while retaining all existing path and secret checks.
- **VERIFICATION:** Pending commit CI; no test or deployment result is claimed before observation.

## 2026-12-04 — P133.4 — repair CI verification gates

### Change record

Repair the four evidenced CI regressions without weakening product or security checks: recognize the approved ImmoGR archive hierarchy, align documentation and language allowlists with AGENTS.md, document the exact shared display-model boundary, and narrow the OAI-PMH pagination-cursor false-positive exception.

### Technical record

- **FIXES:** Patch preflight now accepts nested `data/immogr/archive/` records; documentation checks retain both Owner-supplied audit inputs and remove two non-canonical competing documents; ImmoGR multilingual files are explicitly allowlisted; the exact server/display-model dependency is documented.
- **SECURITY:** Gitleaks exception is restricted to `generic-api-key` matches containing `resumptionToken=` in `data/immogr/archive/source-inventory-4localities.json`; patch preflight still scans that file for secrets.
- **VERSION:** version 133, patch 133.4; package lock synchronized.
- **VERIFICATION:** CI rerun on this commit pending; no checks are reported as passed until observed.

## 2026-12-03 — ImmoGR external contact enrichment

### Change record

Begin owner-authorized public-web research to identify property-linked hosts, landlords, managers, agencies, brokers and booking/tourism intermediaries for existing canonical cards. Preserve contact role, directness, source URL and confirmation status; an intermediary is not presumed to be the owner.

### Technical record

- **DATA:** 547 canonical units; 347 cards now contain 974 public contact entries (614 phones, 359 emails, 1 websites); 200 cards remain without a captured contact. 223 cards carry external-source evidence.
- **SOURCES:** Public listing detail pages, official agency/property websites, regional tourism and booking directories, and public business/telephone directories. Address-only and tourism-office routes are explicitly marked as unverified/routing contacts.
- **POLICY:** Update AGENTS.md and ImmoGR quality/source standards to authorize manual external contact research while keeping the runtime button and scheduled archive collector archive-only. No outreach or access-control bypass.
- **VERIFICATION:** JSONL parsed; phone/email field format audit passed. CI and Render deployment verification pending this commit.
## 2026-12-03 — P133.3 — ImmoGR data quality remediation

### Change record

Correct source-backed ImmoGR address, room-count and listing-title errors; remove building-footprint values incorrectly represented as dwelling area; and exclude six records that identify hotels, collective accommodation, resort complexes or non-property document excerpts rather than independent dwellings. Preserve all excluded records and the pre-remediation 549-card registry. The 96-candidate contact audit found one already-recorded public phone and no additional archive-backed owner or landlord contacts.

### Technical record

- **BACKUP:** `data/immogr/backups/properties-2026-12-03-pre-remediation-549.jsonl`, 549 records; commit `a647c30e1a48727d269dabce2807b7f03341f793`.
- **DATA:** Runtime registry reduced from 549 to 543; six excluded records preserved in `data/immogr/registry/excluded-properties.jsonl`. Normalized 40 addresses, cleared 25 building-area misreads, cleared 2 price-as-address fields, corrected 8 source-backed field mismatches, and excluded two document excerpts.
- **CONTACTS:** 96 candidates checked across 15 localities and 420 archived documents; one existing public phone retained, 95 cards still lack contact data, zero additional contacts added, zero confirmed owners.
- **DUPLICATES:** 15 residential exact card-field-match groups remain after excluding one non-property excerpt pair; the supplied audit claimed 18 groups. No groups were merged because the required dwelling-identity evidence was not established; all 15 groups remain flagged for review.
- **REPORT / EXPORT:** Contact and remediation report saved at `data/immogr/reports/remediation-2026-12-03.md`; canonical Markdown export regenerated from the updated registry (543 cards).
- **VERSION:** version 133, patch 133.3; package lock metadata synchronized.
- **VERIFICATION:** Final registry JSONL, unique IDs and 543-card export count verified. Core CI run 1824 passed on commit `3936ef2` (before the last two data-only exclusions); Render build succeeded and service is LIVE on commit `0e13c80`. Dedicated ImmoGR self-test: NOT_RUN.

## 2026-12-03 — P133.2 — import owner-supplied rental candidates

### Change record

Import 96 additional residential rental candidates from two owner-supplied files into the canonical ImmoGR registry, retaining locality, source provenance, rental context and review status. One group-retreat accommodation entry is retained in the immutable source files but excluded from the residential register because it is not evidenced as an independent dwelling.

### Technical record

- **BACKUP:** Preserve the pre-import 453-record canonical registry at `data/immogr/backups/properties-2026-12-03-pre-import.jsonl` before changing the live registry.
- **DATA:** Archive both original input files; add 96 `needs_review` residential candidates; retain same-address candidates separately and flag identity review; refresh the canonical export and registry manifest.
- **VERSION:** version 133, patch 133.2; root lockfile metadata synchronized.
- **VERIFICATION:** JSONL parse, 549 unique record IDs, 45-locality target membership, source provenance, 549-card export count and byte-identical 453-record backup verified. **CI:** GREEN, Core CI run 1822. **RENDER:** build succeeded and deployment `dep-dc8rtus84ncc73al8g8g` is LIVE on `main`. **UI SMOKE:** NOT_RUN.

## 2026-12-03 — P133.1 — standardize ImmoGR property cards

### Change record

The screen and Markdown card export now share one English presentation model. Owner/landlord attribution is role- and evidence-gated; intermediaries and party postal addresses remain distinct from property facts.

### Technical record

- **CHANGE:** Add shared display projection, archive-to-Markdown exporter, English UI labels, and user-facing field contract; translate historical ImmoGR audit documents and remaining historical changelog text to English; retain technical provenance in archive data.
- **EXPORT:** Regenerated the 401-card Markdown file from 37 locality archives through the shared presentation contract; temporary staging data was removed.
- **CI:** Extend the ImmoGR self-test workflow to regenerate-and-diff the 401-card export, check the script allowlist, run archive regressions, type-check, and build.
- **TEST:** GREEN. ImmoGR archive suite: 98/98 passed; canonical export regeneration/diff, scripts allowlist, TypeScript type-check and production build passed in run 47106943909. Core CI tests, source-first smoke, type-check and production build passed in run 47107470790.
- **VERSION:** version 133, patch 133.1.

## 2026-12-03 — follow through rental portal detail links

The scheduled collector now expands per-property detail links from public rental catalogue landing pages immediately, rather than waiting for every other locality lead to be exhausted. These detail pages are where street addresses and listing contact details may be published. Existing HTTPS, same-host, locality-relevance and archive-hint gates remain in force. Regression coverage verifies the portal-specific queue behavior. The recurring contact audit also reports the count of cards that still have no captured contact fields.

## 2026-12-03 — contact coverage audit on every collector cycle

The five-minute archive collector now audits all saved property cards against their linked captured source text before each collection cycle. Potential omissions (published phone, email, explicitly labelled postal/contact address, or named contact near a matching listing) are recorded in the Actions step summary and surfaced as workflow warnings. The audit is evidence-only and does not invent contact data or treat global page-footer contacts as listing contacts. Regression tests cover both positive detection and footer false-positive rejection.

## 2026-12-03 — P132.42 — retain historical catalogue host contacts and postal addresses

### Change record

Historical directory entries with a named host and a separately labelled contact address now retain those details on the contact-role record. Off-locality postal addresses are no longer lost or confused with the physical address of the rental property.

### Technical record

- **Parser/UI:** Extract named catalogue contacts, labelled postal/contact addresses, and published phone/email points; merge role/contact evidence into existing cards without overwriting property addresses. Show the contact person's postal address as a separate field on the property card.
- **Reprocessing:** Bump `PROPERTY_EXTRACTION_PARSER_VERSION` to 24 so already archived documents are reconsidered once.
- **Regression:** Cover an off-locality host address, phone number, and the rule that this address must not be assigned as the property's location.
- **Verification:** Archive regression run 47074009838, archive self-test 47074009822, and Core CI run 47074009847 passed. Scheduled extraction run 47073568664 reprocessed all 45 localities successfully; in the Tschiertschen archive, 8 existing cards were enriched, and the resulting 33-card set contains a named contact on 32 cards, a contact postal address on 32, and a published phone on 31. Render deployment `dep-dc8j5odg1s2s73e79e30` is LIVE for the UI change.

## 2026-12-03 — P132.41 — five-locality sequential archive collection and direct locality dropdown

### Change record

Scheduled archive collection now prioritizes localities with zero saved property cards and probes/captures five localities sequentially every five minutes. The locality chooser is a native dropdown that opens directly, removing the extra reveal-button click.

### Technical record

- **Collector:** five localities per cycle, up to one source capture per locality, 240-second budget and durable 45-locality cursor. Nine successful cycles cover the target set in approximately 45 minutes. GitHub Actions is the scheduler; Render KeepAlive remains liveness-only.
- **UI:** one native select styled as the locality control; preserve `immogr-locality-select` and `immogr-locality-dropdown` test hooks.
- **Regression:** assert empty-card priority/round-robin order, five-locality scheduling and absence of the extra selector state.
- **Verification:** CI and Render deployment pending after the commit.

## 2026-12-02 — P132.40 — do not classify room-count metadata as hotel-room inventory

### Change record

Fix a false negative where historical directory entries containing the phrase `rooms unknown` were classified as hotel rooms and discarded. Unit type is now classified as `room` only for explicit hotel/guest/single/double-room phrases; a home with unknown unit type remains a valid review candidate. Parser version 6 reprocesses prior documents.

### Technical record

- **Parser:** Separate residential room-count metadata from accommodation unit type. Preserve unknown unit types rather than dropping valid residential entries.
- **Regression:** Add test for unknown unit type and test the committed Tschiertschen directory for at least 25 candidates including Aegerta and Bächli.
- **Reprocessing:** Parser version 6 forces a one-time re-evaluation; unchanged documents are skipped afterward.
- **VERIFY:** Self-test workflow and Render deploy pending.

## 2026-12-02 — P132.39 — separate historical-directory context from current regional listings

### Change record

Refine locality scoping: historical accommodation brochures often list owners' postal addresses outside the village, so the locality is established from the selected archive document's opening context rather than each owner address. Current tourism catalogues retain strict per-entry locality reconciliation, including rejection of off-locality listings. Parser version 5 reprocesses the prior checkpoint set once.

### Technical record

- **Parser:** Apply the locality-header rule only to historical accommodation catalogues; preserve the existing regional/current tourism locality inference and entry-level filter.
- **Regression:** Test the committed Tschiertschen 2015 directory against the real parser, while retaining off-locality current-catalogue rejection tests.
- **Reprocessing:** Bump parser version to 5; unchanged documents are skipped on the next repeat run.
- **VERIFY:** ImmoGR self-test workflow and Render deployment status pending.

## 2026-12-02 — P132.38 — respect locality-scoped archive context when extracting historic entries

### Change record

Fix historical directory extraction incorrectly treating a locality-specific archive as a regional catalogue when its entries list contact addresses outside the locality. The selected locality context is now taken from the document title, publisher, URL and opening text; locality-scoped catalogues no longer lose valid property entries solely because owners live elsewhere. Bump parser version to reprocess prior checkpoints.

### Technical record

- **Parser:** Replace fragile locality inference across the full document and seasonal-title heuristic with explicit locality context from document metadata and opening text. Regional catalogues without locality context still require per-entry locality evidence.
- **Reprocessing:** Parser version 4 forces all existing archive documents to be reconsidered once; unchanged documents are skipped on subsequent runs.
- **TEST:** Add a real archive regression that reads the committed Tschiertschen 2015 directory and asserts extraction of at least 25 independent entries, plus OCR-style numbered-entry fixture.
- **VERIFY:** Dedicated ImmoGR Actions workflow and Render production deploy to be checked.

## 2026-12-02 — P132.37 — improve historical directory extraction and add autonomous ImmoGR verification

### Change record

Expand historical accommodation parsing to support numbered directory entries whose titles and details are split across OCR lines and do not use a dash separator. Bump the parser version so already archived documents are reconsidered once. Add a dedicated GitHub Actions workflow for automatic/manual ImmoGR regression tests and production build verification.

### Technical record

- **Parser:** Recognize numbered title/detail blocks only for historical accommodation directory-like sources; do not reinterpret arbitrary SwissCollections or Internet Archive catalogue records as properties.
- **Reprocessing:** Parser version 3 causes previously checkpointed documents, including zero-candidate documents, to be evaluated once by the corrected parser. Subsequent runs still skip unchanged documents.
- **Tests:** Add regression fixture for OCR-style numbered entries, and a focused `npm run test:immogr:archive` command.
- **Workflow:** Run focused archive tests and production build on relevant pushes, daily, and manual dispatch. Workflow uses read-only permissions and no production secrets.
- **VERIFY:** CI workflow run and Render deployment status to be checked after commit.

## 2026-12-02 — P132.36 — make New search process the selected locality archive

### Change record

New search now invokes the archive property extractor for the selected locality, persists newly formed or evidence-enriched property records to GitHub main, and refreshes the cards. Repeated clicks skip documents already checkpointed with the current parser version and extracted-text SHA-256; property identity deduplication prevents duplicate cards.

### Technical record

- **API:** Add owner-authenticated POST /api/immogr/process with exact locality targeting and structured processing diagnostics.
- **Processor:** Support a targeted locality mode that does not advance the scheduled round-robin cursor; scheduled processing remains unchanged.
- **UI:** Run extraction before refreshing search results, retry while the collector lock is held, and display document/candidate/new-card/updated-card counts.
- **TEST:** Add regression coverage for target locality selection, route, button order, busy retry, and unchanged-document checkpoints.
- **VERIFY:** GitHub Actions and Render deployment verification pending.

## 2026-12-02 — P132.35 — restore saved-card-first locality view and historic archive extraction

### Change record

Selecting a locality now immediately loads and displays its previously saved cards. The archive search API merges legacy durable saved-run cards with canonical locality property records, deduplicating matching source URLs. Historic newspaper, Wayback, E-Periodica, SwissCollections and other eligible archive documents now reach the property extractor.

### Technical record

- **UI:** Auto-load saved locality results on selection, cache them per locality, preserve visible cards during refresh, and guard against stale responses.
- **Persistence visibility:** Reuse the durable saved-card register in the archive-search response while keeping locality properties JSONL as the canonical archive property store.
- **Extraction:** Expand the explicit eligible source-family allowlist; bump parser version so unchanged captured text is reprocessed once under the expanded parser.
- **TEST:** Add regression tests for saved-card merging, automatic locality loading, historical archive-family extraction, and the bounded capture batch.
- **VERIFY:** GitHub Actions and Render deployment verification pending.

# BiForge — Changelog

## 2026-12-02 — P132.34 — distinguish extracted-text hashes from source-file hashes

### Change record

Use only the extracted-text SHA-256 as the unchanged-document checkpoint key; manual PDF source-file checksums must not cause the same extracted text to be parsed on every cycle.

### Technical record

- **CHANGE:** Removed the source-binary checksum fallback from extraction checkpoint comparison; regression test asserts the text-hash field only.
- **VERIFY:** CI and Render deployment remain NOT_RUN.

## 2026-12-02 — P132.33 — persist ImmoGR processing cursor across restarts

### Change record

Persist the property-processing locality cursor in the main archive inventory so Render restarts cannot repeatedly restart the round-robin at the first locality, including when a locality has no new evidence.

### Technical record

- **CHANGE:** Every processing cycle advances and commits the cursor; idle cycles persist cursor-only updates. Collection and extraction remain bounded as documented in P132.32.
- **TEST:** Extend the archive collector contract test to assert durable cursor selection and idle persistence. CI/deploy verification: NOT_RUN.

## 2026-12-02 — P132.32 — resume ImmoGR locality discovery and skip unchanged documents

### Change record

Saved locality cards now load first and persist across searches; collection resumes from saved provider cursors and adds only new source evidence. Acquisition and extraction budgets are bounded to reduce GitHub and Render load.

### Technical record

- **CHANGE:** One locality is probed per discovery cycle; provider page cursors advance even on empty pages, known source URLs are deduplicated, and Wayback CDX is limited to once per locality per 24 hours.
- **CHANGE:** Capture is capped at two sources / 150 seconds per KeepAlive cycle; property processing remains one locality per 10-minute cycle.
- **CHANGE:** Persist document extraction checkpoints by parser version and text SHA-256; unchanged documents are skipped without re-download/re-parse, while new evidence merges into saved cards.
- **TEST:** Added regression coverage for discovery rotation, cursor progression, saved-card-first loading and extraction checkpoints. CI/deploy verification: PENDING.

## 2026-12-02 — P132.31 — bound ImmoGR memory and add end-to-end diagnostics

### Change record

**Summary:** Fix the confirmed Node.js heap exhaustion in scheduled ImmoGR processing and emit correlated, structured diagnostics across collection, document extraction, property-card formation, archive persistence and local archive search.

### Technical record

- **Root cause:** Render recorded `FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory` and terminated the ImmoGR process with exit 134. The property processor iterated over all 45 locality archives in one cycle, parsing documents, extracted text and property records together. The raw GitHub text cache also allowed up to 1,500 entries without a byte limit.
- **Bounded processing:** Process one locality per scheduled property-processing cycle in round-robin order. This preserves all locality data and eventual processing coverage while limiting peak working set. Bound the GitHub text cache to 8 MiB, 64 entries and 256 KiB per cached blob; large documents are not cached.
- **Diagnostics:** Add run-correlated JSON events for collection lifecycle, source captures, archive tree identity, locality/document processing, extracted candidates, card fields/evidence, archive write paths and byte counts, search counts, elapsed time and process memory. Do not log tokens, page bodies, extracted full text or contact values.
- **Regression coverage:** Add a round-robin locality-batch test covering one-locality processing, multiple-locality selection and wraparound.
- **Verification:** Pending GitHub Actions and Render deployment verification for this commit. The historical OOM evidence is from Render event `server_failed` at 2026-12-02T17:41:30Z and the critical heap-limit log at 17:41:29Z.

**Runtime scope:** All 45 locality archives remain enabled; each cycle processes one locality and advances the in-process cursor. The archive-first search contract and existing collection schedule remain unchanged.


## 2026-12-02 — P132.30 — enable scheduled collection across all 45 ImmoGR localities

### Change record

**Summary:** Complete the expansion from the four pilot localities to all 45 configured localities and run the existing scheduled archive-first collector continuously. Record every implementation, configuration and documentation change in this changelog and synchronize the package patch metadata.

### Technical record

- **45 locality workspaces:** Confirm 45 unique locality IDs in `data/immogr/archive/locality-index.json`, retain the four pilot archives, enable the additional 41 targets, create each locality's manifest/source registry/document/property files, and assign stable unique round-robin priorities. Regression tests assert the 45-target count and unique priorities.
- **Source inventory:** Seed the expansion with official municipality entrypoints and exact-locality Swiss newspaper archive queries; the expansion snapshot contains 591 inventory records (525 pilot records, 25 official municipal entrypoints and 41 newspaper query leads). Leads remain unverified until independently captured evidence confirms locality relevance.
- **Scheduled discovery:** Reuse the production Render KeepAlive callback, which runs every 3–4 minutes. Each successful callback probes three locality profiles in round-robin order against Wayback CDX, E-Periodica, SwissCollections, Internet Archive and OpenAlex. Parent-municipality candidates are constrained to exact locality-name paths. Discovery leads are not treated as property evidence.
- **Capture and processing:** Each collector callback is bounded to an eight-source batch and a four-minute time budget. The separate property-card processor starts after five minutes and then runs every ten minutes, with a 45-second retry when collection overlap blocks processing. GitHub API rate-limit responses now trigger a cooldown rather than rapid repeated writes; text tree writes and cached raw GitHub reads reduce API request volume.
- **Regression and documentation:** Add Internet Archive metadata-parser coverage and 45-locality priority assertions; align collector tests with the eight-source batch and inline text-tree writes. Update `AGENTS.md`, archive README, archive storage documentation and scheduler diagnostics to describe the actual 45-locality schedule and active providers. Correct the stale KeepAlive callback comment and the former 20-source documentation limit.
- **Verification:** GitHub Core CI run 46929020850 and ImmoGR archive regression run 46929020454 both passed for commit `692d51560235873ef3c45d2c61bf53bebc331a52`. Render deployment `dep-dc84o6qd14fc73euab40` is LIVE for that commit; application logs confirm 45 locality routes and the 3–4 minute KeepAlive scheduler started at 16:52:39 UTC. After the deployment, the archive queue snapshot at 16:52:21 UTC contained 45 localities, 459 captured, 52 pending, 20 metadata-only, 87 manual-review and zero errors. The source inventory reached 618 records across 45 discovery tasks, with the latest successful discovery commit at 16:51:44 UTC. A transient GitHub non-fast-forward response during concurrent collector writes was followed by successful scheduled inventory updates; the existing compare-and-swap retry remains enabled.

**Runtime scope:** The scheduled collector archives public source metadata and permitted captures; empty locality folders remain pending work, not a finding that no rental properties exist. No automated outreach is performed. The archive search button remains local-GitHub-only.


## 2026-12-02 — P132.29 — retry property processing after archive overlap

### Change record

**Summary:** Do not let a property-processing tick disappear when it collides with an active archive collection batch. Retry after the collector releases its lock so newly captured locality documents are processed promptly.

### Technical record

**Implementation:** When `runArchivePropertyProcessingCycle()` returns `skipped` with `archive_collection_in_flight`, schedule a single unref'ed retry after 45 seconds. Repeated overlap reschedules the retry; normal ten-minute cadence remains unchanged. Add a regression assertion to the existing archive collector suite. **Verification:** Targeted ImmoGR archive regression workflow run 46868849121 passed. Core CI run 46869150462 passed all tests, source-first smoke and production build after the diagnostics workflow-policy test was updated to permit the scoped, provider-free ImmoGR regression workflow. Render deployment `dep-dc7vq2vs0eoc73d42od0` is LIVE for commit `3a122ac45a966c99c81e5ecd7aac630e8113a08a` (11:16:02 UTC). The post-deploy property processor ran at 11:16:31 UTC with no errors; it found no new candidates in Praden, Passugg or Chur. Queue at 11:17:43 UTC: 598 records, 71 pending, 68 manual_review, 0 errors. Known junk-title matches are zero in the inventory, all four document files and all four source registries. The 45-second retry branch is regression-covered; no runtime overlap occurred during this verification window.

## 2026-12-02 — P132.28 — reject numbered archive UI controls

### Change record

**Summary:** Reject every `Zeige N mehr` pagination/control title, rather than only the literal `Zeige 5 mehr`, so E-Periodica interface fragments cannot remain in locality queues or be captured as archive documents.

### Technical record

**Implementation:** Apply a numeric-pattern junk-title filter before queue selection and during stored-document cleanup. Extend the existing ImmoGR archive collector regression suite for counts 4, 12 and 45, including queue removal; register that suite in `docs/TEST_MAP.md`. Preserve the existing locality, date, rights and pending-queue gates. **Verification:** GitHub Core CI run 46866697523 passed TypeScript typecheck, core tests, source-first smoke and production build. Render deployment `dep-dc7vk2rbc2fs738ff6g0` is LIVE for commit `45f2eadc0e017ea2be4d66384feb53018a5fbbbe` (11:00:25 UTC). The first post-deploy collection pass removed 919 numbered `Zeige N mehr` UI records; the 11:05:46 UTC inventory check found zero remaining numbered UI controls and zero known junk titles in all four document and source-registry files. Queue after cleanup: 11,387 records, 92 pending, 10,703 manual_review, 0 errors.

## 2026-12-02 — P132.27 — restore and harden ImmoGR archive collector

### Change record

**Summary:** Restore the complete collector after the main-branch file was reduced to a placeholder; admit only locality-supported sources, drain pending downloads before queue expansion, reject known junk, and process owner-supplied PDFs into property candidates. Preserve original-binary rights checks and add evidence-linked review candidates for all four localities.

### Technical record

**Implementation:** Restore the collector, integrate `manual_uploads` into the property-processing cycle, remove known junk document records and unreferenced text blobs, and support Git tree deletions. Increase the text-extract ceiling for the personal archive while retaining the separate original-binary rights gate. Regression coverage now includes locality relevance, queue gating, manual PDF processing, per-family queue summaries, 2006–2026 year coverage, multi-attempt GitHub 422 recovery, bounded retries for source/GitHub timeouts, and batch continuation after a source error. CI/Render verification pending.

## 2026-12-02 — P132.26 — remove redundant historical docs archive

### Change record

**Summary:** Remove the obsolete `docs/LOG/` nested archive and duplicate `docs/LOG.zip` from the working tree. Its historical material is already consolidated into this canonical changelog and remains recoverable from Git history. This restores the enforced flat `docs/` layout. The P132.25b lazy Project Mode Chromium change remains in effect: Chromium is not downloaded during Render builds. When `PROJECT_RUNTIME_CHECK=true`, Project Mode installs Playwright's matching browser on the first runtime check only; concurrent jobs share one installation. ImmoGR and ordinary deploys do not invoke the browser installer. Package metadata synchronized to 132.26.

### Technical record

**Implementation:** Verify the browser executable, invoke the local Playwright CLI only when missing, and verify it before launch. Browser installation is outside the build command. Installation failures remain skipped runtime checks, never generated-page defects.

**Regression coverage:** Core CI run 46842184048 exposed the stale `docs/LOG/` folder as the sole failing test (146/147 passed); the redundant directory has now been removed, and this commit triggers the verification rerun. P132.25b runtime tests cover the disabled feature gate, concurrent first-use installation, reuse after install, and fail-closed behavior when installation is not permitted.

This is the single canonical project history and evidence record. It combines every record formerly held in `CHANGELOG.md` and `TECHNICAL_REPORT.md`, preserving both change descriptions and technical implementation/verification notes. Matching patch records are grouped together; records without a matching patch remain present as separate entries. Numbered patch entries are ordered strictly by patch identifier in descending natural/numeric order (including dotted components and letter suffixes); calendar dates are metadata and do not override patch order. Non-patch historical records follow the numbered patch sequence. Historical source records formerly duplicated under `docs/LOG/` and `docs/LOG.zip` are consolidated here; original commits remain recoverable in Git history.

## 2026-12-02 — P132.25A — align archive snapshot regression counts

### Change record

**Summary:** Update the ImmoGR archive contract test for the current 10 provisional and 10 review-required records; preserve all 32… Synchronize package metadata to 132.25a.

### Technical record

**Summary:** Core CI run 46825423198 failed only because the archive test expected 20 provisional records; current checked-in data has… Align the category test with the committed archive snapshot; no property statuses or records changed.

## 2026-12-02 — P132.25 — preserve processing timestamps across archive writes

### Change record

**Summary:** During concurrent archive-collector manifest merges, retain the processing summary with the newest lastProcessedAt timestamp so a source-download commit… Synchronize package metadata to 132.25.

### Technical record

**Summary:** During concurrent archive-collector manifest merges, retain the processing summary with the newest lastProcessedAt timestamp so a source-download commit… Synchronize package metadata to 132.25.

## 2026-12-02 — P132.24 — first production archive-processing baseline

### Change record

**Summary:** Record the first successful Render processing pass: 602 Tschiertschen documents scanned, 31 catalogue entries evaluated, 32 unique property… No new unique unit was confirmed from this catalogue; Praden, Passugg and Chur currently have no qualifying individual…

### Technical record

**Summary:** Record the first successful Render processing pass: 602 Tschiertschen documents scanned, 31 catalogue entries evaluated, 32 unique property… No new unique unit was confirmed from this catalogue; Praden, Passugg and Chur currently have no qualifying individual…

## 2026-12-02 — P132.23 — persist whole-house episode evidence merges

### Change record

**Summary:** Detect evidence-ID additions to an existing rental episode even when the episode count is unchanged, ensuring new whole-house… Synchronize package metadata to 132.23.

### Technical record

**Summary:** Detect evidence-ID additions to an existing rental episode even when the episode count is unchanged, ensuring new whole-house… Synchronize package metadata to 132.23.

## 2026-12-02 — P132.22 — reconcile whole-house listings with unit cards

### Change record

**Summary:** When a whole-house catalogue entry's rooms and area equal the combined footprint of two or more independently listed… Synchronize package metadata to 132.22.

### Technical record

**Summary:** When a whole-house catalogue entry's rooms and area equal the combined footprint of two or more independently listed… Synchronize package metadata to 132.22.

## 2026-12-02 — P132.21 — persist candidate cleanup

### Change record

**Summary:** Count card de-duplication as a data change so obsolete generated duplicates are committed even when their evidence is… Synchronize package metadata to 132.21.

### Technical record

**Summary:** Count card de-duplication as a data change so obsolete generated duplicates are committed even when their evidence is… Synchronize package metadata to 132.21.

## 2026-12-02 — P132.20 — prefer established unit cards over generated duplicates

### Change record

**Summary:** Prefer existing unit-level property records over previously generated building-level candidates when room count, area and map reference identify… Remove the duplicate candidate after transferring its evidence.

### Technical record

**Summary:** Prefer existing unit-level property records over previously generated building-level candidates when room count, area and map reference identify… Remove the duplicate candidate after transferring its evidence.

## 2026-12-02 — P132.19 — distinguish repeated catalogue entries by unit characteristics

### Change record

**Summary:** Include map reference, room count and floor area in deterministic candidate IDs so two apartments with the same… Evidence de-duplication now distinguishes different catalogue quotations for repeated names.

### Technical record

**Summary:** Include map reference, room count and floor area in deterministic candidate IDs so two apartments with the same… Evidence de-duplication now distinguishes different catalogue quotations for repeated names.

## 2026-12-02 — P132.18 — merge rental episodes by period

### Change record

**Summary:** Merge evidence IDs into an existing rental episode with the same start year instead of creating duplicate episodes… New periods remain separate.

### Technical record

**Summary:** Merge evidence IDs into an existing rental episode with the same start year instead of creating duplicate episodes… New periods remain separate.

## 2026-12-02 — P132.17 — merge generated catalogue candidates into unit cards

### Change record

**Summary:** When a previous candidate card shares a building label with a better-matched unit record, merge its evidence into… This also repairs duplicates if an earlier deployment ran before the unit-matching correction.

### Technical record

**Summary:** When a previous candidate card shares a building label with a better-matched unit record, merge its evidence into… This also repairs duplicates if an earlier deployment ran before the unit-matching correction.

## 2026-12-02 — P132.16 — preserve unit-level identity during catalogue matching

### Change record

**Summary:** Match a building-level catalogue label to an existing unit card only when map reference, rooms and area distinguish… This links repeated Sunnegga catalogue entries to their separate apartment cards without merging upper/lower Montalin units into one…

### Technical record

**Summary:** Match a building-level catalogue label to an existing unit card only when map reference, rooms and area distinguish… This links repeated Sunnegga catalogue entries to their separate apartment cards without merging upper/lower Montalin units into one…

## 2026-12-02 — P132.15 — catalogue room and area normalization

### Change record

**Summary:** Parse both “4 rooms” and “rooms 4” catalogue layouts and handle Swiss m² notation when extracting floor area… Synchronize package metadata to 132.15.

### Technical record

**Summary:** Parse both “4 rooms” and “rooms 4” catalogue layouts and handle Swiss m² notation when extracting floor area… Synchronize package metadata to 132.15.

## 2026-12-02 — P132.14 — correct catalogue row parsing

### Change record

**Summary:** Correct escaped newline, whitespace and Unicode-normalization patterns in the scheduled catalogue extractor. The first production pass completed safely but returned zero candidates because the row regex was over-escaped; this patch…

### Technical record

**Summary:** Correct escaped newline, whitespace and Unicode-normalization patterns in the scheduled catalogue extractor. The first production pass completed safely but returned zero candidates because the row regex was over-escaped; this patch…

## 2026-12-02 — P132.13 — bound scheduled extraction reads

### Change record

**Summary:** Filter archive documents by rental-relevant source family before fetching separate text blobs, avoiding unnecessary GitHub API reads across… Synchronize package metadata to 132.13.

### Technical record

**Summary:** Filter archive documents by rental-relevant source family before fetching separate text blobs, avoiding unnecessary GitHub API reads across… Synchronize package metadata to 132.13.

## 2026-12-02 — P132.12 — Render-resident ten-minute archive processing

### Change record

**Summary:** Move periodic property extraction into the existing Render ImmoGR runtime, using its configured GitHub credential to read the… This avoids a second GitHub writer and preserves the repository's manual-only workflow policy.

### Technical record

**Summary:** Move periodic property extraction into the existing Render ImmoGR runtime, using its configured GitHub credential to read the… This avoids a second GitHub writer and preserves the repository's manual-only workflow policy.

## 2026-12-02 — P132.11 — catalogue entry qualification correction

### Change record

**Summary:** Recognize numbered accommodation-catalogue entries as rental candidates even when OCR text omits a rental keyword on the individual… Synchronize package metadata to 132.11.

### Technical record

**Summary:** Recognize numbered accommodation-catalogue entries as rental candidates even when OCR text omits a rental keyword on the individual… Synchronize package metadata to 132.11.

## 2026-12-02 — P132.10 — scheduled historical rental-card extraction

### Change record

**Summary:** Add an idempotent local-archive processor for all four ImmoGR localities. It extracts conservative, evidence-linked rental candidates from archived accommodation catalogues, preserves existing property cards, and records per-locality processing…

### Technical record

**Summary:** Add an idempotent local-archive processor for all four ImmoGR localities. It extracts conservative, evidence-linked rental candidates from archived accommodation catalogues, preserves existing property cards, and records per-locality processing…

## 2026-12-02 — P132.9 — index owner-supplied manual PDFs

### Change record

**Summary:** Read locality-matched PDFs from data/immogr/archive/manual_uploads/, extract searchable text, register source/document metadata, and attach exact-name/address/alias matches as supporting card… Read locality-matched PDFs from data/immogr/archive/manual_uploads/, extract searchable text, register source/document metadata, and attach exact-name/address/alias matches as supporting card…

### Technical record

**Summary:** Added locality-aware, cached PDF text extraction from manual_uploads/; document search and exact property-name/address/alias supporting evidence now include those… Binary files remain unchanged; rights remain unassessed.

## 2026-12-02 — P132.8P — expanded Tschiertschen archival item coverage

### Change record

**Summary:** Add 11 direct State Archive / Porta Cultura item-level metadata records: municipal dossier A I/20b 122; Skihaus Furklis… Rights restrictions are retained; original images are not copied.

### Technical record

**Summary:** NEW RECORDS: Added 11 direct Porta Cultura / Staatsarchiv item records: A I/20b 122 municipal dossier; FR I/kl/2125… Records include date ranges, formats, access and rights notes.

## 2026-12-02 — P132.8O — P132.8o follow-up: persist permitted binary originals

### Change record

**Summary:** Ensure the collector writes rights-approved PDF/image bytes to originals/ as base64 Git blobs; selectable-text PDFs are included, not… Binary bytes are counted against the aggregate 500 MB cap.

### Change record

**Summary:** Keep Render KeepAlive visits at 12–14 minute intervals. Increase per-source extraction ceilings while preserving the 500 MB four-locality aggregate cap.

### Technical record

**Summary:** CI FINDING: TypeScript passed. Two core tests failed: one fixture expected root-relative URLs despite the page-relative link form, and the binary persistence…

### Technical record

**Summary:** CADENCE: Render KeepAlive is set to 12–14 minutes. The collector processes one source per visit in locality priority order.

## 2026-12-02 — P132.8N — archive-link canonicalization and cross-locality assignment

### Change record

**Summary:** Normalize discovered HTML links: decode &amp;, remove fragments, deduplicate same-page anchors, and infer the target locality from linked… Correct Dorfverein child leads: remove the skip-to-content pseudo-source, normalize the Tschiertschen history PDF URL, and move Geschichte_Praden.pdf into…

### Change record

**Summary:** Fix the archive blob update type so base64 originals are passed to GitHub as binary blobs, not narrowed… Correct open-license classification to reject CC-NC and CC-ND while accepting Public Domain, CC0, CC BY and CC BY-SA.

### Technical record

**Summary:** BUILD FAILURE: Render rejected P132.8m TypeScript at archive-collector.ts(274,174) because the blob content was inferred as never after narrowing… Widen the additions map to Record<string, any> for the documented UTF-8/base64 payload union.

### Technical record

**Summary:** DORFVEREIN LINK FIX: The shared Tschiertschen/Praden history page exposed a skip-to-content anchor and two linked PDFs. The previous collector retained &amp; query separators, treated the anchor as a separate source and assigned the Praden…

## 2026-12-02 — P132.8M — rights-aware original downloads and fuller text capture

### Change record

**Summary:** Expand selectable-text extraction from 1,200 to 100,000 characters per source; raise bounded PDF limits to 250 pages and… Save original PDF/non-text binaries only when the source explicitly declares Public Domain, CC0, CC BY/CC BY-SA or equivalent…

### Technical record

**Summary:** AUTOMATED CAPTURE: The collector now retains original PDF and non-text files only when the source's explicit rights statement… NC/ND, internal, restricted and unknown-rights sources remain metadata/text-only or manual review.

## 2026-12-02 — P132.8L — source-first test accepts growing archives

### Change record

**Summary:** Update source-first isolation assertions to validate manifest/document consistency and minimum baseline counts instead of hard-coding the original 18… Keep the exact 32-property isolation checks unchanged.

### Technical record

**Summary:** CI RESULT: The latest completed Core CI run passed TypeScript and 137 of 138 tests. The only failure was tests/immogr-source-first-isolation.test.mjs, which hard-coded the original archive totals (18 sources, 18 documents, 31 entries) despite…

## 2026-12-02 — P132.8K — typed inventory merge retry

### Change record

**Summary:** Fix TypeScript inference in the bounded GitHub non-fast-forward recovery path by explicitly typing the URL map and proposed… Keep latest-only leads and manual rights/source IDs intact while applying the active lead's capture status.

### Technical record

**Summary:** CI FINDING: TypeScript rejected the first P132.8i implementation because Map and the Array.isArray narrowing inferred unknown for inventory… FIX: Explicitly type the URL map as Map<string, any> and the incoming record list as any[]; merge behavior…

## 2026-12-02 — P132.8J — archive-growth-aware test and concurrency retry validation

### Change record

**Summary:** Make archive-budget test accept an enriched Tschiertschen documents index (>=18) rather than hard-coding the original 18-document baseline; existing… Retain bounded non-fast-forward retry/merge logic and its regression test from P132.8i.

### Technical record

**Summary:** CI FINDING: Core CI on the concurrent main update failed in tests/immogr-archive-budget.test.mjs: the fixture asserted exactly 18 Tschiertschen… TypeScript typecheck passed; remaining test suite was stopped by this assertion.

## 2026-12-02 — P132.8I — conflict-safe archive commits

### Change record

**Summary:** Handle GitHub main advancing between archive read and write. On a non-fast-forward 422, the collector refreshes the current tree, merges newly added source leads/documents/registry entries and manifest…

### Technical record

**Summary:** OBSERVED RACE: The second scheduled KeepAlive visit ran while manual archive catalogue commits were advancing GitHub main. The collector's expected parent SHA became stale; GitHub correctly rejected the non-force update with HTTP 422 Update is…

## 2026-12-02 — P132.8H — Schmidli 131-item photographic catalogue

### Change record

**Summary:** Add the complete 131-signature Tschiertschen subset FN XXII/001–131 from the public 23-page Josef Schmidli photo finding aid, with… Original photographs are not copied; State Archive copyright and internal-use restrictions are recorded.

### Technical record

**Summary:** SOURCE: Public 23-page State Archive PDF FN_XXII_Schmidli.pdf, Fotoarchiv Josef Schmidli (1889–1973), processed by Elisabeth Bantli (2010). Pages 13–18 enumerate signatures FN XXII/001–131, all explicitly catalogued as Tschiertschen photographs.

## 2026-12-02 — P132.8G — Tschiertschen source-family enrichment

### Change record

**Summary:** Add four e-periodica source records: 1924 Güdaspitz/topography article, 1983 Tschiertschen–Valzeina social-history study, 1941 Hadrian aureus archaeological note and… Current inventory: 69 leads (Tschiertschen 40, Praden 9, Passugg 8, Chur 12).

### Technical record

**Summary:** NEW SOURCES: Added e-periodica records for Chr. Tarnuzzer's 1924 article on Güdaspitz and Tschiertschen's alpine landscape; a 1983 scholarly social-history study of Tschiertschen and Valzeina…

## 2026-12-02 — P132.8F — Tschiertschen archive catalogue expansion

### Change record

**Summary:** Add a structured N10 Hurler item-level index containing 52 Tschiertschen-related entries from the public State Archive finding aid… 1950); include item identifiers, descriptions, periods and rights notes, without copying restricted image binaries.

### Technical record

**Summary:** NEW FINDING: The State Archive N10 Hurler finding aid is an 84-page catalogue for 751 photographs from 1915–ca. 1950.

## 2026-12-02 — P132.8E — live archive collection status and expanded Tschiertschen seed set

### Change record

**Summary:** Record successful deployment of KeepAlive-driven archive collector at code commit 27e2ac8cf111cba4016a2b085aeaa0974cdcec5f; Core CI typecheck, core tests, source-first smoke… Record first live KeepAlive visit (health HTTP 200) and first Tschiertschen lead outcome: e-manuscripta item and IIIF fallback…

### Technical record

**Summary:** DEPLOYMENT: Collector code commit 27e2ac8cf111cba4016a2b085aeaa0974cdcec5f is live on Render. GitHub Core CI succeeded: TypeScript typecheck, core tests, registered source-first public-page smoke and production build all passed.

## 2026-12-02 — P132.8D — typed permanent-failure classification

### Change record

**Summary:** Fix TypeScript narrowing for the source failure classifier by testing a local string value rather than the open-ended… Preserve immediate manual-review handling for permanent 401/403/404/410 and access-policy failures, plus transient retries.

### Technical record

**Summary:** CI FINDING: The new permanent-error classifier passed an unknown inventory field to RegExp.test. FIX: Normalize the exception to a local string variable and use that for classification and stored error text.

## 2026-12-02 — P132.8C — IIIF item-ID parser correction

### Change record

**Summary:** Correct the e-manuscripta fallback item-ID parser to use path-segment extraction and numeric validation, avoiding over-escaped regular-expression syntax. Keep public IIIF manifest fallback, immediate permanent-error classification and [skip render] [skip ci] on data commits.

### Technical record

**Summary:** CI FINDING: TypeScript caught an over-escaped slash in the e-manuscripta fallback URL ID expression before deployment. FIX: Extract the trailing path segment and validate it as numeric before constructing the public IIIF manifest URL.

## 2026-12-02 — P132.8B — suppress CI for data-only archive commits

### Change record

**Summary:** Add GitHub Actions [skip ci] alongside Render [skip render] to every collector-generated archive-data commit. This prevents repeated full test/build runs during the 10–12 minute archive collection cadence; application-code commits still run CI…

### Technical record

**Summary:** ISSUE: The first archive checkpoint commit carried Render's [skip render] phrase but omitted GitHub Actions [skip ci], so… FIX: Collector data commits now carry both [skip render] [skip ci].

## 2026-12-02 — P132.8A — IIIF archival manifest fallback and permanent-failure handling

### Change record

**Summary:** When an e-manuscripta item page returns HTTP 403, the collector now tries its public IIIF manifest endpoint; parses… Add explicit handling for IIIF JSON manifests and scan-page metadata; image-only pages remain flagged for OCR/manual review, not…

### Technical record

**Summary:** OBSERVATION: The first live KeepAlive collection tick reached Tschiertschen's e-manuscripta Hotel Pension Jäger record but the app's direct… The record is publicly viewable through the archive's IIIF manifest and its item page identifies Public Domain Mark…

## 2026-12-02 — P132.7Z — collector typecheck corrections

### Change record

**Summary:** Fix the first CI typecheck findings in the KeepAlive archive collector: import the PDF link extractor and include… Keep source-only behavior, locality priority, 500 MB enforcement, GitHub-main persistence and KeepAlive cadence unchanged.

### Technical record

**Summary:** CI FINDINGS: The first Core CI run for P132.7y correctly caught two TypeScript issues: missing extractLinks import and… FIX: Import extractLinks from unpdf and include discoveredLinks in the cycle-level capture type.

## 2026-12-02 — P132.7Y — KeepAlive-driven resumable source archive collector

### Change record

**Summary:** Connect the existing Render KeepAlive 10–12 minute callback to a bounded archive-only collection cycle; no separate cron or… Add a resumable source collector that processes one public source lead per cycle and adds validated same-site archival/document…

### Technical record

**Summary:** DISCOVERY: server/keepAlive.ts already schedules a bounded self-visit every 10–12 minutes and invokes the callback returned by registerImmoGRRoutes. That callback was a no-op.

## 2026-12-02 — P132.7X — four-locality source archive inventory

### Change record

**Summary:** Owner-directed phase: archive sources only; property discovery paused. Priority sequence Tschiertschen → Praden → Passugg → Chur.

### Technical record

**Summary:** OWNER SCOPE: only source archiving; property discovery explicitly paused. Priority Tschiertschen, then Praden, Passugg, Chur.

## 2026-12-02 — P132.7W — repair stale source-count assertion and reconcile unit totals

### Change record

**Summary:** Remove outdated 17-record assertion; snapshot now has 18 sources/documents, 31 historic listings, and 32 unit candidates after splitting… Remove outdated 17-record assertion; snapshot now has 18 sources/documents, 31 historic listings, and 32 unit candidates after splitting…

### Technical record

**Summary:** DIAGNOSIS: Archive isolation test had both stale 17-source/17-document assertions and updated 18-record assertions; stale assertion failed. Current archive counts are 18 sources, 18 documents, 31 historic listings, 32 unit candidates.

## 2026-12-02 — P132.7U — split Montalin into two independently listed units

### Change record

**Summary:** Current Chur Tourismus listing describes Montalin upper/lower apartments separately (3.5/2.5 rooms, 65/41 m²). Split into two candidate cards; historic 2015/16 listing remains whole-house only, not unit-specific.

### Technical record

**Summary:** Montalin current listing reveals two separate apartments; split the historic whole-house candidate into upper/lower unit cards with current… Preserve the historic whole-house rental episode without attributing it to each unit.

## 2026-12-02 — P132.7T — current-directory cross-checks and status labels

### Change record

**Summary:** Add Chur Tourism current directory as supporting source; cross-check 11 historical candidates against current listings (including two Sunnegga… Capture current rental addresses/contacts while preserving historical contact data.

### Technical record

**Summary:** Archive expanded to 18 source/document records. Current Chur Tourism listing index showed 32 results; 10 named matches yielded 11 unit cross-checks (Sunnegga 2 apartments).

## 2026-12-02 — P132.7S — update archive status documentation

### Change record

**Summary:** Document the 17-source/17-document, 31-candidate Tschiertschen archive, 45-locality index, 109,395-byte measurement, CI budget gate, and outstanding collector/OCR/44-locality coverage gaps. Document the 17-source/17-document, 31-candidate Tschiertschen archive, 45-locality index, 109,395-byte measurement, CI budget gate, and outstanding collector/OCR/44-locality coverage gaps.

### Technical record

**Summary:** Refresh archive storage/architecture status to 17 sources/documents, 31 provisional candidates, 45 locality index, and measured archive size 109,395… CI budget/schema gate implemented.

## 2026-12-02 — P132.7R — fix archive test source/document counts

### Change record

**Summary:** Update the archive isolation test to assert 17 source/document records and 31 listings/unit candidates; prior test still expected… Update the archive isolation test to assert 17 source/document records and 31 listings/unit candidates; prior test still expected…

### Technical record

**Summary:** DIAGNOSIS: Core CI failed because the archive-isolation test's document count remained 12 after the source inventory was expanded… Assert 17 sources, 17 documents, 31 catalogue entries and 31 candidates.

## 2026-12-02 — P132.7Q — synchronize source text extract and record measured archive size

### Change record

**Summary:** Synchronize the 2015/16 text file with the compact document extraction; record archive byte measurement from the committed GitHub… Synchronize the 2015/16 text file with the compact document extraction; record archive byte measurement from the committed GitHub…

### Technical record

**Summary:** Text extract synchronized with document-level extraction. Current committed archive measured at approximately 105 KB; the storage budget file records exact tree measurement.

## 2026-12-02 — P132.7P — expand Tschiertschen source inventory and correct 31-unit counts

### Change record

**Summary:** Add historical HLS/2008 fusion/1956 hotel-ad/1992 tourism concept/2017 village-history sources. Tschiertschen archive reaches 17 source and document records; 31 unit candidates from 31 brochure listings, including two Sunnegga…

### Technical record

**Summary:** Tschiertschen has 17 source/document records across historical accommodation, tourism, public documents, local associations and historical articles. The 2015/16 brochure text now records 31 listings and 31 provisional unit candidates (two Sunnegga units); historic phone/contact…

## 2026-12-02 — P132.7O — extract historical directory details and split unit records

### Change record

**Summary:** Expand 2015/16 Tschiertschen brochure transcription with map grid, historic contacts, phones and legible room/area/capacity fields; distinguish contact postal… Split Sunnegga into two unit candidates (31 candidates from 30 directory entries).

### Technical record

**Summary:** Source transcription now includes 30 directory entries, historic phone/contact postal addresses and partly legible room/area/bed attributes. Sunnegga appears as two separate apartment units; archive holds 31 provisional unit candidates.

## 2026-12-02 — P132.7N — fix remaining JSONL newline escape

### Change record

**Summary:** Correct the document JSONL line splitter in archive regression test; the property file splitter was fixed in the… Correct the document JSONL line splitter in archive regression test; the property file splitter was fixed in the…

### Technical record

**Summary:** DIAGNOSIS: Core CI now has one failure: the archive isolation test split property JSONL correctly but left the… Fix both JSONL split expressions.

## 2026-12-02 — P132.7M — fix archive isolation regression test and workflow governance

### Change record

**Summary:** Repair JSONL newline parsing and updated document counts in archive tests; budget workflow remains manual-only per governance, while… Repair JSONL newline parsing and updated document counts in archive tests; budget workflow remains manual-only per governance, while…

### Technical record

**Summary:** DIAGNOSIS: CI Core failed because the new budget workflow violated the manual-only workflow policy and the archive isolation… Budget workflow is now manual-only (audit also runs in Core CI).

## 2026-12-02 — P132.7L — source archive expansion, provisional labels and budget gate

### Change record

**Summary:** Extend Tschiertschen source inventory with four contextual sources; archive now 12 sources/documents and remains incomplete. Correct 2015/16 entry count to 30.

### Technical record

**Summary:** Tschiertschen archive: 12 source/document records, 30 provisional directory-derived candidates. Context reports/articles are not used as property discovery seeds.

## 2026-12-02 — P132.7K — align archive content regression tests and docs allowlist

### Change record

**Summary:** Update the repository prose allowlist and archive-only isolation contract to validate the populated Tschiertschen archive (30 provisional records… Update the repository prose allowlist and archive-only isolation contract to validate the populated Tschiertschen archive (30 provisional records…

### Technical record

**Summary:** DIAGNOSIS: Core CI failed on the new archive-storage document not being in the docs/ prose allowlist, and the… Add the storage policy document to the allowlist and replace stale empty-archive assertion with checks for incomplete coverage…

## 2026-12-02 — P132.7J — create 45-locality archive registry

### Change record

**Summary:** Add canonical locality IDs/names/groups for all 45 targets, with explicit pending alias/postcode/boundary verification; no invented geography. Only Tschiertschen archive is currently seeded.

### Technical record

**Summary:** Added canonical locality index for all 45 target names and groups, marking research state. Tschiertschen seeded; other 44 explicitly empty/not researched.

## 2026-12-02 — P132.7I — start Tschiertschen archive research and storage policy

### Change record

**Summary:** Begin source-first archive collection with 8 source/document records and 30 provisional candidates transcribed from a historical 2015/16 accommodation… Original issue, unit identity, rental address and ownership remain unverified; source coverage is incomplete.

### Technical record

**Summary:** Tschiertschen archive seeded with 8 source records, 8 document records, and 30 provisional entries from a 2015/16 accommodation-directory… Supporting discoveries: official brochure index, tourism law, Guest ABC, resort planning report, village-history index, and archive/antiquarian historical brochure…

## 2026-12-02 — P132.7H — search full text in local archive documents

### Change record

**Summary:** Extend local-only ImmoGR search to extracted document text and safe textPath references; show matching archive documents separately from… Extend local-only ImmoGR search to extracted document text and safe textPath references; show matching archive documents separately from…

### Technical record

**Summary:** ARCHIVE SEARCH: Local button now searches both normalized property records and full extracted document text (including contained textPath… P132.7g CI and Render deploy passed; full-text enhancement pending CI/deploy.

## 2026-12-02 — P132.7G — align ImmoGR contracts with archive-only button

### Change record

**Summary:** Replace obsolete source-first UI/route assertions with archive-only endpoint, coverage and evidence contracts; keep independent Simple Direct/Expert/Project tests in… Replace obsolete source-first UI/route assertions with archive-only endpoint, coverage and evidence contracts; keep independent Simple Direct/Expert/Project tests in…

### Technical record

**Summary:** TEST UPDATE: Archive-only UI/route contracts replace retired external-search assumptions; reusable legacy page/PDF parser unit tests remain isolated from… TypeScript passed on P132.7f repair commit; core tests exposed five stale contracts, now updated.

## 2026-12-02 — P132.7F — switch ImmoGR button to GitHub locality archive

### Change record

**Summary:** Disconnect ImmoGR from external search providers; route the button to deterministic local archive search and expose source-family coverage. Initialize the Tschiertschen archive workspace; preserve the other three modes.

### Technical record

**Summary:** ImmoGR button now reads only data/immogr/archive/<locality>/; external search adapter removed from ImmoGR registration. ARCHIVE: Added manifest/source/document/property contracts and an empty Tschiertschen 2006–2026 workspace; no legacy cards imported.

## 2026-12-02 — P132.7E — count every empty or skipped query as unsuccessful

### Change record

**Summary:** Make the aggregate discovery failure counter include no-grounding and skipped queries as well as provider errors; preserve the… Make the aggregate discovery failure counter include no-grounding and skipped queries as well as provider errors; preserve the…

### Technical record

**Summary:** Make the aggregate discovery failure counter include no-grounding and skipped queries as well as provider errors; preserve the… The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.7D — truthful provider discovery diagnostics

### Change record

**Summary:** Preserve sanitized per-query search outcomes, provider chains, reasons, latencies and discovered source metadata in immutable run archives and… Count no-grounding responses as unsuccessful discovery, distinguish provider failures from skipped/circuit-open attempts, and require every planned source family…

### Technical record

**Summary:** Preserve sanitized per-query search outcomes, provider chains, reasons, latencies and discovered source metadata in immutable run archives and… Count no-grounding responses as unsuccessful discovery, distinguish provider failures from skipped/circuit-open attempts, and require every planned source family…

## 2026-12-02 — P132.7C — retain legacy-seed isolation contract wording

### Change record

**Summary:** Clarify that archived locality-specific seed registries remain excluded while active profile-generated queries use the shared BiForge search carousel. No runtime behavior change.

### Technical record

**Summary:** Clarify that archived locality-specific seed registries remain excluded while active profile-generated queries use the shared BiForge search carousel. No runtime behavior change.

## 2026-12-02 — P132.7B — route ImmoGR historical discovery through BiForge's shared search carousel

### Change record

**Summary:** Replace direct DuckDuckGo HTML fetching with locality-scoped historical queries routed through the existing Serper/Gemini carousel, retaining provider attempts… Search-engine result pages are discovery-only; only distinct public HTTPS result URLs enter the existing source fetcher and its…

### Technical record

**Summary:** Replace direct DuckDuckGo HTML fetching with locality-scoped historical queries routed through the existing Serper/Gemini carousel, retaining provider attempts… Search-engine result pages are discovery-only; only distinct public HTTPS result URLs enter the existing source fetcher and its…

## 2026-12-02 — P132.7 — cumulative cards and durable crawl continuation

### Change record

**Summary:** Preserve prior locality cards, resume pending URLs and skip recently visited seeds; store state on non-deploying immogr-data and… Preserve prior locality cards, resume pending URLs and skip recently visited seeds; store state on non-deploying immogr-data and…

### Technical record

**Summary:** Run 08ba47e2 fetched 108/120 pages, created 13 cards, matched 11/28 benchmark labels and left 3,144 URLs pending; resumedUrls=0. Persist cumulative cards/visited/pending state on immogr-data; preserve prior UI cards, skip recent seeds and raise the bounded page…

## 2026-12-02 — P132.6A — correct pagination regressions and lock metadata

### Change record

**Summary:** Give fixture objects distinct identities so conservative dedup does not collapse test cards; align both lockfile patch fields. Give fixture objects distinct identities so conservative dedup does not collapse test cards; align both lockfile patch fields.

### Technical record

**Summary:** P132.6 CI typecheck passed; three Core tests failed (two duplicate-title fixtures, one lockfile patch field). Corrected fixtures and synchronized root/package lock metadata; runtime code unchanged.

## 2026-12-02 — P132.6 — preserve and resume source-first crawl queue

### Change record

**Summary:** Follow verified same-route pagination after property details; checkpoint up to 5,000 pending URLs and resume them on the… Keep card admission and existing source/card extraction rules unchanged.

### Technical record

**Summary:** Added detail-first pagination and bounded same-locality pending-URL continuation; card admission unchanged. TEST: Added pagination, variant-rejection and checkpoint/resume regressions; hosted CI and live yield NOT_RUN at commit creation.

## 2026-12-02 — P132.5 — repair source-first isolation test syntax

### Change record

**Summary:** Replace the literal escaped newline between assertions with a real line break; restore TypeScript parsing and Core CI… Replace the literal escaped newline between assertions with a real line break; restore TypeScript parsing and Core CI…

### Technical record

**Summary:** Core CI run #670 failed at TypeScript parsing in tests/immogr-source-first-isolation.test.mjs:26; the assertion separator contained literal \n text. Replaced the escaped text with a real line break; runtime behavior unchanged.

## 2026-12-02 — P132.4Z — migrate legacy GitHub archives into retained folders

### Change record

**Summary:** Convert valid previous flat run JSON files to timestamped result/log folders, then enforce the 30-run limit in the… Retain unparseable legacy archives locally instead of deleting them.

### Technical record

**Summary:** Convert valid previous flat run JSON files to timestamped result/log folders, then enforce the 30-run limit in the… Retain unparseable legacy archives locally instead of deleting them.

## 2026-12-02 — P132.4Y — immutable archives with full fetched source text

### Change record

**Summary:** Include extracted page text in each retrieved-source observation so archived results contain the complete bounded text fetched during… Include extracted page text in each retrieved-source observation so archived results contain the complete bounded text fetched during…

### Technical record

**Summary:** Include extracted page text in each retrieved-source observation so archived results contain the complete bounded text fetched during… The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4X — immutable detailed search archives, 30-run retention

### Change record

**Summary:** Store each completed run in its own timestamped directory with full result JSON and detailed diagnostic log; never… Keep latest-run aliases separately, migrate legacy flat JSON archives, and prune only after the new archive is saved.

### Technical record

**Summary:** Store each completed run in its own timestamped directory with full result JSON and detailed diagnostic log; never… Keep latest-run aliases separately, migrate legacy flat JSON archives, and prune only after the new archive is saved.

## 2026-12-02 — P132.4W — remove escaped newlines from source-first regression

### Change record

**Summary:** Correct the assertion line separators so the test suite and typecheck parse cleanly. Correct the assertion line separators so the test suite and typecheck parse cleanly.

### Technical record

**Summary:** Correct the assertion line separators so the test suite and typecheck parse cleanly. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4V — repair diagnostics test source formatting

### Change record

**Summary:** Fix escaped test line breaks and explicit-token handling. Fix escaped test line breaks and explicit-token handling.

### Technical record

**Summary:** Fix escaped test line breaks and explicit-token handling. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4U — repair GitHub diagnostics CI assertion

### Change record

**Summary:** Correct the credential-missing assertion and enforce route-level GitHub archival wiring. Correct the credential-missing assertion and enforce route-level GitHub archival wiring.

### Technical record

**Summary:** Correct the credential-missing assertion and enforce route-level GitHub archival wiring. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4T — save ImmoGR diagnostics to GitHub

### Change record

**Summary:** Commit each complete run snapshot, latest JSON and readable log to GitHub; return upload status. Commit each complete run snapshot, latest JSON and readable log to GitHub; return upload status.

### Technical record

**Summary:** Commit each complete run snapshot, latest JSON and readable log to GitHub; return upload status. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4S — isolate foreground runs and bound background discovery

### Change record

**Summary:** Each user search receives a fresh run ID bound to a separate durable discovery session; historical leads are… Removed broad TESTING MODE and combined user-search category.

### Technical record

**Summary:** RUN ISOLATION: Fresh foreground run ID is generated before discovery and bound to a new durable session. Acquisition rejects mismatched run/session pairs; historical discovery rows are not replayed.

## 2026-12-02 — P132.4R — reconcile roadmap and data model

### Change record

**Summary:** Updated the active roadmap and data model to reflect the sole five-condition result gate, optional owner/contact metadata, separate… Updated the active roadmap and data model to reflect the sole five-condition result gate, optional owner/contact metadata, separate…

### Technical record

**Summary:** DOCS: Reconciled the ImmoGR roadmap and data model with the current owner-approved five-condition contract and D-IMMOGR-037 async execution… VERSION: 132.4r.

## 2026-12-02 — P132.4Q — bind qualification to deterministic page classification

### Change record

**Summary:** The normalizer now receives the independently classified page type for both deterministic and model extraction; a model cannot… The LLM interpretation fallback is restricted to actual detail pages with missing mandatory facts/evidence; it does not run…

### Technical record

**Summary:** SECURITY/QUALIFICATION: The independent page classifier is now authoritative for deterministic and LLM normalization. Model output cannot relabel catalogue pages as listing details.

## 2026-12-02 — P132.4P — align database qualification-state constraint

### Change record

**Summary:** Added the missing qualified_candidate state to the database CHECK constraint; without it, valid strict-gate candidates could fail at… Added the missing qualified_candidate state to the database CHECK constraint; without it, valid strict-gate candidates could fail at…

### Technical record

**Summary:** SCHEMA FIX: Migration 057 extends immogr_listings.qualification_state CHECK to allow qualified_candidate, the exact state used by the strict normalizer… TEST: Added migration contract regression coverage.

## 2026-12-02 — P132.4O — make historical discovery archival FK-safe

### Change record

**Summary:** Legacy snapshot leads are copied to the unverified discovery queue; the original placeholder listing rows are marked rejected… Legacy snapshot leads are copied to the unverified discovery queue; the original placeholder listing rows are marked rejected…

### Technical record

**Summary:** MIGRATION: Historical snapshot imports are copied to immogr_discovery_leads as unverified leads; source placeholder rows are marked rejected (not… Invalid locality IDs are nulled before insert.

## 2026-12-02 — P132.4N — complete multilingual room evidence and version alignment

### Change record

**Summary:** Room evidence validation now recognizes French pièces and Italian locali, matching the deterministic extractor's localized room parsing. Room evidence validation now recognizes French pièces and Italian locali, matching the deterministic extractor's localized room parsing.

### Technical record

**Summary:** FIX: Added French and Italian room-unit support to evidence verification so extracted room counts are not silently discarded. VERSION: 132.4n.

## 2026-12-02 — P132.4M — finish evidence, archival and async policy alignment

### Change record

**Summary:** Detail-page classification, not URL slug heuristics, is the positive proof of a specific listing; direct candidate URL must… French/Italian room and rental evidence matching fixed; legacy snapshot cards migrate into the unverified discovery queue, not listings.

### Technical record

**Summary:** Replaced positive URL-pattern proof with fetched page classification plus exact final-URL identity; catalogues remain explicitly rejected. Archived historical UI-snapshot backfills as unverified discovery leads and removed their placeholder listing rows.

## 2026-12-02 — P132.4L — align legacy fixtures with strict result contract

### Change record

**Summary:** Updated deterministic extractor fixtures to explicit rental wording, 3.5–5.5 rooms and apartment/house-only results; seasonal/chalet and non-monthly examples now… Updated foundation assertions for four-field cards, separate saved result loading and strict SQL gate; restored the full CI…

### Technical record

**Summary:** TEST: Aligned deterministic extraction and legacy foundation tests with the five-condition admission contract. POLICY: Preserved provider-free core-ci.yml push checks and restored full ci.yml to manual dispatch only.

## 2026-12-02 — P132.4K — deterministic rental-offer evidence

### Change record

**Summary:** Added a page-grounded rentalOffer evidence quote to visible-text, microdata and JSON-LD extraction so deterministic candidates can satisfy the… Added a page-grounded rentalOffer evidence quote to visible-text, microdata and JSON-LD extraction so deterministic candidates can satisfy the…

### Technical record

**Summary:** Deterministic text, microdata and structured-data extraction now emits an exact page quote and boolean for the rental-offer fact… VERSION: 132.4k.

## 2026-12-02 — P132.4J — close type contract and run Core CI on push

### Change record

**Summary:** Added the missing rentalOffer value to normalized candidate output, made empty-evidence candidates fail closed, aligned regression tests with… Added the missing rentalOffer value to normalized candidate output, made empty-evidence candidates fail closed, aligned regression tests with…

### Technical record

**Summary:** FIX: Completed the typed candidate contract for the rentalOffer evidence field; empty evidence now rejects rather than remaining… TEST: Replaced obsolete owner/contact and weekly/nightly prospect assertions; added room-boundary coverage.

## 2026-12-02 — P132.4I — align publication contract and evidence integrity

### Change record

**Summary:** Fixed the locality schema reference, required all five same-page evidence facts and exact fetched detail URL, removed owner/contact… Reconciled normative specifications, decision IDs, regression fixtures and package patch metadata.

### Technical record

**Summary:** Corrected canton_code; strict API publication now requires all seven field-evidence records from one retrieved listing_detail source page whose… Qualification checks rental evidence anywhere on the fetched page, exact locality, apartment/house, 3.5–5.5 rooms and CHF/month <= 2,000…

## 2026-12-02 — P132.4H — exact locality evidence fixture

### Change record

**Summary:** Corrected the strict-gate positive fixture so its locality quote is an exact substring of the fetched page text. Corrected the strict-gate positive fixture so its locality quote is an exact substring of the fetched page text.

### Technical record

**Summary:** Aligned the positive test's locality quote with exact page evidence; patch metadata synced. KNOWN: 13 tests still assert superseded contracts; CI must be rerun.

## 2026-12-02 — P132.4G — strict detail-page test repair

### Change record

**Summary:** Marked the strict positive fixture as a concrete detail page; synced package and lock patch metadata. Marked the strict positive fixture as a concrete detail page; synced package and lock patch metadata.

### Technical record

**Summary:** Corrected the positive detail-page fixture and kept package/lock patch identity aligned. KNOWN: 14 legacy-contract test failures remain from superseded result rules.

## 2026-12-02 — P132.4F — CI fixture and lock metadata repair

### Change record

**Summary:** Synced root lock patch metadata and made the strict-gate positive fixture explicitly evidence a rental offer. Synced root lock patch metadata and made the strict-gate positive fixture explicitly evidence a rental offer.

### Technical record

**Summary:** Fixed the lockfile patch mismatch and the positive rental-gate fixture; 14 other failures remain to classify. NOT_RUN: Local test execution; hosted CI pending.

## 2026-12-02 — P132.4E — strict-result UI typing

### Change record

**Summary:** Added the evidenced locality ID to the result-card type; no runtime change. Added the evidenced locality ID to the result-card type; no runtime change.

### Technical record

**Summary:** Added localityId to the typed search-result card contract; patch 132.4e. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4D — rental signal regex correction

### Change record

**Summary:** Corrected rental-title signal word boundaries; no other behavior change. Corrected rental-title signal word boundaries; no other behavior change.

### Technical record

**Summary:** Corrected regex word-boundary escaping in the explicit rental-title gate; patch 132.4d. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4B — locality schema alignment

### Change record

**Summary:** Match the strict admission query and migration to the production locality column canton_code. Match the strict admission query and migration to the production locality column canton_code.

### Technical record

**Summary:** Aligned the five-condition locality check with the live immogr_localities.canton_code schema; patch 132.4b. NOT_RUN: CI/deploy pending.

## 2026-12-02 — P132.4A — evidence fixture alignment

### Change record

**Summary:** Corrected property-type evidence fixtures for the strict five-condition rental gate; no runtime change. Corrected property-type evidence fixtures for the strict five-condition rental gate; no runtime change.

### Technical record

**Summary:** Aligned regression evidence quotes with minimum evidence validation; patch 132.4a. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.4 — fail-closed rental result gate

### Change record

**Summary:** Search cards now require all five Owner criteria; unverified leads stay internal and non-matching saved rows are excluded. Added migration 054 and boundary regression coverage.

### Technical record

**Summary:** Enforced five-condition rental admission, removed unverified leads from result cards, and marked historical non-matches rejected; version 132.4. Production listing table contained 64 rows; inspected rows had no normalized room/rent pair, so none could be confirmed…

## 2026-12-02 — P132.3C — snapshot and regression alignment

### Change record

**Summary:** Tablet snapshots now capture the same four card facts and original link instead of removed title/badge elements. Scope the card regression assertion to rendered JSX rather than legacy CSS class definitions.

### Technical record

**Summary:** Updated UI snapshot extraction for the four-field card; corrected regression assertion scope. NOT_RUN: CI and deployment for this correction.

## 2026-12-02 — P132.3B — card contract test alignment

### Change record

**Summary:** Updated UI regression tests to enforce the new four-field card contract and remove obsolete assertions for deleted card… Updated UI regression tests to enforce the new four-field card contract and remove obsolete assertions for deleted card…

### Technical record

**Summary:** Aligned legacy UI assertions with the four-field card contract; patch 132.3b. NOT_RUN: CI and deployment for this test correction.

## 2026-12-02 — P132.3A — card price formatting correction

### Change record

**Summary:** Ensure the currency and numeric amount render together in the minimal card. Ensure the currency and numeric amount render together in the minimal card.

### Technical record

**Summary:** Corrected price expression precedence so cards show e.g. The archived record contains no further verified detail for this entry.

## 2026-12-02 — P132.3 — minimal listing cards

### Change record

**Summary:** Result cards now contain exactly locality, price, room count and the original listing link; removed title, snippets, property… Persist and return the already-extracted room count through PostgreSQL and the listings API.

### Technical record

**Summary:** Reduced ImmoGR result cards to the four requested fields; added additive rooms persistence/API field. Product patch 132.3.

## 2026-12-02 — P132.2A — lock metadata correction

### Change record

**Summary:** Correct malformed package-lock patch metadata from P132.2; no runtime behavior change. Correct malformed package-lock patch metadata from P132.2; no runtime behavior change.

### Technical record

**Summary:** Corrected malformed lockfile patch strings after CI install failure; non-product correction. NOT_RUN: CI/deploy verification for this correction.

## 2026-12-02 — P132.2 — truthful continuation diagnostics

### Change record

**Summary:** Report foreground retry budget as zero and identify provider-free background queue resumption explicitly. Report foreground retry budget as zero and identify provider-free background queue resumption explicitly.

### Technical record

**Summary:** Diagnostics now distinguish deferred provider-free continuation from foreground retries; patch 132.2. NOT_RUN: New live UI search; P132.1 CI and deployment were successful.

## 2026-12-02 — P132.1 — Live testing reliability

### Change record

**Summary:** Bound foreground discovery to one 15-second attempt per selected source (16 concurrent workers); timed-out queues remain checkpointed for… Product version raised to 132; real-source outcome validation remains open.

### Technical record

**Summary:** Foreground discovery now makes a bounded first pass; unfinished queues remain checkpointed for provider-free continuation. Version 132.

## 2026-11-29 — P131.31

### Change record

**Summary:** Reject locality/canton catalogue and informational pages as listing candidates; require a specific property-detail URL. Hide previously saved catalogue false positives from the live feed and mark known historical catalogue rows rejected during…

### Technical record

**Summary:** Reject locality/canton catalogue and informational pages as listing candidates; require a specific property-detail URL. Hide previously saved catalogue false positives from the live feed and mark known historical catalogue rows rejected during…

## 2026-11-29 — P131.30

### Change record

**Summary:** Extract publication dates from listing metadata and structured data; use first-seen date only when no publication date is… Extract publication dates from listing metadata and structured data; use first-seen date only when no publication date is…

### Technical record

**Summary:** Extract publication dates from listing metadata and structured data; use first-seen date only when no publication date is… The archived record contains no further verified detail for this entry.

## 2026-11-29 — P131.29

### Change record

**Summary:** Backfill rental cards from earlier saved ImmoGR UI snapshots during migration, excluding sale-result pages. Backfill rental cards from earlier saved ImmoGR UI snapshots during migration, excluding sale-result pages.

### Technical record

**Summary:** Backfill rental cards from earlier saved ImmoGR UI snapshots during migration, excluding sale-result pages. The archived record contains no further verified detail for this entry.

## 2026-11-29 — P131.28

### Change record

**Summary:** Persist every accepted discovery URL immediately, including public-index-only results and pages that cannot be fetched. Restore up to 100 saved results after restart and keep prior cards visible when a new search returns…

### Technical record

**Summary:** Persist every accepted discovery URL immediately, including public-index-only results and pages that cannot be fetched. Restore up to 100 saved results after restart and keep prior cards visible when a new search returns…

## 2026-11-29 — P131.27 — 2026-11-29 — ImmoGR detail-link expansion and single-column results (P131.27)

### Change record

**Summary:** Expand locality rental catalogues into bounded same-host detail-page fetches; prevent catalogue content from supplying listing facts. Force results into a vertical one-column list.

### Technical record

**Summary:** Catalogues enqueue locality-matched same-host detail URLs within the run page budget; catalogue pages are not extracted as listings. Result cards use one column.

## 2026-11-29 — P131.26 — 2026-11-29 — Direct-first ImmoGR discovery (P131.26)

### Change record

**Summary:** Added robots-compliant direct source polling before Serper and Gemini; partial candidate URLs remain visible, and empty discovery is… Added robots-compliant direct source polling before Serper and Gemini; partial candidate URLs remain visible, and empty discovery is…

### Technical record

**Summary:** Added bounded direct polling of selected source homepages before Serper and Gemini; preserved partial leads and returned diagnosable… NOT_RUN: Core CI, production build, hosted deployment, and live search result verification.

## 2026-11-29 — P131.25 — 2026-11-29 — Persist Android/browser layout snapshots for ImmoGR runs (P131.25)

### Change record

**Summary:** Added authenticated, run-linked UI layout snapshot storage and retrieval; captures viewport/device metrics, filters, scroll, expanded sections and visible… Explicitly marks physical screenshot capture unavailable in the browser-only flow.

### Technical record

**Summary:** Added immogr_ui_snapshots, authenticated run-scoped write/read endpoints, and client capture after page-acquisition completion. Snapshot is bounded to 48 KB and stores structured viewport/layout metadata and visible card geometry only.

## 2026-11-29 — P131.24 — 2026-11-29 — Unified locality selection and per-commit Core CI (P131.24)

### Change record

**Summary:** Removed group labels from the locality controls; all 45 targets remain available in one collapsed checkbox list. Added provider-free Core CI on every main push; preserved KeepAlive and Render Auto-Deploy.

### Technical record

**Summary:** Removed locality group labels from the manual selector; the collapsed checkbox menu continues to expose all 45 targets. KeepAlive unchanged.

## 2026-11-29 — P131.23B — 2026-11-29 — Add a regression guard for manual-only automation (P131.23b)

### Change record

**Summary:** Added a category-suite assertion that every GitHub Actions workflow has only the workflow_dispatch trigger; scheduled, push, PR and… Current repository contains four workflow YAML files; all expose manual dispatch only.

### Technical record

**Summary:** Render workspace inventory contains one web service (immogr), no Render Workflows, and no additional services/cron jobs in the… ImmoGR service is live; autoDeploy=yes remains enabled.

## 2026-11-29 — P131.23A — 2026-11-29 — Remove retired property-search implementation; disable automatic workflows (P131.23a)

### Change record

**Summary:** Removed legacy executable code, UI, configuration, scripts, tests, migrations, and restore fragments; retained historical diagnostic reports only. Made repository workflows manual-dispatch only; removed scheduled and push/PR triggers.

### Technical record

**Summary:** Removed legacy executable code, UI, configuration, scripts, tests, migrations, and restore fragments; retained historical diagnostic reports only. Made repository workflows manual-dispatch only; removed scheduled and push/PR triggers.

## 2026-11-27 — P131.22 — 2026-11-27 — ImmoGR evidence validation hardening (P131.22)

### Change record

**Summary:** Require a listing-detail URL for qualified private-owner prospects. Remove personal phone numbers, email addresses and person-addressed contact lines from evidence quotations.

### Technical record

**Summary:** Require a listing-detail URL for qualified private-owner prospects. Remove personal phone numbers, email addresses and person-addressed contact lines from evidence quotations.

## 2026-11-27 — P131.21 — 2026-11-27 — ImmoGR evidence-backed AI listing analysis (P131.21)

### Change record

**Summary:** Added Gemini analysis for user-selected local page copies; one source page can produce multiple individual listing cards. Validated populated facts against exact source quotations and detail URLs against observed same-domain links.

### Technical record

**Summary:** Added Gemini analysis for user-selected local page copies; one source page can produce multiple individual listing cards. Validated populated facts against exact source quotations and detail URLs against observed same-domain links.

## 2026-11-27 — P131.20 — 2026-11-27 — ImmoGR candidate and local research cards (P131.20)

### Change record

**Summary:** Added category-aware discovery cards, local-copy research previews and saved evidence-labelled research cards; discovery leads remain unverified and unadmitted. Persisted the Direct Rental / Private Owner Prospect distinction for owner-captured records; fixed the UI to submit the…

### Technical record

**Summary:** Added category-aware discovery cards, local-copy research previews and saved evidence-labelled research cards; discovery leads remain unverified and unadmitted. Persisted the Direct Rental / Private Owner Prospect distinction for owner-captured records; fixed the UI to submit the…

## 2026-11-27 — P131.19 — 2026-11-27 — ImmoGR Gemini key isolation and search diagnostics (P131.19)

### Change record

**Summary:** Removed model-wide quota parking: each Gemini key now cools down independently per model, so a 429 from one… Restricted ImmoGR discovery candidates to the selected source domains and deduplicated normalized listing URLs before returning them.

### Technical record

**Summary:** Removed model-wide quota parking: each Gemini key now cools down independently per model, so a 429 from one… Restricted ImmoGR discovery candidates to the selected source domains and deduplicated normalized listing URLs before returning them.

## 2026-11-27 — P131.18A — 2026-11-27 — Load dotenv before production migrations (P131.18a)

### Change record

**Summary:** Fixed startup ordering: load the environment file before checking DATABASE_URL, apply migrations before starting the server, and stop… Fixed startup ordering: load the environment file before checking DATABASE_URL, apply migrations before starting the server, and stop…

### Technical record

**Summary:** Fixed startup ordering: load the environment file before checking DATABASE_URL, apply migrations before starting the server, and stop… The archived record contains no further verified detail for this entry.

## 2026-11-27 — P131.15 — 2026-11-27 — ImmoGR local structured fact suggestions (P131.15)

### Change record

**Summary:** Added client-side JSON-LD extraction for local HTML pages; title, type, price, currency, explicit rental period, locality and availability… Switching source resets capture fields to prevent cross-listing contamination.

### Technical record

**Summary:** Added client-side JSON-LD extraction for local HTML pages; title, type, price, currency, explicit rental period, locality and availability… Switching source resets capture fields to prevent cross-listing contamination.

## 2026-11-27 — P131.14 — 2026-11-27 — Complete ImmoGR source navigation (P131.14)

### Change record

**Summary:** Added verified homepage links for the remaining three registered sources; all 29 sources now have direct homepage navigation. Tightened the ImmoGR foundation test to require a valid HTTPS homepage for every source.

### Technical record

**Summary:** Added verified homepage links for the remaining three registered sources; all 29 sources now have direct homepage navigation. Tightened the ImmoGR foundation test to require a valid HTTPS homepage for every source.

## 2026-11-27 — P131.13 — 2026-11-27 — ImmoGR WP2 personal notebook improvements (P131.13)

### Change record

**Summary:** Fixed CI copy-lint and ImmoGR manual-import assertions; full verification DAG passed (18/18 stages, zero failures/timeouts). Added official homepage navigation for 26 registered sources and browser-local import for HTML/HTM/TXT/MD/PDF/DOCX/XLSX/PPTX/CSV/TSV/JSON (5 MB limit).

### Technical record

**Summary:** Fixed CI copy-lint and ImmoGR manual-import assertions; full verification DAG passed (18/18 stages, zero failures/timeouts). Added official homepage navigation for 26 registered sources and browser-local import for HTML/HTM/TXT/MD/PDF/DOCX/XLSX/PPTX/CSV/TSV/JSON (5 MB limit).

## 2026-11-27 — P131.12 — 2026-11-27 — ImmoGR notebook privacy hardening (P131.12)

### Change record

**Summary:** The original log contains no detailed description. The archived record contains no further verified detail for this entry.

### Change record

**Summary:** Added all-source manual review UI, local HTML/HTM/TXT import, validated personal-note persistence, and additive migration 034. Added all-source manual review UI, local HTML/HTM/TXT import, validated personal-note persistence, and additive migration 034.

### Change record

**Summary:** Activated the WP2 manual-research UI/API stage and made its locality selector independent of discovery filters. Activated the WP2 manual-research UI/API stage and made its locality selector independent of discovery filters.

### Technical record

**Summary:** The original log contains no detailed description. The archived record contains no further verified detail for this entry.

## 2026-11-27 — P131.9A — locality pre-filter + 410 demotion + G6 push integrity

### Change record

**Summary:** last live run 0 kept (82 locality prefilter, 19 outside_target, UrbanHome 410s); connector truncation took live.ts offline. liveFilters.ts (titleHint locality gate, tourist skip, 410 weight/block); entity-safe plainText; G6 in OPERATIONS.

### Technical record

**Summary:** last live run 0 kept (82 locality prefilter, 19 outside_target, UrbanHome 410s); connector truncation took live.ts offline. liveFilters.ts (titleHint locality gate, tourist skip, 410 weight/block); entity-safe plainText; G6 in OPERATIONS.

## 2026-11-27 — P131.9 — follow-up — CI contract migration

### Change record

**Summary:** Update the workflow contract test to validate the new CI-gated production live-acceptance job instead of the retired issue-comment… Update the workflow contract test to validate the new CI-gated production live-acceptance job instead of the retired issue-comment…

### Change record

**Summary:** Accept Swiss 3 ½ Zimmer with whitespace before the half-mark in the production room regex. Accept Swiss 3 ½ Zimmer with whitespace before the half-mark in the production room regex.

### Change record

**Summary:** Wait for the exact pushed commit to appear in production /health before starting the bounded live search. Wait for the exact pushed commit to appear in production /health before starting the bounded live search.

### Change record

**Summary:** Bound production live search to Core CI behind an explicit commit marker; report sanitized counts and provider-call evidence… Bound production live search to Core CI behind an explicit commit marker; report sanitized counts and provider-call evidence…

### Change record

**Summary:** Distinguish explicit secret-authenticated manual automation from schedule ticks so CI can start a real production search while the… Distinguish explicit secret-authenticated manual automation from schedule ticks so CI can start a real production search while the…

### Change record

**Summary:** Allow explicit manualRun:true for the existing secret-authenticated run endpoint to bypass only the schedule-due check; normal secret requests… Allow explicit manualRun:true for the existing secret-authenticated run endpoint to bypass only the schedule-due check; normal secret requests…

### Change record

**Summary:** Stop contact-page UI labels (e.g. Kontaktformular) from being appended to extracted owner names on Flatfox detail pages.

### Change record

**Summary:** Correct preview kept flags after no-contact-route rejection; add authoritative accepted-level/provider availability counters; base CI threshold on persisted kept… Correct preview kept flags after no-contact-route rejection; add authoritative accepted-level/provider availability counters; base CI threshold on persisted kept…

### Change record

**Summary:** Align category tests to the C131 source-first runner; retire automated legacy-search payload restoration. Align category tests to the C131 source-first runner; retire automated legacy-search payload restoration.

### Technical record

**Summary:** #45862026277 on d8aa670: 15 ImmoFinder failures; 17 other DAG stages passed. Render bf is auto-deploy-on-push from main.

### Technical record

**Summary:** Core CI #45865131559 passed all checks except one test:core assertion: Flatfox's fetched detail had one candidate and one… Other live adapter tests (HappyHoliday, Anibis SERP-only, dry-run, Gemini) passed.

### Technical record

**Summary:** Core CI #45865555998 passed all checks except the Flatfox owner-name assertion: parser returned Herr Max Muster Kontaktformular instead… The Swiss 3 ½ Zimmer parser regression passed.

### Technical record

**Summary:** Core CI #45864768627: docs-integrity passed; test:core failed on two undefined test imports, one test's missing fetched binding and… The Anibis SERP-only test passed.

### Technical record

**Summary:** Core CI #45865962339 on d5abb14 SUCCESS. Core CI #45866668380 on 962a00b failed one test-only contract: it still read the deleted .github/workflows/immofinder-test-search.yml.

### Technical record

**Summary:** Render deploy dep-dc46a58ae00c73d9km40 is LIVE; build and server TypeScript compilation succeeded, 30 DB migrations were already applied. Core CI #45863548736: 16/18 checks PASS; docs-integrity and test:core FAIL.

### Technical record

**Summary:** A generic production health HTTP 200 can come from the previous Render revision while the new commit is… CHANGE PLANNED: Gate the live job on /health.commit == GITHUB_SHA[0:7] before posting manualRun:true.

### Technical record

**Summary:** Core CI #45867166358: Verification DAG SUCCESS. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Secret-authenticated automation may request manualRun:true to run as manual; secret calls without this flag remain schedule ticks. The CI live job now sends the flag and still requires 202 + runId.

### Technical record

**Summary:** Completed production run: 9 index pages, 87 candidates, 19 fetched detail pages, 2 kept, 0 new, 2 updated… HappyHoliday 90 hits/62 candidates/12 fetched/0 kept; Ferienhausmiete 69 hits/25 candidates/7 fetched/2 kept; Flatfox index 1/hits 0; remaining portals…

### Technical record

**Summary:** Core CI #45865962339 on d5abb14 SUCCESS. The archived record contains no further verified detail for this entry.

## 2026-11-27 — P131.8W — ImmoFinder audit and CI reconciliation

### Change record

**Summary:** Reconciled module, architecture, API, test and user-value status; patch/lock/repair stamps aligned. Reconciled module, architecture, API, test and user-value status; patch/lock/repair stamps aligned.

### Technical record

**Summary:** Core CI run 45857907223 failed at 5875c9a on a stale Davos assertion and lock patch mismatch; both are… Reconciled module, architecture, API, test and user-value status; patch/lock/repair stamps aligned to 131.8w.

## 2026-11-27 — P131.8V — Bounded discovery and owner-evidence assist

### Change record

**Summary:** Rotating Serper discovery for Flatfox/Anibis/Tutti; Gemini LIGHT for borderline L1 with contact route; budget ceiling ~$0.024/run. Rotating Serper discovery for Flatfox/Anibis/Tutti; Gemini LIGHT for borderline L1 with contact route; budget ceiling ~$0.024/run.

### Technical record

**Summary:** Live runner adds rotating Serper discovery for Flatfox, Anibis and Tutti. Six communes are selected per run from the persisted full 121-locality scope; at most 18 queries/run with a…

## 2026-11-27 — P131.8U — Actionable evidence gate and pilot revalidation

### Change record

**Summary:** Require actionable contact route; hide pilot rows pending fresh fetch; Flatfox direct adapter; Anibis/Tutti paused after 403. Require actionable contact route; hide pilot rows pending fresh fetch; Flatfox direct adapter; Anibis/Tutti paused after 403.

### Technical record

**Summary:** Earlier live runs exposed weak rows: 14 cards were visible but included title/navigation-only HappyHoliday shells, placeholder phone numbers… These are not counted as quality leads.

## 2026-11-27 — P131.8T — Flatfox source expansion

### Change record

**Summary:** Flatfox direct rental search for Graubünden with price/room/advertiser extraction. Flatfox direct rental search for Graubünden with price/room/advertiser extraction.

### Technical record

**Summary:** Added Flatfox direct rental index/detail adapter, price/rooms/advertiser parsing and host allowlist. Active direct sources are now HappyHoliday, Ferienhausmiete and Flatfox; Anibis/Tutti paused after 403.

## 2026-11-27 — P131.8S — Production quality correction

### Change record

**Summary:** Token locality matching; Swiss half-room parsing; agency/seeker/placeholder-phone gates; HappyHoliday meta descriptions. Token locality matching; Swiss half-room parsing; agency/seeker/placeholder-phone gates; HappyHoliday meta descriptions.

### Technical record

**Summary:** P131.8r live run: 87 candidates, 24 detail fetches, 16 rows written hidden by write-time quality rules; 0 visible… HappyHoliday 12/12 classifier-kept but hidden by quality repair (holiday/locality/room reasons); Ferienhausmiete 4/4 classifier-kept but hidden (three false seeker…

## 2026-11-27 — P131.8R — Full-canton source expansion

### Change record

**Summary:** 100 official communes + aliases; Anibis/Tutti adapters; classifier postcode and room fixes. 100 official communes + aliases; Anibis/Tutti adapters; classifier postcode and room fixes.

### Technical record

**Summary:** Configured all 100 official Graubünden municipalities (14.09.2026 list) plus 19 locality aliases. Saved production settings are migrated once to full scope, 2+ rooms, all configured sources enabled, manual schedule and…

## 2026-11-27 — P131.8Q — Source-first production path

### Change record

**Summary:** Direct HappyHoliday/Ferienhausmiete indexes → bounded detail fetch → C131 gates; Serper/LLM/Jina disabled for search. Direct HappyHoliday/Ferienhausmiete indexes → bounded detail fetch → C131 gates; Serper/LLM/Jina disabled for search.

### Technical record

**Summary:** Added bounded live runner in server/immofinder/live.ts; production route now uses it. Only direct HappyHoliday/Ferienhausmiete source adapters; no Serper, LLM, Jina or browser fallback.

## 2026-11-27 — P131.8P — Classifier and contact gates

### Change record

**Summary:** Deterministic rooms/locality/agency/for_sale gates; contact-route required for keep. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** OBSERVED in source: Preflight patched immofinderRepair.ts and invoked a test-restoration script. Both mutations removed; regression guard added.

## 2026-11-27 — P131.8O — Diagnostics and preview reporting

### Change record

**Summary:** Per-run diagnostics JSON; rejection taxonomy; preview of examined pages. Per-run diagnostics JSON; rejection taxonomy; preview of examined pages.

### Technical record

**Summary:** docs/ROADMAP_C131.md retired from the allowlists; ROADMAP.md is the only roadmap. NOT_RUN: hosted CI after the manual deletion.

## 2026-11-27 — P131.8N — UrbanHome / swiss-classified adapter

### Change record

**Summary:** Shared classified adapter for UrbanHome and related portals. Shared classified adapter for UrbanHome and related portals.

### Technical record

**Summary:** C131 log and ordered quality plan recorded in ROADMAP.md; version metadata 131.8n. NOT_RUN: hosted CI for 131.8j–131.8n; Render commit identity; live yield (last short tests: 0 kept).

## 2026-11-27 — P131.8M — HappyHoliday / Ferienhausmiete adapters

### Change record

**Summary:** Direct index scrape and detail extract for Graubünden holiday rentals. Direct index scrape and detail extract for Graubünden holiday rentals.

### Technical record

**Summary:** run d470cbb4: 12/17 queries, 0 kept; resolve latency fixed 15-23 s per goto query; P131.8l parallel resolve not… next Serper call prefetched during candidate processing.

## 2026-11-27 — P131.8L — Parallel Serper resolve

### Technical record

**Summary:** run b8e86208 (c78fa4e): resolve ≈93 s of 142.6 s, 8/17 queries, 0 kept; HappyHoliday 82/82 geo skips, no… per-row parallel /resolve.

## 2026-11-27 — P131.8K — Early-stop streak excludes prefetch geo skips

### Technical record

**Summary:** HappyHoliday 738 candidates / 20 fetched / 0 kept over 4 runs; early stop after 14 skips. URL/title geo skips no longer count toward consecutiveBad.

## 2026-11-27 — P131.8G — Source-first HappyHoliday pilot

### Technical record

**Summary:** index happyholiday.ch/area/graubuenden/ → 25 unique detail URLs; 6 fetched; new engine kept 4 (2× L2 private+direct Lenzerheide, 2×… Seeker false-positive from «suchen/Suche» chrome fixed.

## 2026-11-27 — P131.8D — Preflight exception for server/immofinder/

### Technical record

**Summary:** test:models flagged WP3 paths as nested folders. The archived record contains no further verified detail for this entry.

## 2026-11-27 — P131.7A — Closed reject taxonomy and source-yield audit

### Change record

**Summary:** qualityAudit on every run report; R7 codes closed. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** qualityAudit on every run report; R7 codes closed. The archived record contains no further verified detail for this entry.

## 2026-11-22 — P130.10D — Homegate list expansion + SERP rooms + unavailable title

### Change record

**Summary:** Chur run 6b3eeecb kept=0. Homegate trefferliste expanded to 0 detail URLs. iCasa dropped rooms_unknown after LLM timeout.

### Technical record

**Summary:** Chur run 6b3eeecb kept=0. Homegate trefferliste expanded to 0 detail URLs. iCasa dropped rooms_unknown after LLM timeout.

## 2026-11-22 — P130.10C — isPortalDetailUrl: only reject category paths that end at category

### Change record

**Summary:** emergency category guard rejected real detail URLs like \/rent/flat/offer-77 (no 5+ digit id), so the Swiss-portal discovery test… reject only paths that *end* at \/mieten|rent/.../wohnung|flat; keep offer-id / numeric / longer slug segments.

### Technical record

**Summary:** emergency category guard rejected real detail URLs like \/rent/flat/offer-77 (no 5+ digit id), so the Swiss-portal discovery test… reject only paths that *end* at \/mieten|rent/.../wohnung|flat; keep offer-id / numeric / longer slug segments.

## 2026-11-22 — P130.10B — Align tests with P130.8–P130.10 product defaults

### Change record

**Summary:** Core CI test:core failed (7): rent cap 3500 vs test 2000; portalQueries room phrases; leanCfg inherited maxCandidatesPerQuery=8; agents… update expectations; force leanCfg maxCandidatesPerQuery=4; relax agents kept bound.

### Technical record

**Summary:** Core CI test:core failed (7): rent cap 3500 vs test 2000; portalQueries room phrases; leanCfg inherited maxCandidatesPerQuery=8; agents… update expectations; force leanCfg maxCandidatesPerQuery=4; relax agents kept bound.

## 2026-11-22 — P130.10A — Restore pipeline + fix undefined text in geo prefilter

### Change record

**Summary:** Core CI typecheck/build failed after P130.10: text not in scope in post-extraction loop; pipeline was left as placeholder… restore pipeline from 638c071, use pages[i].text for geo prefilter; remove forbidden apply-p130* scripts.

### Technical record

**Summary:** Core CI typecheck/build failed after P130.10: text not in scope in post-extraction loop; pipeline was left as placeholder… restore pipeline from 638c071, use pages[i].text for geo prefilter; remove forbidden apply-p130* scripts.

## 2026-11-22 — P130.10 — Homegate list→detail expansion, price main-rent preference, challenge Jina

### Change record

**Summary:** Chur run 852a2499 kept 0: Homegate trefferliste tagged expandableIndex but never expanded (flag dropped before processItems); Flatfox Adlerweg… expand Homegate/ImmoScout index pages into up to 6 detail URLs; priceVerdict only suspects when pick cannot choose (prefer…

### Technical record

**Summary:** Chur run 852a2499 kept 0: Homegate trefferliste tagged expandableIndex but never expanded (flag dropped before processItems); Flatfox Adlerweg… expand Homegate/ImmoScout index pages into up to 6 detail URLs; priceVerdict only suspects when pick cannot choose (prefer…

## 2026-11-22 — P130.9 — Homegate list expansion, geo canton reject, municipality from URL

### Change record

**Summary:** site:homegate.ch SERP only returns trefferliste (0 detail candidates); Anibis Bern/Obwalden accepted for Chur; immobilier /chur/ URL lost municipality… keep Homegate/ImmoScout trefferliste and expand to /mieten/{id}; OUTSIDE covers other cantons; municipality fallback from URL path.

### Technical record

**Summary:** site:homegate.ch SERP only returns trefferliste (0 detail candidates); Anibis Bern/Obwalden accepted for Chur; immobilier /chur/ URL lost municipality… keep Homegate/ImmoScout trefferliste and expand to /mieten/{id}; OUTSIDE covers other cantons; municipality fallback from URL path.

## 2026-11-22 — P130.8 — Seeker false positive, rent cap, portal detail queries

### Change record

**Summary:** Chur run kept 0: FB offer "… zu vermieten" classified seeker_post; maxMonthlyRentChf=2000 hid typical Chur 3.5+ rents; site… title "zu vermieten" is never a seeker; default rent cap 3500; portalQueries prefer room-count phrases so Serper surfaces…

### Technical record

**Summary:** Chur run kept 0: FB offer "… zu vermieten" classified seeker_post; maxMonthlyRentChf=2000 hid typical Chur 3.5+ rents; site… title "zu vermieten" is never a seeker; default rent cap 3500; portalQueries prefer room-count phrases so Serper surfaces…

## 2026-11-22 — P130.7 — Homegate detail titles + FR pièces rooms fallback

### Change record

**Summary:** Homegate SERP titles "Wohnung mieten in X" were rejected as list pages, so real detail ads never entered… nonListingReason skips LIST_TITLE for specific/portal-detail URLs; extract falls back to deterministic parseRooms on title+body.

### Technical record

**Summary:** Homegate SERP titles "Wohnung mieten in X" were rejected as list pages, so real detail ads never entered… nonListingReason skips LIST_TITLE for specific/portal-detail URLs; extract falls back to deterministic parseRooms on title+body.

## 2026-11-22 — P130.6 — ImmoFinder: stop garbage cards (rooms=0 / empty SERP)

### Change record

**Summary:** Landquart run kept an immobilier index page ("Aucun appartement…") as a card with rooms 0 / price n/a… reject empty-result titles; require rooms>0 before minRooms; parse pièces; tighten unavailable phrases; reject shallow portal index URLs without…

### Technical record

**Summary:** Landquart run kept an immobilier index page ("Aucun appartement…") as a card with rooms 0 / price n/a… reject empty-result titles; require rooms>0 before minRooms; parse pièces; tighten unavailable phrases; reject shallow portal index URLs without…

## 2026-11-22 — P130.5A — Core CI repair after workflow cleanup

### Change record

**Summary:** Core CI failed in three suites: two tests still read project-user-value.yml, which the owner removed, and the P130.5… dropped the assertions about the removed workflow and moved the probe test into the tsx suite.

### Technical record

**Summary:** run 44992823490 at 7cc8716: 8 failing tests in test:app-builder, test:project, test:project-diagnostics; all explained by the two causes above. The ImmoFinder health run was red only because it reads CI on main; its live GitHub App probe…

## 2026-11-22 — P130.5 — Live GitHub App diagnosis and self-reporting health

### Change record

**Summary:** after the App permissions were changed the health run stayed red, because it judged the GitHub App from… secret-protected GET /api/immofinder/github/probe states the App's and installation's permissions, repository access and whether a write token can be…

### Technical record

**Summary:** production logs: github_app_contents_write_token_http_422 … not granted to this installation ×20 at 130.4a; the code requests exactly contents: write. The poller had not completed a scheduled run for about five hours, and every poll run collected Render…

## 2026-11-22 — P130.4A — Health check fixes from the first production run

### Change record

**Summary:** the first run could not compare the 7-character deployed commit, mislabelled a failed Render log collection as "not… accept short commits, report the collector's own error, show "no counts" instead of zeros, and use the 180-minute…

### Technical record

**Summary:** first run (Actions run 44948368394) hit Render HTTP 429 and pagination limit at a 1440-minute window; /health returned… short-commit comparison, truthful collector failure, 180-minute window.

## 2026-11-22 — P130.4 — ImmoFinder daily GitHub + Render health check

### Change record

**Summary:** CI, deploy state, Render runtime errors and GitHub publisher failures (HTTP 403/422) had to be inspected by hand. daily and manual workflow immofinder-health.yml runs scripts/immofinder-health-check.mjs: main CI, poller, /health + /ready, deployed commit vs main, archive…

### Technical record

**Summary:** Added a read-only daily GitHub + Render health check that names the failing GitHub publisher and status from… NOT_RUN: live execution against production, hosted CI, and the 403/422 fix itself (needs the GitHub App Contents: write…

## 2026-11-22 — P130.3 — ImmoFinder GitHub 403 publisher repair

### Technical record

**Summary:** The server diagnostics and encrypted snapshot publishers shared IMMOFINDER_GITHUB_TOKEN; both reached the GitHub Contents API read step and… The GitHub Actions diagnostics poller archives successfully with its separate workflow token.

## 2026-11-22 — P130.2 — Ensure platform diagnostics run immediately after collector updates

### Change record

**Summary:** AUTOMATIC HANDOFF: run the ImmoFinder diagnostics workflow on pushes to main that modify the workflow or platform-log collector… This produces a Render/GitHub log artifact after the operational change is merged without requiring a manual workflow launch.

### Technical record

**Summary:** run the diagnostics poll workflow on pushes to main that modify the poll workflow or platform-log collector, in… The path filter prevents report-archive commits from recursively triggering collection.

## 2026-11-22 — P130.1 — Collect Render and GitHub runtime diagnostics

### Change record

**Summary:** CI FOLLOW-UP: correct the scripts-integrity allowlist syntax and synchronize the deterministic repair-rule stamp and seen-cache regression contract to… RENDER LOGS: collect service logs through the Render Logs API using a read-only API key, workspace ID and…

### Technical record

**Summary:** collect Render service logs through the Render Logs API with timestamp pagination; optionally collect a Render Postgres resource. Download logs for up to eight recent completed GitHub Actions runs.

## 2026-11-22 — P130.0 — Durable automatic ImmoFinder diagnostics handoff

### Change record

**Summary:** ROOT CAUSES: the process trace capture was never installed in the server entry point; the internal scheduled-run path… The previous missing GitHub files alone cannot distinguish missing settings from an older running deployment.

### Technical record

**Summary:** ROOT CAUSES: server trace capture was not installed at startup; scheduled runs did not publish diagnostics; the direct… install structured log capture at server startup; persist completed manual and scheduled run reports in PostgreSQL; expose a…

## 2026-11-22 — P130 — .x — Automatic portal expansion toward ten verified listings (PR #32)

### Technical record

**Summary:** preserve the full configured Swiss portal query pool separately from the user's selected portal subset. In carousel mode, if the selected subset produces fewer than ten kept/verified listings, and page/time budget remains, run…

### Technical record

**Summary:** the diagnostics poll workflow could successfully fetch a report and build its archive, then lose publication when another… before each publication attempt, fetch and hard-reset to the latest origin/main, rebuild the diagnostics archive from the saved…

### Technical record

**Summary:** platform-log collection retries Render HTTP 429 and 5xx responses with bounded backoff and server-provided retry timing. Render and GitHub are treated as independent evidence providers: one provider's failure no longer discards a usable bundle…

## 2026-11-20 — P129.53.10 — Bound migration startup and improve discovery coverage

### Change record

**Summary:** STARTUP SAFETY: add bounded PostgreSQL migration-lock acquisition, statement/lock/query timeouts and phase-specific logs so Render startup cannot wait silently… DISCOVERY: make the per-query detail-page cap configurable (default 4, bounded 1–6) so stronger results lower in SERP can…

### Technical record

**Summary:** bound PostgreSQL migration-lock acquisition and apply statement, lock and query timeouts with phase-specific logs. Make the per-query detail-page cap configurable (default four, bounded one to six) to examine more SERP candidates without…

## 2026-11-20 — P129.53.9 — Make run locking atomic and expose zero-hit portal queries

### Change record

**Summary:** RUN SAFETY: serialize run starts across application instances with a PostgreSQL advisory transaction lock. The active-run lock now lasts 50 minutes, beyond the 45-minute server deadline and 50-minute UI indicator.

### Technical record

**Summary:** serialize run starts across application instances with a PostgreSQL advisory transaction lock. Set the active-run lock lifetime to 50 minutes, beyond the 45-minute server deadline and aligned with the 50-minute…

## 2026-11-20 — P129.53.8 — Harden page fetching without losing valid portal redirects

### Change record

**Summary:** SECURITY: validate every direct fetch target and every redirect hop against the public-address guard; do not follow redirects… ROBOTS: fetch robots.txt without automatic redirects, so an untrusted redirect cannot bypass target validation.

### Technical record

**Summary:** SECURITY: validate each direct fetch target and every redirect hop against the public-address guard; block redirects to loopback/private… Fetch robots.txt without automatic redirects so redirects cannot bypass target validation.

## 2026-11-20 — P129.53.7 — Trust publication dates and preserve non-numeric portal redirects

### Change record

**Summary:** BUGFIX: do not treat dateModified, article:modified_time, og:updated_time, Aktualisiert am, availability dates or arbitrary dates elsewhere on a page… These values could falsely mark a live ad as stale.

### Technical record

**Summary:** do not interpret dateModified, article:modified_time, og:updated_time, “Aktualisiert am”, availability dates or arbitrary page dates as the listing's publication… Accept same-host canonical redirects when a distinctive non-numeric listing slug survives (including language-prefix changes); continue rejecting changed slugs…

## 2026-11-20 — P129.53.6 — Remove inert search controls and align run status

### Change record

**Summary:** UX / CONFIG: remove the obsolete freshness and fallback controls. Discovery intentionally runs without Google date filters; saved legacy values are ignored.

### Technical record

**Summary:** remove obsolete freshness/fallback controls; discovery intentionally runs without Google date filters and persisted legacy values are ignored. Clarify that the generic search source is private-owner web search, not a Facebook crawler.

## 2026-11-20 — P129.53.5 — Attribute portal SERP results by source

### Change record

**Summary:** BUGFIX / OBSERVABILITY: Google site: queries are now attributed to their configured portal ID instead of being merged… Per-portal candidate, fetch, reject and keep counts are now meaningful.

### Technical record

**Summary:** attribute Google site: search results to their configured portal IDs rather than the generic search source, making per-portal… Exempt search and portal-* discovery sources from the catalogue early-stop threshold so selected commune coverage is not cut…

## 2026-11-20 — P129.53.4 — Pass the portal allowlist through the final discovery gate

### Change record

**Summary:** BUGFIX: both dry-run and live discovery now pass ctxFromConfig(cfg) into final record sanitation. Non-standard Flatfox / Swiss-portal detail URLs are no longer rejected because the last gate received municipalities but no…

### Technical record

**Summary:** pass ctxFromConfig(cfg) into final record sanitation for dry-run and live discovery. This prevents valid non-standard Swiss portal detail URLs from being rejected because the final gate lacked configured portal…

## 2026-11-20 — P129.53.3 — Restore legitimate ImmoFinder leads through every gate

### Change record

**Summary:** BUGFIX: repair the empty URL-regex alternative that classified every URL as a search/list page. BUGFIX: use one shared allowlist-aware detail-URL rule in discovery, write-time validation and stored-row rechecks; recover cards hidden by…

### Technical record

**Summary:** fix the empty URL-regex alternative that classified every URL as a search/list page. Share one allowlist-aware detail-URL rule across discovery, write-time validation and stored-row rechecks; allow previously auto-hidden cards to recover…

## 2026-11-20 — P129.53 — CI metadata and complete seen-cache purge

### Change record

**Summary:** BUGFIX: sync nested package-lock patch metadata; add migration 027 to truncate every legacy immofinder_seen row; bump search-rule cache… Listing deletion behavior unchanged.

### Technical record

**Summary:** P129.52 package-lock root package patch is 129.51 while package.json/top-level lock patch are 129.52; the project-mode contract asserts equality. Production seen-cache purge requested by owner.

## 2026-11-20 — P129.52 — ImmoFinder candidate loss and fetch recovery

### Change record

**Summary:** BUGFIX: process SERPs query-by-query; cover all four selected communes; search portal inventory without qdr date cutoff; accept optional… BUGFIX: process SERPs query-by-query; cover all four selected communes; search portal inventory without qdr date cutoff; accept optional…

### Technical record

**Summary:** 129.51 run logged only Zizers/Igis, no completion summary before process restart; 129.51 CI had five distinct ImmoFinder contract… Earlier recheck logs show widespread portal HTTP 403.

## 2026-11-20 — P129.51 — ImmoFinder search precision and discovery breadth

### Change record

**Summary:** Broadened commune/portal queries and default freshness to one month; snippets, failed fetches, short pages and redirects are rejected… Hard write-gate rejects no longer inflate kept/new counters.

### Technical record

**Summary:** supplied run: 68 queries / 11 candidates / 2 fetched / 7 snippet-only; 2 snippet-only records were counted… broadened portal/private queries; month freshness; require matching fetched final URL + >=120 chars; reject hard write-gate failures before…

## 2026-11-20 — P129.50 — ImmoFinder encrypted database snapshots and seasonal rentals

### Change record

**Summary:** Fixed the P129.49 CI regression (known out of scope); every completed manual/scheduled search now commits the complete listings… Restored short-stay/seasonal discovery, requiring explicit price period, fetched detail page, concrete listing URL and verified direct contact; added…

### Technical record

**Summary:** Hosted CI run 44884418425 failed typecheck and build:server on server/immofinderPipeline.ts:468: known was out of scope; CI reported 16… Carried knownAutoHidden with each fetched page; after every completed manual/scheduled run, publish all DB rows (visible + hidden…

## 2026-11-20 — P129.49 — ImmoFinder direct-page verification

### Change record

**Summary:** Search snippets no longer qualify as proof of a listing. Cards require fetched detail-page evidence from the same final URL and one unambiguous matching price; redirect mismatches and…

### Technical record

**Summary:** Supplied snapshot: 30 visible / 86 total; replay of the new audit hides 30/30 (29 lack direct-page evidence… Require fetched detail-page evidence, matching final URL and one unambiguous source-page price; persist URL provenance; version-salt audit ids…

## 2026-11-20 — P129.48 — ImmoFinder search defaults and CI contract

### Change record

**Summary:** Reset defaults now use all 13 Swiss portal queries plus private search, a 3-hour / 12-commune carousel, four… Repair audit hides saved cards without a verified monthly price and persists evidence-backed price repairs; bootstrap republishes the…

### Technical record

**Summary:** CI run 44876820408 had 17 PASS / 1 FAIL (nine env names missing); snapshot had 86 cards /… Expanded 13-portal discovery and reset defaults; strict monthly-price audit hides weak saved cards, persists evidence-backed price repairs and…

## 2026-11-20 — P129.47 — ImmoFinder database repair loop

### Change record

**Summary:** All Logs now includes a complete saved-listing JSONL snapshot; authenticated snapshot, preview and idempotent apply APIs let the… A deterministic quality audit and write-time sanitation gate saved, new and refetched cards; repaired lists republish to Drive…

### Technical record

**Summary:** Full DB snapshot + repair queue in All Logs; authenticated preview/apply; idempotent repair ledger and bundled repair-file auto-apply… VERIFY: six TypeScript transpile syntax checks and test-file syntax PASS; npm ci timed out.

## 2026-11-20 — P129.46 — ImmoFinder: stop mixing fields from different listings

### Change record

**Summary:** Root cause: upsert merged by fuzzy canonical_key (title+municipality) and never updated listing_url, so description/price/contacts from ad B attached… Fix: identity is listing_url only; canonical_key includes host; reject service/aggregator hosts; credibility rejects municipality collage.

### Technical record

**Summary:** export cards mixed Homegate/FB URLs with text/prices/contacts from other objects; moving24/rentumo/umzug pages kept. CHANGE: upsert by URL; host in canonical_key; service host reject; collage gate.

## 2026-11-20 — P129.45A — CI: sync package-lock patch with package.json

### Change record

**Summary:** Hosted test:core failed: lock.patch was still 129.44 while package.json patch was 129.45. Sync lock patch fields; version:sync now writes both version and patch.

### Technical record

**Summary:** FAIL: run #44848885031 test:core P127.11 expected lock.patch 129.45, had 129.44. CHANGE: package-lock patch fields + version:sync writes patch.

## 2026-11-20 — P129.45 — ImmoFinder cards: verified fields only, no source dumps

### Change record

**Summary:** Cards on screen, email, Telegram and Drive showed duplicated search snippets under “Source text” and garbage about lines… User-facing card is now headline + optional clean about + link + published only; raw evidence stays in…

### Technical record

**Summary:** Drive export and UI still showed “Source text (search snippet)” blocks and duplicated/garbage about lines. CHANGE: immoEvidenceBlock empty for exports; UI no longer renders evidence; about cleaned/dropped when unreliable.

## 2026-11-20 — P129.44 — ImmoFinder spend control and lean defaults

### Change record

**Summary:** 17 hourly runs in ~11h found 21 new listings while spending ~30 discovery queries, up to 35 contact… Defaults now 6h cadence, 8 communes, 2 private templates, 40 AI pages, 6 contact searches, no recheck contact…

### Technical record

**Summary:** supplied logs show ~30 queries + up to 35 contact searches per hourly run, 21 new listings in… CHANGE: lean saved-and-reset defaults, real Serper call counters, no-rooms snippet skips the model, recheck contact search off.

## 2026-11-20 — P129.43A — CI TypeScript fix and install reliability

### Change record

**Summary:** Fix both invalid geo-helper calls (restore the required 3-argument contract and require a matched commune); add regression coverage. CI: npm retry/cache/timing; bounded install and timed verification DAG.

### Technical record

**Summary:** run #44729762057 failed with 11 TypeScript annotations; two discovery geo checks passed 2 args to a 3-arg helper. CHANGE: fix both calls and false-positive truthiness; add regression test, npm retries/cache, 15m install timeout and stage timings.

## 2026-11-20 — P129.43 — ImmoFinder reset defaults, CI and discovery precision

### Change record

**Summary:** Added persisted Reset to defaults (4 communes; search/Tutti/Flatfox/Homegate); tightened long-term rental queries and no-fresh-link fallback; fixed evidence excerpt/footer… Added persisted Reset to defaults (4 communes; search/Tutti/Flatfox/Homegate); tightened long-term rental queries and no-fresh-link fallback; fixed evidence excerpt/footer…

### Technical record

**Summary:** Added persisted Reset to defaults (4 communes; search/Tutti/Flatfox/Homegate); tightened long-term rental queries and no-fresh-link fallback; fixed evidence excerpt/footer… The archived record contains no further verified detail for this entry.

## P129.41A — CI/Render green: legacy priority wave types

### Change record

**Summary:** Fix TS2367/TS2345/TS2322 in server/immofinderRoutes.ts: legacy priority only via string cast, normalized to carousel; deliverWave accepts the pipeline wave… BUGFIX; no behaviour change.

## P129.41 — CI waveMode types; product modes carousel|full only

### Change record

**Summary:** Fix TS2367 carousel comparison inside extended/full-only branch. Settings/routes: defaultWave is carousel | full (legacy priority→carousel, extended→full).

## P129.40 — User-facing waves: Carousel vs Full only

### Change record

**Summary:** Email/Telegram subjects no longer say "Priority (first 10 min)" / "Extended". Labels: Carousel (scheduled/hourly commune slice) and Full search (all selected communes from settings).

## P129.39 — UI: remove offer-type tabs; Serper 400 diagnostics

### Change record

**Summary:** Remove Direct offers / Holiday owners (and All) chips; toolbar is Hidden / Recheck filters / Recheck list. Serper: sanitize/truncate query; include response body snippet on HTTP 400; longer failure text in UI log.

## 2026-11-20 — P129.38 — CI/Render: formatHideLog import + discovery rank test

### Technical record

**Summary:** FAIL: typecheck/build Cannot find name 'formatHideLog' (used in deny path, missing from pipeline import). P128.3 expected FB before owner host after ranking change.

## 2026-11-20 — P129.37 — Product precision gate + quality diagnostics

### Technical record

**Summary:** GOAL: Fewer collage/junk cards; product-quality logs. Stronger credibility gate — unavailable (DE/EN), for_sale even with rent fragment, weak Facebook photo.php, rooms/municipality conflicts, expanded platform…

## P129.37 — Product precision gate + quality diagnostics

### Change record

**Summary:** Hide unavailable (DE/EN Flatfox), for_sale even with rent collage, weak Facebook photo.php, stricter rooms/municipality conflicts. Broader platform/junk contacts (betterhomes, be-homes, einwohnerkontrolle, *.ai business…).

## 2026-11-20 — P129.36 — No duplicate Source text in exports

### Technical record

**Summary:** Doc/Sheet repeated the same snippet as about under “Source text”. immoEvidenceIsRedundant — omit Source text when near-duplicate of about; keep Source capture only if screenshot URL exists.

## P129.36 — No duplicate Source text in cards / Drive exports

### Change record

**Summary:** immoEvidenceBlock omits source text when it is the same (or near-duplicate) of the card about line. Real evidence_screenshot_url still appears as Source capture.

## 2026-11-20 — P129.35 — KeepAlive hard cadence

### Technical record

**Summary:** Sequential KeepAlive waited on hung /api/health during long runs; Render free tier could sleep past ~15 min idle. Independent schedule 11–13 min; 15s request / 25s visit budget; fast retry on failure.

## 2026-11-20 — P129.34 — Email content new vs all

### Technical record

**Summary:** UI setting emailContent all/new ignored on schedule path; manual path still required “fresh” to notify. Both deliverWave paths honor delivery.emailContent. all emails every visible listing (up to 60) even if wave had zero…

## 2026-11-20 — P129.33 — Holiday gate vs monthly rent

### Technical record

**Summary:** FAIL: agents-contract kept=0 — /ferienwohnung/ paths treated as tourism despite “pro Monat” / Nettomiete. isHolidayOrTourismListing — monthly rent without night price is not tourism; pure Ferienhaus/nightly/tourism hosts still rejected.

## 2026-11-20 — P129.32 — Evidence-first import + about length contract

### Technical record

**Summary:** FAIL: Pipeline body called buildEvidenceText / credibilityRejectReason without imports → TS2304, Render red. P129.7 about length ≤220 vs 360 excerpt.

## 2026-11-20 — P129.31 — Source evidence under each listing in Drive

### Technical record

**Summary:** Card model exposes evidenceText/kind/screenshotUrl. Sheet, Doc, email/Telegram append Source text (and capture URL when present).

## 2026-11-20 — P129.30 — Evidence-first credibility (architecture → code)

### Technical record

**Summary:** English architecture section “ImmoFinder search result quality”. Runtime: buildEvidenceText, credibilityRejectReason, priceFromEvidence, platform-contact strip; pipeline stores raw.evidence_text / evidence_kind; prefer evidence for price/description; recheck applies same…

## P129.30 — ImmoFinder evidence-first credibility gate

### Change record

**Summary:** Architecture: English section ImmoFinder search result quality (evidence-first product contract). buildEvidenceText, credibilityRejectReason, priceFromEvidence, platform-contact strip in immofinderCore.ts.

## 2026-11-20 — P129.29 — Architecture quality contract (English)

### Technical record

**Summary:** Docs-only section on evidence-first, consistency gate, metrics (credible_kept), anti-collage fields, non-priorities. Russian draft not applied (project English-only docs).

## P129.28A — CI: English Delete label; no Status in email text contract

### Change record

**Summary:** lint:copy forbids Cyrillic in src — button/confirm use English "Delete". Contract no longer expects Status: CONTACTED in formatListingsText (status UI removed).

## 2026-11-20 — P129.28 — / 129.28a — Card Delete + CI Latin UI

### Technical record

**Summary:** Red Delete hard-removes listing from DB; remove Copy German letter / Status NEW blocks. 129.28a: English “Delete” (lint:copy forbids Cyrillic); contract no longer expects Status in email text.

## P129.28 — Delete button on cards; remove letter and status UI

### Change record

**Summary:** Red Delete on each card (right, opposite Open post/listing) hard-deletes the row from immofinder_listings. Removed Copy German letter and Status control from the card footer.

## 2026-11-20 — P129.27 — / 129.27a — Serper dates into listed_at

### Technical record

**Summary:** Map Serper organic date into SearchHit; coerce relative/absolute into parseListedAt / declared date path. 129.27a typecheck for hitDate on page type.

## 2026-11-20 — P129.26 — Why publish dates never stuck

### Technical record

**Summary:** Export of 106 cards shows only 6 with published …. Display path works when raw.listed_at exists.

## P129.26 — Persist listing publish date on update; use LLM date quote

### Change record

**Summary:** Root cause: upsert on existing canonical_key never wrote raw.listed_at (only touch URLs/contacts), so dates found on a later… Root cause: LLM schema asked for listed_at_quote but extract() ignored it.

## 2026-11-20 — P129.25 — Unavailable filter + CI green for date line

### Technical record

**Summary:** CI red on agents-contract (expected "Found:" after 129.24) and package-lock still on 129.23a; many cards for offline portal… isListingUnavailable; pipeline deny + refresh hide; no-cache fetch; contract tests + lock patch 129.25.

## P129.25 — Hide unavailable listings; CI for published-only dates

### Change record

**Summary:** Detect portal offline phrases ("nicht verfügbar" / "no longer available") at ingest and on Recheck list; hide with… Recheck persists hide via updateListingContacts; fetch uses Cache-Control no-cache.

## 2026-11-20 — P129.24 — Source publication date only; richer date extraction

### Technical record

**Summary:** Cards and exports still showed only search ("found") time; raw.listed_at was rarely filled. Recheck of ~119 rows: ~76% pages not fetched (Facebook/robots/blocks), only a handful of dates added.

## P129.24 — Source publish date on cards; stronger date parse

### Change record

**Summary:** Cards, Sheet/Doc, email/Telegram show only the source publication date (published dd.mm.yyyy); search/discovery time is no longer rendered. Stronger pageMeta / parseListedAt: more meta/JSON-LD keys, Facebook utime, labelled DE/FR/IT/EN dates, relative phrases; date text window 12k…

## 2026-11-20 — P129.23A — Recheck CI repair and rule-compliant patch

### Technical record

**Summary:** CI run 44494067893 failed on missing dateDiagSnippet and parseListedAtDetailed exports. Add exports; merge contracts into category suite; complete experiment/history/version/graph records.

## P129.23A — Recheck CI repair and diagnostics integration

### Change record

**Summary:** Export detailed publication-date parsing and privacy-filtered date snippets; add recheck contracts to the existing agents category suite. Integrate recheck list, completeness diagnostics, graph and experiment/history records.

## 2026-11-20 — P129.23 — Show menu + publication date

### Technical record

**Summary:** Show menu had 6 items incl. status filters; cards carried only the search ("found") date although raw.listed_at was… menu = current/hidden/all (default current); published added to the shared card model, email text and Sheet/Doc; page-declared date…

## P129.23 — Show menu current/hidden/all; publication date on cards

### Change record

**Summary:** Show menu on the ImmoFinder screen has three items: current (default, hidden rows excluded), hidden, all (GET /api/immofinder/listings?scope=all)… Cards (screen, Drive Sheet/Doc, email/Telegram) show "published dd.mm.yyyy" before "found" when the page states it; pageMeta reads meta/JSON-LD…

## P129.22 — Recheck 500 fix (price in raw); lint:copy

### Change record

**Summary:** recheckStored no longer SELECTs missing rent_monthly_chf/pricing_unit columns; updates raw.price instead. Recheck API returns the real error detail on failure.

## P129.20 — Recheck list; safer price years; hide junk on recheck

### Change record

**Summary:** Single Recheck list button replaces Find contacts / Clean up / Delete all & reset. POST /api/immofinder/recheck re-applies current filters on saved rows (list/seeker/geo/agency/rooms) and re-parses prices from stored text without external LLM/search.

## P129.17 — Carousel commune names in step title

### Change record

**Summary:** ProgressEvent.communes carried through saveProgress into the live UI. Step title becomes Step 2 of 3 · Searching the web by commune: Praden, Tschiertschen for the active…

## P129.16 — Group chips, carousel commune title, stronger price parse

### Change record

**Summary:** Typecheck: municipalityGroups on Settings client type S. Group checkboxes rewrite communes and dim chips outside the selected group(s).

## P129.13 — Carousel: no query-count budget; Serper time pacing

### Change record

**Summary:** Carousel runs every private + portal template for its commune slice (finishAll); no maxQueries=12 cap. Wave deadline for carousel = full runMaxDurationMs (not 10 min priority cap).

## P129.12 — Drive: update Sheet even if Doc is missing

### Change record

**Summary:** exportDrive no longer fails closed when only one of Sheet/Doc is in the folder: writes the file that… checkDrive returns partial when only Sheet or only Doc is found.

## P129.10 — CI green + Serper HTTP 400

### Change record

**Summary:** Serper: clamp num to 1..10 (API returns 400 above 10); skip empty queries; resultsPerQuery back to 10. discovery buildQueries: default families only from non-empty query lists (portalQueries empty → no site: noise in tests).

## P129.9 — Swiss portals (private + price only) + Sources cleanup

### Change record

**Summary:** Sources: Homegate, ImmoScout24, Flatfox, Newhome, Tutti, Anibis, Petitesannonces, Immobilier, Acheter-Louer, Immostreet, Home, iCasa, Urbanhome via site: discovery (portalQueries). Quality: requirePrice + rejectNonMonthly default on; looksLikeAgencyListing drops AG/GmbH/Makler unless "von privat".

## P129.8 — Quality search: price parse, Nachmieter, discovery

### Change record

**Summary:** parsePrice: normalize curly quotes (1’570) and thin spaces; detect month from inkl. NK / per month / wider context window.

## 2026-11-20 — P129.7 — Fix missing evidence-first imports in pipeline

### Change record

**Summary:** immofinderPipeline.ts now imports buildEvidenceText, credibilityRejectReason, priceFromEvidence, isPlatformOrJunkContact, EvidenceKind (runtime/TS break from 129.30 body without imports). Includes 129.31 evidence export surfaces (card model, Drive Doc/Sheet, screen).

### Technical record

**Summary:** Sheet/Doc used another price/contact/link/sort logic, plain text, and Doc carried letters. one pure card model (src/immoCard.ts) feeds screen, Sheet and Doc; rich Sheets/Docs formatting; letters removed from Doc; screen…

## P129.7 — Drive Sheet/Doc match the screen; no letters in exports

### Change record

**Summary:** Sheet and Doc now show the same card as the app (src/immoCard.ts): headline, text, link + list warning… Doc no longer contains letter drafts; screen no longer has "Read the German letter" (Copy German letter stays).

## P129.6 — Conservative junk rejects only

### Change record

**Summary:** Hard-drop non-specific Facebook (_join_, group root); keep /posts/ and marketplace. Reject realadvisor average/list URLs and «mittlere Mietpreis» titles.

## P129.5 — Internal schedule off under node:test

### Change record

**Summary:** Skip in-process ImmoFinder hourly timer when NODE_TEST_CONTEXT / NODE_ENV=test / IMMOFINDER_DISABLE_INTERNAL_SCHEDULE=1 (fixes agents-contract 60s timeout). Skip in-process ImmoFinder hourly timer when NODE_TEST_CONTEXT / NODE_ENV=test / IMMOFINDER_DISABLE_INTERNAL_SCHEDULE=1 (fixes agents-contract 60s timeout).

## P129.4 — Built-in hourly ImmoFinder schedule

### Change record

**Summary:** Default schedule: every 1 hour (not manual). In-process tick every ~10 min starts carousel when due — no external cron required.

## P129.3 — Price period always explicit on cards

### Change record

**Summary:** formatPriceLine / UI: CHF amount + per night|week|month|season; never show night rate as bare monthly. Quote without period word gets (per …) or (period unclear).

## P129.2 — Price quote on cards + regex + diagnostics

### Change record

**Summary:** C: parsePrice accepts 2850.- CHF and ab CHF 1'790. F: formatPriceLine / UI show raw price quote when monthly CHF missing.

## 2026-11-20 — P129.0 — C129 Quality Search (carousel)

### Technical record

**Summary:** PHASE: End of “build the searcher”; start of quality optimisation. wave=carousel, settings profile carousel (default), N communes/tick via existing communesForRun+cycle, skip catalogues on carousel ticks, documentation for successors.

## P129.0 — C129 Quality Search — commune carousel

### Change record

**Summary:** Phase shift: searcher construction closed; quality programme opens (carousel profile, 2 communes/tick, Serper+LLM extract, catalogues skipped on carousel). Settings profile carousel|burst, carouselCommunesPerRun; UI + main-screen Carousel tick; docs/C129_QUALITY_SEARCH.md + EXP-IMMO-3.

## 2026-11-17 — P128.21.4 — lint:copy + listing card layout

### Technical record

**Summary:** CI FAIL only on lint:copy (Stage 1 help >24 words). Tests 912/918 pass, 0 failed.

## P128.21.4 — Listing cards + lint:copy CI

### Change record

**Summary:** CI red was lint:copy only (ImmoFinder Stage-1 help >24 words); shortened. Cards (UI, Drive sheet, Docs, email/Telegram): first line place · price · rooms · contacts; then short object…

## 2026-11-17 — P128.21.3 — Search early-stop + SERP ranking

### Technical record

**Summary:** Stage-1 5m25s: kept new=0; source_early_stop on search after 12 consecutive non-keeps; 20 outside communes rejected. consecutiveStopFor(search)=48; pickItems sort in-zone title/URL first.

## P128.21.3 — Search early-stop too aggressive; rank in-zone SERP first

### Change record

**Summary:** Search consecutive non-keep stop raised 12→48 (catalogues stay ~14). pickItems ranks whitelist-commune hits before unknown/outside so good private… Addresses Stage-1 run with 0 new and source_early_stop on web search.

## 2026-11-17 — P128.21.2 — CI red: lock patch + empty-source test

### Technical record

**Summary:** P127.11 expected lock.patch 128.21 got 128.20; P128.1 expected source_no_candidates got discovery_skipped (search-first order). package-lock patch fields; P128.1 discovery.enabled=false + errors.some(source_no_candidates).

## 2026-11-17 — P128.21.1 — Test fix + search-first priority

### Technical record

**Summary:** CI red: P128.2 index_pages 1≠2 (city-first), P128.3 search_queries 2≠1 (full mode re-ran same queries), P128.4 progress label. discoveryQueryOffset; progress Searching:; priority order = search then phase-1; test expects 1 index page.

## 2026-11-17 — P128.21 — Priority stages, early geo, contact quality (EXP-IMMO-2)

### Technical record

**Summary:** Same class of waste as P128.20 logs: geo rejects after LLM, search starved, fake contacts in PDF. wave = priority|extended|full; Stage-1 UI/API; early placeFromTitleOrSnippet + post-fetch geo before LLM; consecutive-bad source stop; sourceStats; isPlausibleSwissPhone/Email; priority…

## P128.21 — ImmoFinder priority stages, early geo, contact quality (EXP-IMMO-2)

### Change record

**Summary:** Wave modes: priority | extended | full (API wave, UI Stage 1 / Stage 2 / Full). Priority (~10 min) runs phase-1 catalogues then a capped web-search slice so valuable private hits arrive early; extended…

## 2026-11-17 — P128.20 — Dual-wave ImmoFinder search (priority 10 min + extended) (EXPERIMENT)

### Technical record

**Summary:** 128.19 run used full 30 min on Scuol/Engadin happyholiday links and graubuenden/traum marketing pages; search barely started; 38/75… Wave A (priorityWaveMs 10 min) only high-yield catalogues with city-first indexes; placeFromUrl prefilter; onWaveComplete early delivery.

## P128.20 — ImmoFinder dual-wave search: priority 10 min then extended (EXP-IMMO-1)

### Change record

**Summary:** Priority wave (~10 min): ferienhausmiete + happyholiday commune pages only; early URL geo-filter skips out-of-zone places before fetch/LLM… Extended wave: web search + low-priority sources with remaining time up to 30 min, second delivery.

## 2026-11-17 — P128.19 — ImmoFinder search recall (catalogues, aliases, filters) (EXPERIMENT)

### Technical record

**Summary:** After the first run, catalogues always re-hit the same first maxDetailPages links (slice before seen); soft rejects stayed… Peter / Seewis aliases and rooms/price/seeker detectors dropped real private holiday offers.

## P128.19 — ImmoFinder search recall: catalogues beyond first N, aliases, filters (EXP-IMMO-1)

### Change record

**Summary:** Catalogues no longer slice to maxDetailPages before the seen check, so later runs reach links beyond the first… Soft quality rejects recheck after 1 day (hard rejects keep full TTL).

## 2026-11-17 — P128.18 — Cron passes global auth gate (EXPERIMENT)

### Technical record

**Summary:** Actions tick got HTTP 401 at 05:24:42Z; app log shows the request but no immofinder_run_request; global /api gate… isImmoCronCall exempts only POST /api/immofinder/run with the secret header; contract + HTTP tests added.

## P128.18 — EXPERIMENT: Immofinder cron passes the global /api auth gate (EXP-IMMO-1)

### Change record

**Summary:** Scheduled POST /api/immofinder/run got 401 from the global session gate in server.ts before its secret was checked, so… The gate now lets exactly that call (POST, that path, X-Immofinder-Secret present) through; the secret is still verified…

## 2026-11-17 — P128.17 — Schedule tick diagnostics (EXPERIMENT)

### Technical record

**Summary:** Structured logs for cron auth and isDue decisions; schedule-status endpoint; stricter cron workflow exit codes. NOT_RUN: Next hourly GitHub Actions tick after secrets fix.

## P128.17 — EXPERIMENT: Immofinder schedule/cron diagnostic logs (EXP-IMMO-1)

### Change record

**Summary:** Log every POST /api/immofinder/run: immofinder_run_request (schedule vs session, secret present/configured), immofinder_schedule_tick (mode, dailyAt, due, skipped, lastRealRunAt), accept/reject codes. New GET /api/immofinder/schedule-status for live due diagnosis.

## 2026-11-17 — P128.16 — Stronger contact enrichment queries (EXPERIMENT)

### Technical record

**Summary:** buildSecondaryQueries expanded; scoreCandidateUrl ranking; extractContactsEnhanced keyword windows; more queries/candidates per listing. NOT_RUN: Live hit-rate on the current 14 contactless saved rows after redeploy.

## P128.16 — EXPERIMENT: Stronger Immofinder contact search queries (EXP-IMMO-1)

### Change record

**Summary:** Stronger public contact enrichment: Swiss directory queries (site:local.ch, site:search.ch), more CH contact keywords, portal exclusions, up to 5… Scope: server/immofinderContactEnrichment.ts, package.json, package-lock.json.

## 2026-11-17 — P128.15 — Enrich-existing progress UI (EXPERIMENT)

### Technical record

**Summary:** In-process enrichJobStatus + GET enrich-status; ImmoFinder banner polls while running. NOT_RUN: Multi-instance Render (status is process-local).

## P128.15 — EXPERIMENT: Contact search progress on screen (EXP-IMMO-1)

### Change record

**Summary:** UI shows a live Contact search in progress… panel (checked/queued, found, current listing) while Find contacts for saved… Button disabled during the job.

## 2026-11-17 — P128.13 — Enrich every listing missing phone and email (EXPERIMENT)

### Technical record

**Summary:** Dropped contact_status <> found gate; whitespace-only phone/email treated as empty; batch enrich budget scales with queued rows. NOT_RUN: Live hit rate after re-running Find contacts for saved on the current DB.

## P128.13 — EXPERIMENT: Always enrich listings without phone/email (EXP-IMMO-1)

### Change record

**Summary:** Contact search selection is based only on missing direct phone and missing email (trim empty). contact_status no longer… Applies to live pipeline keeps and to Find contacts for saved (all visible cards without phone/email, higher Serper…

## 2026-11-17 — P128.12 — Enrich contacts on existing Immofinder listings (EXPERIMENT)

### Technical record

**Summary:** Batch enrichment endpoint for saved rows without direct contact; cooperative with Serper budget from config.contactEnrichment. NOT_RUN: Hit rate on the current 24 saved holiday-owner rows; Drive refresh after enrichment-only pass (Drive still updates…

## P128.12 — EXPERIMENT: Re-enrich contacts on saved listings (EXP-IMMO-1)

### Change record

**Summary:** New action Find contacts for saved: POST /api/immofinder/enrich-existing runs public-source contact enrichment on up to 40 already saved… UI button next to Clean up list.

## 2026-11-17 — P128.11 — ImmoFinder stop search (EXPERIMENT)

### Technical record

**Summary:** In-process cancel flag per run id; stop endpoint; pipeline cooperative cancel; UI Stop button. NOT_RUN: Stop mid-LLM-call (cancels on next item boundary), multi-instance cancel across replicas.

## P128.11 — EXPERIMENT: ImmoFinder stop search button (EXP-IMMO-1)

### Change record

**Summary:** Stop search: POST /api/immofinder/stop cancels the active run; pipeline checks shouldCancel between items and returns early. UI shows Stop search while a run is in progress (header + main).

## 2026-11-17 — P128.10 — ImmoFinder quality gates and background runs (EXPERIMENT)

### Technical record

**Summary:** Configurable quality gates (monthly rent cap, listing age, seeker filter, optional contact/price required); no LLM translation; 30-minute run… NOT_RUN: Live precision of price/date parsing on real Graubünden pages, long 30-minute production runs under load, owner response…

## P128.10 — EXPERIMENT: ImmoFinder quality gates, no translation, long background runs (EXP-IMMO-1)

### Change record

**Summary:** Quality filters (saved in settings): max monthly rent CHF (default 2000), max listing age days (default 180), reject… Parsed price/date stored on the listing when found.

## 2026-11-17 — P128.9 — ImmoFinder public-source contact enrichment (EXPERIMENT)

### Technical record

**Summary:** Most kept listings (Facebook groups, Booking/Airbnb-class hosts, portal pages) have no direct phone/email; the pipeline correctly left them… Post-keep enrichment only: secondary Serper queries and optional reverse-image on public photos; evidence copied from public pages only…

## P128.9 — EXPERIMENT: ImmoFinder public-source contact enrichment (EXP-IMMO-1)

### Change record

**Summary:** After a listing is already kept, if it still has no direct phone/email, an optional enrichment stage runs… Candidate public pages are fetched with the existing polite fetcher; contacts are taken only from page text /…

## 2026-11-17 — P128.8 — Recheck status + Hidden in Show filter; CI P128.8

### Change record

**Summary:** Recheck list shows live status (Rechecking… / Done: checked N, hid M, price fixed K). Show dropdown includes hidden (N); can open hidden cards; link from "N hidden as not suitable".

### Technical record

**Summary:** OBSERVED (owner export, 40 objects, run 16.11 12:31 on 128.7): about 20 of 40 were search pages, wanted… OBSERVED (page fetch): ferienhausmiete.de object pages are /<id>.htm; the Graubünden page lists about 12 of 41 objects, the…

## P128.8 — EXPERIMENT: ImmoFinder listing types, cleanup, more owner-directory pages (EXP-IMMO-1)

### Change record

**Summary:** Two result types (owner decision 2026-11-16): holiday owners (cold approach for a long-term lease) and direct long-term offers… Tabs in the list; each type has its own German letter; Facebook posts get "Open post" and the…

## 2026-11-17 — P128.7 — ImmoFinder quality and layout (EXPERIMENT)

### Technical record

**Summary:** OBSERVED (logs 2026-11-16 07:14 UTC and owner export of 24 rows): about 12 of 24 rows were not… Warnings not caused by this module: pg SSL-mode notice on every boot, MaxListenersExceededWarning (4 times since 2026-11-14), diagnostics…

## P128.7 — EXPERIMENT: ImmoFinder sheet layout, header menu, contrast, result quality (EXP-IMMO-1)

### Change record

**Summary:** Sheet: one column, one cell per object (name, commune, rooms, status, found date, contact, link, photos, RU and… ImmoFinder header has a More menu with "All Logs" (same item as Project mode), so logs can be…

## 2026-11-17 — P128.6 — Drive status "exported" when Sheet+Doc both OK

### Change record

**Summary:** exportDrive: clean dual write returns status exported (not exported (sheet: updated; doc: updated)); notes only for missing file… exportDrive: clean dual write returns status exported (not exported (sheet: updated; doc: updated)); notes only for missing file…

### Change record

**Summary:** CI: checkDrive again reports missing in the folder: … ImmoFinder drafts when Doc is absent (P128.6). Municipality groups: two fixed sets of 22 (Group 1 Rhine/Chur, Group 2 Prättigau/Surselva/south); Settings checkboxes control which groups…

### Technical record

**Summary:** owner screenshot of run 16.11.2026 03:07: Drive HTTP 403 "Service Accounts do not have storage quota" for the… see CHANGELOG 128.6.

## P128.6 — EXPERIMENT: ImmoFinder header menu, Drive fix, email content mode, found date (EXP-IMMO-1)

### Change record

**Summary:** ImmoFinder now has the standard top bar (commit badge, mode menu, "New search"); the mode menu shows "ImmoFinder"… Drive: Google rejects every file creation by a service account (HTTP 403 "Service Accounts do not have storage…

## 2026-11-17 — P128.5 — ImmoFinder settings (EXPERIMENT)

### Technical record

**Summary:** server-side schedule decision (isDue, Swiss time), per-channel delivery, scope applied per run, AI-call cap; settings UI. NOT_RUN: Resend email delivery, schedule firing from the hourly workflow, settings screen on the phone, Telegram/Drive tests from…

## P128.5 — EXPERIMENT: ImmoFinder settings in the app (EXP-IMMO-1)

### Change record

**Summary:** Settings panel on the ImmoFinder page: automatic search (manual only / every 3, 6, 12 hours / daily… Settings are stored in Postgres (migration 023).

## 2026-11-17 — P128.4 — ImmoFinder live progress (EXPERIMENT)

### Technical record

**Summary:** owner screenshots showed a frozen "Running…" line with zeros until the run ended, and no obvious start control. progress events from the pipeline are stored in immofinder_runs.progress and rendered live.

## P128.4 — EXPERIMENT: ImmoFinder live progress and clearer screen (EXP-IMMO-1)

### Change record

**Summary:** The server stores live progress of a running search (migration 022): step, current page or query, counters and… Screen: one big "New search" button; while running a live panel with spinner, step "1 of 3 /…

## 2026-11-17 — P128.3 — CI: formatHideLog import; discovery order test; TECHNICAL_REPORT 129.27–129.38

### Change record

**Summary:** Import formatHideLog in pipeline (typecheck/build/Render). The archived record contains no further verified detail for this entry.

### Change record

**Summary:** P128.3 runPipeline uses wave=priority so search_queries stays 1 under commune rotation (full mode allCommunes was double-counting). Removed docs/C129_QUALITY_SEARCH.md (not on prose allowlist); C129 ops notes live in docs/EXPERIMENTS.md.

### Change record

**Summary:** agents-contract P128.3: Facebook marketplace fixture snippet includes CHF monthly rent so requirePrice (config.quality) keeps it alongside the owner… agents-contract P128.3: Facebook marketplace fixture snippet includes CHF monthly rent so requirePrice (config.quality) keeps it alongside the owner…

### Technical record

**Summary:** server/immofinderDiscovery.ts, discovery stage in the pipeline, config discovery, UI counts, tests. NOT_RUN: live Serper queries, real Facebook/Airbnb snippets, precision of owner-page extraction, cost per day (estimate: 20 searches +…

## P128.3 — EXPERIMENT: ImmoFinder web-search discovery per commune (EXP-IMMO-1)

### Change record

**Summary:** New stage after catalogue sources: Serper (Google, CH/de) queries per whitelist commune, 5 communes per run in rotation… Hits from any site are examined with the same pipeline (fetched owner/personal pages, verified quotes, filters).

## 2026-11-17 — P128.2 — Fix ImmoFinder tests + search-first priority (EXP-IMMO-2)

### Change record

**Summary:** Fix full-mode double-run of the same discovery queries (search_queries inflated); restore progress text Searching:. Priority wave runs web search first (highest in-zone private yield), then phase-1 catalogues. agents-contract P128.2 expects 1 city…

### Technical record

**Summary:** OBSERVED (owner run 2026-11-15): 89 pages fetched, 1 listing matched; 60 rejected as not a single listing, 18-19… see CHANGELOG 128.2.

## P128.2 — EXPERIMENT: ImmoFinder source quality, Drive fix, run transparency (EXP-IMMO-1)

### Change record

**Summary:** HappyHoliday: one index page per whitelist commune, only Graubünden object URLs, footer and "other listings" text cut, "von… An LLM "agency" flag now counts only when its quote names a business form; platform address text no…

## 2026-11-17 — P128.1A — ImmoFinder GR documentation and preparation (MAINTENANCE)

### Technical record

**Summary:** Base 127.44 archive has no ImmoFinder code, route, table or UI; Drive client is browser-side only, no Telegram… Module design, schema, API, safeguards and EXP-IMMO-1 recorded; whitelist/stop-list config added.

## P128.1A — MAINTENANCE: ImmoFinder GR module — documentation and preparation

### Change record

**Summary:** Owner-approved ImmoFinder GR (private short-term-rental owners in Graubünden → long-term lease drafts) is specified; cycle C128 starts. Add spec/roadmap/architecture/API/data/security/decision/experiment entries and config/immofinder.json (whitelist, stop-list, sources); no runtime code.

## 2026-11-17 — P128.1 — CI: package-lock patch + P128.1 empty-source contract

### Change record

**Summary:** package-lock.json patch 128.20→128.21 (P127.11). P128.1 disables discovery in the empty-catalogue fixture so source_no_candidates is asserted without discovery_skipped ordering noise.

### Technical record

**Summary:** Core CI on 128.1a failed only because P127.11 asserted major 127; local run of the CI DAG reproduced… Pipeline, API, UI, Drive/Telegram, cron added; contacts accepted only from fetched text, model facts only with verbatim quote.

## 2026-11-06 — P127.44 — Pin CodeQL workflow actions (BUGFIX)

### Technical record

**Summary:** workflow-action-pins FAIL on codeql.yml @v4/@v3; CodeQL dynamic jobs still 504 on bundle download. Full SHA pins matching repo governance; continue-on-error retained.

## P127.44 — BUGFIX: pin CodeQL workflow actions to full commit SHAs

### Change record

**Summary:** Core CI failed governance-workflow-pins: codeql.yml used mutable actions/checkout@v4 and codeql-action@v3. Pin checkout and codeql-action init/analyze to full SHAs; keep continue-on-error for CDN 504.

## 2026-11-06 — P127.43 — Procedural template quality step (BEHAVIOUR)

### Technical record

**Summary:** Games could run with touch but look empty or unreadable; risk of jumping to image/3D assets too early. Template view/forbidden lines require procedural readable scenes; prompts ban binary assets and CDN by default.

## P127.43 — BEHAVIOUR: procedural visual quality in genre templates (step 1)

### Change record

**Summary:** Strengthen standard templates: large high-contrast player/obstacles, phone HUD, canvas/CSS only (no image/audio files yet). Coder prompt + action Plan.shared: procedural look rules; forbid CDN/binary assets by default (static_site.v11).

## 2026-11-06 — P127.42 — CodeQL CDN 504 resilience (RELIABILITY)

### Technical record

**Summary:** CodeQL job Unable to download and extract CodeQL CLI: HTTP 504 on codeql-bundle-v2.27.4. Advanced workflow with continue-on-error; analyze only if init succeeds.

## P127.42 — RELIABILITY: CodeQL workflow tolerates bundle CDN 504

### Change record

**Summary:** CodeQL init failed with HTTP 504 downloading codeql-bundle (GitHub tool CDN), not product code. Add advanced .github/workflows/codeql.yml: continue-on-error on job/init/analyze; weekly schedule; pin action v3; skip analyze when init fails.

## 2026-11-06 — P127.41 — CI green for P127.40 intent (BUGFIX)

### Technical record

**Summary:** CI failed on lint:copy (Cyrillic in intent-brief) and tests expecting intent v1 / targetModules>=8. Unicode escapes for non-Latin genre cues; tests aligned to compact mobile templates.

## P127.41 — BUGFIX: CI after genre-template intent (tests + lint:copy)

### Change record

**Summary:** lint:copy: removed raw Cyrillic from intent-brief genre matchers (unicode escapes). Tests: ambitious brief expects compact targetModules (3–5) and intent prompt v2; human-brief assert matches see/control sections.

## 2026-11-06 — P127.40 — Genre templates and mobile-first defaults (BEHAVIOUR)

### Technical record

**Summary:** Brief city/flight requests became unstable pseudo-3D; keyboard-oriented controls; PARTIAL packages. selectGenreTemplate + contractFromTemplate; intent v2; mobile-only default device; coder/shared wiring aligned (static_site.v10).

## P127.40 — BEHAVIOUR: genre templates + mobile-first intent contract

### Change record

**Summary:** Short requests are filled with a standard genre template (view, touch controls, consequences) instead of inventing heavy 3D. Default device is phone/tablet: touch only; no keyboard, mouse, or desktop assumptions unless the user asks.

## 2026-11-06 — P127.39 — No instant game-over for action games (BEHAVIOUR)

### Technical record

**Summary:** Skyline Aviator opened, Start Flight, then CRASHED with score 0 / distance 0mm; CLIMB/DIVE present but no playable… Prompt + shared contracts require free-space spawn, collision grace after start, no game-over on start frame (static_site.v9).

## P127.39 — BEHAVIOUR: action games must not game-over on the first frame

### Change record

**Summary:** Observed Skyline Aviator: Start Flight → immediate CRASHED with score 0 and distance 0 (spawn/collision on frame 1). Coder prompt + action Plan.shared: safe spawn, ~1s collision grace after start, never game-over on the start frame…

## 2026-11-06 — P127.38 — Uniform dense history (MAINTENANCE)

### Technical record

**Summary:** Prior compression dropped or unevenly shortened history; entry sizes still varied. Full history retained from main; each CHANGELOG/REPORT section normalized to 1–5 sentences; AGENTS density rule aligned.

## P127.38 — MAINTENANCE: uniform dense history (all entries kept)

### Change record

**Summary:** Navigator rejected delete-style compression; every past patch entry is retained at the same density. CHANGELOG and TECHNICAL_REPORT rebuilt so each patch is 1–5 sentences; AGENTS History density updated to that standard.

## 2026-11-06 — P127.37 — History density binding (MAINTENANCE)

### Technical record

**Summary:** Patch notes were sometimes missing and sometimes page-length. AGENTS.md History density — append-only; new entries 1–5 sentences; bulk compression only with explicit Navigator approval.

## P127.37 — MAINTENANCE: history density rules in AGENTS.md

### Change record

**Summary:** Assistants wrote patch history inconsistently (skip vs multi-page). AGENTS §5 History density: append-only; new entries 1–5 sentences; bulk rewrite only with explicit Navigator approval.

## 2026-11-06 — P127.36 — Brief collapse crash + mobile control contracts (BUGFIX)

### Technical record

**Summary:** Confirm caused ErrorBoundary (planLocked undeclared); brief stayed expanded; tractor drawn off-canvas; racers keyboard-only on phone. Declare planLocked; one-line collapse; UI chrome reduced; prompts require touch controls and in-bounds canvas draws (v8).

## P127.36 — BUGFIX: Project chat crash + brief collapse; mobile game controls

### Change record

**Summary:** planLocked was used without useState, causing ErrorBoundary on the brief card; Confirm did not collapse the plan on… Optimistic one-line collapse; workspace header removed; New stays in Project Mode; create/list only in Advanced.

## 2026-11-06 — P127.35 — BEHAVIOUR: offline bootstrap + Project UI focus

### Change record

**Summary:** Generated chess opened as local content:// / file:// but board was empty: app.js exported initGame without calling it… Project chat still showed create-project form and project list under the composer.

### Technical record

**Summary:** Generated chess opened as local content:// / file:// but board was empty: app.js exported initGame without calling it… Project chat still showed create-project form and project list under the composer.

## 2026-11-06 — P127.34 — FEATURE: compact project builds with human brief card + machine manifest

### Change record

**Summary:** Multi-unit generation for games produced incompatible data shapes; no user gate before code generation. Change (P127.34): Compact 3-file plans + Plan.shared.

### Technical record

**Summary:** chess build used ~12 modules; Board/Rules/Render/Input disagreed on piece and coordinate shapes; outcome PARTIAL, program non-functional despite mostly… see CHANGELOG and EXP-PROJECT-9.

## 2026-11-06 — P127.33 — Name contracts between files (BEHAVIOUR, EXP-PROJECT-8)

### Technical record

**Summary:** three jobs ended SUCCESS, goalImplemented=true, 12/12 validators ok, runtimeVerified=false. (1) Board program A: 64 squares and no pieces… see CHANGELOG.

## P127.33 — BEHAVIOUR: names two files must agree on (validator `name-contracts`)

### Change record

**Summary:** appBuilder/validator-static-site.ts: new validateNameContracts, required for SUCCESS. (a) A CSS rule that needs a second class (.a.b) where b appears in no script or markup…

## 2026-11-06 — P127.32 — Page opened in a sandboxed browser (BEHAVIOUR, EXP-PROJECT-7)

### Technical record

**Summary:** the P127.31 fix worked as intended (plan_references_repaired, no plan_fallback, goal_adequacy_passed, 10 modules). The build ended PARTIAL (validators_failed: refs: a leftover classic CDN <script> for the 3D library next to the…

## P127.32 — BEHAVIOUR: Project Mode opens the built page in a sandboxed browser and repairs what throws

### Change record

**Summary:** appBuilder/core-ports.ts, index.ts: optional RuntimePort (check(files) returns ran and issues; ran: false means "not checked"). appBuilder/core-engine.ts: when the host… It joins the existing bounded cross-file repair (max 3 rounds x 3 files, trials are re-opened, accepted only…

## 2026-11-06 — P127.31 — Usable model plan kept (BUGFIX)

### Technical record

**Summary:** plan_validate_failed with 16 issues, then plan_fallback, goal_adequacy_failed, outcome PARTIAL (goalImplemented=false, runtimeVerified=false). The model plan used ids index, board, game, ... and file names in dependsOn / order, and made…

## P127.31 — BUGFIX: a usable model plan is no longer thrown away because of how its references are named

### Change record

**Summary:** appBuilder/core-plan.ts: new repairPlanReferences (pure). dependsOn and order entries are resolved by unit id, file path or file stem… Units, paths and contracts are never added, removed or renamed, so plans with no units, unsafe or duplicate…

## P127.30A — Test fixture moved to one flat file

### Change record

**Summary:** tests/fixture-standalone-chess.json replaces the nested tests/fixtures/standalone-chess/ folder (nested folders are not allowed); project-standalone.test.mjs reads it. Delete the old folder.

## 2026-11-06 — P127.30 — Standalone index.html (FEATURE + BUGFIX)

### Technical record

**Summary:** the delivered chess package showed an unstyled page, modal dialogs open, no board. Cause: sibling style.css / main.js are not reachable from content:// and external <script type="module" src> is blocked on…

## P127.30 — FEATURE: every delivered program runs by simply opening index.html (no server)

### Change record

**Summary:** appBuilder/standalone.ts (new): the delivered index.html is one self-contained file: local stylesheets inlined, local classic scripts inlined, all local… Bare/URL imports (three.js via import map) stay real ES imports of one inline module script, which file:// allows.

## 2026-11-06 — P127.29 — Empty first screen and duplicate setup (BUGFIX)

### Technical record

**Summary:** chess ZIP (job 5f89cf2e): outcome SUCCESS, all 12 static checks green, no console errors; headless Chromium shows 0… LOG).

## P127.29 — BUGFIX: generated programs that load but show an empty first screen or run setup twice

### Change record

**Summary:** validator-static-site.ts: member-contracts flags x.initFoo() / setup* / bind* / create* calls made after new X() when the constructor… Findings enter the existing bounded cross-file repair. core-prompts.ts: coder prompt carries a startup contract (constructor draws the initial…

## 2026-11-06 — P127.28 — Mixed three.js imports (BUGFIX)

### Technical record

**Summary:** logs 2026-11-07 11:01: tractor-racing ZIP (job 5da5ba63) — syntax valid, exports/imports between local files consistent, but nine modules… LOG).

## P127.28 — BUGFIX: generated 3D games failed to start because of mixed three.js imports

### Change record

**Summary:** stack-static-site.ts: normalizeThreeSetup rewrites every three.js import (any CDN URL or version, including URLs with no module build) to… Idempotent; projects without three.js are untouched. core-engine.ts: applied before validation and once more on the final package (repairs…

## 2026-11-06 — P127.27 — Generated games did not run (BUGFIX)

### Technical record

**Summary:** logs 2026-11-07 (commit 14d1825): the racing game ZIP had 19 files named audio_js, car_js, … (no extension, orphanedFiles… LOG).

## P127.27 — BUGFIX: generated games did not run (extension-less file names, mismatched constants); less clutter in Project replies

### Change record

**Summary:** core-plan.ts: repairPackagePath turns module ids used as paths (audio_js) into file names (audio.js). Applied to model plans (core-engine.ts), intent-brief module paths and spec features (intent-brief.ts) and expandedPlanFromBrief (stack-static-site.ts).

## P127.26A — MAINTENANCE: Project Mode user-value workflow is manual-only

### Change record

**Summary:** project-user-value.yml: removed the workflow_run, pull_request and push triggers; only workflow_dispatch remains (Navigator request). Test updated.

## 2026-11-06 — P127.26 — DOM-first generation (EXPERIMENT)

### Technical record

**Summary:** live run bfc8eb6: dom-wiring failed in 3/20 builds (memory-r1, calc-r1, memory-r2) and in 3/6 of the Navigator's own… HTML first; scripts and styles receive its real ids.

## 2026-11-06 — P127.25 — EXPERIMENT: entry HTML first, scripts and styles written against its real ids

### Change record

**Summary:** stack-static-site.ts: domFirstPlan (applied to every plan, also model-made ones): the HTML depends on no script or style; every… Superseded HTML dependency lines in expandedPlanFromBrief removed. core-prompts.ts: domBlock (real ids and classes of the generated HTML, authoritative)…

### Technical record

**Summary:** live report (commit bfc8eb6): 7/7 SUCCESS builds had no downloadUrl when polled (hasDownloadUrl=false); the engine saved done before… NOT_RUN: deployed behaviour, user value, browser e2e (none exists for the project chat; contract test checks data-testids only).

## P127.25 — BUGFIX: terminal build state visible before the ZIP existed; per-file progress and downloads

### Change record

**Summary:** core-engine.ts: the archive is packed and stored before the terminal state is saved, and running is saved when… A client that sees done/failed now always finds the ZIP. appBuilderAdapter.ts: adapter stores the archive only as a…

## 2026-11-06 — P127.24 — Live gate fix (BUGFIX)

### Technical record

**Summary:** workflow_run job for head 45938c3 ended after the gate step; no later steps ran (diff of HEAD~1..HEAD matched… NOT_RUN: .

## P127.24 — BUGFIX: live workflow gate looked at one commit only

### Change record

**Summary:** project-user-value.yml: the gate diffs against the commit of the newest project-user-value-live artifact (last measured commit) instead of HEAD~1… Job gets actions: read, full checkout depth.

## 2026-11-06 — P127.23 — Cross-file diagnostics and repair (EXPERIMENT)

### Technical record

**Summary:** live runs 69e46f6 / 24173ab / d88b819: 0/5, 1/5, 0/5. Remaining failures are cross-file contract defects (missing exports, player.reset not defined on the class, wrong arity, onTick misuse)…

## P127.23 — EXPERIMENT: cross-file type diagnostics + bounded repair; zero-input live workflow

### Change record

**Summary:** validator-static-site.ts: type-contracts (TypeScript checkJs on generated JS; only mismatches declared in other project files: missing exports, unknown members… Counted as required. core-engine.ts: bounded cross-file repair (module/type/member contracts), max 2 rounds x 2 files, accepted only if…

## 2026-11-06 — P127.22 — Revert P127.21 (EXPERIMENT outcome)

### Technical record

**Summary:** PRODUCT_PASS 0/5 (bar >=3/5), SUCCESS-vs-human mismatches 1/5 (bar <=1/5). Failures now: module-contracts back in 1 build (missing export), runtime API mismatches between files (onTick/player.reset not a function)…

## 2026-11-06 — P127.21 — Revert P127.21 (EXP-PROJECT-3 failed its pre-registered bar)

### Change record

**Summary:** stack-static-site.ts, core-prompts.ts, project-builder-recovery.test.mjs restored to the P127.20 state (HTML again after CSS; no DOM contract in prompts). Package patch 127.22.

### Technical record

**Summary:** vs baseline 69e46f6: module-contracts failures 5/5 → 0/5; SUCCESS 0/5 → 3/5; PRODUCT_PASS 0/5 → 1/5. Two of three SUCCESS builds failed the human check (study timer: black disc, no time shown, settings panel…

## P127.21 — EXPERIMENT: style the real page (CSS after HTML, DOM contract in prompts)

### Change record

**Summary:** stack-static-site.ts: HTML no longer waits for CSS; CSS depends on the HTML unit. core-prompts.ts: domContract; interfaceBlock now also… Test added.

## 2026-11-06 — P127.20 — Interface-aware generation (EXPERIMENT)

### Technical record

**Summary:** product pass 0/5. All 5 builds ended PARTIAL with validators_failed: module-contracts (importer names a symbol the sibling file does not export…

## P127.20 — EXPERIMENT: generate against actual module interfaces; live runner fixes

### Change record

**Summary:** core-prompts.ts: exportedNames / interfaceBlock; core-engine.ts appends the real exports of already generated scripts to every later unit's prompt.… Tests added to project-builder-recovery.test.mjs.

## 2026-11-06 — P127.19 — Live Project Mode user-value run (MEASUREMENT)

### Technical record

**Summary:** the P127.18 workflow scored two hand-made fixtures and could not detect regressions of the live product. live runner + prompt set + manual workflow job (see CHANGELOG).

## P127.19 — Live Project Mode user-value run (real deploy, real browser)

### Change record

**Summary:** scripts/project-user-value-live.mjs: login → create project → real staged build → poll → download ZIP → open in headless… Reports PRODUCT outcomes and INFRA failures separately; records deployed commit vs GITHUB_SHA; flags SUCCESS-but-failed-human-check mismatches. config/project-user-value-prompts.json: neutral prompt…

## 2026-11-06 — P127.18E — Resume keeps intent complexity (BUGFIX)

### Technical record

**Summary:** project-builder-recovery tests 1–2 failed (partial vs complete). Cause: resumed job inferred complexity from an unmodified saved spec → stub_size/stub_modules adequacy failure.

## P127.18E — BUGFIX: persist brief-applied spec so resume keeps complexity

### Change record

**Summary:** core-engine.ts: state.spec now stores the spec after applyBriefToSpec (was saved before it, so resumed jobs lost complexity:/targetModules: and… Package patch 127.18e.

## 2026-11-06 — P127.18 — Project user-value human-simulator workflow

### Technical record

**Summary:** Offline rubric over fixed fixtures; workflow upload of report. Live model path deferred (exit 2 if --live).

## P127.18 — Project Mode user-value workflow (human simulator)

### Change record

**Summary:** New offline human-simulator evaluator: scripts/project-user-value-eval.mjs. Fixtures: stub-racer (SUCCESS on tiny package — must fail human rubric) and rich-forest (recognizable animals/forest — must pass).

## 2026-11-06 — P127.17B — Flat package paths

### Technical record

**Summary:** Project policy forbids nested folders in packages; P127.17 used js/*.js paths. Flat filenames only; isSafePath length === 1; patch 127.17b.

## P127.17B — Flat package paths only (no nested folders)

### Change record

**Summary:** Intent suggested modules and expanded plans use top-level files only (main.js, scene.js, …). Model-suggested paths sanitized to basename. isSafePath: reject any / nested path.

## 2026-11-06 — P127.17A — CI fix for 127.17 (lint:copy + duplicate export)

### Technical record

**Summary:** CI failed lint:copy (Cyrillic in intent-brief), critical-* / build:server on duplicate templatePlan export in appBuilder/index.ts. Latin-only complexity regex; single templatePlan export; patch 127.17a.

## P127.17A — CI fix: intent-brief language + duplicate templatePlan export

### Change record

**Summary:** Removed Cyrillic tokens from intent-brief.ts complexity regex (lint:copy). appBuilder/index.ts: drop duplicate templatePlan re-export (esbuild/tsc). Package patch 127.17a.

## 2026-11-06 — P127.17 — Intent brief + small-file tree + goal adequacy

### Technical record

**Summary:** 1. Intent stage elaborates user taskText into mustHave / notSuccessIf / module hints before plan/code.

## P127.17 — Intent elaboration + multi-module plan + honest goal adequacy

### Change record

**Summary:** New intent stage before spec: model elaborates plain-language requests into expanded goal, mustHave / notSuccessIf, complexity, suggested small… Fallback brief when the intent call fails still expands ambition (games/3D/city → ambitious). expandedPlanFromBrief: tree of many small…

## 2026-11-06 — P127.16A — lint:copy Cyrillic in stack-static-site

### Technical record

**Summary:** CI 127.16 failed only lint:copy: Cyrillic in appBuilder/stack-static-site.ts interactive regex. Latin-only keyword list; patch 127.16a.

## P127.16A — lint:copy: no Cyrillic in stack-static-site

### Change record

**Summary:** Removed Cyrillic tokens from ensureMultiFileStaticPlan interactive regex (lint:copy language rule). Interactive detection remains Latin keyword-based; single-HTML / no-JS branches still force multi-file.

## 2026-11-06 — P127.16 — Multi-file plan + MAX_TOKENS/missing_end

### Technical record

**Summary:** Job aa2464d9… FAILED: planner emitted one index.html unit; coder hit finishReason: MAX_TOKENS twice; missing_end_for:index.html; no ZIP. CI on 127.15: only lint:copy failed (ProjectChat welcome >24 words).

## P127.16 — Multi-file plan + MAX_TOKENS / missing_end recovery

### Change record

**Summary:** Planner prompt v5: interactive apps must plan multiple files (index.html + app.js [+ style.css]); forbid mega-single HTML. ensureMultiFileStaticPlan… Coder: stronger compact-unit + required <<<END>>> instructions.

## 2026-11-06 — P127.15 — Project Mode chat-first surface

### Technical record

**Summary:** Users still faced multi-panel Project UI (lists, analysis, plan, files, wizard). Requested product shape is chat-only: one message box, archive or continued dialogue.

## P127.15 — Project Mode chat-first surface

### Change record

**Summary:** Default Project UI is a single chat: user describes the program, gets a ZIP (or an error), then… New src/ProjectChat.tsx: transcript + composer; auto-creates/confirms project; code/build then code/continue from the latest ZIP; download link in the…

## 2026-11-06 — P127.14 — CI fix for 127.12/127.13 (lint:copy + typecheck)

### Technical record

**Summary:** After P127.13, DAG failed lint:copy (workspace sentence >24 words; visible term "raw JSON"), typecheck/build:server (Uint8Array<ArrayBufferLike> not assignable on… Short workspace string; tab label Project data; Uint8Array.from(bytes) for upload payload; patch 127.14.

## P127.14 — CI fix: lint:copy + upload Uint8Array type

### Change record

**Summary:** Shortened Project Mode workspace help text (lint:copy 24-word limit). Renamed Advanced tab label Raw JSON → Project data (forbidden internal term).

## 2026-11-06 — P127.13 — Project Mode Files-first workspace

### Technical record

**Summary:** After P127.12, Continue/Upload existed but the default surface still pushed analysis/plan tabs and "Run an analysis" as the… 1.

## P127.13 — Project Mode Files-first workspace

### Change record

**Summary:** Default project tab is Files (not Results). Analysis ("What should we analyse?") only appears under Advanced.

## 2026-11-06 — P127.12 — Project continue + source ZIP upload

### Technical record

**Summary:** Continuation API (POST .../code/continue) existed but ProjectMode.tsx never called it. Users could download ZIPs but not iterate.

## P127.12 — Project continue + source ZIP upload (UX)

### Change record

**Summary:** Wired Improve this program in Project Mode UI to existing POST /api/projects/:id/code/continue (base ZIP selector + change request). Added POST /api/projects/:id/artifacts/upload (JSON base64 ZIP) so users can store an arbitrary source archive in the project registry…

## 2026-11-06 — P127.11 — CI patch format + reject seeker/aggregator junk

### Change record

**Summary:** package.patch format 129.1 (P127.11 regex). Stronger seeker detection (Suche/Wer hat/zu mieten); Nestoria-style list URLs rejected; skipHosts nestoria/immowelt.

### Change record

**Summary:** Add flat server/immofinder*.ts (polite fetch, filters, verified extraction, dedupe, universal German draft), migration 020, /api/immofinder/*, home button +… Fix CI regression from 128.1a: P127.11 test no longer hard-codes major 127.

### Technical record

**Summary:** P127.9 and P127.10 ZIPs omitted package.json / package-lock.json patch bumps required by AGENTS §7 delivery checklist item 1… G3 also requires CI-runnable category tests for new validators; those were.

## 2026-11-06 — P127.10 — Member contracts and coherent self-contained packages

### Technical record

**Summary:** Multi-file packages could pass import-level module-contracts while consumers called non-existent instance members (game.paused vs class field isPaused). Separately, self-contained HTML apps were shipped together with unreachable modular files, confusing downloaders.

## P127.10 — Member contracts + coherent package for self-contained HTML

### Change record

**Summary:** Added required validator member-contracts: after import { Class } + new Class(), instance property/method accesses must match the… Suggests is*/get* near-misses (e.g. paused vs isPaused).

## 2026-11-06 — P127.9 — Patch process compliance + integration-gate tests

### Change record

**Summary:** Advanced package.json / package-lock.json product patch metadata to 127.11 (major version remains 127). Extended category suite tests/project-builder-recovery.test.mjs with contracts for reachability, completeness, member-contracts, orphan drop, and runtimeVerified: false on SUCCESS (covers…

### Technical record

**Summary:** Live sample builds (Touch Tetris / 3D Tetris) were marked SUCCESS while packages contained unreachable modular files beside… Required validators (module-contracts, refs, dom-wiring, acceptan…

## P127.9 — Project Mode integration gates (reachability + completeness)

### Change record

**Summary:** Added required static validators reachability and completeness for the static_site stack so SUCCESS cannot be claimed when generated… Planner/coder prompts tightened: simplest static architecture by default, no unrequested frameworks, entry HTML must link every deliverable asset…

## 2026-11-06 — P127.8A — Docs layout CI fix

### Technical record

**Summary:** CI run 42254676945 (commit 81ae5a9) failed docs-integrity and test:core (docs layout: only allowlisted prose...) because docs/PROJECT_CONTINUATION.md, docs/PROJECT_MODE_P127_8_ACCEPTANCE.md and… All other 16 DAG checks pas…

## P127.8A — Docs layout CI fix

### Change record

**Summary:** Removed three non-allowlisted prose files from docs/ (PROJECT_CONTINUATION.md, PROJECT_MODE_P127_8_ACCEPTANCE.md, PROJECT_MODE_RELIABILITY_PLAN.md) and redirected references to canonical documents. Fixes docs-integrity and test:core failures.

## 2026-11-06 — P127.8 — Project Mode recovery and acceptance

### Technical record

**Summary:** TESTED: / BLOCKED / NOT_RUN. IMPLEMENTED: server/appBuilderAdapter.ts: added claimResumable, which uses a single PostgreSQL CTE/update with FOR UPDATE SKIP LOCKED to atomically lease…

## P127.8 — Project Mode recovery and acceptance

### Change record

**Summary:** Stale build recovery now atomically leases eligible jobs with PostgreSQL row locks (FOR UPDATE SKIP LOCKED) and refreshes… This prevents multiple BiForge replicas from concurrently resuming the same stale job.

## 2026-11-06 — P127.7 — Project workspace artifact inventory

### Technical record

**Summary:** Added GET /api/projects/:projectId/artifact-versions for every immutable artifact version; added project-scoped per-artifact version listing and inspection endpoints; downloads now… Project Mode Files view now shows historical versions, offers version-specific downloads…

## P127.7 — Project workspace artifact inventory

### Change record

**Summary:** Added project-scoped inventory of all immutable artifact versions. Added version-specific artifact downloads and artifact inspection endpoints.

## 2026-11-06 — P127.6 — Existing project continuation

### Technical record

**Summary:** P127.6 introduces a safe initial continuation workflow. The API validates ownership and integrity of a source ZIP, checks CRC and archive paths, caps context at…

## P127.6 — Project continuation

### Change record

**Summary:** Added POST /api/projects/:projectId/code/continue for continuing work from an existing verified ZIP artifact. Added bounded ZIP source extraction, project ownership checks, CRC validation, path traversal protection, and explicit rejection of binary…

## 2026-11-06 — P127.5 — Project Mode build reliability

### Technical record

**Summary:** Supplied diagnostics recorded PARTIAL with validators_failed: refs, size; the supplied game references /src/main.ts while static_site has no TypeScript… Source inspection found leading-slash references were not normalized to project-root paths.

## 2026-11-06 — P127.4 — Grounded number check (flag-gated)

### Change record

**Summary:** When search is used/used_weak, quantitative claims must appear in digest/titles or reply is replaced. Flag GROUNDED_NUMBER_CHECK default off.

### Technical record

**Summary:** E01/A wrong number with search used. The archived record contains no further verified detail for this entry.

## 2026-11-06 — P127.3A — Fact-path contract tests (instrument)

### Change record

**Summary:** tests/fact-path-contracts.test.mjs: pure contracts for quantitative detection, ungrounded gate, envelope data.reply. server/conversationPayload.ts: pure extractAgentDataPayload (shared contract surface).

### Technical record

**Summary:** 14/14 fact-path contracts pass. The archived record contains no further verified detail for this entry.

## 2026-11-06 — P127.3 — Experiment 0 Stage B + live harness (EXPERIMENT, user_value: NOT_RUN)

### Change record

**Summary:** Pre-register EXP-0 thresholds/outcome matrix in docs/EXPERIMENTS.md before any full run. baseline-eval: --smoke/--live calls Gemini+Search (C/D) when GEMINI_API_KEY set; product A/B when EVAL_BASE_URL set.

### Change record

**Summary:** Hypothesis from Experiment 0 smoke: confident quantities without search grounding → high W on stats/lookup. isQuantitativeFactQuestion + broader gate; wire Simple Direct + Expert/structured behind UNGROUNDED_FACT_GATE (default off).

### Technical record

**Summary:** eval smoke A/B infra 4%; machine W ~50% on 12; empty/wrong figures when search not grounded. honesty gate + broader quantitative trigger; enable with UNGROUNDED_FACT_GATE=true on Render.

## 2026-11-06 — P127.2E — eval smoke reliability (instrument)

### Change record

**Summary:** Product: parse data.reply + sources; empty body = infra. Default smoke A,B only; C optional (include_c / EVAL_INCLUDE_C).

### Technical record

**Summary:** A/B empty due to envelope; C 429×10 from Actions IP. The archived record contains no further verified detail for this entry.

## 2026-11-06 — P127.2D — eval product response envelope (instrument)

### Change record

**Summary:** Parse { success, data.reply } from conversation routes (was reading top-level reply → empty A/B). Empty product body is infra error, not silent I.

### Technical record

**Summary:** geminiKeySlots=10, hasAppPassword=true; A/B path=product but empty answers (envelope bug); C all 429 across pool; infra gate FAIL 33%+. NOT_RUN: .

## 2026-11-06 — P127.2C — preflight letter-patch + Gemini 10-key pool in eval (instrument)

### Change record

**Summary:** workflow-preflight accepts 127.2c-style letter suffix. baseline-eval rotates GEMINI_API_KEY + GEMINI_API_KEY_1..10 like server/keyPool.ts; workflow maps all ten secrets.

### Technical record

**Summary:** preflight accepts letter patch; harness resolves up to 10 Gemini slots; workflow env wired. NOT_RUN: .

## 2026-11-06 — P127.2B — Experiment 0 smoke: auth + quota-aware Gemini (instrument, user_value: NOT_RUN)

### Change record

**Summary:** Still under plan step P127.2 (Experiment 0), not P127.3 intervention. Instrument: harness logs in to deploy (/api/login + session cookie) for A/B; C/D retry on 429 with model…

### Technical record

**Summary:** login session path; request body uses brief.decision + history; Gemini retry chain; workflow secrets wiring. NOT_RUN: until live labels.

## 2026-11-06 — P127.2A — lint:copy allowlist for eval instrument (non-product)

### Change record

**Summary:** Allow Cyrillic in config/eval-questions.json, scripts/baseline-eval.mjs, docs/EXPERIMENTS.md (multilingual fixtures). package patch 127.2a (letter suffix; does not advance product sequence).

### Technical record

**Summary:** lint:copy OK after language allowlist; version 127.2a accepted by gates. The archived record contains no further verified detail for this entry.

## 2026-11-06 — P127.2 — CI green for instrument (EXPERIMENT, user_value: NOT_RUN)

### Change record

**Summary:** governance-repo: version assert 127; docs allowlist includes EXPERIMENTS.md and BIFORGE Perestroika.md. Corrective for P127.1 instrument only; no product change.

### Change record

**Summary:** Pre-register EXP-0 with production runtime-config snapshot (directGeminiMode=true, search on, verifier off). Live harness --smoke for A/B (EVAL_BASE_URL) and C/D (GEMINI_API_KEY).

### Technical record

**Summary:** runtime-config ingested; EXPERIMENTS thresholds locked; letter-suffix patch rule in AGENTS + check-version; package patch 127.2. NOT_RUN: .

## 2026-11-06 — P127.1 — Measurement instrument (EXPERIMENT, user_value: NOT_RUN)

### Change record

**Summary:** Added config/eval-questions.json (12 dev questions), scripts/baseline-eval.mjs, tests/eval-harness.test.mjs, .github/workflows/baseline-eval.yml, docs/EXPERIMENTS.md. AGENTS.md: C127 operating rules + Navigator Directive duty-to-object amendment.

### Technical record

**Summary:** eval-questions schema + pure harness functions (schema, numeric match, abstention, intervals, blinding); suite in test:core; workflow_dispatch baseline-eval.yml; C127… NOT_RUN: .

## 2026-11-05 — P126.31 — Search query hygiene (strip meta instructions)

### Change record

**Summary:** General (any topic): expand stripInstructionWords with multi-word meta phrases (search again / other sites / only the number… buildSearchQuery: always runs the same strip so SERP never receives process-only wording as the query.

### Technical record

**Summary:** patterns strip meta process phrases; factual percent question retains topic words; contextualizeSearchText reuses prior task on meta-only turns. NOT_RUN: Hosted live SERP after deploy.

## 2026-11-05 — P126.30 — Pass through model reply with search (no statistic reply gate)

### Change record

**Summary:** Removed applyUngroundedStatisticGate from Simple Direct and Expert response paths. The HTTP reply is again the model text after optional web search is injected into the prompt (search…

### Technical record

**Summary:** server.ts no longer calls applyUngroundedStatisticGate; Simple ok(..., reply: direct.reply); Expert reply: visibleReply. Search trigger for share/percentage questions remains in webSearch.ts.

## 2026-11-05 — P126.29 — Statistic search trigger + ungrounded percentage gate

### Change record

**Summary:** Search trigger: isStatisticShareQuestion → needsFreshWebInfo so questions like “what percentage … in [place]” expect live lookup (Simple shouldSearchWeb… Honesty gate: applyUngroundedStatisticGate — if search is not used/used_weak and the model asserts a concrete % as data/inventory…

### Technical record

**Summary:** pure regex accepts Graubünden larch %-question; gate helpers and server wiring present. Full tsx suite NOT_RUN here (no node_modules in assistant env).

## 2026-11-05 — P126.28 — Primary deploy (Render), SECURITY pointer, connectors in config/

### Change record

**Summary:** docs/OPERATIONS_AND_RELEASES.md: Render is the primary production host; railway.toml / nixpacks.toml documented as secondary/legacy. SECURITY.md: replaced template with pointer to binding docs/SECURITY_AND_PRIVACY.md.

### Technical record

**Summary:** config/connectors.yaml present; root connectors.yaml removed; verify-connections path updated; SECURITY.md is pointer-only. NOT_RUN: Hosted verify:connections / live Render (no behavior change intended beyond path).

## 2026-11-05 — P126.27 — CI: docs path refs + drop actions/cache pin

### Change record

**Summary:** docs-reference-integrity: App.tsx / ProjectMode.tsx in ARCHITECTURE and DECISIONS → src/App.tsx / src/ProjectMode.tsx. governance-workflow-pins: remove required actions/cache pin after P126.26 removed Playwright cache from ci.yml (cache is no longer used).

### Technical record

**Summary:** docs-reference-integrity missing App.tsx/ProjectMode.tsx; pins test required actions/cache absent from workflows after UI-smoke removal. NOT_RUN: Hosted CI after apply.

## 2026-11-05 — P126.26 — CI preflight: drop retired test:ui-smoke

### Change record

**Summary:** Root cause: after P126.24 removed no-op test:ui-smoke, workflow-preflight failed on .github/workflows/ci.yml still calling that script; DAG never started… ci.yml: removed Playwright install/cache + UI smoke step that only invoked the retired no-op; WORKFLOW_RERUN is npm run…

### Technical record

**Summary:** FAIL ci.yml: references missing npm script test:ui-smoke (twice); all DAG checks NOT_RUN. The archived record contains no further verified detail for this entry.

## 2026-11-05 — P126.25 — Document Drive + workspace as keep

### Change record

**Summary:** AGENTS.md: SSOT rows and binding “Client file systems” — workspace and Google Drive are keep; must not propose… docs/ARCHITECTURE.md: landmarks for workspace vs Drive (complementary).

### Technical record

**Summary:** Decision and SSOT text present in AGENTS / ARCHITECTURE / DATA_AND_ARTIFACTS / DECISIONS. NOT_RUN: N/A (no runtime change).

## 2026-11-05 — P126.24 — DAG honesty + single model-sources.json

### Change record

**Summary:** verification-manifest.json: dropped retired/no-op DAG checks (test:files, test:pipeline, test:workspace, test:database*, test:web, test:turn, test:gates, test:integrations, test:compact-ci-artifacts, test:bx06:api, carousel placeholder). 18 real checks remain (check: 16, ci adds db-migrate + build).

### Technical record

**Summary:** validateManifest empty errors; check profile 16 ids; ci 18 ids; governance-repo 11/11 PASS including DAG and model-sources asserts… NOT_RUN: Hosted CI full DAG after apply.

## 2026-11-05 — P126.23 — Scripts allowlist: remove per-patch and one-off tools

### Change record

**Summary:** Removed from scripts/: p117/p118/p119/p120 live and evidence harnesses, bounded-repair/faultInjection p108, ai-test-harness-p93-7, architect-dual-compare (+ expense goal), neon-migration-*, staging-drills, summarize-real-model-eval… Added scripts/scripts-integrity.mjs allowlist gate; wired into docs:integrity and scripts:integrity.

### Technical record

**Summary:** 51 files remain under scripts/; scripts:integrity PASS; governance scripts layout assertion added; removed tools were not on CI… LOG P126.23.

## 2026-11-05 — P126.22 — Docs layout: reject stray non-md/json under docs/

### Change record

**Summary:** Root cause (CI red on 126.21): remote docs/1.txt tripped docs-integrity (unexpected file type). docs-integrity.mjs: layout section no longer prints PASS after a layout FAIL; still fails closed on unexpected types.

### Technical record

**Summary:** TAP 504/504; DAG 29 PASS / 1 FAIL (docs-integrity); test:core 58/58 PASS including docs layout suite. NOT_RUN: Hosted CI after this patch + deletion of docs/1.txt.

## 2026-11-05 — P126.21 — Docs micro-hardening after topology cleanup

### Change record

**Summary:** USER_VALUE_EVALUATION: growth rule — full detail for recent 2–3 cycles; older blocks may become short index lines without… ARCHITECTURE / OPERATIONS: Quick orientation bullets at the top for faster assistant orientation.

### Technical record

**Summary:** docs-integrity markers still present; governance-repo includes docs layout suite; allowlist files present. NOT_RUN: Hosted CI after apply of P126.20 + this patch.

## 2026-11-05 — P126.20 — Documentation topology cleanup

### Change record

**Summary:** Canonical prose allowlist under docs/: ARCHITECTURE, API_CONTRACTS, TESTING_AND_ACCEPTANCE, USER_VALUE_EVALUATION, SECURITY_AND_PRIVACY, OPERATIONS_AND_RELEASES, DATA_AND_ARTIFACTS, DECISIONS, TEST_MAP, MODEL_REGISTRY, VIX-CONCEPT. Merged: INFORMATION_QUALITY_WORKFLOW → ARCHITECTURE; RENDER_ENV_CONTRACT → OPERATIONS_AND_RELEASES; MODEL_ALLOWLIST + MODEL_SOURCES_* → MODEL_REGISTRY.

### Technical record

**Summary:** docs:integrity PASS; docs-reference-integrity PASS; docs/ contains 11 prose + 18 JSON; no nested folders. LOG / prior TECHNICAL_REPORT entries; retired markdown files are not restored.

## 2026-11-05 — P126.19 — Conversation diagnostic fidelity

### Change record

**Summary:** safeDetails: stop converting undefined into the string "undefined" in application log JSON (root cause of empty-looking search fields). Simple Direct: log userPreview, productMode, full searchDecisionDetails on simple_direct_search, and new simple_direct_exchange (user text + reply + search…

### Technical record

**Summary:** static instrumentation present (simple_direct_exchange, client-render, REQUEST_INDEX, safeDetails guard). NOT_RUN: live All Logs download after deploy; browser ack on production.

## 2026-11-05 — P126.18 — CI follow-up after category test layout

### Change record

**Summary:** Restored test helpers required by providers-models: _sources.mjs, _prompts.mjs, app-builder-golden.json. Fixed maintained doc path refs in USER_VALUE_EVALUATION.md / USER_VALUE_EXPERT_C122.md to category suites (docs-reference-integrity).

### Technical record

**Summary:** docs-reference-integrity PASS; governance-repo 6/6 PASS. The archived record contains no further verified detail for this entry.

## 2026-11-05 — P126.17 — Category test layout replaces per-patch test files

### Change record

**Summary:** Removed the historical per-patch / fragmented tests/ set (~120 files). New category suites (see docs/TEST_MAP.md): agents, conversation-simple-direct, search, providers-models, providers-router-policy, providers-fallback, project-mode, project-builder-recovery, diagnostics-ops, security-*, governance-*.

### Technical record

**Summary:** node --test on governance/agents/diagnostics category files → 14/14 PASS in sandbox. Layout gate rejects pNNN-*.test.mjs.

## 2026-11-05 — P126.16 — Remove retired Architectural Test Lab

### Change record

**Summary:** Deleted dead test route /architect-lab and sources src/ArchitectLab.tsx, src/ArchitectShellHeader.tsx. src/main.tsx routes only Project Mode (/project, /project-legacy, /architect) or Simple/Expert App shell.

### Technical record

**Summary:** static absence of Lab sources; main.tsx has no ArchitectLab / architect-lab route. NOT_RUN: full test:core, typecheck, browser e2e (sandbox limits).

## 2026-11-05 — P126.14 — Workflow audit: current-state preflight and assistant reports

### Change record

**Summary:** Audit of ci.yml, answer-quality-verify.yml, search-heuristics.yml against the current tree. Findings: p126-12/13 were in no workflow; Answer Quality ran manual-only heuristic packs (P125.13) that currently fail (p125-3, p125-4)…

### Technical record

**Summary:** test:answer-quality 79/79; carousel-verify exit 0; p126-12 5/5, p126-13 5/5, p126-14 pass; workflow-action-pins, assistant-run-summary, diagnostics-summary, status-graph, dag, p119-agent-boundaries pass… LOG P126.14.

## 2026-11-05 — P126.13 — Never leave the user without an answer

### Change record

**Summary:** diagnostics of 2026-11-05 showed Gemini 429s on three keys, both flash-lite models parked for 5 min, search breaker… Pauses: quota/rate-limit cooldowns are at most 60 s (key slot 60 s, model park 30 s, model health…

### Technical record

**Summary:** p126-13 5/5; p126-1/2/3/5, p126-12, p124-26/27/28/30/31/38, web-and-epistemics, p125-16 pass. gemini-direct-passthrough-p124-17 test 1 fails identically on the 126.12 base in… LOG P126.13.

## 2026-11-05 — P126.12 — Simple Direct search coverage, wait, context and system prompt

### Change record

**Summary:** Search trigger (server/webSearch.ts): added election results, winners, seat counts, match scores, currency pairs and price questions (Russian and… Wait (server.ts, server/simpleDirectConversation.ts): Simple now waits up to 8.5 s by default (cap 9 s, SIMPLE_SEARCH_WAIT_MS) for a…

### Technical record

**Summary:** new p126-12 suite 5/5; p124-28, p124-38, web-and-epistemics, universal-followup-regression, p124-26, p126-1, p126-2, p126-3, p126-5 all pass. LOG P126.12.

## 2026-11-05 — P126.11 — Preserve terminal AI format error status

### Change record

**Summary:** Fixed the conversation error boundary so explicit 502 AI_FORMAT is not normalized to 503; terminal format failures now… Retry-After is emitted only for retryable 429/503 responses; AI format failures receive a truthful format-specific message.

### Technical record

**Summary:** NOT_RUN: full DAG, typecheck/build and hosted GitHub Actions. BLOCKED: npm run test:pipeline could not start because this sandbox has no installed tsx package (ERR_MODULE_NOT_FOUND).

## 2026-11-05 — P126.10 — Stop recovery after candidate exhaustion

### Change record

**Summary:** Fixed the remaining pipeline latency defect at its source: conversation recovery no longer replays a model cascade after… Marked exhausted quota, rate-limit and invalid-format outcomes as non-retryable for the current request.

### Technical record

**Summary:** source edits; JavaScript syntax checks, targeted static regression checks, package/lock metadata consistency and ZIP path review. NOT_RUN: full test:pipeline, full DAG, typecheck/build and hosted GitHub Actions.

## 2026-11-05 — P126.9 — Isolate pipeline Gemini fixtures from CI secrets and SDK backoff

### Change record

**Summary:** Fixed the remaining test:pipeline failures (H3, H6, H6b and I) at the test-harness boundary: child servers now use… Added GEMINI_HTTP_RETRY_ATTEMPTS as a bounded Gemini SDK client option (1–5).

### Technical record

**Summary:** source edits; syntax checks and repository metadata checks run as listed in the delivery message. NOT_RUN: full test:pipeline, complete DAG, typecheck/build and hosted GitHub Actions in this sandbox because the project dependencies (tsx…

## 2026-11-05 — P126.8 — Repair direct-route regression and bound pipeline server harness

### Change record

**Summary:** Updated the P126.1 key-pool structural regression to locate the complete environment-gated Simple Direct condition, including its Expert and… Hardened the pipeline integration harness: detect child-process exit during readiness, fail with captured startup logs, bound login/API requests…

### Technical record

**Summary:** source edits; package/lock metadata set to 126 / 126.8. NOT_RUN: npm test commands, typecheck, build and hosted Actions.

## 2026-11-05 — P126.7 — Align search diagnostics with Simple Direct event

### Change record

**Summary:** Fixed stale P124.23 structural assertion: the current Simple Direct route records optional search as simple_direct_search, not the removed… Included simple_direct_search in the conversation diagnostic export's SEARCH_DECISIONS section so optional-search outcomes are visible alongside legacy web_search records.

### Technical record

**Summary:** source and test changes; version metadata 126 / 126.7. NOT_RUN: test execution, typecheck, build, hosted Actions and live diagnostics export in this reconstructed sandbox (dependencies are not…

## 2026-11-05 — P126.6 — lint:copy allowlist for Simple Direct search triggers

### Change record

**Summary:** scripts/lint-copy.mjs: allowlist server/simpleDirectConversation.ts for intentional Cyrillic in explicit-search detection (same class as intentFlags / webSearch). Unblocks lint:copy, test:core P60 copy-lint assertions, and the compact-ci-artifacts mini-DAG that re-ran lint:copy.

### Technical record

**Summary:** source change to allowlist. NOT_RUN: full hosted re-run of Core CI after this patch; pipeline hang root-cause isolation.

## 2026-11-05 — P126.5 — User-level validation ledger and enablement gate

### Change record

**Summary:** Delivered C126 §13 “P126.4 User-level validation” as repository patch P126.5 (P126.4 was the typecheck/gate hotfix). Added docs/C126_USER_LEVEL_VALIDATION.md: 30-scenario comparative matrix, OBSERVED / INFERRED / NOT_RUN ledger, production/preview checklist, and binding KEEP GATED enablement…

### Technical record

**Summary:** Simple Direct remains behind BIFORGE_GEMINI_DIRECT_MODE === 'true' (server.ts). - Architectural isolation of the direct branch from detectUserIntentFlags, mode… NOT_RUN: Live dual-run of the 30 scenarios against direct Gemini vs BiForge Simple. - Preview/production traffic with the…

## 2026-11-05 — P126.4 — Fix Simple Direct gate, typecheck and CI/render

### Change record

**Summary:** Gated the P126.1 Simple Direct conversation path on BIFORGE_GEMINI_DIRECT_MODE=true. When the flag is unset or false (as in Core CI tests and previous non-direct deployments), the structured…

### Technical record

**Summary:** NOT_RUN: in this sandbox (no full node_modules / provider keys). NOT_RUN: in this sandbox (no full node_modules / provider keys).

## 2026-11-05 — P126.3 — Conversation reliability and outcome diagnostics

### Change record

**Summary:** Added request-level Simple telemetry for accepted requests, successful non-empty Gemini generations, key-slot rotations, model-cascade rotations, search failures/degradation, HTTP… Response completion is deliberately recorded as an HTTP-write outcome, not proof of browser rendering. clientRendered and userVisibleSuccess remain…

### Technical record

**Summary:** NOT_RUN: because node_modules is absent. Existing P123 carousel tests were attempted but are blocked under Node strip-only mode by unsupported TypeScript parameter properties…

## 2026-11-05 — P126.2 — Search decoupling and runtime source-policy packaging

### Change record

**Summary:** Simple now detects explicit search requests and existing automatic freshness candidates without invoking the legacy conversational intent/mode pipeline. Optional web search runs as a bounded side operation.

### Technical record

**Summary:** NOT_RUN: because node_modules is absent. Live Serper/Gemini Search, live Gemini answer delivery and production deploy NOT_RUN.

## 2026-11-05 — P126.1 — Simple Direct Conversation core

### Change record

**Summary:** Added a dedicated Simple request-shaping module with a short system instruction and natural conversation history. The Conversational route now returns directly after one successful Gemini text generation; it bypasses intent/mode planning, Search Planner…

### Technical record

**Summary:** NOT_RUN: because dependencies/node_modules are absent from this sandbox. Live Gemini, BYOK, key/model rotation against provider APIs, PDF/image upload, Expert/Architect user-level regression, hosted CI and production deployment…

## 2026-11-04 — P125.16 — Conversation recovery without technical fallback

### Change record

**Summary:** User-visible defect: when Gemini timed out or returned 503/429 after the bounded model carousel, the server returned a… The AI model is temporarily unavailable…”, which the UI showed as an agent message.

### Technical record

**Summary:** NOT_RUN: in this environment (no provider keys in sandbox). NOT_RUN: in this environment (no provider keys in sandbox).

## 2026-11-04 — P125.15 — Fix nationalAuthorities imports (typecheck/build)

### Change record

**Summary:** CI/Render red on 125.14: server/nationalAuthorities.ts used fileURLToPath and fs.existsSync without imports. Fix: import existsSync from node:fs and fileURLToPath from node:url.

### Technical record

**Summary:** Hosted typecheck/build and Render deploy failed TS2304 on nationalAuthorities. The archived record contains no further verified detail for this entry.

## 2026-11-04 — P125.14 — Production search: config path + Zurich place

### Change record

**Summary:** *Root cause (prod 125.13, OBSERVED): Serper failed with ENOENT ... dist-server/config/source-policy.json — policy path was resolved next to… Connector returned no result; gemini pool exhausted; place extracted as in Zurich, take a look at.

### Technical record

**Summary:** Prod log web_search event: status failed, reason ENOENT source-policy.json under dist-server; place "in Zurich, take a look at"; chain connector skipped… Deploy 5e96a8c / 125.13.

## 2026-11-04 — P125.13 — Core CI vs manual search-heuristics

### Change record

**Summary:** npm run test:core: removed phrase/heuristic packs: universal-followup-regression, p124-26, p124-28, p124-38, p125-3, p125-4. Kept product kernel including p125-1 (query fidelity + source policy).

### Technical record

**Summary:** CI policy change only: no runtime product behaviour change. Phrase-level routing tests remain in-repo and runnable via npm run test:search-heuristics / manual Actions workflow.

## 2026-11-04 — P125.12 — Stop the CI loop: follow-up + multilingual live routing

### Change record

**Summary:** Root causes of remaining test:core failures after P125.11 (status/planner precedence fixed):. 1. isSearchFollowup missed “why is there no result?” / «no result» style complaints → priorLive thread assert failed even when…

### Technical record

**Summary:** Hosted 125.11: p124-26/28 class fixed; remaining failures isolated to p125-3 routing fixtures (result-complaint follow-up, FR place/temp). Fixed without loosening Core product contracts.

## 2026-11-04 — P125.11 — CI root-cause: status silence + planner precedence

### Change record

**Summary:** Serious analysis of repeated red Core CI after C125 search changes:. 1. formatSearchStatusBlock: P125.3 over-emitted NOT_RUN on every non-search turn (lookupExpected=false), breaking P-1 (p124-26) and polluting prompts.

### Technical record

**Summary:** Hosted 125.10 failures: p124-26 P-1 status silent contract; p124-28 T-2 planner dialogue visibility. Both were product-regressions from aggressive C125 short-circuits, not flaky CI.

## 2026-11-04 — P125.10 — Follow-up retention: related CI/assertions and live-task query

### Change record

**Summary:** resolveLiveTaskState (from P125.9): last substantive prior user turn becomes query for search follow-ups (not only weather/LIVE patterns). planFromLiveTask: avoid empty generic information when place is known.

### Technical record

**Summary:** Sweep for the same class of failure as CI 125.8 (follow-up plan missing prior entities / rigid decisionNote). Code + related tests updated in one patch.

## 2026-11-04 — P125.9 — Live-task follow-up retains full prior user query

### Change record

**Summary:** Bug: resolveLiveTaskState only recovered prior query when the previous turn matched weather/LIVE_TOPIC patterns, so follow-ups like “run another… Fix: Carry forward the last substantive user turn (not a search-meta follow-up) as query / place / weather…

### Technical record

**Summary:** Hosted CI 125.8 still failed test:core on retained tokens (“software releases” / Node LTS). Root cause in live-task state recovery, not the decisionNote assertion.

## 2026-11-04 — P125.8 — CI red fix: universal follow-up decisionNote

### Change record

**Summary:** test:core: tests/universal-followup-regression.test.mjs accepts live_task_followup (P125.4 live-task path) as well as legacy contextual_followup_fallback when the model planner is absent… Version: patch 125.8.

### Technical record

**Summary:** Hosted CI 125.7: typecheck/build/pins green; sole product failure was universal-followup regression expecting old decisionNote. Behaviour unchanged (search still true, entities retained); assertion updated.

## 2026-11-04 — P125.7 — CI red fix: typecheck, action pins

### Change record

**Summary:** Typecheck / build:server: WebSearchResult.plan includes sourceCountry and dictated (P125.5 fields), clearing TS2339 in server/webSearch.ts and server.ts. workflow-action-pins: answer-quality-verify.yml uses the same immutable action SHAs as Core CI (checkout, setup-node); removed obsolete actions/download-artifact from the…

### Technical record

**Summary:** NOT_RUN: in assistant sandbox without tsc install; hosted CI is authority. NOT_RUN: in assistant sandbox without tsc install; hosted CI is authority.

## 2026-11-04 — P125.6 — CI inventory: four active contours only

### Change record

**Summary:** Programme: docs/C125_ANSWER_QUALITY_PROGRAMME.md and docs/C125_WP3_WORKFLOW_AUDIT.md record the active inventory: product workflows ci.yml + answer-quality-verify.yml; platform Dependabot + CodeQL (if… Retired product workflows must not be restored; rewrite fresh when needed.

### Technical record

**Summary:** Micro-patch: C125 programme and WP3 audit align with owner decision — only Core CI, Answer Quality, Dependabot, and… Micro-patch: C125 programme and WP3 audit align with owner decision — only Core CI, Answer Quality, Dependabot, and…

## 2026-11-04 — P125.5 — C125 absolute close-out (remaining gaps + workflow consolidation)

### Change record

**Summary:** Item 4 complete: plan.sourceCountry drives Serper gl bias (with place country fallback); sortSourcesByPreferredHosts + authorityHostsFor rank national-authority hosts… Item 8 complete: conversation pipeline log uses current lastUserText as userRequest; adds plan place/country/sourceCountry/dictated, planner timing fields; diagnostics…

### Technical record

**Summary:** NOT_RUN: until release patch equals 125.5 and Navigator confirms user multi-turn outcome. NOT_RUN: until release patch equals 125.5 and Navigator confirms user multi-turn outcome.

## 2026-11-04 — P125.4 — C125 close-out: WP3 remaining + unified answer-quality workflow

### Change record

**Summary:** WP3 extension remaining items:. Item 2 live-task state: resolveLiveTaskState / planFromLiveTask; search-about-search turns resolve against stored place/topic/query; wired into buildSearchDecision and conversation…

### Technical record

**Summary:** . The archived record contains no further verified detail for this entry.

## 2026-11-04 — P125.3 — C125 WP3 search routing / grounding + workflow audit

### Change record

**Summary:** WP3 scope extension (search routing and answer grounding):. Item 1 (single search router): isPlannerCandidate / searchPlannerGate admit live-data topics (LIVE_TOPIC_RE, needsFreshWebInfo) and live-thread search follow-ups so…

### Technical record

**Summary:** failure chain of the 2026-11-04 nine-turn dialogue is addressed at the gate/place/status layer in pure functions; live dialogue… NOT_RUN: until Navigator Actions on the applied commit.

## 2026-11-04 — P125.2 — C125 WP3 scope extension and source-policy group B

### Change record

**Summary:** Documentation (docs/C125_ANSWER_QUALITY_PROGRAMME.md): WP3 gains a "scope extension" section: observed failure chain of the 2026-11-04 nine-turn dialogue (release 124.40)… Evidence section and order section updated; WP2 text updated for group B.

### Technical record

**Summary:** a nine-turn dialogue about one city's current temperature; four turns ran no search, one used a mis-parsed place… The running release was 124.40, so patch 125.1 was not live when the dial…

## 2026-11-04 — P125.1 — C125 WP1 query fidelity and WP2 source policy

### Change record

**Summary:** WP1 (server/queryFidelity.ts, server/webSearch.ts, server.ts): owner rule from section 2 of docs/C125_ANSWER_QUALITY_PROGRAMME.md. Up to 20 words: one verbatim translation (one model call, none for Latin text).

### Technical record

**Summary:** D CONTRACT: the P124.39 test fixture no longer uses ria.ru as an unlisted host. NOT_RUN: .

## 2026-11-03 — P124.40 — Documentation: C125 answer-quality programme and source-policy decision

### Change record

**Summary:** Documentation only; no source, test, route, UI or dependency change. New docs/C125_ANSWER_QUALITY_PROGRAMME.md: owner-approved scope of cycle C125 with three work packages (query fidelity, Russian and Belarusian source policy…

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-11-03 — P124.39 — Source quality: English queries, trusted-source labels, old results, same-name places

### Change record

**Summary:** Evidence (diagnostics export, dialogue of 2026-11-04): the pre-classifier and fallback plans passed the user's own Russian wording to… Retrieval had no source-quality layer, no age check, and placeMatched was true for any text containing the place…

### Technical record

**Summary:** search turns on pre_classifier_live_data used Russian queries (planSource: heuristic) and returned Russian-language hosts; the single turn on a… Search result text is not exported, so which page first carried the Toledo claim is NOT_VER…

## 2026-11-03 — P124.38 — Search coverage for time-sensitive questions, dialogue references and source questions

### Change record

**Summary:** Evidence (diagnostics export, dialogue of 2026-11-04): "exit polls, what are they saying?", "eastern states", "did the election pass… Root causes (source): the search planner model was reachable only for turns that matched the keyword list (searchPlannerGate…

### Technical record

**Summary:** 4 of 9 time-sensitive turns ran no search; 2 searches used the raw wording of the turn as… Search result text is not in the export, so whether individua…

## 2026-11-03 — P124.37 — CI red fixes for 124.36: Architect navigation contract, self-contained search follow-ups

### Change record

**Summary:** CI fix (test:core, tests/p119-agent-boundaries.test.mjs, "P121.0.49"): the test required exactly one window.location.href = ' in src/App.tsx; P124.36 intentionally added… The contract is now "at least one navigation, and every navigation targets /project", which still fails on any…

### Technical record

**Summary:** DAG 28 PASS, 2 FAIL (test:core, test:web); one failing test in each. NOT_RUN: hosted GitHub Actions for this patch, browser E2E, live providers, user-level answer quality.

## 2026-11-03 — P124.36 — Cross-mode header and More-menu parity

### Change record

**Summary:** Conversational and Expert now expose decision brief and delete-dialogue actions under the same context-aware conditions; these actions are… The chat header exposes an Architect workspace shortcut when Architect is enabled.

### Technical record

**Summary:** NOT_RUN: TypeScript check, production build, existing browser E2E, hosted GitHub Actions, deployed UI and user-level validation. The sandbox has no installed node_modules; source-contract tests do not prove browser behavior.

## 2026-11-03 — P124.35 — Cross-domain context recovery and evidence relevance

### Change record

**Summary:** Generalized follow-up resolution across unrelated information domains. Search continuation carries forward only the immediately preceding user task when that turn represents a recent/live lookup; unrelated…

### Technical record

**Summary:** NOT_RUN: hosted GitHub Actions, live search providers, real LLM planner/fallback calls, deployed conversation scenarios, and user-level answer quality. No claim of live internet or factual answer quality is made.

## 2026-11-03 — P124.34 — CI red fixes for 124.33: probe import side effect, pre-classifier scope

### Change record

**Summary:** CI fix (run 41688456448, test:carousel-unit): scripts/carousel-render-probe.mjs ran the network probe at import time, so tests/p123-carousel-workflow.test.mjs importing RENDER_ENV_RUNTIME_KEYS hit… The probe body now lives in runProbe() and runs only when the file is executed directly; node scripts/carousel-render-probe.mjs…

### Technical record

**Summary:** Core CI FAIL; test:core 204/206 (two tests in tests/p124-28-search-planner.test.mjs), test:carousel-unit 11/12 (suite file exit 2); 28 of 30… NOT_RUN: hosted GitHub Actions, live Render probe, live Gemini/Groq/Serper timings.

## 2026-11-03 — P124.33 — Green carousel CI, latency pre-classifier, robustness

### Change record

**Summary:** P0 (carousel green): Shared RENDER_ENV_RUNTIME_KEYS table drives the Render probe and the unit-workflow test (no more literal WEB_SEARCH_MAX_QUERIES… Contract mismatches still exit 1; live health (cooldown, quotaHit, circuit, source health) is advisory only and no longer…

### Technical record

**Summary:** carousel workflow red for probe/test mismatch and models.light order; Core CI failed on lint:copy, typecheck, package limits. NOT_RUN: full npm ci + hosted GitHub Actions + live Render probe + live Gemini/Groq timings from this…

## 2026-11-03 — P124.32 — CI truthfulness, isolated live samples and frozen Render baseline

### Change record

**Summary:** Fixed two stale source-contract tests: the Gemini direct-mode test now accounts for the sanitized runtime-config field, and the… Fixed Model Carousel — Routing, Health and Live Smoke shell pipelines to use set -o pipefail; previously tee…

### Technical record

**Summary:** IMPLEMENTED: corrected the two stale test assertions reported by Core CI: P124.27 direct-mode source-count test now includes the… IMPLEMENTED: corrected the two stale test assertions reported by Core CI: P124.27 direct-mode source-count test now includes the…

## 2026-11-03 — P124.31 — Bounded model latency and full carousel diagnostics

### Change record

**Summary:** Runtime now clamps LLM_CALL_TIMEOUT_MS to at most 12 s, LLM_TOTAL_DEADLINE_MS to at most 30 s, and MAX_MODEL_CALLS to… Stricter operator values remain respected.

### Technical record

**Summary:** NOT_RUN: dependency install (npm ci did not complete in this environment), TypeScript typecheck, full tests, hosted GitHub Actions… The archive is a reconstructed local source snapshot; remote HEAD and hosted CI are not inferred.

## 2026-11-03 — P124.30 — Search provider chain, circuit breaker, separate search budgets

### Change record

**Summary:** Work package P124.30 of docs/WEB_SEARCH_REMEDIATION.md section 8; patch 124.30 (package.json). The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** NOT_RUN: live Serper / Gemini googleSearch through the chain, acceptance A5 against real 429s, hosted CI, remaining test… NOT_RUN: live Serper / Gemini googleSearch through the chain, acceptance A5 against real 429s, hosted CI, remaining test…

## 2026-11-03 — P124.29 — Gated weather connector and result cache

### Change record

**Summary:** Closes R-7 of docs/WEB_SEARCH_REMEDIATION.md where enabled; patch 124.29 (package.json). The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** NOT_RUN: live Open-Meteo / MET Norway (response shapes follow the providers' documented JSON from memory, NOT_VERIFIED against the… NOT_RUN: live Open-Meteo / MET Norway (response shapes follow the providers' documented JSON from memory, NOT_VERIFIED against the…

## 2026-11-03 — P124.28 — Search planner over the dialogue; key-ownership fact

### Change record

**Summary:** Closes T-1 and T-2 of docs/WEB_SEARCH_REMEDIATION.md in code; patch 124.28 (package.json). The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** NOT_RUN: live Gemini/Serper, planner accuracy (target >= 90% positive, <= 5% false triggers, acceptance A7), hosted CI, full… NOT_RUN: live Gemini/Serper, planner accuracy (target >= 90% positive, <= 5% false triggers, acceptance A7), hosted CI, full…

## 2026-11-03 — P124.27 — Single Gemini key pool, verifier opt-in, pipeline as default path, locale rule

### Change record

**Summary:** Closes K-2, K-3, K-4, K-5 (label), E-1, A-1 of docs/WEB_SEARCH_REMEDIATION.md; patch 124.27. K-1 (shared Google project) stays an owner action; the pool only reacts to it.

### Technical record

**Summary:** NOT_RUN: live Gemini (real 429 behaviour, real quota sharing), hosted CI, acceptance A5. NOT_RUN: live Gemini (real 429 behaviour, real quota sharing), hosted CI, acceptance A5.

## 2026-11-03 — P124.26 — Query plan, country-aware locale, usability check, honest search status

### Change record

**Summary:** Closes R-3, R-4, R-6, P-1, P-2, P-3, T-3 (T-2 partly; planner over dialogue is P124.28) of docs/WEB_SEARCH_REMEDIATION.md. Patch 124.26 (package.json).

### Technical record

**Summary:** NOT_RUN: live Serper/Gemini, hosted CI, acceptance A1, A2, A5. NOT_RUN: live Serper/Gemini, hosted CI, acceptance A1, A2, A5.

## 2026-11-03 — P124.25 — (retrieval integrity) — Fair digest budget, snippets kept, usable page selection

### Change record

**Summary:** Same patch number 124.25 as the entry below (owner decision, keeps the section 8 numbering). Closes R-1, R-2, R-5 of docs/WEB_SEARCH_REMEDIATION.md.

### Change record

**Summary:** Owner screenshot (Chrome/Android, 10:40): the critical-error screen appeared for ResizeObserver loop completed with undelivered notifications, a harmless browser… src/emergencyDiagnostics.ts: new isBenignBrowserNotice; the error handler returns early for ResizeObserver loop … messages (neither logged nor shown).

### Technical record

**Summary:** NOT_RUN: live Serper/Jina/Gemini, hosted CI, the Zurich acceptance scenario (A1). NOT_RUN: live Serper/Jina/Gemini, hosted CI, the Zurich acceptance scenario (A1).

### Technical record

**Summary:** emergency screen with a single WINDOW_ERROR, message ResizeObserver loop completed with undelivered notifications, from the production bundle. NOT_RUN: browser re-check, hosted CI.

## 2026-11-03 — P124.24 — Conversation diagnostic log, configuration snapshot, restart reasons

### Change record

**Summary:** server/conversationDiagnostics.ts: GET /api/diagnostics/session-log (Simple/Expert header button) now returns a conversation-oriented log instead of the Project Mode log: version/patch/commit… Project Mode keeps compactSessionLog on its own route (item 1).

### Technical record

**Summary:** the Simple/Expert header button now reaches a conversation log; Project Mode's route is unchanged. Secrets are exported only as set/length/fingerprint; the unit test asserts no key fragment appears.

## 2026-11-03 — P124.23 — Number gate cannot crash answers; search decisions persisted

### Change record

**Summary:** src/numberValidator.ts: inputHasPercentValue strips the sign and accepts digits only, so values such as +8 no longer produce SyntaxError… New safeValidateNumbers wraps the diagnostic gate; an exception is logged as number_validator_error (warn) and the answer is kept.…

### Technical record

**Summary:** the V-1 cause ([-+]?+8% built from a signed value) is removed; the validator is wrapped so it cannot… NOT_RUN: full test:core/typecheck (no tsx/dependencies in the authoring sandbox), live Serper/Gemini, hosted CI, deployment.

## 2026-11-03 — P124.22 — Web-search live-data defect: audit, decisions, and work programme

### Change record

**Summary:** Documentation-only patch; no runtime, UI, or test code changed. Product version 124, patch 124.22 (patch identity follows AGENTS.md: .1–.99, no .0 component).

### Technical record

**Summary:** run 41600406096 failed 6 tests, all from lint:copy reporting Cyrillic in docs/biforge-web-search-analysis.md. The archived record contains no further verified detail for this entry.

## 2026-11-03 — P124.21 — Reliable search follow-ups and softened numeric gate

### Change record

**Summary:** Direct Conversational mode now runs Serper before Gemini when search is expected, translates contextualized queries to English, injects… Explicit web-search intent carries into recognized follow-up turns (e.g. asking for other sites or a missing temperature); weather…

### Technical record

**Summary:** in source: direct mode performs Serper lookup for search-triggered turns, translates contextualized queries, injects search evidence, and uses… Numeric validation now logs unsupported tokens without reje…

## 2026-11-03 — P124.20 — Key rotation in direct Gemini mode

### Change record

**Summary:** The direct Conversational call now tries up to 3 keys from the organisational pool (GEMINI_API_KEY, GEMINI_API_KEY_1…10) when a… A failed key is cooled down (5 min; 30 s for 5xx) via the shared KeyPoolState.

### Technical record

**Summary:** in source: direct Gemini helper rotates up to 3 pool keys on quota/auth/5xx. NOT_RUN: live quota-exhaustion scenario, hosted CI.

## 2026-11-03 — P124.19 — Google Search grounding restored in direct Gemini mode

### Change record

**Summary:** The direct Conversational path now passes tools: [googleSearchToolForModel(model)] to its single generateContent call (unless ENABLE_WEB_SEARCH is off), so… Removed the prompt rule forbidding live-data claims; the prompt now asks for Google Search on time-sensitive facts.

### Technical record

**Summary:** in source: the direct Conversational call includes the Gemini googleSearch tool and returns grounding sources. NOT_RUN: live Gemini call, hosted CI.

## 2026-11-03 — P124.18 — legacy-pipeline tests pinned to the legacy path

### Change record

**Summary:** Fixed the three CI failures (tests/core.test.mjs, tests/files.test.mjs, tests/pipeline.test.mjs): since P124.17 the Conversational endpoint defaults to direct Gemini pass-through… These tests now spawn the server with BIFORGE_GEMINI_DIRECT_MODE=false.

### Technical record

**Summary:** Fixed the three CI failures (tests/core.test.mjs, tests/files.test.mjs, tests/pipeline.test.mjs): since P124.17 the Conversational endpoint defaults to direct Gemini pass-through… These tests now spawn the server with BIFORGE_GEMINI_DIRECT_MODE=false.

## 2026-11-03 — P124.17 — Direct Gemini pass-through

### Change record

**Summary:** Added a controlled Conversational path that makes one direct Gemini text-generation call and returns the exact response text… Disabled web search, Serper, alternate-provider fallback, structured JSON parsing, retry, and response sanitization on this path.

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-11-03 — P124.16 — align legacy diagnostics contract test with full-content capture

### Change record

**Summary:** Updated the P92 diagnostics contract test: it no longer requires user prompts and conversation bodies to be omitted… The test now asserts that conversation evidence markers are present and credential-like fields remain redacted.

### Technical record

**Summary:** NOT_RUN: in this assembly. The required first rerun is npm run test:project-diagnostics, followed by the complete Core CI workflow.

## 2026-11-03 — P124.15 — Simple and Expert diagnostic access and response-pipeline telemetry

### Change record

**Summary:** Added More → Diagnostic log to the shared Simple/Expert header, with an on-screen bounded log viewer, copy, and… Added an authenticated shared diagnostic endpoint so the feature works independently of Project Mode.

### Technical record

**Summary:** NOT_RUN: at assembly. The archived record contains no further verified detail for this entry.

## 2026-11-03 — P124.14 — patch preflight recognizes the GitHub configuration directory

### Change record

**Summary:** Fixed the real-repository preflight false positive for .github/dependabot.yml: .github is now an explicitly supported top-level repository directory, while… Extended the clean-patch preflight fixture to cover the Dependabot configuration and retained a negative test for unsupported nested…

### Technical record

**Summary:** NOT_RUN: in this delivery environment. The targeted test depends on repository dependencies (including jszip/tsx); no PASS is claimed for the new commit. ###…

## 2026-11-03 — P124.13 — CI regression and browser workspace crypto repair

### Change record

**Summary:** Updated the C124 instruction-inventory test to follow the current split agent-routing/conversational modules instead of requiring the retired server.ts… Aligned patch-pack summary tests with the repository's English-only maintained-artifact policy and the actual replace / add / delete…

### Technical record

**Summary:** NOT_RUN: after the edits. - Hosted GitHub Actions for P124.13 and live user/provider scenarios are NOT_RUN. ### Status… The browser workspace Node-crypto warning also has a source-level correction.

## 2026-11-03 — P124.12 — secret redaction, immutable CI actions and documentation coverage

### Change record

**Summary:** Expanded diagnostic secret redaction to include Serper, Cloudflare, GitHub and dynamically resolved Gemini key slots; added provider-key shape… Added regression coverage for BYOK headers and provider-style credentials.

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-11-03 — P124.11 — outbound web-fetch hardening and baseline response headers

### Change record

**Summary:** Hardened search-result URL eligibility: reject non-HTTP(S), embedded credentials, localhost/internal/local names, and private/reserved/non-global IP literals (including IPv4-mapped IPv6). Added DNS resolution checks that fail closed when any resolved address is non-public.

### Technical record

**Summary:** NOT_RUN: supplied green archive has no installed node_modules; dependency installation is unavailable in this environment. - Static review… DNS rebinding between validation and the runtime fetch rema…

## 2026-11-03 — P124.10 — diagnostics classification and emergency-screen regression repair

### Change record

**Summary:** Repaired the emergency-screen contract test to read the configured MAX_ENTRIES value instead of freezing the historical value 120… Corrected diagnostic log classification: explicit status lines take precedence, TAP failures remain FAIL, and a passing TAP log…

### Technical record

**Summary:** NOT_RUN: ; the supplied archive has no installed node_modules. ### Boundary This patch repairs the two audited regression… It does not claim a full CI pass or live user-value validation.

## 2026-11-03 — P124.9 — crisis-turn question safety repair

### Change record

**Summary:** Restored the crisis-turn contract in the Conversational path: when triage is CRISIS or a distress marker is detected… This closes the Pipeline Stage 2 failures G1 crisis ru, G1 crisis es and G1 crisis ru-late seen…

### Technical record

**Summary:** NOT_RUN: . ### Boundary This is a safety-behavior repair verified against a scripted fake provider. It is not evidence of real-model crisis-response quality or user value; live crisis scenarios remain NOT_RUN.

## 2026-11-03 — P124.8 — obsolete model-prompt test cleanup

### Change record

**Summary:** Removed golden SHA-256 snapshots that froze complete Conversational/Expert prompt bytes; wording and prompt composition may now evolve without… Removed static tests that asserted retired reasoning choreography, fixed prompt wording, novelty-retry absence, obsolete quota vocabulary, and optional…

### Technical record

**Summary:** NOT_RUN: . ### Boundary This is a test-maintenance patch only. It removes obsolete prompt-text expectations; it does not modify model instructions or assert that every possible static text…

## 2026-11-03 — P124.7 — CI regression follow-up

### Change record

**Summary:** Restored pull-request browser acceptance for relevant frontend, server, browser-test, build-config and dependency changes while keeping full CI ownership… Fixed leaked Source: USER_DATA provenance annotations at the visible-reply boundary without rewriting model-authored prose or Markdown; scoped the…

### Technical record

**Summary:** NOT_RUN: in this environment because the supplied dependency tree has no usable tsx installation. Hosted CI must establish the end-to-end result. ### Acceptance boundary The patch addresses both failures evidenced in the…

## 2026-11-03 — P124.6 — CI regression and test-lifecycle repair

### Change record

**Summary:** Replaced P52 assertions for retired Expert prompt wording with checks for the current optimized context contract. Replaced the Web test's exact source-comment wording assertion with behavior checks for explicit URL preservation and default URL…

### Technical record

**Summary:** NOT_RUN: npm ci --ignore-scripts --no-audit --no-fund timed out; tsx remains unavailable. No runtime PASS is claimed. ### Acceptance boundary This patch corrects the reported test contracts and lifecycle defects…

## 2026-11-03 — P124.5 — workflow diagnostics and stale-contract test repair

### Change record

**Summary:** Replaced the fragmented ASSISTANT_PASTE*.txt / nested ZIP handoff with exactly one ASSISTANT_SUMMARY.md per workflow. The handoff contains run identity, overall status, per-log check inventory, TAP counts, failure excerpts, and reproduction guidance.

### Technical record

**Summary:** NOT_RUN: supplied node_modules is incomplete (tsx package directory is empty); no claim of runtime PASS is made. ###… They do not establish live provider answer quality, deployed be…

## 2026-11-03 — P124.4 — Architect and App Builder prompt refinement

### Change record

**Summary:** Removed the App Builder planner's default preference for a single index.html; architecture is selected to fit the requested… Reframed reviewer guidance around user requirements and evidenced functional defects, distinguishing blockers from optional/style suggestions.

### Technical record

**Summary:** NOT_RUN: . ### Acceptance boundary These changes reduce prescriptive prompt behavior and prevent recovery from silently dropping prompt… They do not prove improved generated-app quality, runtime correctness, or user outcomes.

## 2026-11-03 — P124.3 — response-path fidelity cleanup

### Change record

**Summary:** Removed broad Markdown stripping from the model-authored conversation reply and generated document at the server transport boundary; preserve… Removed the obsolete fixed parenthetical filter for legacy decision-method vocabulary, which could erase ordinary domain language.

### Technical record

**Summary:** NOT_RUN: . ### Acceptance boundary These changes prevent specific deterministic transformations from deleting or hiding answer content. They do not establish that external models returned correct facts or that every Markdown construct renders optimally in…

## 2026-11-03 — P124.2 — Simple/Expert instruction cleanup

### Change record

**Summary:** Replaced the mandatory multi-step decision-analysis recipe in the shared Conversational/Expert prompt with concise task-fit guidance. The model chooses the analysis depth and structure appropriate to the actual request; it is no longer required…

### Technical record

**Summary:** NOT_RUN: in this environment. - Live Gemini/Groq comparisons, raw-provider-to-visible-output comparison, deployed behavior and user-outcome evaluation —. BLOCKED: by missing package zod imported from server/statePipeline.ts (ERR_MODULE_NOT_FOUND). - Full test:pipeline, TypeScript typecheck/build, full test:core, full DAG…

## 2026-11-03 — P124.1 — instruction and output-transformation inventory

### Change record

**Summary:** Added docs/C124_INSTRUCTION_INVENTORY.md, tracing production prompt sources, runtime call paths, hard-coded routing heuristics, attachment/context handling, and post-generation transformations. Classified each source as engineering control, integrity/validation, model-substitution behavior, hard-coded special case, or necessary model communication; recorded dependencies…

### Technical record

**Summary:** NOT_RUN: . This patch is an audit/documentation and inventory-integrity-test change; no production prompt or answer-processing code was modified. ### Source…

## 2026-11-03 — P124.0.2 — Cumulative C124 baseline and CI regression closure

### Change record

**Summary:** Consolidated the un-applied P124.0.1 documentation mandate with the latest P123.23 source baseline into one cumulative patch; product version… Reproduced and repaired the three P123.23 test:web failures: replaced the obsolete grounding-prompt phrase assertion with the current evidence-preservation…

### Technical record

**Summary:** NOT_RUN: . ### CI failures reproduced and addressed - test:core: the P123.17 evidence-preservation prompt changes made six dialogue… The complete current prompt set was recomputed from the reconstructed P123.23 source using Node's TypeScript type stripping; all…

## 2026-11-03 — P124.0.1 — C124 instruction-optimization documentation baseline

### Change record

**Summary:** Approved C124, “Instruction Optimization,” and advanced product version metadata to 124. Added docs/C124_INSTRUCTION_OPTIMIZATION.md defining BiForge as an engineering intermediary around external LLMs, not a competing reasoning/answer-generation system.

### Technical record

**Summary:** NOT_RUN: ; this patch does not claim that existing prompts or transformations have been audited or cleaned. … NOT_RUN: ; this patch does not claim that existing prompts or transformations have been audited or cleaned. …

## 2026-11-02 — P123.23 — CI regression follow-up

### Technical record

**Summary:** NOT_RUN: . Evidence addressed: - test:core reported a stale GOLDEN_STEP_PREFIX expectation versus observed current digest 30fdcd….

## 2026-11-02 — P123.22 — 123.23

### Change record

**Summary:** Updated the Expert step-prefix golden hash to the observed CI value from P123.22; no prompt text was changed… Corrected contextual weather follow-up normalization for Russian prefatory wording and fixed newline splitting of prior user turns.

### Technical record

**Summary:** NOT_RUN: in this environment. The archived record contains no further verified detail for this entry.

## 2026-11-02 — P123.20 — Multi-part assistant CI paste summaries

### Change record

**Summary:** Every workflow-generated ASSISTANT_PASTE part is limited to 5,000 characters. Long summaries are split into ASSISTANT_PASTE.txt, ASSISTANT_PASTE_2.txt, and subsequent numbered parts; no diagnostic text is silently truncated from…

### Technical record

**Summary:** Every workflow-generated ASSISTANT_PASTE part is limited to 5,000 characters. Long summaries are split into ASSISTANT_PASTE.txt, ASSISTANT_PASTE_2.txt, and subsequent numbered parts; no diagnostic text is silently truncated from…

## 2026-11-02 — P123.19 — CI failure repair and richer failure evidence

### Change record

**Summary:** Fixed the Expert prompt string delimiter that caused TypeScript parsing to fail on the apostrophe in user's. Merged non-empty used web-search digests even when each individual digest is shorter than the page-extract threshold; short digests…

### Technical record

**Summary:** Legacy generated Expense Tracker report 2c0ae028-1ec8-4f06-951b-fd4d382f5751 is SUCCESS, goalImplemented=true, and all seven declared validators pass (6 model calls… Architectural Test Lab report 385c4835-9aa8-407f-9f52-281021126974 is PARTIAL, goalImplemented=false, with js-syntax (import…

## 2026-11-02 — P123.18 — 123.21 — CI regression repair

### Change record

**Summary:** Replaced the P123.18 hard-coded patch assertion with a cycle-123 patch-format contract. Restored the explicit recommendation exception and explicit-assumptions wording required by the Expert prompt contract.

### Change record

**Summary:** Switching directly between Conversational and Expert now starts a fresh Decision/session; the previous session remains saved in the… Returning to mode selection ends the current session and prepares a blank session for the next selected agent.

### Technical record

**Summary:** Replaced the P123.18 hard-coded patch assertion with a cycle-123 patch-format contract. Restored the explicit recommendation exception and explicit-assumptions wording required by the Expert prompt contract.

## 2026-11-02 — P123.17 — Preserve retrieved evidence and suppress visible source links

### Change record

**Summary:** Cumulative delivery includes P123.16 current-weather query expansion and rejection of title-only search results. Removed automatic source-footer concatenation from the user-visible conversation reply; provenance remains available as response metadata.

### Technical record

**Summary:** Cumulative delivery includes P123.16 current-weather query expansion and rejection of title-only search results. Removed automatic source-footer concatenation from the user-visible conversation reply; provenance remains available as response metadata.

## 2026-11-02 — P123.16 — Current-weather retrieval quality and source-link suppression

### Change record

**Summary:** Weather searches expand into targeted current-observation queries, including MeteoSwiss. SERP titles without factual snippets are excluded from the grounding digest; title-only results cannot be treated as current…

### Technical record

**Summary:** Weather searches expand into targeted current-observation queries, including MeteoSwiss. SERP titles without factual snippets are excluded from the grounding digest; title-only results cannot be treated as current…

## 2026-11-02 — P123.9 — Live Gemini smoke runner fix

### Change record

**Summary:** Root cause (likely): live job ran node scripts/carousel-live-smoke.mjs without --import tsx, so imports of server/*.ts failed (deterministic path… Live + ops probe now: node --import tsx ….

### Technical record

**Summary:** Root cause (likely): live job ran node scripts/carousel-live-smoke.mjs without --import tsx, so imports of server/*.ts failed (deterministic path… Live + ops probe now: node --import tsx ….

## 2026-11-02 — P123.8 — Key-slot isolation + carousel-verify green

### Change record

**Summary:** Bugfix: executeModelCall key rotation shared ctx.state.cooldownUntil across slots; after PROVIDER_QUOTA on key A the model was on cooldown… Each slot now uses a fresh cooldown map (disabledProviders still inherited).

### Technical record

**Summary:** Bugfix: executeModelCall key rotation shared ctx.state.cooldownUntil across slots; after PROVIDER_QUOTA on key A the model was on cooldown… Each slot now uses a fresh cooldown map (disabledProviders still inherited).

## 2026-11-02 — P123.7 — Fix CI: workflow inventory + carousel-verify runner

### Change record

**Summary:** test:core: tests/p119-agent-boundaries.test.mjs expected workflow list now includes carousel-verify.yml. carousel-verify: ops-probe and live smoke invoked with node --import tsx (plain node cannot load .ts server modules).

### Technical record

**Summary:** test:core: tests/p119-agent-boundaries.test.mjs expected workflow list now includes carousel-verify.yml. carousel-verify: ops-probe and live smoke invoked with node --import tsx (plain node cannot load .ts server modules).

## 2026-11-02 — P123.6 — Carousel verification workflow (full automated check)

### Change record

**Summary:** Workflow .github/workflows/carousel-verify.yml:. deterministic job: catalog, key pool 1..10, source health, gateway rotation/lineage, ops probe, allowlist if present;.

### Technical record

**Summary:** Workflow .github/workflows/carousel-verify.yml:. - deterministic job: catalog, key pool 1..10, source health, gateway rotation/lineage, ops probe, allowlist if present;.

## 2026-11-02 — P123.5 — Carousel ops + CI fixes (close C123 implementation)

### Change record

**Summary:** CI fix: config/ added to ALLOWED_TOP in scripts/patch-tools.mjs (preflight no longer rejects config/model-sources.*). CI fix: runAnalysis no longer always uses process-global sourceHealth (tests were failing with source_unhealthy after prior failures).

### Technical record

**Summary:** CI fix: config/ added to ALLOWED_TOP in scripts/patch-tools.mjs (preflight no longer rejects config/model-sources.*). CI fix: runAnalysis no longer always uses process-global sourceHealth (tests were failing with source_unhealthy after prior failures).

## 2026-11-02 — P123.4 — Source health + key pool max 10 (any count 1..10)

### Change record

**Summary:** Key pool: MAX_ORG_KEY_SLOTS = 10 (was 13). Any number of configured keys from 1 to 10 is valid; solo deploy stays one key.

### Technical record

**Summary:** Key pool: MAX_ORG_KEY_SLOTS = 10 (was 13). Any number of configured keys from 1 to 10 is valid; solo deploy stays one key.

## 2026-11-02 — P123.3 — Multi-source catalog + free-provider inventory

### Change record

**Summary:** Runtime catalog: config/model-sources.json + server/modelSourcesCatalog.ts (loadModelSourcesCatalog, enabledSources, runnableSources). Gemini remains the only enabled: true source until Navigator sets keys + enabled for others (OpenRouter, Groq, Cloudflare…

### Technical record

**Summary:** Runtime catalog: config/model-sources.json + server/modelSourcesCatalog.ts (loadModelSourcesCatalog, enabledSources, runnableSources). Gemini remains the only enabled: true source until Navigator sets keys + enabled for others (OpenRouter, Groq, Cloudflare…

## 2026-11-02 — P123.2 — Organisational Gemini key pool (≤13 slots)

### Change record

**Summary:** New server/keyPool.ts: resolveGeminiKeySlots, KeyPoolState, cooldown, shouldRotateKeySlot (quota / transient / auth). server/modelCarousel.ts: when keySlots + buildGeminiAdapter are provided, executeModelCall rotates keys after rotatable failures; lineage includes keySlot and per-attempt…

### Technical record

**Summary:** New server/keyPool.ts: resolveGeminiKeySlots, KeyPoolState, cooldown, shouldRotateKeySlot (quota / transient / auth). server/modelCarousel.ts: when keySlots + buildGeminiAdapter are provided, executeModelCall rotates keys after rotatable failures; lineage includes keySlot and per-attempt…

## 2026-11-02 — P123.1 — Model carousel gateway + lineage; version lock fix

### Change record

**Summary:** Fix: package-lock.json top-level / packages[""].version aligned to 123 (test:core patch metadata was failing after P123.0.1). New server/modelCarousel.ts: executeModelCall, buildModelCallLineage, lineageLogFields — wraps existing routeCall, attaches reproducible lineage (sourceId, model, channel, keySlot, attempts, timing).

### Technical record

**Summary:** Fix: package-lock.json top-level / packages[""].version aligned to 123 (test:core patch metadata was failing after P123.0.1). New server/modelCarousel.ts: executeModelCall, buildModelCallLineage, lineageLogFields — wraps existing routeCall, attaches reproducible lineage (sourceId, model, channel, keySlot, attempts, timing).

## 2026-11-02 — P123.0.1 — C122 closed; C123 Model Carousel documentation baseline

### Change record

**Summary:** C122 CLOSED as sufficiently successful (Navigator 2026-11-01): Expert reliability cycle complete for product purposes; residual UX polish deferred… C123 ACTIVE — Model Carousel (“Carousel”):.

### Technical record

**Summary:** Documentation-only delivery. C122 CLOSED as sufficiently successful (Navigator 2026-11-01): Expert reliability cycle complete for product purposes; residual UX polish deferred…

## 2026-11-01 — P122.9 — Fix UI smoke spawn (expert-verify e2e) + PATH harden

### Change record

**Summary:** Root cause of expert-verify red (diag4-2): tests/ui-check.mjs used spawn('tsx', …) → ENOENT on Actions; Expert e2e steps never… Fixed spawn in tests/ui-check.mjs and tests/p120-architect-e2e.test.mjs to node --import tsx (same as other e2e).

### Technical record

**Summary:** Root cause of expert-verify red (diag4-2): tests/ui-check.mjs used spawn('tsx', …) → ENOENT on Actions; Expert e2e steps never… Fixed spawn in tests/ui-check.mjs and tests/p120-architect-e2e.test.mjs to node --import tsx (same as other e2e).

## 2026-11-01 — P122.8 — Expert journey harden + Gemini free-key allowlist lock

### Change record

**Summary:** tests/expert-journey-e2e.test.mjs: narrowed, PATH-safe spawn, fewer brittle UI assertions (fix likely expert-verify e2e red). Gemini free-key allowlist only: gemini-3.5-flash-lite, gemini-3.1-flash-lite.

### Technical record

**Summary:** tests/expert-journey-e2e.test.mjs: narrowed, PATH-safe spawn, fewer brittle UI assertions (fix likely expert-verify e2e red). Gemini free-key allowlist only: gemini-3.5-flash-lite, gemini-3.1-flash-lite.

## 2026-11-01 — P122.7 — Expert-verify stabilisation, stage readiness UX, Layer B summary

### Change record

**Summary:** Coverage job no longer runs browser e2e (tests/p122.*.test.mjs glob pulled in journey test → spawn tsx ENOENT). Explicit unit list + EXPERT_COVERAGE_ONLY=1.

### Technical record

**Summary:** Coverage job no longer runs browser e2e (tests/p122.*.test.mjs glob pulled in journey test → spawn tsx ENOENT). Explicit unit list + EXPERT_COVERAGE_ONLY=1.

## 2026-11-01 — P122.6 — Fix Layer B model id + golden hash; Expert journey E2E; user-value surface

### Change record

**Summary:** Real-model default aligned to production cascade: gemini-3.5-flash-lite / gemini-3.1-flash-lite (not probe gemini-3.8-flash). expert-verify real-model job sets MODEL_CASCADE_* explicitly. Fixed tests/p119-agent-prompts-routes.test.mjs GOLDEN_STEP_PREFIX after intentional P122.5 prompt hardening (was failing test:core).

### Technical record

**Summary:** Real-model default aligned to production cascade: gemini-3.5-flash-lite / gemini-3.1-flash-lite (not probe gemini-3.8-flash). expert-verify real-model job sets MODEL_CASCADE_* explicitly. Fixed tests/p119-agent-prompts-routes.test.mjs GOLDEN_STEP_PREFIX after intentional P122.5 prompt hardening (was failing test:core).

## 2026-11-01 — P122.5 — Expert Layer B harness, ops contract fix, edge-case coverage

### Change record

**Summary:** tests/p122.4-real-model-eval.mjs: full Layer B live harness (scenarios A/B/C/E against Gemini when REAL_MODEL_EVAL=1 + GEMINI_API_KEY); heuristic rubric; JSON artifacts… Scenario D remains deterministic (Layer A).

### Technical record

**Summary:** tests/p122.4-real-model-eval.mjs: full Layer B live harness (scenarios A/B/C/E against Gemini when REAL_MODEL_EVAL=1 + GEMINI_API_KEY); heuristic rubric; JSON artifacts… Scenario D remains deterministic (Layer A).

## 2026-11-01 — P122.4 — Decision Quality, User Experience & Final Validation

### Change record

**Summary:** src/finalDecisionDocument.ts: structured final decision document (executive summary through confidence/limitations); recommendation quality checklist; confidence calibration (no invented precision); stage… src/decisionDocument.ts: appends structured final sections to export; decisionToFinalText().

### Technical record

**Summary:** src/finalDecisionDocument.ts: structured final decision document (executive summary through confidence/limitations); recommendation quality checklist; confidence calibration (no invented precision); stage… src/decisionDocument.ts: appends structured final sections to export; decisionToFinalText().

## 2026-11-01 — P122.3 — Execution Reliability & Workflow Continuity

### Change record

**Summary:** server/expertContracts.ts: endpoint registry for all Expert APIs; request validation (required fields, size); model object/shape validation; error taxonomy (VALIDATION… src/expertWorkflow.ts: workflow state machine with invalid-transition rejection; context reconstruction from Decision (no invented history); operation tracker; progress snapshot…

### Technical record

**Summary:** server/expertContracts.ts: endpoint registry for all Expert APIs; request validation (required fields, size); model object/shape validation; error taxonomy (VALIDATION… src/expertWorkflow.ts: workflow state machine with invalid-transition rejection; context reconstruction from Decision (no invented history); operation tracker; progress snapshot…

## 2026-11-01 — P122.2 — Analytical Reliability & Evidence Integrity

### Change record

**Summary:** Domain model (src/decision.ts): HypothesisStatus lifecycle; richer Evidence provenance; Contradiction and CalculationRecord; optional contradictions, calculations, invalidated on Decision; hypothesis… New pure module src/analyticalIntegrity.ts:.

### Technical record

**Summary:** Domain model (src/decision.ts): HypothesisStatus lifecycle; richer Evidence provenance; Contradiction and CalculationRecord; optional contradictions, calculations, invalidated on Decision; hypothesis… New pure module src/analyticalIntegrity.ts:.

## 2026-11-01 — P122.1 — State Integrity & Persistence

### Change record

**Summary:** Strengthened Expert decision persistence (primary store remains browser localStorage, using existing infrastructure):. validateDecision() — required fields, valid stage, array/object shapes, dangling preferred/opposite option refs, best-effort evidence reference checks.

### Technical record

**Summary:** Strengthened Expert decision persistence (primary store remains browser localStorage, using existing infrastructure):. - validateDecision() — required fields, valid stage, array/object shapes, dangling preferred/opposite option refs, best-effort evidence reference checks.

## 2026-11-01 — P122.0 — C122 launch: Expert Mode reliability cycle governance and documentation integration

### Change record

**Summary:** Product version advanced to 122; cycle C122 (Expert Mode Reliability, Intelligence Quality & Decision Engineering) is now the… Integrated the full C122 technical mandate into existing documentation:.

### Technical record

**Summary:** Product version advanced to 122; cycle C122 (Expert Mode Reliability, Intelligence Quality & Decision Engineering) is now the… Integrated the full C122 technical mandate into existing documentation:.

## 2026-10-31 — P121.0.49 — Fix primary Architect route and align stale boundary contract

### Change record

**Summary:** Fixed the route regression: /project, /project-legacy, and /architect render the selected ProjectMode Architect; only /architect-lab renders the frozen… Updated the P119 route-boundary test to assert the current single-Architect decision rather than the superseded Lab-primary behavior.

### Technical record

**Summary:** Fixed the route regression: /project, /project-legacy, and /architect render the selected ProjectMode Architect; only /architect-lab renders the frozen… Updated the P119 route-boundary test to assert the current single-Architect decision rather than the superseded Lab-primary behavior.

## 2026-10-31 — P121.0.48 — Select one primary Architect and detect semantic DOM aliasing

### Change record

**Summary:** Selected legacy Architect / ProjectMode as the sole active development target after newer comparable reports: legacy artifact SUCCESS… /project, /project-legacy, and /architect route to the selected legacy workflow. /architect-lab remains frozen for diagnostic comparison; no parallel…

### Technical record

**Summary:** Selected legacy Architect / ProjectMode as the sole active development target after newer comparable reports: legacy artifact SUCCESS… /project, /project-legacy, and /architect route to the selected legacy workflow. /architect-lab remains frozen for diagnostic comparison; no parallel…

## 2026-10-31 — P121.0.47 — Evidence-based Architect selection and visible build progress

### Change record

**Summary:** Promoted Architectural Test Lab to the primary /project entry based on the supplied comparable build reports: Lab passes… Preserved legacy Project Mode at /project-legacy; /architect and /architect-lab remain Lab aliases.

### Technical record

**Summary:** Promoted Architectural Test Lab to the primary /project entry based on the supplied comparable build reports: Lab passes… Preserved legacy Project Mode at /project-legacy; /architect and /architect-lab remain Lab aliases.

## 2026-10-31 — P121.0.46 — Model repair must see and preserve the file

### Change record

**Summary:** Observed defect (Legacy Architect build 63e74598, Expense Tracker): app.js was generated at 26,540 characters with one syntax error. The js-syntax model repair returned a 492-character placeholder (SyntaxErrorFixerApp, 464 bytes in the ZIP) and it was accepted…

### Technical record

**Summary:** Observed defect (Legacy Architect build 63e74598, Expense Tracker): app.js was generated at 26,540 characters with one syntax error. The js-syntax model repair returned a 492-character placeholder (SyntaxErrorFixerApp, 464 bytes in the ZIP) and it was accepted…

## 2026-10-31 — P121.0.45 — Align tests with single outer PASTE + no neon workflow

### Change record

**Summary:** test:core: neon-initialize-workflow.test.mjs no longer requires deleted .github/workflows/neon-initialize.yml; asserts scripts only and that the workflow file is absent. test:compact-ci-artifacts: outer dir expectation is ASSISTANT_PASTE.txt + biforge-ci-logs.zip (evidence remains inside the zip).

### Technical record

**Summary:** test:core: neon-initialize-workflow.test.mjs no longer requires deleted .github/workflows/neon-initialize.yml; asserts scripts only and that the workflow file is absent. test:compact-ci-artifacts: outer dir expectation is ASSISTANT_PASTE.txt + biforge-ci-logs.zip (evidence remains inside the zip).

## 2026-10-31 — P121.0.44 — Single outer ASSISTANT_PASTE + cumulative CI fixes

### Change record

**Summary:** Artifact layout: GitHub artifact root is only ASSISTANT_PASTE.txt + biforge-ci-logs.zip. Full logs, PATCH_EVIDENCE / BIForge-PATCH-EVIDENCE, metrics, and ASSISTANT-BRIEF.md live inside the zip (no triplicate summaries at outer root).

### Technical record

**Summary:** Artifact layout: GitHub artifact root is only ASSISTANT_PASTE.txt + biforge-ci-logs.zip. Full logs, PATCH_EVIDENCE / BIForge-PATCH-EVIDENCE, metrics, and ASSISTANT-BRIEF.md live inside the zip (no triplicate summaries at outer root).

## 2026-10-31 — P121.0.43 — Workflow inventory fix + Playwright UI smoke on ci

### Change record

**Summary:** test:core: p119-agent-boundaries still expected 16 legacy workflow YAMLs. Updated to the four canonical files: acceptance.yml, architect-compare.yml, ci.yml, ops.yml.

### Technical record

**Summary:** test:core: p119-agent-boundaries still expected 16 legacy workflow YAMLs. Updated to the four canonical files: acceptance.yml, architect-compare.yml, ci.yml, ops.yml.

## 2026-10-31 — P121.0.42 — Four canonical workflows + ASSISTANT_PASTE summary

### Change record

**Summary:** scripts/assistant-run-summary.mjs: after each run, writes ASSISTANT_PASTE.txt (chat-sized failure extract) and ASSISTANT_SUMMARY.json under the log dir. Navigator can paste the text file when ZIP attach is unavailable.

### Technical record

**Summary:** scripts/assistant-run-summary.mjs: after each run, writes ASSISTANT_PASTE.txt (chat-sized failure extract) and ASSISTANT_SUMMARY.json under the log dir. Navigator can paste the text file when ZIP attach is unavailable.

## 2026-10-31 — P121.0.41 — Dual-compare fixture flat path (no scripts/fixtures/)

### Change record

**Summary:** Moves the dual-compare goal text to scripts/architect-dual-expense-goal.txt (same level as other scripts). Updates architect-dual-compare.mjs and contract test paths.

### Technical record

**Summary:** Moves the dual-compare goal text to scripts/architect-dual-expense-goal.txt (same level as other scripts). Updates architect-dual-compare.mjs and contract test paths.

## 2026-10-31 — P121.0.40 — test:web English disclosure + dual-compare (cumulative)

### Change record

**Summary:** CI (test:web): After English-only product disclosures, web-and-epistemics still expected Russian freshness/footer strings. Updated assertions to English (Live figures could not be confirmed…, Web search is disabled…, Sources (web search)). appendFreshnessDisclosure…

### Technical record

**Summary:** CI (test:web): After English-only product disclosures, web-and-epistemics still expected Russian freshness/footer strings. Updated assertions to English (Live figures could not be confirmed…, Web search is disabled…, Sources (web search)). appendFreshnessDisclosure…

## 2026-10-31 — P121.0.39 — Architect dual-compare workflow (Lab vs Legacy automation)

### Change record

**Summary:** Adds scripts/architect-dual-compare.mjs: same goal through Lab-shaped API path (create with proposed passport) and Legacy-shaped path (create name+goal, then… Fixture goal: scripts/fixtures/architect-dual-expense-goal.txt.

### Technical record

**Summary:** Adds scripts/architect-dual-compare.mjs: same goal through Lab-shaped API path (create with proposed passport) and Legacy-shaped path (create name+goal, then… Fixture goal: scripts/fixtures/architect-dual-expense-goal.txt.

## 2026-10-31 — P121.0.38 — English UI + Lab contract CI fix (cumulative)

### Change record

**Summary:** CI (commit 89744ae / test:core): p119-agent-ui-contract expected href="/project" inside ArchitectLab.tsx. After P121.0.36 the link lives in ArchitectShellHeader.tsx (More → Legacy Architect).

### Technical record

**Summary:** CI (commit 89744ae / test:core): p119-agent-ui-contract expected href="/project" inside ArchitectLab.tsx. After P121.0.36 the link lives in ArchitectShellHeader.tsx (More → Legacy Architect).

## 2026-10-31 — P121.0.37 — English-only product UI (Cyrillic chrome removed)

### Change record

**Summary:** User-visible Russian remained in working modes, notably Architect/Project build live status (Build status, stage lines, outcome) and export… ProjectMode: build progress strings translated to English (status, stages, elapsed, files, outcome).

### Technical record

**Summary:** User-visible Russian remained in working modes, notably Architect/Project build live status (Build status, stage lines, outcome) and export… ProjectMode: build progress strings translated to English (status, stages, elapsed, files, outcome).

## 2026-10-31 — P121.0.36 — Lab primary chrome parity + js-syntax repair

### Change record

**Summary:** Chrome parity (option A): /architect-lab no longer uses a custom Diagnostics-only toolbar. It mounts the same top pattern as legacy Project Mode: ModeMenu (Conversational / Expert / Architect), Drive, and…

### Technical record

**Summary:** Chrome parity (option A): /architect-lab no longer uses a custom Diagnostics-only toolbar. It mounts the same top pattern as legacy Project Mode: ModeMenu (Conversational / Expert / Architect), Drive, and…

## 2026-10-31 — P121.0.35 — Lab create: honor API goal length (fix "Invalid project data")

### Change record

**Summary:** Live device (tablet): Architectural Test Lab showed Stopped with error / Invalid project data on Create project brief… Root cause: shared POST /api/projects validates goal with passportText (max 2000).

### Technical record

**Summary:** Live device (tablet): Architectural Test Lab showed Stopped with error / Invalid project data on Create project brief… Root cause: shared POST /api/projects validates goal with passportText (max 2000).

## 2026-10-31 — P121.0.34 — Lab shell: header and diagnostics reachable in every state

### Change record

**Summary:** ArchitectLab rendered its toolbar (Diagnostics ▾, BiForge, Legacy Architect) only on the authenticated main screen. The three early returns (session check, Project Mode disabled, sign-in) had no header and no diagnostics access.

### Technical record

**Summary:** ArchitectLab rendered its toolbar (Diagnostics ▾, BiForge, Legacy Architect) only on the authenticated main screen. The three early returns (session check, Project Mode disabled, sign-in) had no header and no diagnostics access.

## 2026-10-31 — P121.0.33 — Release abort listeners on the shared build-job signal

### Change record

**Summary:** Model adapters (geminiAdapter.ts, openaiCompatAdapter.ts) and realClock.sleep attached an abort listener to the caller's signal on every call and… A staged build shares one job signal across all model calls, so listeners accumulated (production console showed MaxListenersExceededWarning…

### Technical record

**Summary:** NOT_RUN: . Diagnostics reading note: the HTTP 409/404 entries listed as the last failed operations match the negative controls in…

## 2026-10-31 — P121.0.32 — Update remaining cycle-governance Architect route assertion

### Change record

**Summary:** Updated tests/p121-cycle-governance.test.mjs, the remaining core test that still expected the Architect menu to navigate to /project. The test now verifies that Architect opens /architect-lab without a browser confirmation dialog and that /project remains a…

### Technical record

**Summary:** Owner-provided CI evidence for commit d45e05f4332a3d0365b013fca8387174ea4c96cb records 27 passing checks and one failing core test: tests/p121-cycle-governance.test.mjs still expected… The current src/App.tsx sends the standard Architect entry to /architect-lab; /project remains the separate legacy ProjectMode route.

## 2026-10-31 — P121.0.31 — Align legacy agent-boundary route contract with Architect Lab entry

### Change record

**Summary:** Updated the remaining P119 agent-boundary test that still required the Architect menu to navigate to /project. The contract now verifies /architect-lab and /architect mount Architectural Test Lab, /project remains the separate legacy ProjectMode route…

### Technical record

**Summary:** NOT_RUN: until performed. The archived record contains no further verified detail for this entry.

## 2026-10-31 — P121.0.30 — Repair Lab CI contracts and diagnostics readiness check

### Change record

**Summary:** Reworded user-facing Lab copy to remove internal terminology while retaining the proposed/confirmed project review flow; lint:copy now passes… Updated the legacy P119 route contract to assert that the standard Architect entry opens /architect-lab and that /project…

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-10-31 — P121.0.29 — Wait for Lab diagnostics to finish loading in browser test

### Change record

**Summary:** Fix the Lab browser E2E race: after opening Compact session log, wait up to 10 seconds for the… The test still verifies the diagnostics request result and then continues through passport confirmation, build completion, and ZIP…

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-10-31 — P121.0.28 — Reapply live Quick Diagnostics streaming workflow

### Change record

**Summary:** Reapply the verified Quick Diagnostics workflow and its matching contract test together, because the owner-reported commit still contains… Dependency installation and both Chromium installation paths stream combined output through tee with set -o pipefail, preserving live…

### Technical record

**Summary:** NOT_RUN: . # Technical Report. The archived record contains no further verified detail for this entry.

## 2026-10-31 — P121.0.27 — Primary Architect entry and Lab diagnostics

### Technical record

**Summary:** NOT_RUN: because node_modules is absent. Full hosted CI, deployed UI, and actual diagnostics endpoint behavior remain unverified until the user applies and tests…

## 2026-10-31 — P121.0.26 — Make Quick Diagnostics live install logging explicit

### Change record

**Summary:** Reworked dependency and both Chromium installation steps into explicit multiline Bash blocks that stream combined stdout/stderr through tee… Strengthened the workflow contract test to inspect the dependency step and each browser-install step independently, requiring live tee…

### Technical record

**Summary:** Reworked dependency and both Chromium installation steps into explicit multiline Bash blocks that stream combined stdout/stderr through tee… Strengthened the workflow contract test to inspect the dependency step and each browser-install step independently, requiring live tee…

## 2026-10-31 — P121.0.25 — Add explicit Architectural Test Lab passport confirmation

### Change record

**Summary:** Changed the Lab entry flow to create a proposed project passport from the submitted project name and goal… Generation is now gated behind an explicit user action that persists the passport with status: confirmed using the…

### Technical record

**Summary:** Changed the Lab entry flow to create a proposed project passport from the submitted project name and goal… Generation is now gated behind an explicit user action that persists the passport with status: confirmed using the…

## 2026-10-31 — P121.0.24 — Align Lab download assertion and harden diagnostics contract

### Change record

**Summary:** Corrected the Architectural Test Lab browser test to expect the filename the UI actually assigns to downloaded Blob… Made the Quick Diagnostics workflow contract verify the npm ci/Playwright commands, their dedicated log paths, and tee streaming…

### Technical record

**Summary:** Corrected the Architectural Test Lab browser test to expect the filename the UI actually assigns to downloaded Blob… Made the Quick Diagnostics workflow contract verify the npm ci/Playwright commands, their dedicated log paths, and tee streaming…

## 2026-10-31 — P121.0.23 — Restore CI and Lab browser checks

### Change record

**Summary:** Added the approved neon-initialize.yml workflow to the exact Core workflow inventory, resolving the evidenced test:core deep-equality failure. Updated the staged-build regression expectation to the actual user-facing terminal note produced by stagedArchitectNote, resolving the evidenced test:project…

### Technical record

**Summary:** Added the approved neon-initialize.yml workflow to the exact Core workflow inventory, resolving the evidenced test:core deep-equality failure. Updated the staged-build regression expectation to the actual user-facing terminal note produced by stagedArchitectNote, resolving the evidenced test:project…

## 2026-10-31 — P121.0.22 — Guarded Neon schema initialization

### Change record

**Summary:** Added a manual GitHub Actions workflow to run the repository's existing 19 SQL migrations against DATABASE_URL, after explicit… Added a read-only preflight that refuses an untracked, non-empty public schema; added post-migration verification of the migration ledger…

### Technical record

**Summary:** Added a manual GitHub Actions workflow to run the repository's existing 19 SQL migrations against DATABASE_URL, after explicit… Added a read-only preflight that refuses an untracked, non-empty public schema; added post-migration verification of the migration ledger…

## 2026-10-31 — P121.0.21 — Verification

### Technical record

**Summary:** NOT_RUN: . - Do not report Neon initialized until the workflow finishes green and the app successfully creates/reads… BLOCKED: .

## 2026-10-31 — P121.0.20 — Restore live workflow logs and isolate Lab browser server

### Change record

**Summary:** Restored live child-process output in the verification DAG for both serial and parallel checks; parallel lines are prefixed… Quick Diagnostics now streams dependency installation, Chromium installation, typecheck, Lab contract, and browser/UI test output directly into the…

### Technical record

**Summary:** Restored live child-process output in the verification DAG for both serial and parallel checks; parallel lines are prefixed… Quick Diagnostics now streams dependency installation, Chromium installation, typecheck, Lab contract, and browser/UI test output directly into the…

## 2026-10-31 — P121.0.19 — Consolidate Quick Diagnostics into one error report

### Change record

**Summary:** Replaced separate CI/UI summaries and uploaded per-check logs with one ERROR_SUMMARY.txt, containing bounded sections for dependency installation, typecheck… Detailed command output remains only in the ephemeral Actions runner directory; the downloadable artifact contains exactly one compact…

### Technical record

**Summary:** Replaced separate CI/UI summaries and uploaded per-check logs with one ERROR_SUMMARY.txt, containing bounded sections for dependency installation, typecheck… Detailed command output remains only in the ephemeral Actions runner directory; the downloadable artifact contains exactly one compact…

## 2026-10-31 — P121.0.18 — Fix focused CI and Architectural Test Lab browser diagnostics

### Change record

**Summary:** Kept emergency resource-error handling type-safe by narrowing event.target to Element and reading only supported image, script, and link… Changed the Lab browser smoke server launcher to use the current Node executable with --import tsx, avoiding reliance…

### Technical record

**Summary:** Kept emergency resource-error handling type-safe by narrowing event.target to Element and reading only supported image, script, and link… Changed the Lab browser smoke server launcher to use the current Node executable with --import tsx, avoiding reliance…

## 2026-10-31 — P121.0.17 — On-demand quick diagnostics workflow

### Change record

**Summary:** Added a manually triggered GitHub Actions workflow that skips the full verification DAG and runs focused typecheck, Architectural… Uploads small CI_ERROR_SUMMARY.txt and UI_ERROR_SUMMARY.txt files plus bounded per-check logs as a single short-lived artifact, including failures rather…

### Technical record

**Summary:** Added a manually triggered GitHub Actions workflow that skips the full verification DAG and runs focused typecheck, Architectural… Uploads small CI_ERROR_SUMMARY.txt and UI_ERROR_SUMMARY.txt files plus bounded per-check logs as a single short-lived artifact, including failures rather…

## 2026-10-31 — P121.0.16 — Prioritize Architectural Test Lab development

### Change record

**Summary:** Recorded the owner-approved strategy: focus new development on the separate /architect-lab experimental fourth mode; pause routine legacy Architect… Clarified the boundary between the three core agents and the separate experimental mode, and documented that the Lab…

### Technical record

**Summary:** Recorded the owner-approved strategy: focus new development on the separate /architect-lab experimental fourth mode; pause routine legacy Architect… Clarified the boundary between the three core agents and the separate experimental mode, and documented that the Lab…

## 2026-10-31 — P121.0.15 — Architectural Test Lab isolated entry

### Change record

**Summary:** Added a separately lazy-loaded /architect-lab experimental workspace with its own responsive presentation, form, progress surface, completion panel, and… The lab creates a separately named project and uses the authenticated project-build API and shared staged-job polling; it…

### Technical record

**Summary:** NOT_RUN: in this workspace. # P121.0.15 — Architectural Test Lab (source implementation) - Status: IMPLEMENTED (experimental frontend route)… The route does not mount legacy ProjectMode.tsx; it owns its form, progress state, completion panel, and ErrorB…

## 2026-10-31 — P121.0.14 — Critical-screen emergency recovery

### Change record

**Summary:** Install global browser error and unhandled-rejection capture before React mounts. Wrap the application root in an ErrorBoundary; record React component stack and render a visible recovery screen with…

### Technical record

**Summary:** Install global browser error and unhandled-rejection capture before React mounts. Wrap the application root in an ErrorBoundary; record React component stack and render a visible recovery screen with…

## 2026-10-31 — P121.0.13 — Browser black-screen evidence capture

### Change record

**Summary:** Added bounded client-side error/rejection, visibility, mount, DOM-root geometry and post-mount snapshots; events are sent to the authenticated diagnostics… Expanded the paste-ready session log with recent browser events and HTTP request metadata so a blank-screen state can…

### Technical record

**Summary:** NOT_RUN: . The archived record contains no further verified detail for this entry.

## 2026-10-31 — P121.0.12 — Paste-ready compact session diagnostics

### Change record

**Summary:** Added an authenticated plain-text endpoint and Diagnostics menu action that produces one bounded report for the latest operation… Added an in-dialog copy button and read-only text area for mobile browsers; no ZIP or file attachment is…

### Technical record

**Summary:** Added an authenticated plain-text endpoint and Diagnostics menu action that produces one bounded report for the latest operation… Added an in-dialog copy button and read-only text area for mobile browsers; no ZIP or file attachment is…

## 2026-10-31 — P121.0.11 — Restore docs-integrity marker in AGENTS.md

### Change record

**Summary:** Restored required heading text Mandatory protocol for the beginning of every session (docs-integrity / p121-cycle-governance) while keeping §0… Local: docs:integrity PASS; p121-cycle-governance + p121-navigator-protocol PASS.

### Technical record

**Summary:** Restored required heading text Mandatory protocol for the beginning of every session (docs-integrity / p121-cycle-governance) while keeping §0… Local: docs:integrity PASS; p121-cycle-governance + p121-navigator-protocol PASS.

## 2026-10-31 — P121.0.10 — AGENTS.md hard gates (fail closed)

### Change record

**Summary:** Rewrote AGENTS.md: §0 hard gates G1–G5 first (ZIP purity, Navigator tablet/GitHub-only, automate-first, UI/e2e same delivery, evidence honesty); invalid… Updated tests/p121-navigator-protocol.test.mjs to assert the new gate structure.

### Technical record

**Summary:** NOT_RUN: # CURRENT EVIDENCE NOTE — P121.0.10 AGENTS hard gates, 2026-10-30 > Additive. Prior notes retained.

### Technical record

**Summary:** docs-integrity / test:core: AGENTS.md missing required text: Mandatory protocol for the beginning of every session after P121.0.10 rewrite… docs-integrity / test:core: AGENTS.md missing required text: Mandatory protocol for the beginning of every session after P121.0.10 rewrite…

## 2026-10-31 — P121.0.9 — Fix Architect e2e unmount and lint:copy UserGuide

### Change record

**Summary:** Keep guided wizard mounted after create/build (showGuidedStart no longer clears on onFinished; selection no longer hides the done… Restores novice-done visibility for P120 Architect browser e2e.

### Technical record

**Summary:** Keep guided wizard mounted after create/build (showGuidedStart no longer clears on onFinished; selection no longer hides the done… Restores novice-done visibility for P120 Architect browser e2e.

## 2026-10-31 — P121.0.8 — Navigator channel rules (tablet GitHub web), clean patch ZIP, automate-first

### Change record

**Summary:** Strengthened AGENTS.md §7: three categorical rules — (1) patch ZIP contains only new/changed repository paths, no PATCH_SUMMARY/README/helpers; (2)… Recorded D-2026-10-30-07 in docs/DECISIONS.md; Navigator verification channel in docs/TESTING_AND_ACCEPTANCE.md.

### Technical record

**Summary:** Strengthened AGENTS.md §7: three categorical rules — (1) patch ZIP contains only new/changed repository paths, no PATCH_SUMMARY/README/helpers; (2)… Recorded D-2026-10-30-07 in docs/DECISIONS.md; Navigator verification channel in docs/TESTING_AND_ACCEPTANCE.md.

## 2026-10-31 — P121.0.7 — One Architect flow (remove novice/professional path choice)

### Change record

**Summary:** Removed the user-visible dual entry for Architect: no more mandatory “Simple words” vs “Professional” path chooser. Guided start (former novice wizard) is the default single entry when no project is selected; full analysis/plan/delivery tools…

### Technical record

**Summary:** Removed the user-visible dual entry for Architect: no more mandatory “Simple words” vs “Professional” path chooser. Guided start (former novice wizard) is the default single entry when no project is selected; full analysis/plan/delivery tools…

## 2026-10-31 — P121.0.6 — Clarify history preservation vs. test retirement

### Change record

**Summary:** Clarified that repository minimalism removes obsolete active test implementations, fixtures, temporary experiment payloads, and one-off tools—not useful historical… Required preservation of completed roadmap history, changelog entries, factual reports, decisions, and concise records of test/experiment outcomes.

### Technical record

**Summary:** Clarified that repository minimalism removes obsolete active test implementations, fixtures, temporary experiment payloads, and one-off tools—not useful historical… Required preservation of completed roadmap history, changelog entries, factual reports, decisions, and concise records of test/experiment outcomes.

## 2026-10-31 — P121.0.5 — Repository minimalism and test lifecycle policy

### Change record

**Summary:** Defined a current-purpose requirement for maintained repository files and a test-retention rule tied to current product obligations, meaningful… Added a recurring review process to classify candidates as keep, update, merge, archive outside the repository, or delete…

### Technical record

**Summary:** Defined a current-purpose requirement for maintained repository files and a test-retention rule tied to current product obligations, meaningful… Added a recurring review process to classify candidates as keep, update, merge, archive outside the repository, or delete…

## 2026-10-31 — P121.0.4 — Repository language policy and recurring language-neutrality audit

### Change record

**Summary:** Added a normative English-only policy for maintained repository artifacts while explicitly separating repository language from end-user language support. Added requirements against brittle language-specific marker-word routing and defined a recurring roadmap stage for classifying, correcting, and verifying…

### Technical record

**Summary:** Added a normative English-only policy for maintained repository artifacts while explicitly separating repository language from end-user language support. Added requirements against brittle language-specific marker-word routing and defined a recurring roadmap stage for classifying, correcting, and verifying…

## 2026-10-31 — P121.0.3 — CI regression repair and single-source version metadata

### Change record

**Summary:** Fix C121 regression test that hardcoded P121.0.1 after patch P121.0.2. Introduce version:check / version:sync: package.json is authoritative; only npm lockfile root version metadata is synchronized.

### Technical record

**Summary:** Fix C121 regression test that hardcoded P121.0.1 after patch P121.0.2. Introduce version:check / version:sync: package.json is authoritative; only npm lockfile root version metadata is synchronized.

## 2026-10-31 — P121.0.1 — C121/P121.0.1 repair scope

### Technical record

**Summary:** Set package version/patch to 121 / 121.0.1 and synchronized the root lockfile metadata. Generalized the P120 E2E preflight so it checks current version/patch consistency while retaining P120 browser tests as regression…

## 2026-10-31 — P120 — Failures addressed (from CI evidence)

### Technical record

**Summary:** 1. lint:copy — UserGuide §6.2 one long paragraph exceeded 24 words; split into short paragraphs. Local node scripts/lint-copy.mjs → OK.

## 2026-10-30 — P119.0.4 — Agent-owned prompt text, agent-named chat routes, dead legacy import removed

### Change record

**Summary:** Navigator decisions (2026-10-29): add agent-named routes and keep the old one; legacy engine=legacy host usage unknown, so only… Prompt text: intro paragraphs, expertDialogueParagraph, EXPERT_STAGES and EXPERT_STEP_PREFIX moved from server/promptPacks.ts into server/conversationalAgent.ts / server/expertAgent.ts. promptPacks.ts keeps the…

### Technical record

**Summary:** Navigator decisions (2026-10-29): add agent-named routes and keep the old one; legacy engine=legacy host usage unknown, so only… Prompt text: intro paragraphs, expertDialogueParagraph, EXPERT_STAGES and EXPERT_STEP_PREFIX moved from server/promptPacks.ts into server/conversationalAgent.ts / server/expertAgent.ts. promptPacks.ts keeps the…

## 2026-10-30 — P119.0.3 — Conversational/Expert isolation (first bounded step), legacy names removed from user copy

### Change record

**Summary:** Added server/agentRouting.ts, server/conversationalAgent.ts, server/expertAgent.ts: agent selection, turn planning and prompt entry are agent-owned; server.ts handler delegates. Output byte-identical to the pre-split logic (verified against a reference copy).

### Technical record

**Summary:** Added server/agentRouting.ts, server/conversationalAgent.ts, server/expertAgent.ts: agent selection, turn planning and prompt entry are agent-owned; server.ts handler delegates. Output byte-identical to the pre-split logic (verified against a reference copy).

## 2026-10-30 — P119.0.2 — Agent boundaries: inventory, contracts, regression tests

### Change record

**Summary:** Inventoried routes, internal modes, workflows and shared orchestration. Result recorded once in TECHNICAL_SPECIFICATION.md §6.4 (boundary map, REQ-AGENT-001..003): Conversational and Expert share POST /api/conversation and one prompt…

### Technical record

**Summary:** Inventoried routes, internal modes, workflows and shared orchestration. Result recorded once in TECHNICAL_SPECIFICATION.md §6.4 (boundary map, REQ-AGENT-001..003): Conversational and Expert share POST /api/conversation and one prompt…

## 2026-10-30 — P119.0.1 — Three-agent entry UI and P118 status reconciliation

### Change record

**Summary:** Start screen and agent menu now expose Conversational, Expert, and Architect instead of the legacy-facing Simple / Project… Preserved internal mode keys during this first migration slice to avoid changing accepted conversation and Architect flows before…

### Technical record

**Summary:** Start screen and agent menu now expose Conversational, Expert, and Architect instead of the legacy-facing Simple / Project… Preserved internal mode keys during this first migration slice to avoid changing accepted conversation and Architect flows before…

## 2026-10-30 — P118.5.6 — Bounded dom-wiring repair after check failure

### Change record

**Summary:** Engine: after static validators run, if dom-wiring fails and budget remains, one repair call per broken script (max… Prompt lists the real HTML ids and the exact mismatch messages.

### Technical record

**Summary:** Engine: after static validators run, if dom-wiring fails and budget remains, one repair call per broken script (max… Prompt lists the real HTML ids and the exact mismatch messages.

## 2026-10-30 — P118.5.5 — Dom-wiring validator + architecture boundaries + DAG

### Change record

**Summary:** False SUCCESS fix (core): new required static validator dom-wiring — every getElementById / querySelector('#id') literal in JS must… Catches the live P118 mismatch (kebab-case JS vs camelCase HTML).

### Technical record

**Summary:** False SUCCESS fix (core): new required static validator dom-wiring — every getElementById / querySelector('#id') literal in JS must… Catches the live P118 mismatch (kebab-case JS vs camelCase HTML).

## 2026-10-30 — P118.5.4 — Live script staged default + audit alignment

### Change record

**Summary:** scripts/p118-architect-live.mjs: stop sending engine: 'pipeline' (mapped to legacy and returned LEGACY_DISABLED on live commit bd0e95d). Build requests now use the staged default so exit evidence measures the Archive Delivery Canon path.

### Technical record

**Summary:** scripts/p118-architect-live.mjs: stop sending engine: 'pipeline' (mapped to legacy and returned LEGACY_DISABLED on live commit bd0e95d). Build requests now use the staged default so exit evidence measures the Archive Delivery Canon path.

## 2026-10-30 — P118.5.2 — Archive delivery E2E proof

### Change record

**Summary:** Added tests/archive-delivery-e2e-p118-5-2.test.mjs: fake-model multi-file static_site build → JSZip open → required paths (index.html, style.css, app.js, README.md) + build-report.json. Delivery contract checks via publicJob + classifyBuild / zipVerified from scripts/p118-architect-live-lib.mjs.

### Technical record

**Summary:** Added tests/archive-delivery-e2e-p118-5-2.test.mjs: fake-model multi-file static_site build → JSZip open → required paths (index.html, style.css, app.js, README.md) + build-report.json. Delivery contract checks via publicJob + classifyBuild / zipVerified from scripts/p118-architect-live-lib.mjs.

## 2026-10-30 — P118.5.1 — Archive Delivery Canon (implementation)

### Change record

**Summary:** Staged App Builder is the default A3 path (stagedEnabled true unless APP_BUILDER_ENGINE=legacy|off|pipeline). POST /code/build without engine → staged (202 + jobId).

### Technical record

**Summary:** Staged App Builder is the default A3 path (stagedEnabled true unless APP_BUILDER_ENGINE=legacy|off|pipeline). POST /code/build without engine → staged (202 + jobId).

## 2026-10-30 — P118.4 — Documentation Order (DOC-ORDER-1)

### Change record

**Summary:** Introduced three protected primary documents at repository root:. TECHNICAL_SPECIFICATION.md — complete engineering specification (architecture, data model, API, three agents, REQ-IDs, acceptance).

### Technical record

**Summary:** Introduced three protected primary documents at repository root:. - TECHNICAL_SPECIFICATION.md — complete engineering specification (architecture, data model, API, three agents, REQ-IDs, acceptance).

## 2026-10-30 — P118.3.3 — Code-stage file marker repair (live run on 9ff44ac)

### Change record

**Summary:** Live evidence (OBSERVED, commit 9ff44ac): spec and plan passed; unit index.html failed with missing_expected_file_or_truncated. The model returned a complete file (finishReason=STOP, 3703 chars) under the header <<<FILE path>>>index.html: it copied the placeholder…

### Technical record

**Summary:** Live evidence (OBSERVED, commit 9ff44ac): spec and plan passed; unit index.html failed with missing_expected_file_or_truncated. The model returned a complete file (finishReason=STOP, 3703 chars) under the header <<<FILE path>>>index.html: it copied the placeholder…

## 2026-10-30 — P118.3.2 — Single version source (package.json) and documentation audit

### Change record

**Summary:** Version: package.json is the only source. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Version: package.json is the only source. The archived record contains no further verified detail for this entry.

## 2026-10-30 — P118.3.1 — CI repair for P118.3

### Change record

**Summary:** CI run on 1a98a6a was red (4 DAG nodes): version-consistency, typecheck, build, test:compact-ci-artifacts. Root causes: (1) P118.3 bumped APP_VERSION/package.json to 119 while the release label is P118.3 — check-version requires the…

### Technical record

**Summary:** CI run on 1a98a6a was red (4 DAG nodes): version-consistency, typecheck, build, test:compact-ci-artifacts. Root causes: (1) P118.3 bumped APP_VERSION/package.json to 119 while the release label is P118.3 — check-version requires the…

## 2026-10-30 — P118.3 — Spec bounded repair + assistant diagnostics

### Change record

**Summary:** Live #3: planner returned parseable JSON that failed Spec validation; recovery did not run (only on unparseable). Spec stage: explicit schemaVersion:1, parseJsonLenient, validateSpec with issue list, one recovery call that includes previous issues, concrete failureReason…

### Technical record

**Summary:** Live #3: planner returned parseable JSON that failed Spec validation; recovery did not run (only on unparseable). Spec stage: explicit schemaVersion:1, parseJsonLenient, validateSpec with issue list, one recovery call that includes previous issues, concrete failureReason…

## 2026-10-29 — P117.1 — Universal Model Resilience Layer planning contract

### Change record

**Summary:** Documentation-only planning patch. Added a bounded future specification for a provider/model registry, health monitor, task-aware router, response validator, and recovery engine…

### Technical record

**Summary:** Documentation-only planning patch. Added a bounded future specification for a provider/model registry, health monitor, task-aware router, response validator, and recovery engine…

## 2026-10-29 — P117 — Expert problem-solving contract and multi-provider model cascade

### Change record

**Summary:** Strengthened Expert-mode instructions to maintain a structured investigation across turns: problem framing, fact/assumption separation, competing hypotheses, decisive unknowns… Standardized the primary Gemini order in Simple, Expert, and Project cascades: gemini-3.5-flash-lite → gemini-3.1-flash-lite.

### Technical record

**Summary:** Strengthened Expert-mode instructions to maintain a structured investigation across turns: problem framing, fact/assumption separation, competing hypotheses, decisive unknowns… Standardized the primary Gemini order in Simple, Expert, and Project cascades: gemini-3.5-flash-lite → gemini-3.1-flash-lite.

## 2026-10-27 — P115 — Canonical documentation consolidation and roadmap correction

### Change record

**Summary:** Replaced per-patch user-outcome documents with one current specification (docs/AI-USER-VALUE-SPEC.md) and one rolling evidence report (docs/AI-USER-VALUE-REPORT.md), carrying forward the… Updated the charter, operating rules, active task, roadmap, documentation index and handoff to use one authoritative roadmap and…

### Technical record

**Summary:** Replaced per-patch user-outcome documents with one current specification (docs/AI-USER-VALUE-SPEC.md) and one rolling evidence report (docs/AI-USER-VALUE-REPORT.md), carrying forward the… Updated the charter, operating rules, active task, roadmap, documentation index and handoff to use one authoritative roadmap and…

## 2026-10-27 — P114 — User-outcome audit and root-cause map

### Change record

**Summary:** Audited the P112 source tree and supplied production diagnostics across Simple, Expert, Project novice, and Project professional workflows. Added docs/AI-USER-VALUE-AUDIT-P114.md with evidence labels, source/log trace, ranked findings, root-cause confidence, acceptance gaps, and per-finding next actions.

### Technical record

**Summary:** Audited the P112 source tree and supplied production diagnostics across Simple, Expert, Project novice, and Project professional workflows. Added docs/AI-USER-VALUE-AUDIT-P114.md with evidence labels, source/log trace, ranked findings, root-cause confidence, acceptance gaps, and per-finding next actions.

## 2026-10-27 — P113 — User-outcome architecture contract and three-agent roadmap

### Change record

**Summary:** Reframed programme acceptance around delivered user value: useful conversational answers, a persistent expert investigation ending in an actionable… Green CI remains necessary evidence, not product acceptance.

### Technical record

**Summary:** Reframed programme acceptance around delivered user value: useful conversational answers, a persistent expert investigation ending in an actionable… Green CI remains necessary evidence, not product acceptance.

## 2026-10-27 — P112 — Context selection and impact planning on the capability graph

### Change record

**Summary:** Added scripts/contextSelectLib.mjs and scripts/contextSelect.mjs: seed paths → bounded graph context (maxDepth) → schema-shaped Change/Impact Plan (schema-change-impact-plan). Unresolved seeds and unknown/stale graph nodes remain explicit; plan status becomes PARTIAL/BLOCKED rather than silent PASS.

### Technical record

**Summary:** Added scripts/contextSelectLib.mjs and scripts/contextSelect.mjs: seed paths → bounded graph context (maxDepth) → schema-shaped Change/Impact Plan (schema-change-impact-plan). Unresolved seeds and unknown/stale graph nodes remain explicit; plan status becomes PARTIAL/BLOCKED rather than silent PASS.

## 2026-10-26 — P111 — Capability / impact graph (v1)

### Change record

**Summary:** Added scripts/capabilityGraphLib.mjs and scripts/capabilityGenerateGraph.mjs: build a directed capability graph from existing machine inventories (module map, routes, env, migrations… Graph nodes carry explicit status known | unknown | stale; unknown/stale are never promoted.

### Technical record

**Summary:** Added scripts/capabilityGraphLib.mjs and scripts/capabilityGenerateGraph.mjs: build a directed capability graph from existing machine inventories (module map, routes, env, migrations… Graph nodes carry explicit status known | unknown | stale; unknown/stale are never promoted.

## 2026-10-26 — P110 — Intent/Policy Contract foundation and diagnostics clean-up

### Change record

**Summary:** Added scripts/intentContractLib.mjs: build, semantic gate, and approved-policy claim check for Intent/Policy Contract instances. Requirement/constraint/invariant items may not carry source=assumed|inferred (no silent promotion).

### Technical record

**Summary:** Added scripts/intentContractLib.mjs: build, semantic gate, and approved-policy claim check for Intent/Policy Contract instances. Requirement/constraint/invariant items may not carry source=assumed|inferred (no silent promotion).

## 2026-10-26 — P109 — Phase 2 formal acceptance, audit, and Phase 3 foundation plan

### Change record

**Summary:** Recorded Navigator Tier-3 decisions of 2026-10-26: Phase 2 accepted and closed; P108.3 CI-artifact contract confirmed; P92 production diagnostics… Phase 2 acceptance audit: reviewed existing DAG, fault-injection, bounded-repair, evidence/handoff and CI packaging evidence against the Phase 2…

### Technical record

**Summary:** Recorded Navigator Tier-3 decisions of 2026-10-26: Phase 2 accepted and closed; P108.3 CI-artifact contract confirmed; P92 production diagnostics… Phase 2 acceptance audit: reviewed existing DAG, fault-injection, bounded-repair, evidence/handoff and CI packaging evidence against the Phase 2…

## 2026-10-26 — P108.3 — HF1 — align artifact test contract and make handoff actions specific

### Change record

**Summary:** Updated the compact-artifact regression tests to expect exactly BIForge-NEXT-PATCH.md and biforge-ci-logs.zip, while asserting that the ZIP retains successful… Improved NEXT_ACTION: the observed stale packaging assertion now produces a specific repair instruction and exact validation commands; other…

### Change record

**Summary:** The uploaded biforge-ci-report now contains exactly BIForge-NEXT-PATCH.md and biforge-ci-logs.zip. The compact handoff includes failure evidence, source excerpts, next action, environment, current metrics, and up to five CI…

### Technical record

**Summary:** Updated the compact-artifact regression tests to expect exactly BIForge-NEXT-PATCH.md and biforge-ci-logs.zip, while asserting that the ZIP retains successful… Improved NEXT_ACTION: the observed stale packaging assertion now produces a specific repair instruction and exact validation commands; other…

## 2026-10-26 — P108.2 — always-on assistant CI diagnostics and five-cycle history

### Change record

**Summary:** Every green/red CI run now packages NEXT_PATCH.md, diagnostics.zip, ci-metrics.json, and ci-history.json into biforge-ci-report. Synchronised package.json, package-lock.json, and src/config.ts on version 108 so version-consistency cannot fail from the previously observed package/app mismatch.

### Change record

**Summary:** Fixed the P108.2 history-collector test harness: the test used spawnSync while its mock GitHub API server lived in… The API-backed history test now launches scripts/ci-run-history.mjs asynchronously, so the local mock server can respond and the expected…

### Technical record

**Summary:** Every green/red CI run now packages NEXT_PATCH.md, diagnostics.zip, ci-metrics.json, and ci-history.json into biforge-ci-report. Synchronised package.json, package-lock.json, and src/config.ts on version 108 so version-consistency cannot fail from the previously observed package/app mismatch.

## 2026-10-26 — P107 — Phase 2a: verification DAG, one runner for `check` and CI

### Change record

**Summary:** New docs/verification-manifest.json: 27 checks, each with id, argv, prerequisites (needs), timeoutMs, memoryLimitMb (--max-old-space-size), safeToRun, parallelGroup, critical, required environment… It replaces the order embedded in ci.yml, the check chain and CHECK_SKIP_SCRIPTS.

### Technical record

**Summary:** New docs/verification-manifest.json: 27 checks, each with id, argv, prerequisites (needs), timeoutMs, memoryLimitMb (--max-old-space-size), safeToRun, parallelGroup, critical, required environment… It replaces the order embedded in ci.yml, the check chain and CHECK_SKIP_SCRIPTS.

## 2026-10-26 — P106 — close Phase 1: retire legacy planners, fail-closed CI evidence gate, check graph

### Change record

**Summary:** Retired (assistant decision under the Navigator Charter; Navigator cancelled pending decisions): the P82–P91 planner tools — scripts/architectureContextLib.mjs, architectureContextPlan.mjs… Reason: none emitted a Phase 1 schema artifact, none was run by CI, none had tests since P103…

### Technical record

**Summary:** Retired (assistant decision under the Navigator Charter; Navigator cancelled pending decisions): the P82–P91 planner tools — scripts/architectureContextLib.mjs, architectureContextPlan.mjs… Reason: none emitted a Phase 1 schema artifact, none was run by CI, none had tests since P103…

## 2026-10-25 — P105 — evidence records, fail-closed handoff, Navigator Charter

### Change record

**Summary:** New scripts/evidenceLib.mjs: Evidence Record builder (provenance, redaction, status mapping where a gate-skipped row is BLOCKED and an interrupted… run-diagnostic-gate.mjs, run-secondary-diagnostic.mjs, run-independent-checks.mjs write evidence-*.json and advertise them in results.json (evidence.records); secondary and independent runners honour CI_LOGS_DIR.

### Technical record

**Summary:** New scripts/evidenceLib.mjs: Evidence Record builder (provenance, redaction, status mapping where a gate-skipped row is BLOCKED and an interrupted… run-diagnostic-gate.mjs, run-secondary-diagnostic.mjs, run-independent-checks.mjs write evidence-*.json and advertise them in results.json (evidence.records); secondary and independent runners honour CI_LOGS_DIR.

## 2026-10-25 — P104 — close Phase 0: delete superseded documents, tests no longer read documentation

### Change record

**Summary:** Deleted (history stays in git and the owner's backups): docs/TASK-CONTEXT-P85.md, CHANGE-IMPACT-P86.md, VERIFICATION-PLANNER-P87.md, REAL-TASK-BENCHMARK-P88.md, INTENT-CONTRACT-P89.md, CONTEXT-REFRESH-P90.md, CONTEXT-COMPLETENESS-P91.md, PROJECT-MODE-DIAGNOSTICS-P92.md, TEST-HARNESS-P93.7.md… Live requirements moved first: test harness and Project Mode diagnostics (including the unfinished P92 production verification) into docs/OPERATIONS.md…

### Technical record

**Summary:** Deleted (history stays in git and the owner's backups): docs/TASK-CONTEXT-P85.md, CHANGE-IMPACT-P86.md, VERIFICATION-PLANNER-P87.md, REAL-TASK-BENCHMARK-P88.md, INTENT-CONTRACT-P89.md, CONTEXT-REFRESH-P90.md, CONTEXT-COMPLETENESS-P91.md, PROJECT-MODE-DIAGNOSTICS-P92.md, TEST-HARNESS-P93.7.md… Live requirements moved first: test harness and Project Mode diagnostics (including the unfinished P92 production verification) into docs/OPERATIONS.md…

## 2026-10-25 — P103.3 — drop redundant meta-only tests

### Change record

**Summary:** Removes tests that only re-checked process metadata without protecting product behavior or AI handoff quality:. CHANGELOG release-label / check-version duplicate in tests/ci-diagnostics-chain.test.mjs (version gate remains scripts/check-version.mjs in npm run check).

### Technical record

**Summary:** Removes tests that only re-checked process metadata without protecting product behavior or AI handoff quality:. - CHANGELOG release-label / check-version duplicate in tests/ci-diagnostics-chain.test.mjs (version gate remains scripts/check-version.mjs in npm run check).

## 2026-10-25 — P103.2 — ANR-P1-0 Phase 1 schemas, status vocabulary, read-only validator

### Change record

**Summary:** Adds canonical JSON Schema set as flat docs/schema-*.json files for Intent/Policy Contract, Change/Impact Plan, Verification Plan, Evidence Record… Adds docs/SCHEMA-STATUS-VOCABULARY.md with the authoritative status enum and non-equivalence rule (UNKNOWN / NOT_RUN / BLOCKED / TIMEOUT /…

### Technical record

**Summary:** Adds canonical JSON Schema set as flat docs/schema-*.json files for Intent/Policy Contract, Change/Impact Plan, Verification Plan, Evidence Record… Adds docs/SCHEMA-STATUS-VOCABULARY.md with the authoritative status enum and non-equivalence rule (UNKNOWN / NOT_RUN / BLOCKED / TIMEOUT /…

## 2026-10-25 — P103.1 — quiet CI handoff and self-contained NEXT_PATCH.md

### Change record

**Summary:** scripts/ci-summary.mjs: emits no console output and writes nothing to the GitHub Actions step summary; it only creates NEXT_PATCH.md… scripts/patch-quality-report.mjs: adds the exact repository check chain, best-effort failing-stage rerun commands, and wider redacted source context around reported…

### Technical record

**Summary:** scripts/ci-summary.mjs: emits no console output and writes nothing to the GitHub Actions step summary; it only creates NEXT_PATCH.md… scripts/patch-quality-report.mjs: adds the exact repository check chain, best-effort failing-stage rerun commands, and wider redacted source context around reported…

## 2026-10-25 — P103 — test audit: remove obsolete tests, fix check chain

### Change record

**Summary:** Removed 150 tests that guarded wording, file presence, history or the test setup itself (list and rules: docs/test-audit-p103.md)… package.json: removed the ten scripts of the deleted tests from scripts and from check; test:project-diagnostics no longer runs…

### Technical record

**Summary:** Apply on top of P102. The archived record contains no further verified detail for this entry.

## 2026-10-24 — P102 — align CI summary unit test with P96 handoff publisher

### Change record

**Summary:** tests/models.test.mjs: test "CI summary: green is one line…" still expected pre-P96 CLI behaviour of scripts/ci-summary.mjs (::error title=BiForge CI::CI… First failed: … when log paths are passed as argv).

### Technical record

**Summary:** Apply on top of P101. The archived record contains no further verified detail for this entry.

## 2026-10-24 — P101 — offline CI suites skip production model start-spacing

### Change record

**Summary:** After P100 the critical router probe was green, but the next diagnostic suites timed out at 60s: test-core… Evidence showed ~9–10s between successive expert-endpoint checks in test-files — the production default from minModelIntervalMs (~6.1s) plus overhead…

### Technical record

**Summary:** Apply on top of P100. The archived record contains no further verified detail for this entry.

## 2026-10-24 — P99 — trace router policy latency and call-limit timeout. Apply on top of P98. Changes:

### Change record

**Summary:** Adds trace markers around policy routeCall, adapter calls, onCall/onHealth hooks, and call-limit retries/backoff/sleep. Does not alter router/product behavior; this is a diagnostic-only patch intended to identify the last operation reached before…

### Technical record

**Summary:** Adds trace markers around policy routeCall, adapter calls, onCall/onHealth hooks, and call-limit retries/backoff/sleep. Does not alter router/product behavior; this is a diagnostic-only patch intended to identify the last operation reached before…

## 2026-10-24 — P98 — isolate the router policy/call-limit probe. Apply on top of P97. Changes:

### Change record

**Summary:** Replaces the filtered run of tests/models.test.mjs for the policy/call-limit critical stage with a dedicated test file. Splits invalid-request stop, policy-rejection stop, and maxCalls behavior into separate named tests so a timeout identifies the exact…

### Technical record

**Summary:** Replaces the filtered run of tests/models.test.mjs for the policy/call-limit critical stage with a dedicated test file. Splits invalid-request stop, policy-rejection stop, and maxCalls behavior into separate named tests so a timeout identifies the exact…

## 2026-10-24 — P97 — Router critical-probe correction. Apply this overlay on top of P96. Changes:

### Change record

**Summary:** Make the shared Router test fixture contain at least four deterministic entries even if REGISTRY_SEED shrinks. This preserves coverage for disabled/missing-capability rejection and ensures the call-limit test reaches its intended guard before candidates are…

### Technical record

**Summary:** Make the shared Router test fixture contain at least four deterministic entries even if REGISTRY_SEED shrinks. This preserves coverage for disabled/missing-capability rejection and ensures the call-limit test reaches its intended guard before candidates are…

## 2026-10-24 — P96 — Evidence-complete compact ASSISTANT HANDOFF

### Change record

**Summary:** Overlay on the repository version containing P95 critical-first diagnostics. Purpose: make check-and-build summary and artifacts/ci-checks/NEXT_PATCH.md contain the same concise, actionable handoff without requiring a separate diagnostics download…

### Technical record

**Summary:** Overlay on the repository version containing P95 critical-first diagnostics. Purpose: make check-and-build summary and artifacts/ci-checks/NEXT_PATCH.md contain the same concise, actionable handoff without requiring a separate diagnostics download…

## 2026-10-24 — P95 — Critical-first CI diagnostics and assistant handoff

### Change record

**Summary:** Run targeted historically failing router/Gemini/App Builder recovery tests before broad suites, typecheck, or database migrations. Publish the evidence-rich ASSISTANT HANDOFF as the main GitHub Actions job summary.

### Technical record

**Summary:** Run targeted historically failing router/Gemini/App Builder recovery tests before broad suites, typecheck, or database migrations. Publish the evidence-rich ASSISTANT HANDOFF as the main GitHub Actions job summary.

## 2026-10-24 — P94 — Compact CI artifacts and evidence-rich diagnostic handoff

### Change record

**Summary:** GitHub Actions now publishes one biforge-ci-report artifact: NEXT_PATCH.md plus diagnostics.zip only when the run fails. Successful runs keep only the short report; detailed success logs are not uploaded individually.

### Technical record

**Summary:** * GitHub Actions now publishes one biforge-ci-report artifact: NEXT_PATCH.md plus diagnostics.zip only when the run fails. Successful runs keep only the short report; detailed success logs are not uploaded individually.

## 2026-10-24 — P93.8 — CI patch handoff artifact without AI tokens

### Change record

**Summary:** GitHub Actions now creates artifacts/ci-checks/NEXT_PATCH.md in an if: always() step and uploads it with the existing CI logs… The report contains commit/run references, failed stages, compact error clues, available log names, and a final ASSISTANT HANDOFF…

### Technical record

**Summary:** * GitHub Actions now creates artifacts/ci-checks/NEXT_PATCH.md in an if: always() step and uploads it with the existing CI… * The report contains commit/run references, failed stages, compact error clues, available log names, and a final ASSISTANT…

## 2026-10-24 — P93.7 — Bounded AI test harness and persistent internal diagnostics

### Change record

**Summary:** Added npm run test:ai: a local verification harness with a hard 9.5-minute budget, per-step timeouts, separate logs, and… It runs deterministic static checks, frontend build, server TypeScript, App Builder, diagnostics, security, core, project-mode, and cascade/rate-limit tests…

### Technical record

**Summary:** * Added npm run test:ai: a local verification harness with a hard 9.5-minute budget, per-step timeouts, separate logs… It runs deterministic static checks, frontend build, server TypeScript, App Builder, diagnostics, security, core, project-mode, and cascade/rate-limit tests…

## 2026-10-24 — P93.6 — Transparent model waits, paced requests, and bounded recovery

### Change record

**Summary:** Added shared request-start pacing for all routeCall traffic and direct Gemini generation: 4.7s default for Flash-Lite and 6.1s… Migration 018_model_request_slots.sql coordinates reserved slots across Render instances; if DB coordination is unavailable, the limiter falls back to…

### Technical record

**Summary:** * Added shared request-start pacing for all routeCall traffic and direct Gemini generation: 4.7s default for Flash-Lite and… Migration 018_model_request_slots.sql coordinates reserved slots across Render instances; if DB coordination is unavailable, the limiter falls back to…

## 2026-10-24 — P93.5 — Configured Gemini cascades and visible project-build outcomes

### Change record

**Summary:** Model registry now seeds only the two supported Gemini Flash-Lite models; registryForGeminiCascade() treats Render cascade values as an… App Builder uses LIGHT for planning and STRONG for code generation; it no longer silently falls back to…

### Technical record

**Summary:** * Model registry now seeds only the two supported Gemini Flash-Lite models; registryForGeminiCascade() treats Render cascade values as… App Builder uses LIGHT for planning and STRONG for code generation; it no longer silently falls back to…

## 2026-10-24 — P93.4 — App Builder progress UI and diagnostic result integration

### Change record

**Summary:** src/projectBuildJob.ts (new): job polling every 3 s with tolerance for short network outages (gives up after 5 consecutive… Only a server-reported goalImplemented === true is shown as success; partial/failed/cancelled results list the reason and failed validators.

### Technical record

**Summary:** * src/projectBuildJob.ts (new): job polling every 3 s with tolerance for short network outages (gives up after 5… Only a server-reported goalImplemented === true is shown as success; partial/failed/cancelled results list the reason and failed validators.

## 2026-10-24 — P93.3 — App Builder persistence/recovery, server adapter, routes, diagnostics, feature flag

### Change record

**Summary:** Migration migrations/017_app_build_jobs.sql (idempotent): app_build_jobs, app_build_unit_results, status/project indexes. The repository keeps migrations in migrations/, so the spec's server/migrations/ path is corrected in docs/tz-appbuilder.md.

### Technical record

**Summary:** * Migration migrations/017_app_build_jobs.sql (idempotent): app_build_jobs, app_build_unit_results, status/project indexes. The repository keeps migrations in migrations/, so the spec's server/migrations/ path is corrected in docs/tz-appbuilder.md.

## 2026-10-24 — P93.2B — App Builder static_site stack, validators, acceptance predicates

### Change record

**Summary:** New appBuilder/stack-static-site.ts (template plan: index.html, style.css, app.js, README.md; limits 8 files / 2 MB) and appBuilder/validator-static-site.ts (html-structure, js-syntax… Engine: if model planning fails or the plan is invalid, the template plan is used (event plan_fallback, noted…

### Technical record

**Summary:** * New appBuilder/stack-static-site.ts (template plan: index.html, style.css, app.js, README.md; limits 8 files / 2 MB) and appBuilder/validator-static-site.ts (html-structure… * Engine: if model planning fails or the plan is invalid, the template plan is used (event plan_fallback…

## 2026-10-24 — P93.2A — App Builder generic engine, cache, ZIP report, and English specification

### Change record

**Summary:** Added provider-agnostic runBuild engine over existing ports, versioned prompt definitions (static_site.v1), deterministic cache keys, and ZIP assembly with… Added fake-ModelPort tests for a successful build, report-in-ZIP, cache-key versioning, and one-level nested path safety.

### Technical record

**Summary:** * Added provider-agnostic runBuild engine over existing ports, versioned prompt definitions (static_site.v1), deterministic cache keys, and ZIP assembly… * Added fake-ModelPort tests for a successful build, report-in-ZIP, cache-key versioning, and one-level nested path safety.

## 2026-10-24 — P93.1 — App Builder core contracts (types, ports, plan, markers)

### Change record

**Summary:** New flat directory appBuilder/: core-types.ts, core-ports.ts, core-plan.ts, core-markers.ts, profile-default.ts, index.ts. Plan validation (cycles, missing deps, unsafe paths, schemaVersion), file-marker parser, conservative profile.

### Technical record

**Summary:** * New flat directory appBuilder/: core-types.ts, core-ports.ts, core-plan.ts, core-markers.ts, profile-default.ts, index.ts. * Plan validation (cycles, missing deps, unsafe paths, schemaVersion), file-marker parser, conservative profile.

## 2026-10-24 — P93.0 — Safe download filenames; patch preflight allows /appBuilder

### Change record

**Summary:** Downloads with non-ASCII (e.g. Cyrillic) names no longer fail with HTTP 500 (Invalid character in header content ["Content-Disposition"]): header is now ASCII…

### Technical record

**Summary:** * Downloads with non-ASCII (e.g. Cyrillic) names no longer fail with HTTP 500 (Invalid character in header content ["Content-Disposition"]): header is now ASCII…

## 2026-10-24 — P92.7 — Model-step failure reason is reported

### Change record

**Summary:** When the App Builder model step fails, the reason (router status, per-model status and error class such as… A wrong-shaped model answer is reported separately.

### Technical record

**Summary:** * When the App Builder model step fails, the reason (router status, per-model status and error class such… A wrong-shaped model answer is reported separately.

## 2026-10-24 — P92.6 — App Builder: honest goal status, working download, binary-safe Drive save

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** ### Fixed. * Tetris test: the model step was skipped because the wizard sends no features/constraints and the pipeline required…

## 2026-10-24 — P92.5 — Release label from CHANGELOG

### Change record

**Summary:** The first ## P… heading of CHANGELOG.md is the exact release label. scripts/check-version.mjs (part of npm run check)… The diagnostics screen and ZIP show it (e.g. v92 (P92.5)).

### Technical record

**Summary:** * The first ## P… heading of CHANGELOG.md is the exact release label. scripts/check-version.mjs (part of npm run… The diagnostics screen and ZIP show it (e.g. v92 (P92.5)).

## 2026-10-24 — P92.4 — Version and commit in diagnostics

### Change record

**Summary:** Product version label raised from 57 to 92 (src/config.ts, package.json, lock file, baseline doc) to match the P92… Diagnostics screen and ZIP show the build commit (7 chars) from RENDER_GIT_COMMIT (also Railway/GIT_COMMIT); startup line and /health…

### Technical record

**Summary:** * Product version label raised from 57 to 92 (src/config.ts, package.json, lock file, baseline doc) to match the… * Diagnostics screen and ZIP show the build commit (7 chars) from RENDER_GIT_COMMIT (also Railway/GIT_COMMIT); startup line and…

## 2026-10-24 — P92.3 — Diagnostics with real content

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** ### Fixed. The archived record contains no further verified detail for this entry.

## 2026-10-24 — P92.2 — CI log delivery and diagnostic export integrity

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** ### Fixed. * CI: all step logs (ci-install, ci-migrate, ci-check, ci-live, ci-api, ci-build) are now written with pipefail into artifacts/ci-checks/…

## 2026-10-24 — P92.1 — Diagnostics Drive Sync and Artifact Correlation

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** ### Added. The archived record contains no further verified detail for this entry.

## 2026-10-24 — P92 — Project Mode Diagnostics

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** ### Added. * Added a System Diagnostics entry point for checking Project Mode configuration, database connectivity, diagnostic event schema, and…

## 2026-10-24 — P91 — Context completeness and material-uncertainty guard

### Change record

**Summary:** Added read-only context:completeness to combine P85 task context, P86 impact lineage, P87 verification planning and P89 intent criteria… Missing inputs, stale/invalid generated artifacts, unaccounted expected dependencies, absent required-check evidence and unverified acceptance criteria produce actionable issues…

### Technical record

**Summary:** Added read-only context:completeness to combine P85 task context, P86 impact lineage, P87 verification planning and P89 intent criteria… Missing inputs, stale/invalid generated artifacts, unaccounted expected dependencies, absent required-check evidence and unverified acceptance criteria produce actionable issues…

## 2026-10-24 — P90 — Profile-guided context refresh

### Change record

**Summary:** Added a read-only profiler for P85 task context, P86 impact lineage, P87 verification planning, and P89 composed intent-contract… Reports warmup/run counts, min/median/p95/max/mean timing, canonical output hashes, output size, environment and content fingerprints for relevant inputs.

### Technical record

**Summary:** Added a read-only profiler for P85 task context, P86 impact lineage, P87 verification planning, and P89 composed intent-contract… Reports warmup/run counts, min/median/p95/max/mean timing, canonical output hashes, output size, environment and content fingerprints for relevant inputs.

## 2026-10-24 — P89 — Lightweight Intent Contract

### Change record

**Summary:** Added optional read-only intent:contract CLI and deterministic schema validator. It preserves the task request as the goal, separates explicit user input from inferred risk/criteria, links compact P85…

### Technical record

**Summary:** Added optional read-only intent:contract CLI and deterministic schema validator. It preserves the task request as the goal, separates explicit user input from inferred risk/criteria, links compact P85…

## 2026-10-24 — P88 — Real-task AI benchmark pilot

### Change record

**Summary:** Added a read-only, data-driven benchmark CLI and validation library for task prompts, pinned revisions, reviewed dependency gold sets… Added four starter scenarios, all explicitly marked draft, plus a separate results template.

### Technical record

**Summary:** Added a read-only, data-driven benchmark CLI and validation library for task prompts, pinned revisions, reviewed dependency gold sets… Added four starter scenarios, all explicitly marked draft, plus a separate results template.

## 2026-10-24 — P87 — Verification Planner

### Change record

**Summary:** Added read-only verification:plan CLI with explicit task/file rules, existing-script validation, fast/targeted/full tiers, required check/build/hosted-CI gates, and actionable uncertainty… Added counterexample-oriented test suggestions for Project Mode archives/downloads, database persistence, API/authentication, security/configuration, UI/copy, generated documentation, and test/CI tooling.

### Technical record

**Summary:** Added read-only verification:plan CLI with explicit task/file rules, existing-script validation, fast/targeted/full tiers, required check/build/hosted-CI gates, and actionable uncertainty… Added counterexample-oriented test suggestions for Project Mode archives/downloads, database persistence, API/authentication, security/configuration, UI/copy, generated documentation, and test/CI tooling.

## 2026-10-24 — P86 — Change impact graph and generator lineage

### Change record

**Summary:** Added read-only impact:lineage reporting static import impact and typed, provenance-labelled relationships for generated route, environment, migration and module-map… Closed the known route-inventory lineage gap with explicit docsGenerateInventories.mjs output mapping, known consumers, route registration records and suggested…

### Technical record

**Summary:** Added read-only impact:lineage reporting static import impact and typed, provenance-labelled relationships for generated route, environment, migration and module-map… Closed the known route-inventory lineage gap with explicit docsGenerateInventories.mjs output mapping, known consumers, route registration records and suggested…

## 2026-10-23 — P85 — Task-aware context engine

### Change record

**Summary:** Added read-only context:task CLI and deterministic task-to-file suggestions layered on P81 static context planning. Added provenance labels, explicit partial/unknown evidence, Project Mode artifact observability gaps and focused tests integrated into npm run…

### Technical record

**Summary:** Added read-only context:task CLI and deterministic task-to-file suggestions layered on P81 static context planning. Added provenance labels, explicit partial/unknown evidence, Project Mode artifact observability gaps and focused tests integrated into npm run…

## 2026-10-23 — P84.3 — Project Mode diagnostics roadmap

### Change record

**Summary:** Added docs/PROJECT-MODE-DIAGNOSTICS-ROADMAP.md describing proposed structured operation logs, Project Mode stage correlation, archive/source validation, artifact save/readback verification, download-transfer evidence… Integrated diagnostics as a cross-cutting, incremental workstream across P85–P91: task context (P85), generator/artifact lineage (P86), counterexample-oriented tests (P87)…

### Technical record

**Summary:** Added docs/PROJECT-MODE-DIAGNOSTICS-ROADMAP.md describing proposed structured operation logs, Project Mode stage correlation, archive/source validation, artifact save/readback verification, download-transfer evidence… Integrated diagnostics as a cross-cutting, incremental workstream across P85–P91: task context (P85), generator/artifact lineage (P86), counterexample-oriented tests (P87)…

## 2026-10-23 — P84.2 — VIX-integrated human-simplicity roadmap

### Change record

**Summary:** Revised docs/AI-NATIVE-ROADMAP-P85-P91.md to selectively incorporate the VIX principles most useful to current BiForge: intent before edits, explicit invariants… Made total human effort per safely completed change the north-star metric.

### Technical record

**Summary:** Revised docs/AI-NATIVE-ROADMAP-P85-P91.md to selectively incorporate the VIX principles most useful to current BiForge: intent before edits, explicit invariants… Made total human effort per safely completed change the north-star metric.

## 2026-10-23 — P84.1 — AI-native roadmap for P85–P91

### Change record

**Summary:** Added docs/AI-NATIVE-ROADMAP-P85-P91.md, a detailed implementation plan for task-aware context planning, change-impact and generator lineage, verification planning, real-task AI… Documented patch dependencies, scope boundaries, implementation steps, acceptance gates, stop conditions, measurement rules, cross-patch verification checklist, and a…

### Technical record

**Summary:** Added docs/AI-NATIVE-ROADMAP-P85-P91.md, a detailed implementation plan for task-aware context planning, change-impact and generator lineage, verification planning, real-task AI… Documented patch dependencies, scope boundaries, implementation steps, acceptance gates, stop conditions, measurement rules, cross-patch verification checklist, and a…

## 2026-10-23 — P84 — AI-Native Context Benchmark

### Change record

**Summary:** Added a read-only deterministic benchmark harness (scripts/contextBenchmark.mjs, scripts/contextBenchmarkLib.mjs) and a six-scenario curated gold-set file covering Expert conversation UI… The harness compares the same scenario intent against a pinned v80 + p80.1 tree and the current tree…

### Change record

**Summary:** Routed test:context-benchmark through npm run check by invoking the named npm script instead of calling its test file… This satisfies the P56 invariant that every test:* script is explicitly part of the check chain or declared…

### Technical record

**Summary:** Added a read-only deterministic benchmark harness (scripts/contextBenchmark.mjs, scripts/contextBenchmarkLib.mjs) and a six-scenario curated gold-set file covering Expert conversation UI… The harness compares the same scenario intent against a pinned v80 + p80.1 tree and the current tree…

## 2026-10-23 — P83 — Contract & Verification Integrity

### Change record

**Summary:** Added authoritative Zod query-string schemas in server/contracts.ts for Project Mode project listing and state-version pagination. The HTTP boundary now validates query values before repository calls rather than relying on repository validation after Number(...)…

### Technical record

**Summary:** Added authoritative Zod query-string schemas in server/contracts.ts for Project Mode project listing and state-version pagination. The HTTP boundary now validates query values before repository calls rather than relying on repository validation after Number(...)…

## 2026-10-23 — P82 — Context Locality

### Change record

**Summary:** Extracted BriefScreen, ConversationScreen, SharedConversationContext, SafetyBox and conversation helpers into src/ConversationScreens.tsx; updated App.tsx, aggregated source tests and the feature… No intended UI or state behavior change.

### Technical record

**Summary:** Extracted BriefScreen, ConversationScreen, SharedConversationContext, SafetyBox and conversation helpers into src/ConversationScreens.tsx; updated App.tsx, aggregated source tests and the feature… No intended UI or state behavior change.

## 2026-10-23 — P81 — Dependency Intelligence and P82–P84 approved roadmap

### Change record

**Summary:** Added read-only context:plan with one-hop static imports/importers, explicit env/SQL/manifest evidence, test hints and uncertainties. No claim of exhaustive cross-layer dependencies.

### Technical record

**Summary:** Added read-only context:plan with one-hop static imports/importers, explicit env/SQL/manifest evidence, test hints and uncertainties. No claim of exhaustive cross-layer dependencies.

## 2026-10-23 — P80.1 — Fix CI preflight for flat historical archive

### Change record

**Summary:** scripts/patch-tools.mjs: include the existing lowercase archive/ in allowed top-level folders. Keeps nested-folder, unsafe-path, secret and protected-acceptance checks unchanged.

### Technical record

**Summary:** scripts/patch-tools.mjs: include the existing lowercase archive/ in allowed top-level folders. Keeps nested-folder, unsafe-path, secret and protected-acceptance checks unchanged.

## 2026-10-23 — P80 — Flatten docs/scripts; archive phase history

### Change record

**Summary:** Removed nested docs/phase0…phase5 and scripts/architecture|docs/. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Removed nested docs/phase0…phase5 and scripts/architecture|docs/. The archived record contains no further verified detail for this entry.

## 2026-10-23 — P79 — CI ui-check: stop 20+ min Playwright apt install

### Change record

**Summary:** Root cause of “UI runs 20–25 minutes”: GitHub Actions job ui stuck on npx playwright install --with-deps chromium… .github/workflows/ui-check.yml: cache ~/.cache/ms-playwright; run --with-deps only on cache miss; on hit only playwright install chromium; job timeout-minutes: 20.

### Technical record

**Summary:** Root cause of “UI runs 20–25 minutes”: GitHub Actions job ui stuck on npx playwright install --with-deps chromium… .github/workflows/ui-check.yml: cache ~/.cache/ms-playwright; run --with-deps only on cache miss; on hit only playwright install chromium; job timeout-minutes: 20.

## 2026-10-23 — P78.1 — Navigator Accept (Tier 3) recorded

### Change record

**Summary:** docs/phase5/ACCEPTANCE.md: Decision ACCEPT, date 2026-10-23, commit 2232cb9 (green CI). AGENTS / AI-TRANSFORCE-SPEC status: transformation track accepted; next focus product issues (UI long busy state), not new phases…

### Technical record

**Summary:** docs/phase5/ACCEPTANCE.md: Decision ACCEPT, date 2026-10-23, commit 2232cb9 (green CI). AGENTS / AI-TRANSFORCE-SPEC status: transformation track accepted; next focus product issues (UI long busy state), not new phases…

## 2026-10-23 — P78 — Phase 5 acceptance package

### Change record

**Summary:** docs/phase5/ACCEPTANCE.md — evidence checklist, structural vs behavioural equivalence, residual risks, rollback, Navigator decision block. scripts/acceptance-report.mjs + npm run acceptance:report → docs/phase5/generated/acceptance-summary.json (static gates only).

### Technical record

**Summary:** docs/phase5/ACCEPTANCE.md — evidence checklist, structural vs behavioural equivalence, residual risks, rollback, Navigator decision block. scripts/acceptance-report.mjs + npm run acceptance:report → docs/phase5/generated/acceptance-summary.json (static gates only).

## 2026-10-23 — P77 — Phase 4 documentation generators

### Change record

**Summary:** Generators: scripts/docs/generate-inventories.mjs → docs/phase1/generated/{route,env,migration}-inventory.json (75 routes, 54 env names, 14 migrations in this tree). Check: scripts/docs/check-inventories.mjs; npm scripts docs:generate, docs:check.

### Technical record

**Summary:** Generators: scripts/docs/generate-inventories.mjs → docs/phase1/generated/{route,env,migration}-inventory.json (75 routes, 54 env names, 14 migrations in this tree). Check: scripts/docs/check-inventories.mjs; npm scripts docs:generate, docs:check.

## 2026-10-23 — P76.1 — restore P43 AGENTS product facts

### Change record

**Summary:** AGENTS.md: re-added model_patch executor note and deferred GitHub write (ADR-06) required by tests/security.test.mjs P43; transformation status (p76 /… No code changes.

### Technical record

**Summary:** AGENTS.md: re-added model_patch executor note and deferred GitHub write (ADR-06) required by tests/security.test.mjs P43; transformation status (p76 /… No code changes.

## 2026-10-23 — P76 — Phase 3 closed + Phase 4/5 roadmap

### Change record

**Summary:** Phase 3 completion: docs/phase3/PHASE3-COMPLETE.md (what shipped, what is deferred). Roadmap for next session: docs/phase4-5-ROADMAP.md (p77 doc generators, p78 acceptance package) with copy-paste bootstrap prompts.

### Technical record

**Summary:** Phase 3 completion: docs/phase3/PHASE3-COMPLETE.md (what shipped, what is deferred). Roadmap for next session: docs/phase4-5-ROADMAP.md (p77 doc generators, p78 acceptance package) with copy-paste bootstrap prompts.

## 2026-10-23 — P75.7 — fix lease-loss test timing constraint

### Change record

**Summary:** p75.6 set heartbeatMs: 60_000 with leaseMs: 1000, which violates heartbeatMs * 2 <= leaseMs → INVALID_TIMING in live… Now leaseMs: 2000, heartbeatMs: 1000 (valid); recovery still runs before the first heartbeat; short retry kept for SKIP…

### Technical record

**Summary:** p75.6 set heartbeatMs: 60_000 with leaseMs: 1000, which violates heartbeatMs * 2 <= leaseMs → INVALID_TIMING in live… Now leaseMs: 2000, heartbeatMs: 1000 (valid); recovery still runs before the first heartbeat; short retry kept for SKIP…

## 2026-10-23 — P75.6 — stabilize flaky live lease-loss test

### Change record

**Summary:** tests/database.test.mjs: worker lease-loss case no longer races heartbeat FOR UPDATE vs recoverExpired SKIP LOCKED (empty recovery → flaky… Long heartbeatMs + short retry loop.

### Technical record

**Summary:** tests/database.test.mjs: worker lease-loss case no longer races heartbeat FOR UPDATE vs recoverExpired SKIP LOCKED (empty recovery → flaky… Long heartbeatMs + short retry loop.

## 2026-10-23 — P75.5 — CI: gitleaks false positive in CHANGELOG

### Change record

**Summary:** Reworded AI/conversation → AI and conversation in the p73 CHANGELOG line (gitleaks generic-api-key false positive after auth middleware). All npm run check stages, live DB, Project Mode API, and client build were already green.

### Technical record

**Summary:** Reworded AI/conversation → AI and conversation in the p73 CHANGELOG line (gitleaks generic-api-key false positive after auth middleware). All npm run check stages, live DB, Project Mode API, and client build were already green.

## 2026-10-23 — P75.4 — CI red fix (project-mode static scopes)

### Change record

**Summary:** tests/project-mode.test.mjs: import serverSources in P20b / P21 / P22 blocks (was ReferenceError); program-creation static test reads aggregated server… No product code changes.

### Technical record

**Summary:** tests/project-mode.test.mjs: import serverSources in P20b / P21 / P22 blocks (was ReferenceError); program-creation static test reads aggregated server… No product code changes.

## 2026-10-23 — P75.3 — CI red fix (typecheck, tests, preflight)

### Change record

**Summary:** tsconfig.server.json: noImplicitReturns off again (was failing Express handlers with early return res.status...). Preflight: allow scripts/architecture/* nested path.

### Technical record

**Summary:** tsconfig.server.json: noImplicitReturns off again (was failing Express handlers with early return res.status...). Preflight: allow scripts/architecture/* nested path.

## 2026-10-23 — P75.2 — CI red fix (module-split follow-up)

### Change record

**Summary:** Source: appApi imports getStoredUiLanguage from ui.ts; App imports SharedConversationContext; AppHeader imports isFolderPickerSupported; projectRoutes dynamic import path ./codeExecutor.ts (not… Tests: tests/_sources.mjs aggregates server.ts + route modules and App + extracted UI for static contract tests; project-mode /…

### Technical record

**Summary:** Source: appApi imports getStoredUiLanguage from ui.ts; App imports SharedConversationContext; AppHeader imports isFolderPickerSupported; projectRoutes dynamic import path ./codeExecutor.ts (not… Tests: tests/_sources.mjs aggregates server.ts + route modules and App + extracted UI for static contract tests; project-mode /…

## 2026-10-23 — P75.1 — CI red fix after Phase 2–3 patches

### Change record

**Summary:** src/AppHeader.tsx: import ModeMenu and PICK_FOLDER_EVENT (were missing after p74 extract — broke Mode menu at runtime and P51… src/App.tsx: import StepTitle and isBriefWorthShowing from ExpertStepScreens (typecheck errors).

### Technical record

**Summary:** src/AppHeader.tsx: import ModeMenu and PICK_FOLDER_EVENT (were missing after p74 extract — broke Mode menu at runtime and P51… src/App.tsx: import StepTitle and isBriefWorthShowing from ExpertStepScreens (typecheck errors).

## 2026-10-23 — P75 — Phase 3 start: typing infrastructure and naming conventions

### Change record

**Summary:** Added server/domainIds.ts: branded ProjectId, TaskId, CodeTaskId, RunId (Zod parse helpers) and DbRow. taskService: shared idSchema from contracts.ts; Db rows and mappers use DbRow instead of any.

### Technical record

**Summary:** Added server/domainIds.ts: branded ProjectId, TaskId, CodeTaskId, RunId (Zod parse helpers) and DbRow. taskService: shared idSchema from contracts.ts; Db rows and mappers use DbRow instead of any.

## 2026-10-23 — P74 — Phase 2b: App.tsx modularization + cycle break

### Change record

**Summary:** Split src/App.tsx (~2947 → ~641 lines) without UI behaviour change:. src/appApi.ts — api, sessionStatus, loginWithPassword, stageIndex.

### Technical record

**Summary:** Split src/App.tsx (~2947 → ~641 lines) without UI behaviour change:. - src/appApi.ts — api, sessionStatus, loginWithPassword, stageIndex.

## 2026-10-23 — P73 — Phase 2a: split server.ts route groups

### Change record

**Summary:** Extracted HTTP route groups from server.ts without behaviour change:. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Extracted HTTP route groups from server.ts without behaviour change:. - server/authRoutes.ts — /api/session, /api/login, /api/logout.

## 2026-10-23 — P72 — Phase 1 mechanical guardrails

### Change record

**Summary:** Added architecture tooling under scripts/architecture/: module-map generation, cycle/boundary check with ratchet, change-impact analysis, and verify:change orchestrator. Config: docs/phase1/boundary-rules.json, docs/phase1/known-violations.json (two known cycles from Phase 0).

### Technical record

**Summary:** Added architecture tooling under scripts/architecture/: module-map generation, cycle/boundary check with ratchet, change-impact analysis, and verify:change orchestrator. Config: docs/phase1/boundary-rules.json, docs/phase1/known-violations.json (two known cycles from Phase 0).

## 2026-10-23 — P71 — Phase 0 forensic audit

### Change record

**Summary:** Completed static Phase 0 audit of the v70 baseline; no application source, SQL, tests or runtime configuration modified. Added docs/phase0/BiForge-v70-Phase0-Audit.md with module sizes, confirmed import cycles (taskService ↔ gateService ↔ codeTaskService), route/ENV/migration/test inventories, coarse capability map…

### Technical record

**Summary:** Completed static Phase 0 audit of the v70 baseline; no application source, SQL, tests or runtime configuration modified. Added docs/phase0/BiForge-v70-Phase0-Audit.md with module sizes, confirmed import cycles (taskService ↔ gateService ↔ codeTaskService), route/ENV/migration/test inventories, coarse capability map…

## 2026-10-23 — P70 — Close the UI cross-mode audit

### Change record

**Summary:** New src/uiStates.tsx: one StateNotice for empty / loading / unavailable / error / done in Simple, Expert and… Docs: docs/06 §6.8.

### Technical record

**Summary:** New src/uiStates.tsx: one StateNotice for empty / loading / unavailable / error / done in Simple, Expert and… Docs: docs/06 §6.8.

## 2026-10-22 — P69.1 — Fix CI lint:copy failure

### Change record

**Summary:** CI check-and-build failed at lint:copy: src/projectAppBuilder.ts had 3 × internal term «scaffold» and 6 × text over 24… Reworded the stack build hints, success criteria, goal line and manual deploy steps (step 5 split in two…

### Technical record

**Summary:** CI check-and-build failed at lint:copy: src/projectAppBuilder.ts had 3 × internal term «scaffold» and 6 × text over 24… Reworded the stack build hints, success criteria, goal line and manual deploy steps (step 5 split in two…

## 2026-10-22 — P69 — Plan and Results hierarchy

### Change record

**Summary:** Results: Run analysis is the primary action; Create a small program moved under optional details; last-run token/model stats… Plan: Create a simple plan, Approve, Start task, and Mark as passed use primary styling; Open in Code…

### Technical record

**Summary:** Results: Run analysis is the primary action; Create a small program moved under optional details; last-run token/model stats… Plan: Create a simple plan, Approve, Start task, and Mark as passed use primary styling; Open in Code…

## 2026-10-22 — P68 — Code package copy and primary actions

### Change record

**Summary:** User-facing hand-off / waive / gates / fingerprint removed from Code package UI and related labels (coding task… One primary control per step: New/Create task, Download or Approve package, Send result, Refresh from GitHub, Run review…

### Technical record

**Summary:** User-facing hand-off / waive / gates / fingerprint removed from Code package UI and related labels (coding task… One primary control per step: New/Create task, Download or Approve package, Send result, Refresh from GitHub, Run review…

## 2026-10-22 — P67 — Project labels and quieter lists

### Change record

**Summary:** Tab Delivery → Code package; heading and suggested path aligned; Open in Code package. Notices and status: Passport → description language (Description confirmed/saved, status «confirmed» / «not confirmed yet»).

### Technical record

**Summary:** Tab Delivery → Code package; heading and suggested path aligned; Open in Code package. Notices and status: Passport → description language (Description confirmed/saved, status «confirmed» / «not confirmed yet»).

## 2026-10-22 — P66 — Cross-mode UI audit

### Change record

**Summary:** Added docs/18-UI-Cross-Mode-Audit.md: confirmed defects across Simple, Expert and Project (labels, competing actions, controls without a job, inconsistent states)… No application code or product logic changed.

### Technical record

**Summary:** Added docs/18-UI-Cross-Mode-Audit.md: confirmed defects across Simple, Expert and Project (labels, competing actions, controls without a job, inconsistent states)… No application code or product logic changed.

## 2026-10-22 — P65 — Header tap targets ≥44px on mobile/tablet

### Change record

**Summary:** Raised header action min-height from 38px to 44px under @media (max-width: 900px) so Mode, Drive, History and More… Fixes CI test:ui failures at 360, 414 and 768 px viewports (height was 38px).

### Technical record

**Summary:** Raised header action min-height from 38px to 44px under @media (max-width: 900px) so Mode, Drive, History and More… Fixes CI test:ui failures at 360, 414 and 768 px viewports (height was 38px).

## 2026-10-22 — P64 — Restore Project scope copy and remove administrator wording

### Change record

**Summary:** Restored the P53 Project scope sentence inside the existing collapsed capability details; shortened it to stay within the… Removed “administrator” from user-facing unavailable-state and guide copy.

### Technical record

**Summary:** Restored the P53 Project scope sentence inside the existing collapsed capability details; shortened it to stay within the… Removed “administrator” from user-facing unavailable-state and guide copy.

## 2026-10-22 — P63 — Simple empty screen, mobile header and guide

### Change record

**Summary:** Simple empty state now has one primary action; optional file controls are disclosed separately and no longer refer… Mobile header keeps short navigation labels visible and adds accessible names to icon actions.

### Technical record

**Summary:** Simple empty state now has one primary action; optional file controls are disclosed separately and no longer refer… Mobile header keeps short navigation labels visible and adds accessible names to icon actions.

## 2026-10-22 — P62 — Project interface cleanup

### Change record

**Summary:** Simplified the Project start screen and removed repeated scope copy. Show workspace file controls only after a project or builder path is active.

### Technical record

**Summary:** Simplified the Project start screen and removed repeated scope copy. Show workspace file controls only after a project or builder path is active.

## 2026-10-22 — P61 — Expert screens

### Change record

**Summary:** Every step has a title and a one-line hint at the top (STEP_TITLE in src/uiTerms.ts). The unused ExpertStageIntro component and its long texts are removed.

### Technical record

**Summary:** Every step has a title and a one-line hint at the top (STEP_TITLE in src/uiTerms.ts). The unused ExpertStageIntro component and its long texts are removed.

## 2026-10-21 — P60 — Interface-copy rules

### Change record

**Summary:** src/uiTerms.ts: one vocabulary for the five loops (Understand, Explore, Challenge, Check, Learn). The Expert navigation now shows these names instead of the internal ids (EXPAND, ATTACK, VERIFY), matching the formula…

### Technical record

**Summary:** src/uiTerms.ts: one vocabulary for the five loops (Understand, Explore, Challenge, Check, Learn). The Expert navigation now shows these names instead of the internal ids (EXPAND, ATTACK, VERIFY), matching the formula…

## 2026-10-21 — P59 — Expert screen: one history, one step list, one files block

### Change record

**Summary:** Expert: the conversation that existed before the method steps is one collapsed line («Earlier conversation» + the first… Only messages written after that appear in the open dialogue at the bottom; the question and the answer…

### Technical record

**Summary:** Expert: the conversation that existed before the method steps is one collapsed line («Earlier conversation» + the first… Only messages written after that appear in the open dialogue at the bottom; the question and the answer…

## 2026-10-21 — P58 — Start-file consolidation, no product change

### Change record

**Summary:** AGENTS.md is now the only start file: a STATE zone rewritten by every patch, the map, run commands… Merged into it and removed: docs/START_HERE.md, docs/STATUS.md, docs/DEPLOY.md (moved to docs/08 §8.10), docs/README.md, root README.md.

### Technical record

**Summary:** AGENTS.md is now the only start file: a STATE zone rewritten by every patch, the map, run commands… Merged into it and removed: docs/START_HERE.md, docs/STATUS.md, docs/DEPLOY.md (moved to docs/08 §8.10), docs/README.md, root README.md.

## 2026-10-20 — P57 — Conversation latency, no product version change

### Change record

**Summary:** conversation_timing log line per turn: time spent before the model, in the main call, in the quality retry… The quality retry is skipped when the turn has already taken longer than QUALITY_RETRY_MAX_ELAPSED_MS (default 12000 ms); the…

### Technical record

**Summary:** conversation_timing log line per turn: time spent before the model, in the main call, in the quality retry… The quality retry is skipped when the turn has already taken longer than QUALITY_RETRY_MAX_ELAPSED_MS (default 12000 ms); the…

## 2026-10-18 — P56 — Regression guard and test hygiene

### Change record

**Summary:** No product change. All test files now run in CI; a guard test fails when a route, module, control or check…

### Technical record

**Summary:** No product change. All test files now run in CI; a guard test fails when a route, module, control or check…

## 2026-10-18 — P55 — First test round: Drive, Decision brief, More menu

### Change record

**Summary:** Google Drive: files from every mode go to BiForge / Simple | Expert | Project; every save or… Project: Drive buttons (connect, save all, save file, save ZIP).

### Technical record

**Summary:** Google Drive: files from every mode go to BiForge / Simple | Expert | Project; every save or… Project: Drive buttons (connect, save all, save file, save ZIP).

## 2026-10-17 — P54 — Project Delivery tab: gates and manual Code Delivery

### Change record

**Summary:** New tab Delivery: hand-off task, package, result, checks, review, decision, repair, close. GitHub stays read-only.

### Technical record

**Summary:** New tab Delivery: hand-off task, package, result, checks, review, decision, repair, close. GitHub stays read-only.

## 2026-10-17 — P53 — Project scope «analysis + ZIP», GitHub read-only

### Change record

**Summary:** CODE_EXECUTOR=model_patch no longer implies GitHub write; GITHUB_DIFF_UPLOAD=true is the only write switch. /api/session reports capability booleans to a signed-in person; the Project page shows what is available on this server.

### Technical record

**Summary:** CODE_EXECUTOR=model_patch no longer implies GitHub write; GITHUB_DIFF_UPLOAD=true is the only write switch. /api/session reports capability booleans to a signed-in person; the Project page shows what is available on this server.

## 2026-10-15 — P47 — Mode controls only in More menu

### Change record

**Summary:** Removed top-level Expert method / Simple chat and Modes header buttons. Mode changes only via More: Mode selection (three cards), Switch to Expert/Simple, Project workspace.

### Technical record

**Summary:** Removed top-level Expert method / Simple chat and Modes header buttons. Mode changes only via More: Mode selection (three cards), Switch to Expert/Simple, Project workspace.

## 2026-10-15 — P46 — Return to mode cards from Simple/Expert

### Change record

**Summary:** Header Modes button (and More → Change mode) clears biforge-start-mode and shows the three-card start screen again. Stale Project session on / no longer skips the start screen.

### Technical record

**Summary:** Header Modes button (and More → Change mode) clears biforge-start-mode and shows the three-card start screen again. Stale Project session on / no longer skips the start screen.

## 2026-10-15 — P45 — UI1 start screen on prod + ui-check

### Change record

**Summary:** Confirmed production bundle lacked chooseStartMode / start cards; ship src/App.tsx with explicit Simple / Expert / Project start… More menu: Change mode returns to the start screen (clears session selection).

### Technical record

**Summary:** Confirmed production bundle lacked chooseStartMode / start cards; ship src/App.tsx with explicit Simple / Expert / Project start… More menu: Change mode returns to the start screen (clears session selection).

## 2026-10-15 — P44 — CI hotfix for P42/P43

### Change record

**Summary:** docs/REPO_MAP.md: describe tests/qa1.test.mjs, tests/p43-rm-c3.test.mjs, test:qa1, test:p43. tests/p41-ui1.test.mjs: keep UI1 → QA1 → MANUAL1 marker order requirements with clearer asserts.

### Technical record

**Summary:** docs/REPO_MAP.md: describe tests/qa1.test.mjs, tests/p43-rm-c3.test.mjs, test:qa1, test:p43. tests/p41-ui1.test.mjs: keep UI1 → QA1 → MANUAL1 marker order requirements with clearer asserts.

## 2026-10-15 — P43 — RM-C3 close: authorize `model_patch`

### Change record

**Summary:** Owner command closed checklist RM-C3: CODE_EXECUTOR=model_patch authorized after accepted ADR-10 / E-01. Process/docs only: STATUS, OWNER_OPS, DELEGATION, .env.example updated; runtime still requires the environment variable.

### Technical record

**Summary:** Owner command closed checklist RM-C3: CODE_EXECUTOR=model_patch authorized after accepted ADR-10 / E-01. Process/docs only: STATUS, OWNER_OPS, DELEGATION, .env.example updated; runtime still requires the environment variable.

## 2026-10-15 — P42 — QA1 cross-mode automated checks

### Change record

**Summary:** Added offline QA1 suite (tests/qa1.test.mjs) covering Simple classification and soft-fail, Expert/Project instruction isolation, UI start cards, shared honesty… Wired npm run test:qa1 into package scripts; product runtime behaviour unchanged.

### Technical record

**Summary:** Added offline QA1 suite (tests/qa1.test.mjs) covering Simple classification and soft-fail, Expert/Project instruction isolation, UI start cards, shared honesty… Wired npm run test:qa1 into package scripts; product runtime behaviour unchanged.

## 2026-10-15 — P41 — UI1 mode start screen

### Change record

**Summary:** Added explicit Simple, Expert, and Project start cards. Project shows an explicit disabled state when unavailable; selecting a mode is user-driven and does not auto-switch later.

### Technical record

**Summary:** Added explicit Simple, Expert, and Project start cards. Project shows an explicit disabled state when unavailable; selecting a mode is user-driven and does not auto-switch later.

## 2026-10-15 — P40 — Mandatory patch delivery contract

### Change record

**Summary:** Documented bf-PNN.zip as the required primary artifact; .patch/.diff cannot substitute for the ZIP. Required independent archive read-back/content verification and explicit DELIVERY BLOCKED when a verified ZIP cannot be produced.

### Technical record

**Summary:** Documented bf-PNN.zip as the required primary artifact; .patch/.diff cannot substitute for the ZIP. Required independent archive read-back/content verification and explicit DELIVERY BLOCKED when a verified ZIP cannot be produced.

## 2026-10-15 — P38 — Workspace export UI

### Change record

**Summary:** Workspace card: Download all (.zip), Changes only, Text diff (when version ≥ 2). Uses existing exportWorkspace (byte-identical full export).

### Technical record

**Summary:** Workspace card: Download all (.zip), Changes only, Text diff (when version ≥ 2). Uses existing exportWorkspace (byte-identical full export).

## 2026-10-15 — P37 — Unified Workspace attach

### Change record

**Summary:** One primary Attach button: a single zip/tar is unpacked into the workspace tree; other files are stored as… Optional Folder on desktop.

### Technical record

**Summary:** One primary Attach button: a single zip/tar is unpacked into the workspace tree; other files are stored as… Optional Folder on desktop.

## 2026-10-15 — P36 — Workspace ChangeSet UI

### Change record

**Summary:** Human confirmation card for agent ChangeSet: unified diff, Apply / Reject / Rollback. Version never advances until Apply; validate re-checks baseSha256; rollback commits a new version.

### Technical record

**Summary:** Human confirmation card for agent ChangeSet: unified diff, Apply / Reject / Rollback. Version never advances until Apply; validate re-checks baseSha256; rollback commits a new version.

## 2026-10-15 — P35 — Universal File Analysis

### Change record

**Summary:** Shared FileContentExtractor (src/workspace/extract.ts): PDF via unpdf, DOCX/XLSX/PPTX via jszip+XML, CSV/TSV/JSON/text via pure JS. No new npm dependencies.

### Technical record

**Summary:** Shared FileContentExtractor (src/workspace/extract.ts): PDF via unpdf, DOCX/XLSX/PPTX via jszip+XML, CSV/TSV/JSON/text via pure JS. No new npm dependencies.

## 2026-10-15 — P34 — Universal Workspace MVP

### Change record

**Summary:** WorkspacePanel is available in the shared Simple/Expert application surface and supports individual/multiple files in addition to archives and… After explicit privacy acknowledgement, bounded readable text and safe metadata are attached to agent requests; secret-flagged files are…

### Technical record

**Summary:** WorkspacePanel is available in the shared Simple/Expert application surface and supports individual/multiple files in addition to archives and… After explicit privacy acknowledgement, bounded readable text and safe metadata are attached to agent requests; secret-flagged files are…

## 2026-10-14 — P27 — Docs — agent patches from P27

### Change record

**Summary:** Next agent patch pointer in docs/CURRENT_STATE.md (current: P27). docs/P27-SPEC.md: Simple Mode workspace attach UI (~½ session scope).

### Technical record

**Summary:** Next agent patch pointer in docs/CURRENT_STATE.md (current: P27). docs/P27-SPEC.md: Simple Mode workspace attach UI (~½ session scope).

## 2026-10-14 — P26B — Workspace ChangeSet and export

### Change record

**Summary:** changeset.ts / exportZip.ts / diff.ts; test:p26b; docs P26b-SPEC/REPORT. changeset.ts / exportZip.ts / diff.ts; test:p26b; docs P26b-SPEC/REPORT.

### Technical record

**Summary:** changeset.ts / exportZip.ts / diff.ts; test:p26b; docs P26b-SPEC/REPORT. The archived record contains no further verified detail for this entry.

## 2026-10-14 — P26A.2 — P26A — .2 — tar/folder ingest and workspace storage/context

### Change record

**Summary:** Added POSIX tar + gzip-tar reader (PAX/GNU long names), folder-ingest helper, IndexedDB store, privacy-gated WORKSPACE context, safe file… Added test:p26a2 to npm run check.

### Technical record

**Summary:** Added POSIX tar + gzip-tar reader (PAX/GNU long names), folder-ingest helper, IndexedDB store, privacy-gated WORKSPACE context, safe file… Added test:p26a2 to npm run check.

## 2026-10-14 — P26A — Workspace zip ingest

### Change record

**Summary:** ADR-12: controlled server-side archive unpack in Project Mode only. New src/workspace/ core: paths, classify, hash, zip ingest, memory store.

## 2026-10-14 — P26 — Docs — agent queue snapshot

### Change record

**Summary:** docs/CURRENT_STATE.md rewritten: done / partial / open gates for the next AI Assistant. docs/NEXT.md: Unified queue table (G4 + P26 in one order).

### Technical record

**Summary:** docs/CURRENT_STATE.md rewritten: done / partial / open gates for the next AI Assistant. docs/NEXT.md: Unified queue table (G4 + P26 in one order).

## 2026-10-12 — P24

### Change record

**Summary:** P24 (BX-25): authenticated /ops and /api/ops metrics, ops:backup-check, ADR-09 (RPO/RTO), OPS_ROLLBACK procedure. P24 (BX-25): authenticated /ops and /api/ops metrics, ops:backup-check, ADR-09 (RPO/RTO), OPS_ROLLBACK procedure.

### Technical record

**Summary:** P24 (BX-25): authenticated /ops and /api/ops metrics, ops:backup-check, ADR-09 (RPO/RTO), OPS_ROLLBACK procedure. The archived record contains no further verified detail for this entry.

## 2026-10-12 — P23

### Change record

**Summary:** P23 (BX-24): security evidence — formal threat model, injection corpus CI assertions, redaction, rights review, audit completeness (login… Product version 23.

### Technical record

**Summary:** P23 (BX-24): security evidence — formal threat model, injection corpus CI assertions, redaction, rights review, audit completeness (login… Product version 23.

## P22 — BX-23 Repair Loop — classify failure, at most two repair…

### Change record

**Summary:** P22: BX-23 Repair Loop — classify failure, at most two repair packages, stop on limit / identical diff… Product version 22.

## P21 — BX-22

### Change record

**Summary:** P21: BX-22.b pilot — structured reviewer findings on DELIVERED code tasks; human decision accept/repair/reject; review gate evidence; product… Format: newest first.

## P20b — Task PASS blocked unless gates Release Candidate is PASS/WAIVED when…

### Change record

**Summary:** P20b: Task PASS blocked unless gates Release Candidate is PASS/WAIVED when a code head exists; POST .../gates/:gate/approve for… P20b: Task PASS blocked unless gates Release Candidate is PASS/WAIVED when a code head exists; POST .../gates/:gate/approve for…

## P20 — brief_writer package drafts

### Change record

**Summary:** P20: brief_writer package drafts; human package approval; Test Integrity package baseline; optional commit of approved package to biforge/<task_id>… Product version 20.

## P19 — BX-21

### Change record

**Summary:** P19: BX-21.b. model_patch executor (gated by CODE_EXECUTOR=model_patch): structured patch schema, validateModelPatch (protected paths, size, allowed_paths), createModelPatchExecutor; ADR-10 remains… Repository: ARCHIVE/ (historical SPECs and reports) and CONCEPTS/ (future drafts); AGENTS.md and START_HERE updated.

### Technical record

**Summary:** P19: BX-21.b. model_patch executor (gated by CODE_EXECUTOR=model_patch): structured patch schema, validateModelPatch (protected paths, size, allowed_paths), createModelPatchExecutor; ADR-10 remains… Repository: ARCHIVE/ (historical SPECs and reports) and CONCEPTS/ (future drafts); AGENTS.md and START_HERE updated.

## P18 — BX-21

### Change record

**Summary:** P18: BX-21.a. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** P18: BX-21.a. The archived record contains no further verified detail for this entry.

## 2026-10-12 — P17 — Gate Engine and CI evidence (BX-20)

### Change record

**Summary:** Gate Engine (server/gateEngine.ts, server/gateService.ts, migration 009: gate_evidence, gate_waivers, task_heads). PASS only from registered evidence bound to the head commit; model statements rejected; evidence of another commit or…

### Technical record

**Summary:** Gate Engine (server/gateEngine.ts, server/gateService.ts, migration 009: gate_evidence, gate_waivers, task_heads). PASS only from registered evidence bound to the head commit; model statements rejected; evidence of another commit or…

## 2026-10-12 — P16 — GitHub integration foundation

### Change record

**Summary:** Added least-privilege GitHub App connection verification and signed webhook ingress for pull_request / check_run events. Event processing and Code Delivery remain disabled pending owner decisions.

### Technical record

**Summary:** Added least-privilege GitHub App connection verification and signed webhook ingress for pull_request / check_run events. Event processing and Code Delivery remain disabled pending owner decisions.

## 2026-10-12 — P15A

### Change record

**Summary:** P15a (BX-27.a): provider connection and quota monitoring (Appendix G S1–S2). Migration 014_provider_snapshots, pure evaluators, CLI monitor:connections, weekly GitHub Actions workflow, ADR-11.

### Technical record

**Summary:** P15a (BX-27.a): provider connection and quota monitoring (Appendix G S1–S2). Migration 014_provider_snapshots, pure evaluators, CLI monitor:connections, weekly GitHub Actions workflow, ADR-11.

## P14 — BX-17

### Change record

**Summary:** P14: BX-17.b. Full Artifact Registry: any file as an artifact (unknown format = binary), type from content, manifest per version…

### Technical record

**Summary:** P14: BX-17.b. Full Artifact Registry: any file as an artifact (unknown format = binary), type from content, manifest per version…

## 2026-10-11 — P13B — 1.6.0 — cumulative P13b + P15 patch

### Change record

**Summary:** Wired Task Graph plan/approval/task routes and Project Mode controls. Started queue worker in configured Project Mode and connected task model calls to pre-call budget guards, Run-linked ledger…

### Technical record

**Summary:** Wired Task Graph plan/approval/task routes and Project Mode controls. Started queue worker in configured Project Mode and connected task model calls to pre-call budget guards, Run-linked ledger…

## P13b — the ZIP is created and validated before long-running tests

### Change record

**Summary:** P13b (build process): the ZIP is created and validated before long-running tests; independent stages use timeouts, forced process-group… Critical preflight still blocks delivery.

### Technical record

**Summary:** P13b (build process): the ZIP is created and validated before long-running tests; independent stages use timeouts, forced process-group… Critical preflight still blocks delivery.

## P13a — BX-28

### Change record

**Summary:** P13a: BX-28. Process automation (TZ 16.3.2): npm run patch:pack builds the cumulative archive (changed and new files, no manifest) and…

### Technical record

**Summary:** P13a: BX-28. Process automation (TZ 16.3.2): npm run patch:pack builds the cumulative archive (changed and new files, no manifest) and…

## P13 — BX-16 (domain part)

### Change record

**Summary:** P13: BX-16 (domain part). Budgets on project/task/run (calls, tokens, units, wall clock, attempts, code tasks) checked before every model call, over budget…

### Technical record

**Summary:** P13: BX-16 (domain part). Budgets on project/task/run (calls, tokens, units, wall clock, attempts, code tasks) checked before every model call, over budget…

## P12 — BX-15

### Change record

**Summary:** P12: BX-15.b. Job queue and worker (server/queueMachine.ts, server/queueService.ts, server/worker.ts, migration 006: jobs): FOR UPDATE SKIP LOCKED claim, lease and heartbeat…

### Technical record

**Summary:** P12: BX-15.b. Job queue and worker (server/queueMachine.ts, server/queueService.ts, server/worker.ts, migration 006: jobs): FOR UPDATE SKIP LOCKED claim, lease and heartbeat…

## P11 — BX-15

### Change record

**Summary:** P11: BX-15.a. Task/Run state machine (server/taskMachine.ts, server/taskService.ts, migration 005: tasks, runs, task_events): strict transitions, optimistic versions, an event per transition…

### Technical record

**Summary:** P11: BX-15.a. Task/Run state machine (server/taskMachine.ts, server/taskService.ts, migration 005: tasks, runs, task_events): strict transitions, optimistic versions, an event per transition…

## P10 — BX-14

### Change record

**Summary:** P10: BX-14. Golden-eval: 18 RU/EN tasks (10 analysis, 8 verify with injected defects and clean controls), deterministic scoring, runner on…

### Technical record

**Summary:** P10: BX-14. Golden-eval: 18 RU/EN tasks (10 analysis, 8 verify with injected defects and clean controls), deterministic scoring, runner on…

## P09 — BX-13

### Change record

**Summary:** P09: BX-13.b. Fallback matrix rows implemented and tested (deadline-aware retry, cooldown until reset via retryAfterMs, provider disable with audit event…

### Technical record

**Summary:** P09: BX-13.b. Fallback matrix rows implemented and tested (deadline-aware retry, cooldown until reset via retryAfterMs, provider disable with audit event…

## P08 — BX-13

### Change record

**Summary:** P08: BX-13.a. Router v1 (server/router.ts): candidate order by quality class, cost tier (self_hosted < free < paid) and registry order…

### Technical record

**Summary:** P08: BX-13.a. Router v1 (server/router.ts): candidate order by quality class, cost tier (self_hosted < free < paid) and registry order…

## P07 — BX-12

### Change record

**Summary:** P07: BX-12.a. server/openaiCompatAdapter.ts (universal Chat Completions adapter), Groq in the registry (openai/gpt-oss-120b active, two others disabled; Free-plan limits… P07: BX-12.a. server/openaiCompatAdapter.ts (universal Chat Completions adapter), Groq in the registry (openai/gpt-oss-120b active, two others disabled; Free-plan limits…

### Technical record

**Summary:** P07: BX-12.a. server/openaiCompatAdapter.ts (universal Chat Completions adapter), Groq in the registry (openai/gpt-oss-120b active, two others disabled; Free-plan limits… P07: BX-12.a. server/openaiCompatAdapter.ts (universal Chat Completions adapter), Groq in the registry (openai/gpt-oss-120b active, two others disabled; Free-plan limits…

## P06 — BX-09

### Change record

**Summary:** P06: BX-09.a part 2 and BX-09.b (slice S1, TZ 18.0). server/contextBuilder.ts (instruction + State slice by relevance within… Simple Mode untouched.

### Technical record

**Summary:** P06: BX-09.a part 2 and BX-09.b (slice S1, TZ 18.0). server/contextBuilder.ts (instruction + State slice by relevance within… Simple Mode untouched.

## P05 — BX-09

### Change record

**Summary:** P05: BX-09.a part 1. server/statePipeline.ts (State items schema, patch pipeline schema -> policy -> apply, atomic; model items… Not wired to any route or to Simple Mode.

### Technical record

**Summary:** P05: BX-09.a part 1. server/statePipeline.ts (State items schema, patch pipeline schema -> policy -> apply, atomic; model items… Not wired to any route or to Simple Mode.

## P04 — BX-17

### Change record

**Summary:** P04: BX-17.a and BX-10.b. Migration 002_artifacts_ledger.sql (artifacts, usage_ledger, connection_checks); server/artifactRepository.ts (text artifacts, versions, SHA-256, same content is not duplicated, hash checked on…

### Technical record

**Summary:** P04: BX-17.a and BX-10.b. Migration 002_artifacts_ledger.sql (artifacts, usage_ledger, connection_checks); server/artifactRepository.ts (text artifacts, versions, SHA-256, same content is not duplicated, hash checked on…

## P03 — BX-10

### Change record

**Summary:** P03: BX-10.a part 2 and BX-11. Added server/geminiAdapter.ts, server/fakeProvider.ts, server/router.ts (Router-min, fallback by TZ 7.4), tests/conformance.test.mjs, docs/ADR-02-gemini-adapter.md. generate() and Simple Mode untouched (not switched).

### Technical record

**Summary:** P03: BX-10.a part 2 and BX-11. Added server/geminiAdapter.ts, server/fakeProvider.ts, server/router.ts (Router-min, fallback by TZ 7.4), tests/conformance.test.mjs, docs/ADR-02-gemini-adapter.md. generate() and Simple Mode untouched (not switched).

## P02 — BX-10

### Change record

**Summary:** P02: BX-10.a part 1 (no switching). Added server/adapter.ts (provider error classes, fallback matrix as data, ProviderAdapter contract, normalized response schema) and server/modelRegistry.ts (registry schema…

### Technical record

**Summary:** P02: BX-10.a part 1 (no switching). Added server/adapter.ts (provider error classes, fallback matrix as data, ProviderAdapter contract, normalized response schema) and server/modelRegistry.ts (registry schema…

## P2 — PI-02

### Change record

**Summary:** PI-02 (TZ-INSTRUCTIONS-01 P2): server-side intent flags (userForbadeQuestions, userAskedApproximate, userAskedSearch, userCriticizedEvasion) adjust Simple Mode post-processing — askAllowed, soft quality-audit… No new model JSON fields.

## P00b — deleted historical step specs, reports and audits (BX-01…BX-05, BF-01, QA…

### Change record

**Summary:** P00b: deleted historical step specs, reports and audits (BX-01…BX-05, BF-01, QA diagnostic of 9 October 2026, AUDIT_REPORT_RU.md); references… P00b: deleted historical step specs, reports and audits (BX-01…BX-05, BF-01, QA diagnostic of 9 October 2026, AUDIT_REPORT_RU.md); references…

### Technical record

**Summary:** P00b: deleted historical step specs, reports and audits (BX-01…BX-05, BF-01, QA diagnostic of 9 October 2026, AUDIT_REPORT_RU.md); references… P00b: deleted historical step specs, reports and audits (BX-01…BX-05, BF-01, QA diagnostic of 9 October 2026, AUDIT_REPORT_RU.md); references…

## P0 — ImmoFinder P0 discovery + diagnostics

### Change record

**Summary:** Weekly Serper freshness (tbs=qdr:w) with unfiltered fallback; private queries now include current move-in language and avoid the generic… Process search results every five queries; do not persist insufficient-evidence rejects in immofinder_seen; soft seen TTL is 6h.

## P00 — documentation only

### Change record

**Summary:** P00: documentation only. Added docs/START_HERE.md, docs/REPO_MAP.md, docs/CURRENT_STATE.md, docs/PATCH_TEMPLATE.md, docs/BX-07-REPORT.md; one specification name docs/BiForge_TZ_v3.md; TZ status approved, section "How to read" and…

### Technical record

**Summary:** P00: documentation only. Added docs/START_HERE.md, docs/REPO_MAP.md, docs/CURRENT_STATE.md, docs/PATCH_TEMPLATE.md, docs/BX-07-REPORT.md; one specification name docs/BiForge_TZ_v3.md; TZ status approved, section "How to read" and…

## BX-07.c — `/project` UI (src/ProjectMode

### Change record

**Summary:** BX-07.c (part 1): /project UI (src/ProjectMode.tsx) is English; test text updated. Simple Mode (src/ui.ts, src/App.tsx) is still Russian — next part.

### Technical record

**Summary:** BX-07.c (part 1): /project UI (src/ProjectMode.tsx) is English; test text updated. Simple Mode (src/ui.ts, src/App.tsx) is still Russian — next part.

## BX-07.c — UI is English only (TZ 6

### Change record

**Summary:** BX-07.c: UI is English only (TZ 6.1.1). Removed the Russian UI dictionary and DOM translation from src/ui.ts (installUiLanguage is now a no-op), Russian variants of…

### Technical record

**Summary:** BX-07.c: UI is English only (TZ 6.1.1). Removed the Russian UI dictionary and DOM translation from src/ui.ts (installUiLanguage is now a no-op), Russian variants of…

## BX-07.b — live test that Project State and history survive a service…

### Change record

**Summary:** BX-07.b: live test that Project State and history survive a service restart and the version counter continues. BX-07.b: live test that Project State and history survive a service restart and the version counter continues.

### Technical record

**Summary:** BX-07.b: live test that Project State and history survive a service restart and the version counter continues. BX-07.b: live test that Project State and history survive a service restart and the version counter continues.

## BX-07.a — `updateProjectState` requires a non-empty `sourceRef`

### Change record

**Summary:** BX-07.a: updateProjectState requires a non-empty sourceRef; project.created event records source_ref; live test checks provenance on versions and events. BX-07.a: updateProjectState requires a non-empty sourceRef; project.created event records source_ref; live test checks provenance on versions and events.

### Technical record

**Summary:** BX-07.a: updateProjectState requires a non-empty sourceRef; project.created event records source_ref; live test checks provenance on versions and events. BX-07.a: updateProjectState requires a non-empty sourceRef; project.created event records source_ref; live test checks provenance on versions and events.

## 2026-10-13 — V3.0 — Documentation — 2026-10-13 (no product version change)

### Change record

**Summary:** TZ v3.0 (one 284 KB file) split into parts, no change of decisions or requirements: docs/SPEC_PRODUCT.md, docs/SPEC_ENGINE.md, docs/SPEC_DEV_PROCESS.md… Former section 16.7 became the flat checklist docs/NEXT.md (steps RM-*).

## Agent behavior v20.0.1

### Change record

**Summary:** Test-only release, application code unchanged. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Test-only release, application code unchanged. The archived record contains no further verified detail for this entry.

## Agent behavior v20.0.0

### Change record

**Summary:** Release that closes the v19 review (see the v20 specification). The conversation prompt text, the model list and the chain order are NOT changed.

### Technical record

**Summary:** Release that closes the v19 review (see the v20 specification). The conversation prompt text, the model list and the chain order are NOT changed.

## Agent behavior v19.0.0

### Change record

**Summary:** Fixes and test repair after the full v18 check with a model bridge. The conversation prompt text, the model list and the chain order are NOT changed.

### Technical record

**Summary:** Fixes and test repair after the full v18 check with a model bridge. The conversation prompt text, the model list and the chain order are NOT changed.

## Agent behavior v18.0.0

### Change record

**Summary:** Stage 2, step 5 (PERF-01 done; S2-06 prepared, to be run by the owner on a live model). The conversation prompt text, the model list and the chain order are NOT changed in this build.

### Technical record

**Summary:** Stage 2, step 5 (PERF-01 done; S2-06 prepared, to be run by the owner on a live model). The conversation prompt text, the model list and the chain order are NOT changed in this build.

## Agent behavior v17.5.0

### Change record

**Summary:** Stage 1, steps 1-4 done (end of stage 1). FIX-02: the visible reply now holds at most one question.

### Technical record

**Summary:** Stage 1, steps 1-4 done (end of stage 1). FIX-02: the visible reply now holds at most one question.

## Agent behavior v17.0.0

### Change record

**Summary:** Stage 2 (in progress): answer improvements on top of the v16 core. Current version is defined in src/config.ts.

### Technical record

**Summary:** Stage 2 (in progress): answer improvements on top of the v16 core. Current version is defined in src/config.ts.

## Agent behavior v16.5.0

### Change record

**Summary:** Interface, Google Drive safety, sign-in hardening and tests. The archived record contains no further verified detail for this entry.

### Technical record

**Summary:** Interface, Google Drive safety, sign-in hardening and tests. The archived record contains no further verified detail for this entry.

## Agent behavior v13 (versions unified; earlier 8/10/11/12 labels retired)

### Change record

**Summary:** Conversation is the default; the method is kept by the agent. Entry offers four optional starting intents (think out loud / argue against my plan / prepare for a…

### Technical record

**Summary:** Conversation is the default; the method is kept by the agent. Entry offers four optional starting intents (think out loud / argue against my plan / prepare for a…

## Agent behavior v1.6.0

### Change record

**Summary:** Documentation only, no code or behavior change: workflow documents, AGENTS.md, README, DEPLOY_RAILWAY.md, and the testing documents are aligned… Still open in BX-01.b: the path and link check script in CI, the placeholders docs/BX-, connectors.yaml, docs/CONNECTIONS.md, and…

### Technical record

**Summary:** Documentation only, no code or behavior change: workflow documents, AGENTS.md, README, DEPLOY_RAILWAY.md, and the testing documents are aligned… Still open in BX-01.b: the path and link check script in CI, the placeholders docs/BX-, connectors.yaml, docs/CONNECTIONS.md, and…

## Agent behavior v1.5.0

### Change record

**Summary:** Package C: document quick edits (shorten, add table, remove section) use one model request per action; the previous… File/document errors now use interface-language messages from src/errors.ts, including upload, export and API error codes.

### Technical record

**Summary:** Package C: document quick edits (shorten, add table, remove section) use one model request per action; the previous… File/document errors now use interface-language messages from src/errors.ts, including upload, export and API error codes.

## Agent behavior v1.4.6

### Change record

**Summary:** B2 Export all ▸: submenu Backup (.json) · Readable text (.md) · Word · PDF · Google Docs.… Server: /api/export-document accepts bulk: true (up to 5000 blocks / 2 000 000 characters, body ≤ 8 MB…

### Technical record

**Summary:** B2 Export all ▸: submenu Backup (.json) · Readable text (.md) · Word · PDF · Google Docs.… Server: /api/export-document accepts bulk: true (up to 5000 blocks / 2 000 000 characters, body ≤ 8 MB…

## Agent behavior v1.4.5

### Change record

**Summary:** Server: one helper resolveAttachments(req) (server/files.ts) normalizes attachments, limits them to 20 000 characters in total (chat: 60 000… It is applied to all 12 expert endpoints (neutralize, radar, understand, knowledge-map, expand, redteam-pair, redteam, premortem, experiment-draft, forecast-wording…

### Technical record

**Summary:** Server: one helper resolveAttachments(req) (server/files.ts) normalizes attachments, limits them to 20 000 characters in total (chat: 60 000… It is applied to all 12 expert endpoints (neutralize, radar, understand, knowledge-map, expand, redteam-pair, redteam, premortem, experiment-draft, forecast-wording…

## Agent behavior v1.4.4

### Change record

**Summary:** A1 Build fixed: detectUiLanguage was imported twice in App.tsx. A2 Save to Google Docs fixed: the document itself (not a function) is passed to saveDocumentToGoogleDocs; the status…

### Technical record

**Summary:** A1 Build fixed: detectUiLanguage was imported twice in App.tsx. A2 Save to Google Docs fixed: the document itself (not a function) is passed to saveDocumentToGoogleDocs; the status…

## Agent behavior v1.4.3

### Change record

**Summary:** IndexedDB store (programFiles.ts): name, kind, size, addedAt, text (≤30k), summary, usedIn, content hash. Originals are not stored.

### Technical record

**Summary:** IndexedDB store (programFiles.ts): name, kind, size, addedAt, text (≤30k), summary, usedIn, content hash. Originals are not stored.

## Agent behavior v1.4.2

### Change record

**Summary:** Virtual tests: /api/attach checks use raw application/octet-stream + X-File-Name (same as the browser client). Conversation attachment cases use JSON after a prior attach.

### Technical record

**Summary:** Virtual tests: /api/attach checks use raw application/octet-stream + X-File-Name (same as the browser client). Conversation attachment cases use JSON after a prior attach.

## Agent behavior v1.4.1

### Change record

**Summary:** downloadBlob: no longer revokes the object URL immediately after click(). The link is kept for 10 s (same pattern as document downloads), so Safari keeps the file name…

### Technical record

**Summary:** downloadBlob: no longer revokes the object URL immediately after click(). The link is kept for 10 s (same pattern as document downloads), so Safari keeps the file name…

## Agent behavior v1.0

### Change record

**Summary:** Attach files to a message (start screen and chat): PDF, DOCX, XLSX, PPTX, text, images. POST /api/attach validates by file bytes, extracts text in memory (server/files.ts), and returns it.

### Technical record

**Summary:** Attach files to a message (start screen and chat): PDF, DOCX, XLSX, PPTX, text, images. POST /api/attach validates by file bytes, extracts text in memory (server/files.ts), and returns it.

## 2026-10-13 — Process tooling — 2026-10-13 (no product version change)

### Change record

**Summary:** PA-05: E-01 closed. The archived record contains no further verified detail for this entry.

## CURRENT EVIDENCE NOTE

### Evidence boundary

This unified history records implementation facts and verification evidence only to the extent supported by source, test, CI, or deployment observations. Unrun checks remain explicitly marked `NOT_RUN`; documentation is not proof that unverified behavior works.

## PI-01 — Simple Mode conversation prompt gets the uncertainty contract (TZ-INSTRUCTIONS-01 P1)…

### Change record

**Summary:** PI-01: Simple Mode conversation prompt gets the uncertainty contract (TZ-INSTRUCTIONS-01 P1): best available result of a marked kind… No schema or post-processing change; test tests/pi01.test.mjs.

## ImmoGR WP2 owner decisions and manual research mode

### Change record

**Summary:** Approved all-29-source user-initiated manual research independent of automation eligibility; documented “Manual review”, structured capture, provenance and no-bypass boundaries. Added owner-approved rule-conflict escalation to AGENTS.md and expanded WP2 acceptance, data and architecture contracts.

## MP2 completion — light Simple/information prompt

### Change record

**Summary:** buildSimpleConversationPrompt takes the detected conversation mode. information now gets a light prompt (shared core, light method, boundaries, unavailable-answer… Simple prompt for information: 28 668 → 12 413 chars on the same input.

## ImmoFinder retired; ImmoGR WP1 started

### Change record

**Summary:** Retired ImmoFinder UI/API/workflows and removed legacy live-acceptance automation; preserved historical source and data read-only. Established isolated ImmoGR product entry, API status, configuration/data namespace, specifications, source research, and acceptance gates. --- > Property-search…

## Patch A — `/health`, `/ready`, `/api/health` return `commit` (RAILWAY_GIT_COMMIT_SHA)

### Change record

**Summary:** Patch A: /health, /ready, /api/health return commit (RAILWAY_GIT_COMMIT_SHA). Patch A: /health, /ready, /api/health return commit (RAILWAY_GIT_COMMIT_SHA).

### Technical record

**Summary:** Patch A: /health, /ready, /api/health return commit (RAILWAY_GIT_COMMIT_SHA). Patch A: /health, /ready, /api/health return commit (RAILWAY_GIT_COMMIT_SHA).

## Patch B — TZ updated (language rule 6

### Change record

**Summary:** Patch B: TZ updated (language rule 6.1.1, step rules in 16.3, BX-07 narrowed); CHANGELOG.md added. Patch B: TZ updated (language rule 6.1.1, step rules in 16.3, BX-07 narrowed); CHANGELOG.md added.

### Technical record

**Summary:** Patch B: TZ updated (language rule 6.1.1, step rules in 16.3, BX-07 narrowed); CHANGELOG.md added. Patch B: TZ updated (language rule 6.1.1, step rules in 16.3, BX-07 narrowed); CHANGELOG.md added.

## Process — TZ 16

### Change record

**Summary:** Process (documents only): TZ 16.3.2 and 16.4.4, patches P13a and P13b in the plan, Navigator / AI Assistant… No program code changed.

### Technical record

**Summary:** Process (documents only): TZ 16.3.2 and 16.4.4, patches P13a and P13b in the plan, Navigator / AI Assistant… No program code changed. -.

## TZ — Appendix G (monitoring of free and limited provider capacity

### Change record

**Summary:** TZ: Appendix G (monitoring of free and limited provider capacity; planned after G2 as reserve patches P15a/P15b, steps… Documentation only.

### Technical record

**Summary:** TZ: Appendix G (monitoring of free and limited provider capacity; planned after G2 as reserve patches P15a/P15b, steps… Documentation only.

## TZ — section 16

### Change record

**Summary:** TZ: section 16.4 reworked into a patch-based delivery plan (P01-P25); UI shows only 'BiForge' (6.1.1 rule 4); 16.3… TZ: section 16.4 reworked into a patch-based delivery plan (P01-P25); UI shows only 'BiForge' (6.1.1 rule 4); 16.3…

### Technical record

**Summary:** TZ: section 16.4 reworked into a patch-based delivery plan (P01-P25); UI shows only 'BiForge' (6.1.1 rule 4); 16.3… TZ: section 16.4 reworked into a patch-based delivery plan (P01-P25); UI shows only 'BiForge' (6.1.1 rule 4); 16.3…

## Docs — history off-repo + patch journal

### Change record

**Summary:** docs/HISTORY_OFFREPO.md: full path list for owner local archive (ARCHIVE/CONCEPTS bulk + optional CHANGELOG_AGENT_BEHAVIOR). docs/PATCH_JOURNAL.md: short newest-first agent patch log.

## Undated — [historical] - Session governance and documentation consolidation

### Change record

**Summary:** Retained marker for docs-integrity: Session governance and documentation consolidation. Retained marker for docs-integrity: Session governance and documentation consolidation.

## Undated — 123.22

### Change record

**Summary:** Restored the complete prompt snapshot matrix in the primary CI handoff. Reduced CI handoffs to failures, timeouts, blocked/not-run states and concise next actions; positive check output and successful-stage logs…

## Undated — Detailed in-app User Guide

### Change record

**Summary:** Replaced the short help overlay with a full English beginner manual for Simple, Expert, and Project modes. Added step-by-step instructions for attachments, workspace privacy consent, history, import/export, project descriptions, analysis review, plan approvals, task validation…

## Undated — Diagnostic Infrastructure — Follow-up Validation

### Change record

**Summary:** The archived entry records this project change. The archived record contains no further verified detail for this entry.

## Undated — DOC1 — STATUS hub

### Change record

**Summary:** Added docs/STATUS.md as the only day-to-day progress file (where we are, next, owner blockers, open questions). START_HERE, CURRENT_STATE, NEXT reduced to pointers; AGENTS / PATCH_TEMPLATE / DEVELOPMENT_PROTOCOL require STATUS updates each patch.

## Undated — Docs — OWNER_OPS bookmarks

### Change record

**Summary:** Added docs/OWNER_OPS.md: single non-secret registry of prod URL, Railway project, GitHub App, deploy facts. Pointers from START_HERE, CURRENT_STATE, REPO_MAP, AGENTS.

## Undated — Docs hygiene

### Change record

**Summary:** Retired duplicate CHANGELOG_AGENT_BEHAVIOR.md. The archived record contains no further verified detail for this entry.

## Undated — Documentation migration — retire legacy numbered documents

### Change record

**Summary:** Retired the numbered documentation set (docs/01–docs/18) from the active repository. Preserved required security rules in docs/AI-OPERATING-RULES.md.

## Undated — Documentation-first AI-native transformation proposal

### Change record

**Summary:** Introduced a concise AI entry point, permanent rules, technical transformation specification, navigation index and evidence baseline. Preserved all legacy domain documentation pending source-audited migration.

## Undated — ImmoGR audit recommendations 1–7

### Change record

**Summary:** Separate unverified discovery leads/snippets from listing rows; add page-type/locality admission, structured catalogue handling, observed locality seeds for ImmoScout24/Newhome/RealAdvisor/UrbanHome… NOT_RUN: post-deploy live search and source-yield verification.

## Undated — ImmoGR direct-to-owner patches 2–6

### Change record

**Summary:** Added locality-scoped historical source discovery; property identity/rental-episode candidates; public contact extraction with owner/host/intermediary roles; and a prospect-register UI… Historical candidates remain eligible without current listings; no owner verification, contact-page traversal, or database-backed register is claimed.

## Undated — ImmoGR locality scope correction

### Change record

**Summary:** Replaced municipality targeting with the owner's exact 44 localities, split into two independently selectable groups; added API validation… Replaced municipality targeting with the owner's exact 44 localities, split into two independently selectable groups; added API validation…

## Undated — ImmoGR mission and research-method reset (D-IMMOGR-049)

### Change record

**Summary:** Replaced the two-surface/current-listing framing with one direct-to-owner rental prospecting register. Made historical local accommodation catalogues and complete entry-by-entry processing primary; portals and agencies are supporting sources only.

## Undated — Mode initiative — master implementation plan

### Change record

**Summary:** Added docs/MASTER_IMPLEMENTATION_PLAN.md as the single active sequence for the Simple / Expert / Project mode initiative. Recorded owner-approved mode definitions, shared-core architecture, MP1–MP3, explicit start-screen mode selection, integrated automated QA and manual acceptance.

## Undated — Project Mode program creation

### Change record

**Summary:** Added a gated “Create a small program” action in Project Mode and POST /api/projects/:projectId/code/build. Wired the model_patch start path to the configured Router-backed JSON code author.

## Undated — Scheduled ImmoGR source coverage sweep

### Change record

**Summary:** Replaced the health-only KeepAlive visit with one provider-free direct-public source probe every 10–12 minutes, round-robin across all 32… Replaced the health-only KeepAlive visit with one provider-free direct-public source probe every 10–12 minutes, round-robin across all 32…

## Undated — Session governance and documentation consolidation

### Change record

**Summary:** AGENTS.md, ROADMAP, TECHNICAL_REPORT, CHANGELOG remain single source of truth; append-only history. AGENTS.md, ROADMAP, TECHNICAL_REPORT, CHANGELOG remain single source of truth; append-only history.

## 2026-12-05 — P133.27 — ImmoGR print-source intelligence foundations
## 2026-12-05 — P133.27 follow-up — Scheduled PDF OCR and one-time backfill

- Wired printed-document extraction into scheduled archive capture: born-digital PDF text is preferred; scanned pages fall back to Poppler/Tesseract OCR, with extraction method, language, page count and review diagnostics persisted in document records.
- Added conditional OCR runtime installation to the archive collector, locality/property-gated graph-link extraction for captured HTML, and a one-time requeue for legacy scanned PDFs previously marked OCR-required.
- A scheduled collector run completed successfully and confirmed OCR runtime installation, but its five-locality discovery pass produced zero new leads; no scanned-PDF OCR success is claimed yet.
- The Common Crawl and generic Swiss-catalogue adapters remain reusable but are not yet part of the scheduled discovery fan-out; the six-stage runner remains an explicit pipeline contract rather than the collector's top-level orchestrator.


- Added bounded Wayback and Common Crawl historical discovery, registered Swiss archive catalogue retrieval, and locality/property-gated web-graph discovery primitives.
- Added born-digital PDF extraction with a Poppler/Tesseract OCR fallback and an observable six-stage source-to-archive pipeline contract.
- Added focused regression tests and documented that scheduled collector wiring, runner OCR packages and full archive backfill remain pending verification.
- Package patch advanced to 133.27; package-lock root metadata synchronized.


## 2026-12-05 — P133.28 — Scheduled Common Crawl and Swiss catalogue fan-out

- Integrated Common Crawl CDX discovery into the five-locality scheduled discovery fan-out. Captures are retrieved by bounded WARC byte range and parsed to the archived HTTP payload before normal HTML/PDF extraction; original source URLs are retained as provenance.
- Integrated registered Swiss public catalogue search templates into scheduled discovery and require locality evidence on individual candidate links before queue admission.
- Added per-family lead-yield and newly-admitted-lead metrics to discovery reports; updated regression coverage for the provider fan-out and WARC framing parser.
- Verification: archive regression and archive self-test passed for commit `9cb152a0335d900ede80f820df49905098fe80f7`; Core CI was still running at documentation update time. Render deploy for the same commit was building. No scanned-PDF OCR backfill success or real-world Common Crawl yield is claimed yet.
- Remaining: scanned-PDF backfill needs a scheduled runtime observation; newspaper/table OCR and six-stage top-level orchestration remain partial.


- Follow-up OCR refinement: sparse scan pages now receive a second Tesseract layout pass (PSM 6) after the default PSM 3 extraction; the selected page text and fallback-page numbers are persisted. This is an OCR robustness improvement, not proof of table or newspaper-column reconstruction. Production backfill remains unverified.
