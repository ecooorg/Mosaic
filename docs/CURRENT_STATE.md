# Mosaic — current operating state

**Snapshot:** 2026-12-18; repository, backup and legacy rows updated 2026-12-24  
**Operating decision:** existing Mosaic infrastructure is the single primary operating environment. Historical `staging` resource names are retained; no duplicate production stack or infrastructure migration is planned.

Evidence labels: **OBSERVED** (live account, database, log or CI evidence), **SOURCE** (repository/configuration inspection), **OWNER-REPORTED** (explicitly reported by the Owner), **NOT_VERIFIED**.

## 1. Runtime topology

| Part | State | Evidence |
|---|---|---|
| Frontend | GitHub Pages, `https://ecooorg.github.io/Mosaic/` | SOURCE / previously observed publication |
| API | Cloudflare Worker `mosaic-api-staging` | OBSERVED in Cloudflare account |
| Auth broker | `mosaic-github-auth-broker` | OBSERVED in Cloudflare account |
| Database | D1 `mosaic-staging-db` | OBSERVED; database ID recorded in operator configuration |
| Object storage | R2 `mosaic-staging-objects` | OBSERVED in Cloudflare account |
| Async work | Existing Mosaic task queue and DLQ | OBSERVED in Worker architecture |
| Private data | `ecooorg/Mosaic-data` | SOURCE / configured ImmoGR data boundary |
| Legacy Render service `forge` | Paused by Owner | OWNER-REPORTED |
| Legacy Cloudflare Worker `biforge` | Deleted 2026-12-24 by Owner decision | OBSERVED; it only pinged the stopped Render service |
| Legacy Express server and PostgreSQL schema | Removed from the repository 2026-12-24 | SOURCE; `DECISIONS.md` D-2026-12-24-03 |
| Legacy repository `ecooorg/bf` | Archived | OWNER-REPORTED |

The `staging` suffixes are retained identifiers. By Owner decision, these existing resources are the one primary Mosaic operating environment. Do not rename or recreate them solely to change terminology.

## 2. Data and observed inventory

The D1 database was inspected read-only. At audit time it contained 23 tables, including application/session/project/task and ImmoGR discovery tables. Observed row counts included 89 projects, 109 project artifacts and 75 ImmoGR discovery candidates. Counts are point-in-time observations, not permanent guarantees.

On 2026-12-24 the backup held 25 D1 tables and 1021 R2 objects (OBSERVED). Queue consumer, retries and dead-letter handling are not verified with a real task.

## 3. Product capabilities and verification boundaries

Earlier dated verification records remain useful evidence but must not be interpreted as a blanket production acceptance. The current source and prior Product Lab evidence cover guest chat, Expert flows, Architect task/build flows, diagnostics and ImmoGR. A complete signed-in owner browser walkthrough across all four workspaces is still required for final operational acceptance.

Known limitations and owner decisions:
- GitHub sign-in uses the current broker/session implementation; a custom common domain and HttpOnly-cookie migration are not part of this minimal-change plan.
- Google Drive integration remains deferred by Owner decision.
- ImmoGR canonical registry access and guest Candidates access have separate access rules. The guest Candidates route was fixed and verified in the current release; do not expose the contact-bearing canonical registry to guests.
- D1 and R2 restore from the GitHub backup was rehearsed on 2026-12-24 (OBSERVED: 25 tables and 1021 objects matched the manifest, temporary resources deleted). The `sessions` table is not backed up, so users sign in again after a restore.

## 4. Operating model

- `ecooorg/Mosaic` on `main` is the source of code and workflows.
- `ecooorg/Mosaic-data` is private and owns controlled ImmoGR source data.
- GitHub Actions performs checks, builds and configured deployments.
- GitHub Pages serves the frontend; Cloudflare serves the API and data plane.
- Existing Cloudflare resources remain the primary operating resources despite historical suffixes.
- Render `forge` is paused and is not part of Mosaic operations.
- `ecooorg/bf` is archived; no active Mosaic dependency should point to it.

## 5. Outstanding checks (not reasons to duplicate infrastructure)

| Item | Status | Minimal next action |
|---|---|---|
| Full signed-in browser walkthrough | NOT_VERIFIED | Exercise Simple, Expert, Architect and ImmoGR |
| D1 + R2 backup/restore | OBSERVED 2026-12-24 | Repeat `rehearse_restore` after schema or backup changes |
| Worker environment label | SOURCE | Document current `ENVIRONMENT=staging` behavior; do not change solely for naming |
| Release and rollback procedure | SOURCE | Document current deployed commit, rollback and smoke checks |
| Private data in public history | PARTIAL 2026-12-24 | No file under `data/` was ever added in the public git history (OBSERVED, all branches). Other paths were not reviewed |
| CodeQL and secret-scanning alerts | NOT_VERIFIED | The Owner checks the repository Security tab; assistant access is refused. npm audit and Dependabot alerts were empty on 2026-12-24 |
| Legacy task worker in `Mosaic-data` | SOURCE | `mosaic-task-worker.yml` runs a pinned old Mosaic commit (last task 2026-12-16) and its recovery job still runs on a schedule. Owner decides whether to retire it |

Also open (from the retired migration plan): verify queue consumer, retries and DLQ with a real task in the deployed environment; verify the GitHub Actions release and deployed-commit reporting; read-only review of security boundaries, secrets and private ImmoGR data exposure. Independence from `ecooorg/bf` and the paused Render service means the Mosaic runtime can operate, deploy, recover and serve all four workspaces; it does not mean every acceptance check has passed. Not planned: a second or permanent staging environment, new Cloudflare resources or data migration for naming reasons, frontend hosting or API-origin changes, automatic deletion of the legacy Worker.

## 6. Authority

Repository conduct: `AGENTS.md`. Product requirements: `TECHNICAL_SPECIFICATION.md`. Architecture: this file plus `CLOUDFLARE_GITHUB_ARCHITECTURE.md`. Releases and operations: `OPERATIONS_AND_RELEASES.md`. Documentation precedence: `DOCUMENTATION_HIERARCHY.md`.
