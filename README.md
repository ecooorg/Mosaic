# Mosaic

Mosaic is the umbrella platform for four connected workspaces:

- **Mosaic Chat (Simple)** — conversational assistance.
- **Mosaic Expert** — structured analysis and expert workflows.
- **Mosaic Architect (Project)** — planning, building, validating, and delivering software artifacts.
- **Mosaic ImmoGR** — property research and rental prospecting.

The three core assistant agents remain Chat, Expert, and Architect. ImmoGR is a product module, not a fourth agent. ImmoGR is the direct-to-owner rental prospecting research system; see [IMMOGR_MISSION_AND_METHOD.md](docs/IMMOGR_MISSION_AND_METHOD.md) for its mission and method.

## Target architecture

Mosaic is moving to **Cloudflare + GitHub**:

- GitHub hosts source code, CI/CD and the static React/Vite frontend.
- Cloudflare Workers provides the application API and authentication.
- Cloudflare Queues executes asynchronous agent tasks.
- Cloudflare D1 stores relational application state; Cloudflare R2 stores files and large artifacts.
- External AI/search/weather providers remain server-side, optional and subject to their own quotas and costs.

See [Cloudflare + GitHub architecture](docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md) for the target design, constraints, phases and acceptance gates, and [MIGRATION_PLAN.md](docs/MIGRATION_PLAN.md) for the overall migration record.

## Repository governance

Follow [AGENTS.md](AGENTS.md) for repository rules, security boundaries, and contribution requirements.

## Migration and BiForge preservation

- Target repository: `ecooorg/Mosaic`.
- Private data boundary: `ecooorg/Mosaic-data` (private repository). The private operational copy of ImmoGR archives, source evidence, contacts, canonical registry, GWR enrichment and compact HTML is stored there. The public repository now contains application code and workflows only; all ImmoGR operational data and derived registry files are stored in the private `ecooorg/Mosaic-data` repository. CI checks out private data only in ephemeral runners, and Pages removes it before building. Public workflows check out the private tree into ephemeral runners; the Pages workflow removes it before building and rejects any private registry or compact HTML in the public artifact.
- Reference application and live service: `ecooorg/bf`.

**`ecooorg/bf` and the working BiForge service are frozen and must not be modified, reconfigured, migrated, or switched off during Mosaic development.** BiForge remains available for side-by-side comparison until Mosaic has passed full four-workspace end-to-end acceptance and the owner separately authorizes any cutover.

The currently published Mosaic runtime is transitional. GitHub Actions is not the target interactive backend. Do not describe Mosaic as production-ready or feature-equivalent to BiForge until the Cloudflare runtime, persistence, authentication, all four workspaces and rollback have passed their acceptance gates.


## Verified implementation status

The current source-backed snapshot, including the distinction between the legacy Node/PostgreSQL application and the Cloudflare staging runtime, is maintained in [CURRENT_STATE.md](docs/CURRENT_STATE.md). It records the Architect approval gate, ImmoGR canonical registry counts, and verification limits as of 2026-12-17. Treat it as an implementation snapshot, not a production-readiness claim.


**Public history note:** the current public working tree no longer contains the ImmoGR data, but older Git commits have not been rewritten. Historical copies may remain accessible until a separate, explicitly authorized history-cleanup operation.
