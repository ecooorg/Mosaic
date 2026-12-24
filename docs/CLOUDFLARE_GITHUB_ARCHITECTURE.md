# Mosaic operating architecture

**Current Owner decision (2026-12-18):** the existing Mosaic Cloudflare resources and GitHub Pages deployment are the single primary operating environment. This supersedes target-state language that called for a later staging-to-production cutover or a parallel production stack. Do not create duplicate infrastructure, rename live resources, move databases or change API origins merely to remove historical `staging` suffixes.

The resource names below are retained technical identifiers, not a second environment:
- API Worker: `mosaic-api-staging`
- D1: `mosaic-staging-db`
- R2: `mosaic-staging-objects`
- Existing task queue and DLQ
- Auth broker: `mosaic-github-auth-broker`
- Frontend: GitHub Pages at `https://ecooorg.github.io/Mosaic/`

## 1. Responsibilities

| Component | Current responsibility |
|---|---|
| GitHub Pages | React/Vite frontend |
| GitHub Actions | Tests, security scans, builds and configured deployment workflows |
| Cloudflare Worker | API, authentication, validation, task routing and diagnostics |
| D1 | Application state, users, sessions, projects, tasks and related records |
| Queues + DLQ | Asynchronous task dispatch, retry and dead-letter handling |
| R2 | Uploaded files, generated artifacts and larger results |
| GitHub App / auth broker | Browser sign-in and controlled private-data access |
| `Mosaic-data` | Private ImmoGR source data and controlled data workflows |

## 2. Operating rules

1. The existing resources are the primary Mosaic environment. No second production stack is required.
2. Preserve existing resource names and bindings unless a concrete technical defect requires a change.
3. Do not copy live D1/R2 data to a new environment as a ceremonial production migration.
4. Keep secrets server-side; never place them in Pages assets, public repository files, logs or artifacts.
5. Keep private ImmoGR data in `Mosaic-data` and its authorized private runtime path.
6. Keep queue work bounded, idempotent and observable; preserve retry and DLQ handling.
7. All four user workspaces use the same primary API and persistence plane.
8. Do not treat the archived BiForge repository or its legacy services as Mosaic runtime dependencies.

## 3. Reliability and recovery

Maintain versioned D1 migrations and a documented backup/restore procedure. Recovery planning must include both D1 and R2 objects and any queue semantics needed to resume safely. A successful D1 Time Travel rehearsal does not prove R2 recovery. Rehearse restoration away from live production data and record the date, source, restored resource and validation results.

## 4. Release path

The existing GitHub Actions workflows remain the release mechanism. A code change must pass the applicable tests and checks before publication. After deployment, verify the deployed commit and run smoke checks for API health, authentication, asynchronous task processing and all four workspaces. A workflow being queued or a deployment being triggered is not proof of successful publication.

Do not add a separate staging stack as part of this operating model. For risky changes, use tests, local fixtures, reversible migrations, backups and a documented rollback point. If a change truly requires an isolated environment, propose that exception explicitly rather than creating one by default.

## 5. Legacy BiForge

`ecooorg/bf` is archived. The Render service `forge` is paused by the Owner. The Cloudflare Worker `biforge` still exists, its cron schedule was removed on 2026-12-18; it is legacy, not part of Mosaic. Do not change or delete it until its bindings, triggers and dependencies are inspected and the Owner authorizes suspension/removal.

## 6. Historical target design

The earlier “Cloudflare + GitHub target architecture” and migration sequence described the transition from the former Node/Render system. Those sections are historical context only where they conflict with the current operating decision above. The current implementation snapshot and evidence are in `CURRENT_STATE.md`.
