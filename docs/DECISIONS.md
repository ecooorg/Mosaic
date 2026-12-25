## D-2026-12-15-01 — Mosaic infrastructure boundary and migration direction

**Owner-approved project direction (2026-12-15):** Mosaic replaces only the always-required Render and Neon infrastructure. GitHub is the only permanently required platform. Gemini, OpenAI-compatible providers, Groq, Serper, search, weather, Google Drive, and other existing integrations remain available on demand. The three user-facing agents remain Chat, Expert, and Architect; ImmoGR remains a product module, not a fourth agent.

**Architecture direction:** retain React + Vite as a static browser application; publish through GitHub Pages using GitHub Actions; use Actions as bounded event-driven jobs rather than a continuously running web server; replace PostgreSQL with a GitHub-native persistence contract only after data classes, concurrency, locking, privacy, retention, and recovery have been tested. Do not expose model-provider secrets or privileged GitHub credentials to the browser.

**Security gate:** Mosaic is currently a public repository. Public Issues, commits, artifacts, and repository files must not be used for private conversations, personal project state, or secrets. A static browser app cannot securely hold a GitHub App client secret. GitHub's current guidance prefers authorization-code flow with PKCE for browser applications and warns against enabling device flow without a constrained use case. No production authentication or private-state persistence design is approved until repository visibility and the authorization model are resolved.

**Execution boundary:** no Render/Neon production changes, repository visibility changes, billing changes, or cutover are made during migration preparation. The old `ecooorg/bf` remains the control copy.

---

## D-2026-12-05-01 — Branch/PR default when main auto-deploys (SUPERSEDED)

This was the temporary default adopted during the documentation audit. It is superseded by D-2026-12-05-02 below. Retained as historical decision context only.

## D-2026-12-25-01 — The single-pass build is the default again

**Owner (2026-12-25).** `ARCHITECT_STAGED_BUILDER=off`: new programs are built with one model answer. On five small programs the staged builder passed 30 of 32 checks against 32 of 32 and took longer (`docs/EXPERIMENTS.md`). The staged builder stays in the repository, and only the comparison run can select it. Turning it on again waits for a comparison on large programs. Supersedes point 1 of D-2026-12-24-07 as the default.

## D-2026-12-24-07 — Staged builder connected to the Worker

**Owner (2026-12-24).** `appBuilder/` is connected, not removed. How it runs:

1. New browser programs go through the staged builder: request, specification, file plan, files one by one, static checks, bounded repairs. Continuations, goals that need a server or another language, and goals the builder cannot finish use the earlier single-pass build. `ARCHITECT_STAGED_BUILDER=off` turns the staged path off without a code change.
2. The queue runs one message at a time, so a build hands the queue back after about five minutes of writing files and continues later. Finished files are kept in R2 and are not generated again.
3. The best outcome stays `PARTIAL`: the Worker has no browser, so nothing proves that the program runs. The report lists the checks that ran.
4. A run that the platform killed is not repeated; the build falls back to the single pass.
5. The plan and every file are written from the specification and the verbatim request; the request wins where they differ (1.5.1, see `docs/EXPERIMENTS.md`).

## D-2026-12-24-06 — Task worker in Mosaic-data retired

**Owner (2026-12-24).** The GitHub Actions task worker (pinned to an old Mosaic commit, last task 2026-12-16), its recovery schedule and its tests are removed from `ecooorg/Mosaic-data`. The parts that only served it go with it: the `/runtime` preview page, its client modules and the task-upload route of the authorization broker. User task records in `users/` are kept.

## D-2026-12-24-05 — SemVer as in Aether; numbering restarts at 1.3.3

**Owner (2026-12-24).** Mosaic follows the Aether version standard: SemVer 2.0.0 in the root `VERSION` file, no second version in npm manifests, deliberate changes, automation that only validates. `133.155.1` is renumbered to `1.3.3`; the next delivery is `1.4.0`. Supersedes the numbering part of D-2026-12-24-01 and D-2026-12-05-02. Rules: `AGENTS.md` §9.1.

## D-2026-12-24-04 — Source policy restored in the Worker

**Observed (2026-12-24).** Decision D-2026-11-04-02 was enforced only by the retired Express server; the deployed Worker did not apply it. **Fix:** the Worker filters every web-search result through `server/sourcePolicy.ts` and `config/source-policy.json` before evidence is built; a test covers zones, listed hosts and look-alike names. The decision itself is unchanged.

## D-2026-12-24-03 — Retired runtime, workflows and legacy resources

**Owner (2026-12-24).**

