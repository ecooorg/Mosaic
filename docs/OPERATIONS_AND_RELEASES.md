# Operations and Releases

**Current operating decision (2026-12-18):** Mosaic uses its existing Cloudflare resources and GitHub Pages deployment as its single primary operating environment. The historical `staging` suffixes are retained identifiers. No Render deployment is used for Mosaic.

## 1. Production operating resources

- Frontend: `https://ecooorg.github.io/Mosaic/` (GitHub Pages).
- API: Cloudflare Worker `mosaic-api-staging`.
- Auth broker: `mosaic-github-auth-broker`.
- Database: D1 `mosaic-staging-db`.
- Object storage: R2 `mosaic-staging-objects`.
- Async processing: existing Mosaic Queue and DLQ.
- Private data source: `ecooorg/Mosaic-data`.

These are the existing primary resources. Do not rename, duplicate, migrate or recreate them solely to make their names look production-oriented.

## 2. Release procedure

1. Make the requested change directly on `main), following `AGENTS.md`.
2. Run the relevant local tests and ensure documentation-only changes do not trigger unnecessary builds/deploys.
3. Confirm applicable GitHub Actions checks complete successfully.
4. For code/deployment changes, verify the actual deployed Worker/Pages commit and health response.
5. Run smoke checks: API health, GitHub sign-in, guest access boundaries, one task through Queue/DLQ behavior, and one representative flow in Simple, Expert, Architect and ImmoGR.
6. Record commit, workflow runs, deployment status and any checks not run. Do not call a deployment successful merely because a workflow was triggered.

## 3. Rollback

Prefer a reversible code rollback to a known-good commit and redeploy through the existing workflow. Do not roll back D1 schema or data automatically with code. Database rollback requires a reviewed migration-specific plan and verified backup. Preserve R2 objects unless the recovery plan explicitly identifies safe deletion.

## 4. Backup and recovery

- Keep D1 migrations under version control.
- Record the configured D1 Time Travel/backup retention and the operator steps to restore.
- Back up R2 objects and preserve object keys/metadata/checksums needed to reconnect them to D1 records.
- Include queue behavior in recovery: determine whether pending messages can be replayed, expire safely or require task reconciliation.
- Rehearse D1 and R2 restoration to isolated temporary resources; never test restore by overwriting the live database.
- Record restore date, source snapshot, target, row/object validation and recovery duration.

The nightly GitHub backup (`.github/workflows/data-backup.yml`, rule in `DATA_AND_ARTIFACTS.md`) copies all D1 rows and R2 objects into the private `Mosaic-data` repository; `rehearse_restore` proves the restore on temporary resources.

Known evidence: a D1 Time Travel restore was rehearsed on a temporary database (see `CURRENT_STATE.md`). This alone does not establish R2 backup/restore readiness.

### Workflow run logs

`archive-workflow-logs.yml` (every 3 hours, public runner) copies the logs of completed runs of `Mosaic` and `Mosaic-data` to `Mosaic-data/logs/<repository>/workflow-logs/`: failed runs in full, successful runs as a summary, cancelled and skipped runs as one header. Nothing is deleted. Read a file with `zcat`; `_index/<day>.tsv` lists the runs of a day.

The `alerts` job of the same workflow opens one issue `Workflow failing: <name>` when the latest completed run of a workflow on `main` failed, and closes it after the next successful run.

## 5. Monitoring and incident response

Use Worker logs/diagnostics and GitHub Actions outcomes to identify failures. Monitor API error rates, queue age/retries/DLQ, D1 usage, R2 capacity, provider failures and provider spend. Redact tokens, prompts, personal data and ImmoGR contact data. Record incident time, affected workspace, deployed commit, safe remediation and verification.

## 6. Legacy infrastructure

- Render service `forge` is paused by the Owner. It points to archived `ecooorg/bf` and is not a Mosaic host.
- Cloudflare Worker `biforge` remains in the account. Its cron schedule (`*/12 * * * *`) was removed on 2026-12-18; its only binding pointed at the paused Render service. It is not a Mosaic runtime component and is deleted only on the Owner's word.
- `ecooorg/bf` is archived and must not receive new Mosaic changes.

Do not use Render deployment settings or its historical environment contract for Mosaic releases. The older Render-specific material below this notice is retained only as historical reference and is not operational authority.

## 7. Authorization and safety

Keep authentication enabled. Never expose credentials or secret values. Destructive data operations, billing changes, production access-control changes and infrastructure deletion remain separately gated. Documentation-only changes do not require package version or lockfile churn unless a documented check explicitly requires it.


## 8. Artifact delivery policy

- Do not report a generated artifact as complete SUCCESS until required generation stages and validators pass and the artifact has been created and verified.
- For PARTIAL or FAILED outcomes, state what is incomplete and why; do not imply completion.
- Verify artifact ownership, operation/build identity, archive integrity and expected files where applicable.
- Missing or corrupt artifacts must produce a truthful error, not a success-shaped response.
- Refusal controls and negative cases (unconfirmed prerequisites, missing artifact, unauthorized access) are part of release evidence.

## 9. Render environment contract (historical reference only)

Render `forge` is paused by the Owner and is not a Mosaic deployment target. The former Render environment contract described the archived `ecooorg/bf` BiForge service; it must not be used to configure Mosaic or infer current Mosaic runtime settings. For Mosaic, the authoritative runtime inventory is §1 above and `docs/CURRENT_STATE.md`. Never put secret values in documentation, workflow inputs or diagnostic artifacts.
