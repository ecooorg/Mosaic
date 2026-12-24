> **Document control (2026-12-24):** Experimental evidence only; not a normative product contract unless a canonical authority adopts it. The full ledger up to 2026-12-24 is kept unchanged in `ecooorg/Mosaic-data` `archive/EXPERIMENTS-until-2026-12-24.md`. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md).

# EXPERIMENTS — measurement ledger

## Authority

- ImmoGR experiments evaluate historical source coverage, property resolution, owner attribution and direct public-contact yield, with independent real-page evaluation (`IMMOGR_MISSION_AND_METHOD.md`, D-IMMOGR-049). ImmoFinder experiments are closed and must not be repeated.
- An experiment is recorded before the answer path changes: problem and evidence, hypothesis, baseline, metric with thresholds, scope, rollback, result. One hypothesis per delivery. `NOT_RUN` is a valid result; a guess is not.

## Open experiments

None.

## Results that still inform decisions

Staged App Builder, live runs of 2026-11 (five prompts per run, single run each, on the retired Express server):

| Experiment | Change | Result |
|---|---|---|
| EXP-PROJECT-2 | Later files receive the real exports of earlier scripts | Module-contract failures 0 of 5 (target at most 2: met); complete builds 3 of 5 (was 0 of 5); accepted products 1 of 5 (target 2: not met) |
| EXP-PROJECT-3 | HTML is generated before CSS and scripts | Accepted products 0 of 5 (target 3: not met) |

EXP-PROJECT-4 to EXP-PROJECT-9 (cross-file repair, standalone `index.html`, plan repair, runtime browser check, shared names, compact plan) passed unit tests; their live effect is `NOT_RUN`. The core runs in the Worker since 1.5.0 (without the runtime browser check); a comparison of accepted products against the single-pass build is still `NOT_RUN`.

Experiment 0 and the grounding gates P127.3 and P127.4 measured the retired Express answer path. They have no live result and do not carry over to the Worker.

## Template

| Field | Value |
|---|---|
| **Problem and evidence** | |
| **Hypothesis** | |
| **Baseline** | |
| **Metric / acceptance** | |
| **Scope and rollback** | |
| **Result** | `NOT_RUN` |