1. The Express server, its PostgreSQL schema and migrations, unused modules and the tests and scripts that covered only them are removed. `npm run dev` starts the Vite client.
2. Six workflows that never ran are removed. The manual ZIP import workflow stays.
3. The legacy Cloudflare Worker `biforge` and the leftover restore-rehearsal bucket are deleted.
4. `strictNullChecks` is enabled. Dependencies are updated within their current major versions; a new major version is a separate delivery.
5. The full history of `ROADMAP.md`, `EXPERIMENTS.md` and `USER_VALUE_EVALUATION.md` moves to `ecooorg/Mosaic-data` `archive/`; the repository keeps short current versions.
6. No retention limit for logs and backups yet. Revisit when `Mosaic-data` reaches about 500 MB.

The staged builder core `appBuilder/` was left undecided here; see D-2026-12-24-07.

## D-2026-12-24-02 — Shorter AGENTS.md and retired documents

**Owner (2026-12-24).** AGENTS.md is shortened without dropping requirements and is generated from `config/agents/`. Outdated documents (two audits, the C127 plan, the migration plan, the autonomy policy, two retired ImmoGR notes, README_BF) are moved unchanged to `ecooorg/Mosaic-data` `archive/`.

## D-2026-12-24-01 — One VERSION file, no CHANGELOG, archived run logs

**Owner (2026-12-24).** The version lives only in the root `VERSION` file; CHANGELOG.md is no longer maintained and is archived in `ecooorg/Mosaic-data` `archive/`; workflow run logs are kept in `Mosaic-data/logs/`. Supersedes the version and CHANGELOG parts of D-2026-12-05-02.

## D-2026-12-05-02 — Direct-to-main development and mandatory product patch record

**Latest explicit Owner instruction (2026-12-05).** Develop directly on GitHub `main`; do not create branches, forks, pull requests or draft PRs. Ordinary Render Auto-Deploy resulting from product-code commits to `main` is accepted under this standing instruction. For every product-code change, increment `package.json` `patch` by exactly one 0.1 step in the repository's patch sequence, keep the cycle-major `version`, synchronize root `package-lock.json` version/patch metadata, and add a matching CHANGELOG.md entry in the same commit. Documentation-only/data-only changes do not require a version bump unless the Owner explicitly requests one or the release contract changes. Destructive data operations, security/access-control changes, billing and production-infrastructure changes remain separate high-impact actions requiring explicit authorization.

## D-2026-11-27-01 — ImmoFinder retirement and ImmoGR replacement

**Owner decision (2026-11-27):** Stop and permanently archive ImmoFinder. Do not continue its roadmap, reports, source logic, UI, API, scheduled work, or database writes. Build ImmoGR from a clean codebase with independent configuration, data, search processes, UI, API, and tests; use prior work only for abstract lessons documented in IMMOGR_KNOWLEDGE_EXTRACTION.md. All property-search decisions from this date forward are recorded in IMMOGR_DECISIONS.md. Preserve legacy source and records as read-only history.

> **Property-search status — owner decision 2026-11-27:** ImmoFinder is permanently retired and must not be run, developed, or used. Any ImmoFinder material below is historical archive only: it is not a current requirement, roadmap, technical instruction, or source of decisions. ImmoGR is the sole active property-search project; its current authority is the docs/IMMOGR_*.md document set.

## D-2026-11-26-01 — Connected tools and direct-main execution

**Owner direction (2026-11-26):** When a suitable connected plugin/connector is available, the Assistant executes the Owner's requested work directly through it; repository changes go straight to `main` without branches or PRs when specified. This does not waive §8 authorization, security, secret-handling or evidence gates.

**Effect:** Binding execution rule added to `AGENTS.md`; push, CI, deploy and live acceptance remain separately verified.

## D-2026-11-25-03 — C131 execution without an owner-labelled Gold Set

**Owner direction (2026-11-25):** The Navigator confirms that no 60-record Gold Set or further owner-supplied labels will be provided and directs autonomous completion of WP0–WP7 using repository data and documented evidence.

**Execution amendment:** Do not block implementation on owner-labelled Gold data and do not fabricate labels. WP1 evidence is the existing real run/event diagnostics, saved public-page evidence already retained in tests, source/reference inventories, and deterministic provider-free contract tests. Report operational funnel and invariant results only; do not claim precision, recall, false-positive rate, or owner-confirmed quality without independent labels. Preserve historical diagnostic reports and logs read-only. Encrypted ImmoFinder listing snapshots are retired and must not be republished or retained in the active branch; do not infer historical contents without authorized access.

**Acceptance boundary:** WP3/WP4 changes require offline invariant tests and saved-page evidence checks. CI is not live user value. WP7 remains conditional on a measured live recall gap; if none is observable, record NOT_TRIGGERED rather than inventing one. This decision supersedes only the Gold Set dependency and owner-input questions; R1–R14, privacy, budget and no-auto-send rules remain binding.

