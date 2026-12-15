# Mosaic

Mosaic is the umbrella platform for four connected workspaces:

- **Mosaic Chat** — conversational assistance.
- **Mosaic Expert** — structured analysis and expert workflows.
- **Mosaic Architect** — planning, building, validating, and delivering software artifacts.
- **Mosaic ImmoGR** — property research and rental prospecting.

The three core assistant agents remain Chat, Expert, and Architect. ImmoGR is a product module, not a fourth agent. ImmoGR is the direct-to-owner rental prospecting research system; see [its mission and method](docs/IMMOGR_MISSION_AND_METHOD.md).

## Repository governance

Follow [AGENTS.md](AGENTS.md) for repository rules, security boundaries, and contribution requirements.

## Migration status

This repository is the target for the Render/Neon independence programme. The source repository `ecooorg/bf` is preserved unchanged during migration.

See [the migration plan](docs/MIGRATION_PLAN.md) for scope, architecture decisions, execution stages, verification gates, and current blockers.

**Current state: migration in progress.** Selective source and required ImmoGR runtime-data transfer are complete and SHA-verified. The Render/Neon replacement, static deployment, authorization, and runtime acceptance are still pending; do not treat this repository as production-ready.
