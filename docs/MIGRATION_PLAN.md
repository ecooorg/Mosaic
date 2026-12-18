# Migration plan — Mosaic independence

**Status as of 2026-12-18:** the Owner has selected the existing Mosaic infrastructure as the single primary operating environment. The Render service `forge` has been paused, and `ecooorg/bf` has been archived. No further platform migration or duplicate production stack is planned.

## Completed operating transition

- Mosaic source and workflows are maintained in `ecooorg/Mosaic`, branch `main`.
- Private ImmoGR data is maintained in `ecooorg/Mosaic-data`.
- GitHub Pages hosts the frontend.
- Existing Cloudflare Worker, D1, R2, Queue, DLQ and auth broker are the primary runtime resources.
- Render `forge` is paused and is not required for Mosaic.
- The former BiForge repository is archived and is not a runtime dependency.

## Remaining work — verification and documentation

| Priority | Work | Change type | Completion evidence |
|---|---|---|---|
| 1 | Keep repository documentation consistent with the selected architecture | Documentation | README, AGENTS, CURRENT_STATE, architecture, operations and hierarchy agree |
| 2 | Verify signed-in browser flows across Simple, Expert, Architect and ImmoGR | Runtime verification | Recorded end-to-end results |
| 3 | Verify queue consumer, retries and DLQ in the deployed environment | Runtime verification | Real task lifecycle evidence |
| 4 | Document and rehearse D1 + R2 backup/restore | Operational verification | Restore record with row/object checks |
| 5 | Legacy Cloudflare `biforge`: schedule removed 2026-12-18 (only binding `TARGET_URL` pointed at the paused Render service); Worker kept | Done | Account schedules list is empty |
| 6 | Verify GitHub Actions release and deployed commit reporting | CI/CD verification | Successful workflow and live commit/health evidence |
| 7 | Review security boundaries, secrets and private ImmoGR data exposure | Read-only security review | Findings and remediation record |

## Explicitly not planned

- No second production or permanent staging environment.
- No new Worker, D1 database, R2 bucket, Queue or DLQ solely for naming/organizational reasons.
- No migration of live data to duplicate resources.
- No frontend hosting migration or API-origin change.
- No resource renaming solely to remove the `staging` suffix.
- No automatic deletion or suspension of the legacy Cloudflare Worker.

## Completion criterion

Mosaic's independence is established when the existing Mosaic runtime can operate, deploy, recover and serve all four workspaces without depending on `ecooorg/bf` or the paused Render service. This is distinct from claiming that every acceptance check has already passed; see `CURRENT_STATE.md` for evidence and open verification items.

## Historical migration record

The earlier migration from the BiForge Node/Render/PostgreSQL architecture to Cloudflare + GitHub is historical context. Older plans that describe a future cutover, preservation of a live BiForge service, or creation of staging infrastructure are superseded by the Owner decision above. Preserve historical evidence; do not treat superseded steps as current work.