## D-2026-11-25-02 — Navigator delegation for C131 execution

**Decision authority:** Navigator explicitly delegated all intermediate WP0–WP7 decisions to the coding session and stated the target outcome: after deployment, a manual ImmoFinder search should return at least several real, high-quality listings. This authorizes resolving the previously open C131 choices for implementation, without fabricating owner labels or claiming production evidence.

**Working decisions:** Prioritize `tourist_owner` then `direct_offer`; keep `rooms_unknown` out of L1 (no bedroom-count estimate); use a three-source bounded pilot (HappyHoliday, Tutti, Homegate); target three L2 records per run as a planning target; retain Serper only as secondary discovery capped at 20 queries/run; disable repeated contact enrichment by default. Platform message forms are contact routes, not proof that the advertiser is a private owner. Keep existing agency/aggregator exclusions, but do not reject direct-host platforms as a class.

**Evidence boundary:** These decisions do not create Gold Set labels. R9 tier-1 admission still requires ≥5 saved real page fixtures and a measured fetcher pilot per source. Live acceptance requires deployment and owner review of real results; code CI is not user-value proof.

---

## D-2026-11-25-01 — C131 ImmoFinder search constitution

**Owner decision (2026-11-25):** Navigator explicitly approved R1–R14 in `ROADMAP.md`. This supersedes conflicting P129–P130 “current long-term listing” and mandatory price/month/date/contact admission wording. The canonical constitution and acceptance thresholds are in `TECHNICAL_SPECIFICATION.md`; `docs/ARCHITECTURE.md` points to that source.

**Boundaries:** approval does not label the ≥60-record holdout, choose source tiers or volume/cost targets, resolve the five open questions in the roadmap, authorize automatic letter sending, or establish production/live acceptance. Existing stop-list and runtime behavior remain unchanged pending measured WP1/WP2 and explicit resolution of open inputs.

**Effect:** WP0 owner approval recorded; implementation and all live outcomes remain NOT_RUN until their stated evidence exists.

---

## D-2026-11-15-01 — ImmoFinder GR: in-repo TypeScript module, Postgres, no Python

**Owner decision (2026-11-15), spec v128.** A separate module (button on the home screen, own workspace; not Simple/Expert/Architect and not a fourth agent: `BIO-001` is unchanged). Implemented as `server/immofinder/` inside the existing Express/Postgres/Gemini stack; reuses auth, Gemini key pool, budgets and the job queue; no Python service, no isolated sub-agent context. Postgres is the source of truth; Google Drive and Telegram are outputs. Letters are drafts only and are never sent. Owner accepted: scraping niche catalogues politely, cold outreach by the owner from drafts, storing only contact-relevant personal data, deferring Apify/Airbnb and Facebook to a later phase. Hosts with several objects are kept. Client workspace and Drive client stay (D-2026-11-05-01).

## D-2026-11-04-02 — Source policy: no Russian or Belarusian authority-controlled domains in evidence

> **Retired documentation paths (P126.20+):** Mentions of cycle/audit reports (C12x_*, WEB_SEARCH_REMEDIATION, INFORMATION_QUALITY_WORKFLOW, RENDER_ENV_CONTRACT, old MODEL_* inventory files) are historical. Current authority is the AGENTS.md Single-source-of-truth map and the remaining canonical docs/ files.


**Owner decision (2026-11-04).** Search evidence must not come from domains controlled by the authorities of Russia or Belarus: the country-code zones `.ru`, `.su`, `.xn--p1ai`, `.by`, `.xn--90ais`, other top-level domains whose registry operator is a Russian or Belarusian entity (to be verified against the IANA database), and listed state-controlled hosts outside those zones (starting from the EU broadcasting-ban list, Regulation (EU) 833/2014 Annex XV). The owner is Ukrainian and lives in Switzerland and wants no Russian or Belarusian state sources.

**Implementation rules:** the lists are versioned configuration data, not code constants, so the product stays free of hard-coded country defaults (`AGENTS.md` §1); URL hosts are matched in Punycode form including subdomains; filtering happens before the digest and before page fetches; diagnostics keep counts only; an empty result after filtering is reported honestly. Whether an explicit user request may bypass the filter is open (O1); default is no bypass. Scope and acceptance: answer-quality programme under ROADMAP / TECHNICAL_SPECIFICATION (C125).

**Effect:** planned for C125; nothing in this decision is implemented yet. The trusted-source list of P124.39 is unchanged.

**Status (P125.1):** implemented for groups A and C (`config/source-policy.json`, server/sourcePolicy.ts); group B stays disabled until verified; open question O1 unchanged (default: no bypass).

