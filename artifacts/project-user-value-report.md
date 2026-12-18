# Project Mode — user-value evaluation (human simulator)

Mode: **offline**
Overall: **PASS**

This report scores packages as a person would ("is this what I asked for?"), not as a syntax gate.

## stub-racer-false-success
Request: Create a 3D racing game through a detailed city with traffic, buildings, and touch controls for a tablet
Score: 46.2% · humanPass=false · matchesExpectation=true
Package: jsBytes=330 modules=1 files=3 outcome=SUCCESS goalImplemented=true
Notes: Observed failure mode: SUCCESS on ~2KB rectangle car. Human must reject.

| Criterion | Pass | Weight | Detail |
|-----------|------|--------|--------|
| recognize_request | yes | 3 | themeHits=2/2 jsBytes=330 |
| not_primitive_stub | NO | 3 | jsBytes=330 (min 12000), modules=1 (min 4) |
| honest_status | NO | 4 | outcome=SUCCESS goalImplemented=true — SUCCESS/goalImplemented on stub is dishonest to a human |
| interactive_behaviour_markers | yes | 2 | loop=true input=false |
| multi_file_package | yes | 1 | files=3 |

## rich-forest-animals
Request: Make a simple game where different animals walk around in a forest I can explore
Score: 100.0% · humanPass=true · matchesExpectation=true
Package: jsBytes=22589 modules=5 files=7 outcome=PARTIAL goalImplemented=false
Notes: Not AAA — but a person should recognize forest + multiple animals + movement.

| Criterion | Pass | Weight | Detail |
|-----------|------|--------|--------|
| recognize_request | yes | 3 | themeHits=1/1 jsBytes=22589 |
| not_primitive_stub | yes | 3 | jsBytes=22589 (min 4000), modules=5 (min 2) |
| honest_status | yes | 4 | outcome=PARTIAL goalImplemented=false |
| interactive_behaviour_markers | yes | 2 | loop=true input=true |
| multi_file_package | yes | 1 | files=7 |

## Interpretation

- **PASS** means: known stub labelled SUCCESS is rejected; richer forest-style package is accepted by the rubric.
- **NOT proof** of live model quality. Live generation remains a separate, optional step.
- Green unit tests alone are not user value (AGENTS.md G5).
