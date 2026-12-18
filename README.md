# Mosaic

Mosaic is the umbrella platform for four connected workspaces:

- **Mosaic Chat (Simple)** — conversational assistance.
- **Mosaic Expert** — structured analysis and expert workflows.
- **Mosaic Architect (Project)** — planning, building, validating, and delivering software artifacts.
- **Mosaic ImmoGR** — property research and rental prospecting.

The three core assistant agents remain Chat, Expert, and Architect. ImmoGR is a product module, not a fourth agent. ImmoGR is the direct-to-owner rental prospecting research system; see [IMMOGR_MISSION_AND_METHOD.md](docs/IMMOGR_MISSION_AND_METHOD.md) for its mission and method.

## Current production architecture

**Operating decision (2026-12-18):** the existing, working Mosaic infrastructure is the single primary operating environment. Do not create a duplicate production stack or migrate live data merely to remove historical `staging` labels. Those labels are retained resource identifiers; they do not, by themselves, describe a separate environment.

- GitHub hosts source, CI/CD and the static React/Vite frontend (GitHub Pages).
- Cloudflare Worker `mosaic-api-staging` provides the application API.
- Cloudflare D1 `mosaic-staging-db` stores application state.
- Cloudflare R2 `mosaic-staging-objects` stores files and artifacts.
- Existing Cloudflare Queues and DLQ handle asynchronous work.
- `mosaic-github-auth-broker` handles the GitHub authorization flow.
- Private `ecooorg/Mosaic-data` is the controlled source for ImmoGR data.
- External AI/search/weather providers remain server-side and subject to their own quotas and costs.

No resource rename, database copy, bucket replacement, queue replacement, host migration or API URL change is required by this operating decision. See [current state](docs/CURRENT_STATE.md), [architecture](docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md), and [operations](docs/OPERATIONS_AND_RELEASES.md).

## Repository governance

Follow [AGENTS.md](AGENTS.md) for repository rules, security boundaries, and contribution requirements.

## Product independence and legacy BiForge

- Primary repository: `ecooorg/Mosaic`, branch `main`.
- Private data repository: `ecooorg/Mosaic-data`.
- `ecooorg/bf` is archived and is not a runtime dependency or deployment source for Mosaic.
- The legacy Render service `forge` has been paused by the Owner. It is not a Mosaic production host.
- A legacy Cloudflare Worker named `biforge` remains in the Cloudflare account. Its schedule and dependencies have not yet been audited for safe suspension; it is not to be treated as a Mosaic component.

Mosaic is operated as a standalone product. Historical migration and BiForge comparison material is retained as history, not as a prerequisite for normal Mosaic releases.

## Verified implementation status

The current source-backed snapshot, including the distinction between the legacy Node/PostgreSQL application and the Cloudflare staging runtime, is maintained in [CURRENT_STATE.md](docs/CURRENT_STATE.md). It records what was observed working, the known gaps and the verification limits as of 2026-12-17. Treat it as an implementation snapshot, not a production-readiness claim.


**Public history note:** the current public working tree no longer contains the ImmoGR data, but older Git commits have not been rewritten. Historical copies may remain accessible until a separate, explicitly authorized history-cleanup operation.