**Status (P125.2):** owner decision 2026-11-04: group B is applied by default as well, as data in `config/source-policy.json` (zones `rus`, `moscow`, `tatar` and the Punycode forms of the Cyrillic zones for "Russia" (rus), "Moscow" and "children"), even though the list is not reconciled with the IANA root zone database or EUR-Lex (`NOT_VERIFIED`). The reconciliation stays open and only adds or removes data entries. The P125.1 status above is history.

---

## D-2026-11-05-01 — Client workspace and Google Drive are keep

**Owner clarification (2026-11-05).**

1. **Google Drive** is used for **backup and saving files**. Status: **keep**. Do not propose removal or freeze in routine documentation/script cleanups.
2. **Client workspace** (`src/workspace/`, `WorkspacePanel`) is the **browser-local file workspace** (ingest, IndexedDB, agent attachments, ChangeSet apply/export) for Simple, Expert, and Project. Status: **keep**. Analysis of call sites confirmed active use from `src/App.tsx` and `src/ProjectMode.tsx`; it is not dead code.
3. Drive and workspace are **complementary**, not duplicates. Workspace ≠ Drive; server Architect ZIP delivery ≠ workspace export.
4. Any future change of status (freeze/retire) requires an explicit Navigator decision recorded here; assistants must not reopen “is Drive/workspace needed?” as a cleanup task.

**Effect:** `AGENTS.md` Single-source-of-truth map and Client file systems binding; landmarks in `docs/ARCHITECTURE.md` and `docs/DATA_AND_ARTIFACTS.md`.

---

## D-2026-11-04-01 — Answer quality is cycle C125, separate from carousel and operations work

**Owner decision (2026-11-04).** Improving the quality of model answers (query fidelity, source policy, workflow and diagnostics quality) is a new cycle, C125, and is not part of model-carousel, key-pool, provider-routing or operations work. C124 closes with patch 124.40. C125 uses product version `125` and patches `125.1`–`125.99`.

**Effect:** `ROADMAP.md` carries the approved scope; the first C125 session still reconstructs state and chooses its task from current gaps (`AGENTS.md` §4).

---

## D-2026-11-03-04 — Universal, cross-domain retrieval and regression criteria

**Owner direction (2026-11-03):** BiForge is a universal agent, not a domain-specialized agent. Search-context recovery and retrieval validation must be domain-neutral. Weather may appear as one regression example but must not dominate the test corpus or dictate architecture.

**Implementation rules:**
1. A recognizable follow-up may inherit context only from the immediately preceding user task when that task represents live/current information or an explicit lookup. An intervening unrelated user turn breaks the carry-over.
2. A deterministic planner fallback must preserve the resolved task and named entities when the planner model is unavailable, without bypassing privacy rules.
3. Retrieved evidence is assessed against the resolved query/topic and named entities. Numeric evidence is required only when the task asks for numeric, temporal, price/rate, measurement or comparable values.
4. Regression tests assert general invariants across unrelated domains, not fixed model wording or a single domain's answers.

**Effect:** P124.35 implements the first slice and records deterministic evidence. Live provider quality and deployed user outcomes remain `NOT_RUN` until verified.

---

# Active Decisions

## D-2026-11-03-03  Gemini keys are ten separate projects of ten scientists

**Fact and rule (owner, 2026-11-03).** The ten `GEMINI_API_KEY` keys belong to ten different Google projects owned by ten different scientists of one organization. The same holds for any key carousel built later for another provider: each key there is a separate project of a different scientist, not several keys of one project.

**Effect:** supersedes the K-1 inference of one shared quota; key-pool code makes no shared-quota assumption; the former security and privacy document was removed by the Owner on 2026-12-22.

---

## D-2026-11-03-02 — Locale rule: Switzerland now, never country-bound

**Locale rule (owner, 2026-11-03).** At present the developers and users are in Switzerland and metric units are used (°C, km, kg, CHF unless stated otherwise). The product MUST NOT be tied to Switzerland or to the United States: no country, city, host, currency or unit is hard-coded as a default in code or prompts. The deployment's home country is configuration (`WEB_SEARCH_DEFAULT_COUNTRY`, ISO alpha-2, e.g. `CH`), used only when a request names no place; a place named by the user always wins (country from the search plan / source domain), and units follow the place's country (`unitsForCountry`). Tests and examples must not assume one country.

**Effect:** `AGENTS.md` §1 carries the rule; P124.27 adds `WEB_SEARCH_DEFAULT_COUNTRY` and removes the implicit `us` bias where a deployment default is set (`us` remains only the neutral last resort when nothing is configured).

---

## D-2026-11-03-01 — C124: web-search live-data remediation programme

