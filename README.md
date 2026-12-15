# Mosaic

Mosaic is the umbrella platform for four connected workspaces:

- **Mosaic Chat** — conversational assistance.
- **Mosaic Expert** — structured analysis and expert workflows.
- **Mosaic Architect** — planning, building, validating, and delivering software artifacts.
- **Mosaic ImmoGR** — property research and rental prospecting.

The three core assistant agents remain Chat, Expert, and Architect. ImmoGR is a product module, not a fourth agent. ImmoGR is the direct-to-owner rental prospecting research system; see [its mission and method](docs/IMMOGR_MISSION_AND_METHOD.md).

> **GitHub-only runtime preview:** the Pages build serves the initial Simple/Expert/Project runtime shell at `/Mosaic/`. See [GitHub Pages setup](docs/GITHUB_PAGES.md) and [migration status](docs/MIGRATION_PLAN.md). Full product parity and live authentication deployment are still in progress.

## Repository governance

Follow [AGENTS.md](AGENTS.md) for repository rules, security boundaries, and contribution requirements.

## Migration status

This repository is the target for the Render/Neon independence programme. The source repository `ecooorg/bf` is preserved unchanged during migration.

See [the migration plan](docs/MIGRATION_PLAN.md) for scope, architecture decisions, execution stages, verification gates, and current blockers. Private user state is reserved for the separate private repository `ecooorg/Mosaic-data`; it is not included in this public repository.

**Current state: migration in progress.** Selective source and required ImmoGR runtime/processor data are SHA-verified, and the migrated ImmoGR collector has successfully run against Mosaic. The Render/Neon replacement, static deployment, private-data authorization, and full runtime acceptance are still pending; do not treat this repository as production-ready.
