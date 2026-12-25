> **Document control (2026-12-24):** User-outcome evidence register; label claims OBSERVED, INFERRED, NOT_RUN or NOT_VERIFIED. The full register up to 2026-12-24 is kept unchanged in `ecooorg/Mosaic-data` archive/USER_VALUE_EVALUATION-until-2026-12-24.md. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

# User-Value Evaluation

**Purpose:** Record what users actually receive, newest first. This is evidence, not a second product specification. Distinguish OBSERVED, INFERRED, and NOT_RUN. Tests and CI alone do not prove user value.

**Growth rule:** keep the most recent two or three cycles here; move older blocks unchanged to the archive.

## Current-documentation clarification

Older evidence describes the retired Express deployment and names files that no longer exist. It is history, not a current direction. Requirements are in `../TECHNICAL_SPECIFICATION.md`, open work in `../ROADMAP.md`, procedure in `../AGENTS.md`. ImmoGR quality is governed by `IMMOGR_QUALITY_STANDARD.md` and `IMMOGR_ACCEPTANCE_CRITERIA.md`; ImmoFinder runs are not ImmoGR evidence.

## Current evidence — 2026-12-24

- **OBSERVED:** on `2687ac2` (1.5.0) the staged builder made the Architect scenario program in the deployed Worker in 25.5 s with 6 model calls. Two live Product Lab runs in a row passed 8 of 8 browser checks. Two runs of one prompt do not prove reliability for other programs.
- **OBSERVED:** on `8a848c9` (1.3.3, single-pass build) the same scenario was `PARTIAL` with 6 of 8: both filters were broken.
- **OBSERVED:** the live Product Lab passed on commit `5389017` (133.155.1), after the Express server was removed, and before it on `8dbb025` (133.152.2).
- **OBSERVED:** on `7c0faab` the Architect scenario was `PARTIAL`: the generated to-do program worked, but its Active and Completed filters did not (6 of 8 browser checks). The next complete run passed. Generated programs vary between runs, so one pass does not prove reliability.
- **OBSERVED:** the run on `8d34250` failed: one Expert weather answer had no temperature and one chat request was rate-limited (HTTP 429). An earlier run failed once because an answer took more than 90 seconds. Both cleared on a later run, so they are treated as provider variability, not as fixed defects.
- **NOT_VERIFIED:** signed-in journeys in a real browser session, and an independent human review of answer quality. The Product Lab evaluator is itself a model.

## Product Lab — autonomous user-outcome evaluation (2026-12-17)

The live Product Lab is a bounded staging-only evaluation, separate from source-level CI:

- Simple and Expert chat: sends multi-turn user prompts, records client-observed latency/provider/model/replies, checks basic response contracts, and runs a separate AI evaluator pass for factuality, relevance, completeness, clarity, calibration and usefulness. The AI evaluator uses the Expert workspace and is not an independent human/blinded audit.
- Real Mosaic UI: Chromium opens the published Pages application in guest mode, sends two messages through the Simple chat composer, checks visible assistant replies and latency, then switches to Expert mode.
- Architect: creates one isolated test project/build, validates ZIP integrity/path safety/secret-like strings, installs dependencies without lifecycle scripts, builds in a network-disabled container, and exercises the generated app in Chromium. Browser evidence is merged into the same run report.
- ImmoGR: uses the user-facing local-search action to refresh the canonical archive for the bounded test locality `tschiertschen`, then uses the separate external-search action. The report distinguishes canonical cards from unverified discovery leads; the search itself never imports external candidates (those meeting D-IMMOGR-063 are moved to the registry by the scheduled processing run). The real UI always tests the guest-enabled, rate-limited external-search action. The local archive button requires an authenticated staging session; without it, that local step is explicitly BLOCKED.
- Every result is evidence-labelled. A successful HTTP response is not treated as proof of property correctness or product quality. Source-page truth, rental-history eligibility, archive completeness and owner/contact attribution remain explicit quality criteria.

The workflow runs on relevant changes to the product/lab code, on manual dispatch, and weekly. Artifacts (JSON, Markdown, review template, screenshots and generated test ZIP) are retained for 14 days. The workflow uses short-lived GitHub Actions OIDC identity for staging-only Architect and ImmoGR requests. No user session token, password, or additional repository secret is required. The staging Worker accepts this identity only for the `ecooorg/Mosaic` Product Lab workflow on `main` and only for the project and canonical ImmoGR archive routes. `PRODUCT_LAB_BASE_URL` and `PRODUCT_LAB_APP_URL` may be set as repository variables; safe staging defaults are supplied.

Commands:
- `npm run product-lab` — offline plan.
- `npm run product-lab -- --live` — bounded live API evaluation.
- `npm run product-lab:user-browser` — real Mosaic browser journey (requires Playwright Chromium; the local ImmoGR archive UI step and Architect project/build flow require the staging session token; external ImmoGR search is guest-enabled and rate-limited).
- `npm run product-lab:architect-browser` — isolated generated-app browser validation.