**Decision (owner-directed, 2026-11-03):**
1. The web-search live-data remediation programme is accepted as the owner-approved scope for fixing live-data answers (`BIO-002`). Sessions still reconstruct state and re-evaluate (`AGENTS.md` §4); this decision is not a next-session assignment file.
2. Pipeline is the single production Conversational path. Direct mode is neither removed nor default; its key rotation and Serper-then-Gemini fallback move into the pipeline.
3. A unified Gemini key pool precedes an LLM search planner; deterministic heuristics remain as fallback.
4. Diagnostics export non-secret configuration in full and secrets only as set/length/short fingerprint.
5. No static foreign-place or host lists; country comes from geocoding, source domain, and search-provider country parameters.
6. The Groq verifier becomes opt-in. Weather connectors (Open-Meteo, MET Norway) are non-commercial only, disabled by default, attributed, and labelled as model data. A second SERP provider is configured through `SEARCH_CAROUSEL`; the key lives only in the hosting environment.
7. `TECHNICAL_SPECIFICATION.md` (search opt-in vs default) changes only after separate owner approval.
8. Patch identity: documentation patch P124.22; code packages P124.23–P124.31 (no `.0` patch component).

**Effect:** `ROADMAP.md` carries the work programme; each patch records evidence labels honestly; live acceptance stays `NOT_RUN` until executed.

---

## D-2026-11-01-01 — C124: BiForge as an engineering intermediary, not a substitute LLM

**Decision (owner-directed):**
1. C124 is approved as the active development cycle, titled Instruction Optimization; product version advances to 124.
2. External LLMs provide substantive understanding, reasoning, and answer composition. BiForge provides engineering mediation: request/context transfer, model/tool routing, session integrity, execution/recovery, deterministic validation, and faithful result delivery.
3. Audit every instruction source and output transformation before broad cleanup. Classify each item by engineering control, integrity validation, model-substitution behavior, hard-coded special case, or necessary model communication.
4. Remove or redesign unnecessary fixed reasoning recipes, canned substantive answers, brittle phrase/entity lists, and transformations that replace or degrade model output.
5. Retain concise task framing, relevant context, safety constraints, tool instructions, and structured output contracts where they serve a demonstrable purpose.
6. Preserve model-provided facts and qualifications; do not fabricate or silently discard information. Distinguish unverified model output from verified facts rather than deleting it solely because BiForge cannot verify it.
7. Prefer deterministic code and tests for mechanical controls. Do not use prompt prose as a substitute for enforceable engineering logic.
8. Require source-to-output integrity tests and representative model-backed evaluation; report mocks, local tests, hosted CI, live model evidence, and user outcomes separately.
9. This decision does not authorize unrelated product, provider, security, or workflow changes. Normative user-outcome changes require separate owner approval.

**Normative detail:** current contract in `TECHNICAL_SPECIFICATION.md`; plan in `ROADMAP.md`.

**Effect:** P124.0.1 establishes the documentation mandate. P124.0.2 consolidates the baseline and repairs CI regressions. P124.1 completes the static source inventory. P124.2 removes duplicated model-directed reasoning choreography and novelty-only retries from Simple/Expert dialogue, restores factual-mode routing for Expert, and preserves model-written questions. P124.3 extends cleanup to Expert staged prompts and visible-output fidelity. P124.4 refines Architect project analysis and App Builder prompt/recovery behavior while retaining schemas, validation and completion contracts. Hosted CI and live/model-backed evaluation remain separate and NOT_RUN until evidenced.

---

## D-2026-10-31-03 — Launch C122: Expert Mode Reliability, Intelligence Quality & Decision Engineering

**Decision (owner-directed via BiForge-Cycle-C122 technical specification):**
1. Development cycle C122 is approved and becomes the active programme. Product version advances to 122.
2. Primary target is Expert Mode. The four patches are P122.1 (State Integrity & Persistence), P122.2 (Analytical Reliability & Evidence Integrity), P122.3 (Execution Reliability & Workflow Continuity), P122.4 (Decision Quality, User Experience & Final Validation).
3. Architect development is frozen for the duration of C122. The selected legacy Architect remains operational; no feature work, prompt changes, or parallel Lab development.
4. Conversational Mode is out of scope for C122. Shared components may be touched only when strictly necessary for Expert reliability and with demonstrated backward compatibility.
5. Existing architecture is preserved unless a demonstrated defect requires change. Refactoring is incremental, evidence-based, and minimal.
6. Every C122 patch must eliminate a demonstrated defect, improve a measurable Expert capability, improve reliability/integrity of expert data or conclusions, improve the user's ability to complete a decision process, or provide evidence that an existing capability works under realistic conditions.
7. Documentation integration: C122 mandate content is distributed into TECHNICAL_SPECIFICATION.md (normative contract and requirements), ROADMAP.md (control section and sequence), this file (decision record), TESTING_AND_ACCEPTANCE.md, USER_VALUE_EVALUATION.md, and CHANGELOG.md as applicable. No new top-level documentation files.
8. Delivery remains minimal-diff ZIPs of only changed/added repository files; AGENTS.md Hard Gates apply.
9. C122 is not complete after four technical patches if real analytical results remain mediocre. Both deterministic tests and real-model evaluation scenarios are required.

