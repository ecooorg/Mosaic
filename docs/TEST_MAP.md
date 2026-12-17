> **Document control (2026-12-05):** Canonical test placement/category map; update it and governance allowlists when adding a suite. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

> **Property-search status — owner decision 2026-11-27:** ImmoFinder is permanently retired and must not be run, developed, or used. Any ImmoFinder material below is historical archive only: it is not a current requirement, roadmap, technical instruction, or source of decisions. ImmoGR is the sole active property-search project; its current authority is the docs/IMMOGR_*.md document set.

# TEST_MAP — where to put new checks

**Rule:** extend an existing category suite. Do **not** create `tests/pNNN-*.test.mjs` or `test:pNNN-*` npm scripts.

| Category file | Product zone | When to edit |
|---------------|--------------|--------------|
| `cloudflare-scaffold.test.mjs` | Cloudflare Worker staging scaffold and D1 schema contracts | Worker/API scaffold or initial D1 migration changes |
| `agents-contract.test.mjs` | ModeMenu, App/Project chrome, routes, labels, All Logs menu wiring | UI agent switch, More menu, rename modes; general BiForge contracts |
| `conversation-simple-direct.test.mjs` | Simple Direct prompt/handler | Simple conversation path |
| `search-retrieval.test.mjs` + `search-decoupling.test.mjs` | Search, planner, Simple vs search | Retrieval / follow-up |
| `providers-models.test.mjs` | Model router, cascades, budgets | Provider/router behaviour |
| `providers-router-policy.test.mjs` | Call-limit / policy stop | Router policy edge cases |
| `providers-fallback.test.mjs` | Gemini → Groq/Cloudflare fallback | Provider outage path |
| `project-mode-contract.test.mjs` + `project-builder-recovery.test.mjs` | Project Mode / appBuilder | Project workspace & recovery |
| `diagnostics-ops.test.mjs` | All Logs, health commit, diagnostics API | Logging / ops handoff |
| `security-redact.test.mjs` / `security-headers.test.mjs` | Secrets & headers | Security |
| `immogr-foundation.test.mjs`, `immogr-acquisition-contract.test.mjs`, `immogr-probe-policy.test.mjs`, `immogr-local-page-inspector.test.mjs`, `immogr-local-page-fetch.test.mjs`, `immogr-archive-collector.test.mjs` | ImmoGR data boundary, acquisition/probe gates, archive queue filtering, collector and manual-PDF property extraction | ImmoGR contracts, archive relevance/junk filtering, queue gating and owner-upload processing |
| `immogr-drive-export.test.mjs` | Registry export to the owner's Google Sheet and Doc | Existing files only, no formula execution, clear setup errors |
| `immogr-canonical-registry.test.mjs`, `cloudflare-architect-immogr.test.mjs` | Canonical property identity, recovery, contact attribution, Cloudflare ImmoGR discovery, and local/external route separation | Registry aggregation/deduplication, card field budgets, provider fallback and explicit search-mode boundaries |
| `governance-repo.test.mjs` | Version, TEST_MAP, AGENTS, script layout | Repo process |
| `governance-workflow-pins.test.mjs` | GitHub Actions SHA pins | Workflow pin changes |
| `eval-harness.test.mjs` | Baseline evaluation and Mosaic Product Lab scenario contracts | Evaluation schemas, workspace coverage, mutation gates and scoring harness |

## Tags

Inside `test('…')` names, prefix with the patch id when useful, e.g. `P126.17 layout forbids per-patch files`.

## Forbidden

- New files matching `p[0-9]+`, `*-p[0-9]+`, `c[0-9]+-*` under `tests/`
- New npm scripts `test:pNNN-*`
- One file per patch “for traceability”

## E2E / live

Browser and live-model suites belong in dedicated workflows, not as per-patch unit files. Prefer extending existing e2e scripts when UI flows change (see AGENTS G4).

## Shared helpers (not suites)

| File | Role |
|------|------|
| `_sources.mjs` | Aggregated server/app source text for static contracts |
| `_prompts.mjs` | Agent prompt builders for tests |
| `_gemini.mjs` | Gemini HTTP stub for Cloudflare Worker suites |
| `app-builder-golden.json` | Golden fixture for model/task scoring in providers-models |

These are imported by category suites; they are not run directly.


## Repository path and language policy

- New or modified source code, tests, scripts, configuration, and maintained technical documentation outside top-level `data/` must use English. This repository-artifact check must never be applied to runtime values, uploaded/imported data, external API responses, database contents, or user input.
- Runtime text is multilingual Unicode. Preserve diacritics and punctuation; test NFC normalization, case-insensitive and optional accent-insensitive search keys, and strict UTF-8 round trips. Search keys must not replace source/display values.
- Nested directories are permitted at any depth beneath approved top-level project directories; patch preflight still rejects unsafe paths and unapproved top-level directories.
- Regression coverage lives in `tests/providers-models.test.mjs`. It verifies repository path/language enforcement, Swiss geographic names, multilingual runtime text, Unicode normalization/search, UTF-8 round-tripping, arbitrary allowed nesting, and unsafe-path rejection. Runtime helpers are in `server/unicodeText.ts.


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
