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

EXP-PROJECT-4 to EXP-PROJECT-9 (cross-file repair, standalone `index.html`, plan repair, runtime browser check, shared names, compact plan) passed unit tests; their live effect is `NOT_RUN`. The core runs in the Worker since 1.5.0 (without the runtime browser check); the comparison with the single-pass build on small programs is recorded below.

Experiment 0 and the grounding gates P127.3 and P127.4 measured the retired Express answer path. They have no live result and do not carry over to the Worker.

## Staged builder against the single-pass build

Five programs (expense tracker, unit converter, quiz, notes, calculator), one build per program and way, the same request both ways, each program checked in a network-denied browser (`config/builder-comparison.json`). Model: `gemini-3.5-flash-lite`. The checks use the element ids, labels and messages that the request states, so a program that works under other names fails.

| Run (2026-12-24 UTC) | Code | Staged | Single pass |
|---|---|---|---|
| 1 | `19b2ddb` (1.5.0) | 10 of 32 checks; 0 of 5 programs fully passed | 32 of 32 checks; 5 of 5 |
| 2 (2026-12-25) | `fd2f652` (1.5.1) | 30 of 32 checks; 3 of 5 | 32 of 32 checks; 5 of 5 |

Cause read from the staged sources: the plan and the file writers received only a model's summary of the request, so stated names and formats were lost ("Add Expense" for "Add", "×" for "*", "2 notes" for "2", missing messages). Corrected in 1.5.1: both receive the request verbatim.

Run 2: the staged build missed clearing the converter history and editing a note in place. It took 30 to 47 seconds against 13 to 30 for the single pass. One build per program and way is a small sample; large programs, where the staged builder could help, were not compared.

## Template

| Field | Value |
|---|---|
| **Problem and evidence** | |
| **Hypothesis** | |
| **Baseline** | |
| **Metric / acceptance** | |
| **Scope and rollback** | |
| **Result** | `NOT_RUN` |