**Rationale:** Expert Mode is a functional analytical prototype whose reliability, persistence, evidence integrity, and decision quality require systematic strengthening before it can be trusted as a decision-support system. Architect has been selected and is operationally sufficient for the current stage; further Architect work is deferred to a later product-wide optimization phase.

**Authority:** Owner-supplied BiForge-Cycle-C122 technical specification (approved). Supersedes prior P121 Architect-primary direction for the duration of C122.

**Effect:** All subsequent C122 work must follow the four-patch sequence and the acceptance criteria defined in the cycle mandate. Architect and Conversational boundaries must be protected.

## D-2026-10-31-02 — Select legacy Architect as the single active implementation

**Decision (owner-directed, supersedes D-2026-10-30-08):**
1. The legacy Architect / ProjectMode is the primary Architect at `/project`; `/architect` is an alias to the same workflow.
2. Architectural Test Lab (`/architect-lab`) is frozen for diagnostic reproducibility. Do not develop or repair it in parallel with the selected primary.
3. Compare generated artifacts and reliability evidence, not model names or completion claims alone. Prefer a valid, usable artifact; weigh syntax/runtime validity, reference/DOM wiring, acceptance checks, completeness, and recovery behavior.
4. Shared engine fixes that improve the selected primary are in scope, especially validators and repair logic that can incorrectly report SUCCESS.
5. Re-evaluate only when newer comparable evidence is available; preserve previous decisions and evidence.

**Evidence (2026-10-31 supplied build reports):** the legacy Expense Tracker reports `SUCCESS`, `goalImplemented=true`, and all seven declared validators passing (6 model calls, 42.4 s). The Lab reports `PARTIAL`, `goalImplemented=false`, with JavaScript syntax and file-reference failures (10 calls, 52.8 s). Diagnostics corroborate a prior Lab failure due to provider cooldown. Static inspection of the legacy artifact found a validator blind spot: multiple distinct controller properties were repaired to reuse the same DOM id. This patch adds detection for that defect class. Browser/mobile user outcome remains NOT_RUN; selection is final as the development direction, not a claim that every generated artifact is proven correct.

**Note:** During C122 this decision remains in force for the identity of the selected Architect, but further development of that Architect is frozen (see D-2026-10-31-03).

## D-2026-10-30-07 — Navigator protocol: Patch ZIP purity, tablet-only channel, automate first

**Decision (owner-directed):**
1. Patch ZIP purity: a delivery ZIP contains only repository files that are new or content-changed in that delivery, each at its exact repository-relative path. No PATCH_SUMMARY, README, apply guides, manifests, scripts, reports, logs, or other helpers. Apply notes, deletion lists, and verification limits go in chat only.
2. Navigator channel: every `FOR_NAVIGATOR` procedure assumes an Android tablet with the GitHub web UI, Actions, workflow logs, and an optional mobile browser. It never requires a local terminal, `npm`, or `node`.
3. Automate when possible: checks that can run in CI are added to `tests/` and/or `.github/workflows/` so the Navigator relies on Actions rather than manual technical steps.

**Effect:** Binding rules live in `AGENTS.md` (G1–G3) and `docs/TESTING_AND_ACCEPTANCE.md` (Navigator verification channel). Regression: category governance / agents contract suites in `test:core`.

## D-2026-10-30-03 — Product acceptance is user outcome; evidence is labeled

**Decision (owner-directed):**
1. User outcomes are the primary product criterion. Tests, CI, deployment, and architecture checks are supporting evidence and are reported separately from user outcomes (`BIO-006`).
2. Evidence is labeled as OBSERVED, INFERRED, or NOT_RUN and tied to a commit. Absent evidence is unknown and is never reported as passing (`docs/USER_VALUE_EVALUATION.md`).

## D-2026-10-30-02 — Architect is one agent, one flow, one completion contract

**Decision (owner-directed):**
1. Architect is one user-facing agent with one state machine, one user flow, and one completion contract (`BIO-004`, `REQ-AGENT-002`).
2. There is no novice/professional mode choice. Beginner-friendly wording and advanced controls are adaptive presentation inside the same flow, not a mode switch.
3. All paths converge on the same task/specification, plan validation, artifact generation, validation, status, and delivery contract.

**Effect:** Implemented in the client by P121.0.7 (guided start is the single entry; the path chooser is unused). The C122 Architect freeze does not relax this decision.

## D-2026-10-30-01 — Canonical documentation topology and session governance

**Decision (owner-directed):**
1. Normative authority is consolidated into `AGENTS.md`, `TECHNICAL_SPECIFICATION.md`, `ROADMAP.md`, and CHANGELOG.md, with specialist documents under `docs/`. `docs/VIX-CONCEPT.md` is strategy-only context.
2. There is no persistent NEXT_PATCH (retired) or other next-patch assignment file. CI evidence may suggest a fix but never assigns the next session's task.
3. Superseded prose documents are deleted once their current rules are consolidated. History in CHANGELOG.md is preserved, not rewritten.
4. `scripts/docs-integrity.mjs` enforces this topology and the markers above.

**Provenance note:** The original texts of D-2026-10-30-01 through -03 were dropped from this file during the C122 rewrite (P122.x), which broke `docs:integrity`. They were restored in P122.4 from the content recorded in `AGENTS.md`, CHANGELOG.md, and `scripts/docs-integrity.mjs`. If the original wording is needed verbatim, take it from the repository history of this file.


## ADR-C123-001 — Model carousel and organisational key pool (2026-11-01)

**Status:** Accepted

**Context:** Continuous agent work is limited by single free-tier API quotas. Research archive c125 proposed discovery, browser channels, and legal gates. Navigator closed C122 and started C123.

**Decision:**

1. Build an API-first **model carousel** (catalog + failover + lineage) shared by all agents.
2. Project rule: *what is not forbidden is permitted* — no mandatory external legal gate before implementation.
3. Organisation may configure **up to 10 legitimate API key sets** per provider as a key pool.
4. Browser automation is optional and deferred; not MVP.
5. Gemini model ids remain restricted to the free-key allowlist until catalog validation supersedes it.

**Consequences:** Implementation starts at P123.1; solo `GEMINI_API_KEY` remains supported; multi-key is opt-in via env.

## D-2026-11-06-01 — C127 freeze, holdout rule, duty to object

**Owner-approved plan (Perestroika).** Cycle C127 freezes the fact path (server/webSearch.ts (retired) and related, conversation wiring, prompts, model cascade) until Experiment 0 decides. Answer-path patches require a pre-written `docs/EXPERIMENTS.md` entry with hypothesis and metric. Holdout questions are authored and labelled outside the coding session. The Navigator Directive is amended with a duty to object in writing (≤5 lines) before executing a conflicting task; if the Navigator repeats the instruction, it stands. Supersedes any cancelled P126.32 proposal that would have changed answer behaviour without measurement.

**Status (P127.1):** instrument only (eval questions, harness, tests, workflow, EXPERIMENTS ledger). Product behaviour unchanged. User value: NOT_RUN.


## D-2026-11-06-02 — Patch letter suffix for non-product work

**Owner (2026-11-06).** Product patches in a cycle are `major.n` (e.g. 127.1, 127.2). Non-product patches (CI, allowlists, pure docs/harness fixes) append a Latin letter to the current numeric stem (`127.1a`, `127.2b`) and do not consume the next product number. `package.json` `"patch"` may carry the letter; version gates accept it.


## D-2026-11-06-03 — P127.3 ungrounded fact gate

Navigator approved accelerated path after smoke A/B: one flag-gated intervention for ungrounded quantitative claims. Default off until measured.



## D-2026-12-15-02 — Public application and private user data plane

**Owner-approved decision (2026-12-15):** The public Mosaic application may be published through GitHub Pages, while user-specific state and private data must be stored in the separate private repository `ecooorg/Mosaic-data`. Public `ecooorg/Mosaic` must not contain private conversations, project state, user files, private operational history, or credentials. The legacy `ecooorg/bf` remains the independent control copy until Stage 12 acceptance.

**Private repository initialization:** `Mosaic-data` is confirmed private and accessible to the connected GitHub App with read/write permissions. It contains only a privacy-boundary README and a proposed data contract; no user payload or secrets have been committed.

**Storage direction:** Use explicit per-user/workspace records and immutable event/checkpoint records. Treat Git as versioned document storage, not a relational database. Every write must use expected-head/revision checks, idempotency keys, conflict handling, and tested recovery. Do not use mutable shared JSON arrays, blind force pushes, or Actions artifacts as the sole durable store.

**Authentication/security gate:** Use a GitHub App web authorization flow with PKCE as the leading candidate. GitHub guidance prefers web authorization with PKCE for browser apps and warns against device flow in browser-facing applications. A static SPA is a public client and cannot keep an App client secret confidential; token handling, least-privilege repository scoping, XSS exposure, revocation, and logout must be threat-reviewed before implementation. No private data is exposed to Pages until that review and Stage 8 acceptance pass. Do not put App private keys, installation tokens, provider secrets, or durable credentials in browser assets.

**Consequences:** Stage 4 remains IN PROGRESS; Stage 5/6 implementation is gated on the persistence and authorization contracts. This decision does not authorize changes to Render/Neon production, repository visibility, or cutover.

**References:** GitHub's PKCE announcement and current guidance: `https://github.blog/changelog/2025-07-14-pkce-support-for-oauth-and-github-app-authentication/`; `https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/best-practices-for-creating-an-oauth-app`; `https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app`.



## D-2026-12-15-03 — Single-repository GitHub App authorization for the static client

**Decision direction:** Keep the user-facing Mosaic site static and public, and make the browser's only private-data capability a GitHub App user access token restricted to the single private repository `ecooorg/Mosaic-data`.

**Private repository identifier:** `ecooorg/Mosaic-data` has GitHub repository ID `1497525425`; the user access-token exchange will include this `repository_id` restriction.

**Why the App is installed only on Mosaic-data:**
- The browser needs to read/write private state and dispatch user-task workflows.
- It does not need write access to the public application repository.
- User-task workflows will live in `Mosaic-data`; they can check out the public Mosaic source anonymously and run bounded jobs with the private repository's own `GITHUB_TOKEN`.
- Existing public-data maintenance workflows (such as ImmoGR archive collection) remain in `Mosaic` and continue to use their repository-scoped Actions token.
- The OAuth exchange requests a user access token restricted with the GitHub App `repository_id` parameter for Mosaic-data. This avoids granting the browser a token for the public source repository or any other repository.

**GitHub App configuration to create:**
- Name: `Mosaic Data Gateway`.
- Install only on the single selected repository `ecooorg/Mosaic-data`.
- Repository permissions: `Contents: Read and write`, `Actions: Read and write`, `Metadata: Read-only`.
- No organization permissions, no webhooks, no device flow, no access to `ecooorg/Mosaic`.
- Homepage URL: `https://ecooorg.github.io/Mosaic/`.
- Callback URL: `https://ecooorg.github.io/Mosaic/` (the static SPA handles the `code` and `state` query parameters at its root path).
- Use the web authorization-code flow with PKCE (S256); device flow is not appropriate for the browser UI.

**Public-client tradeoff:** GitHub requires a GitHub App client secret for the web authorization-code exchange. A static SPA cannot keep that value confidential; GitHub's guidance for public clients is to treat the client secret as shipped client material and use PKCE. The secret must not be mistaken for a server credential. The actual access boundary is the App's single-repository installation, repository-scoped user token, GitHub user authorization, and the private repository's own access control. The token is held in memory only, never localStorage/IndexedDB, and no refresh/offline token is requested. Re-authentication is required after token expiry or page reload.

**Workflow boundary:** Browser requests only dispatch workflows in `Mosaic-data`. Those workflows use minimal `GITHUB_TOKEN` permissions, validate inputs, check out public `Mosaic` code read-only, and commit user state only to `Mosaic-data`. Public build/test jobs must not receive private user data.

**Data tenancy:** This repository model is owner-private, not a multi-tenant database. Do not add collaborators to `Mosaic-data` unless they are intended to share all data in it. A future multi-user product requires separate per-user repositories or a trusted authorization broker and a different isolation design.

**Status:** Recommended design documented; owner confirmation is still required for the public-client client-secret tradeoff. Implementation is gated on that confirmation and subsequent GitHub App creation. No App credentials have been requested in chat or committed.

**References:** GitHub's current guidance documents the `repository_id` restriction for a user access token, PKCE for web authorization, and the public-client limitation on keeping a client secret confidential: `https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app`, `https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/best-practices-for-creating-an-oauth-app`.


## D-2026-12-15-02 — Owner-approved public-client GitHub App authorization profile

**Owner confirmation (2026-12-15):** Proceed with the GitHub App web authorization-code flow using PKCE S256, a user token restricted to private repository ID `1497525425`, and in-memory-only token handling. The owner explicitly accepts that a static public SPA cannot keep the App client secret confidential and that the value will be present in the public bundle.

**Security interpretation:** Treat the client secret as public client material, never as a secret or trust boundary. PKCE protects the authorization code but does not make the client secret confidential. Protect the short-lived user token with memory-only handling, repository/path allowlists, least privilege, strict CSP, no third-party scripts, expiry/revocation handling and owner-ID validation. Never expose an App private key, installation token, provider key, or broad credential to the browser. If the requested token cannot be restricted to `Mosaic-data`, stop before production access.

**Implementation status:** Design accepted; GitHub App creation, installation, callback configuration, token-scope verification and production auth remain pending. No production access is enabled by this decision.
