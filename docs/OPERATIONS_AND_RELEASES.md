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

1. Make the requested change directly on `main`, following `AGENTS.md`.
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

Known evidence: the D1 and R2 restore from the GitHub backup was rehearsed on temporary resources (see `CURRENT_STATE.md`). A rehearsal takes about 25 minutes and holds the private-data writer queue. If it fails, look in Cloudflare for a leftover `mosaic-restore-rehearsal-*` database or bucket and remove it with Owner approval.

Several jobs push to `Mosaic-data`. Every writer pulls with rebase and retries, so a rejected push is not a fault unless the job itself fails.

### Workflow run logs

`.github/workflows/archive-workflow-logs.yml` (every 3 hours, public runner) copies the logs of completed runs of `Mosaic` and `Mosaic-data` to `Mosaic-data/logs/<repository>/workflow-logs/`: failed runs in full, successful runs as a summary, cancelled and skipped runs as one header. Nothing is deleted; a retention limit is considered when `Mosaic-data` reaches about 500 MB (Owner, 2026-12-24). Read a file with `zcat`; `_index/<day>.tsv` lists the runs of a day.

The `alerts` job of the same workflow opens one issue `Workflow failing: <name>` when the latest completed run of a workflow on `main` failed, and closes it after the next successful run. It runs every 3 hours, so an alert can be up to 3 hours late; cancelled runs are ignored.

### Database daily limit

`.github/workflows/d1-usage.yml` (every 3 hours) reads today's database use and fails from 50% of a free daily limit
(5 million rows read, 100,000 written), which opens the failure issue above. A warning can be up to about 4 hours late.

### Dependency updates

Dependabot proposes updates as pull requests. They are applied directly on `main` with the full check chain, and the proposal then closes itself. Actions are pinned to a full commit SHA with the release in a comment; `tests/governance-workflow-pins.test.mjs` enforces it. A new major version is a separate delivery.

## 5. Monitoring and incident response

Use Worker logs/diagnostics and GitHub Actions outcomes to identify failures. Monitor API error rates, queue age/retries/DLQ, D1 usage, R2 capacity, provider failures and provider spend. Redact tokens, prompts, personal data and ImmoGR contact data. Record incident time, affected workspace, deployed commit, safe remediation and verification.

## 6. Legacy infrastructure

- Render service `forge` is paused by the Owner. It points to archived `ecooorg/bf` and is not a Mosaic host.
- Cloudflare Worker `biforge` was deleted on 2026-12-24 by Owner decision. It only pinged the stopped Render service; nothing referenced it.
- `ecooorg/bf` is archived and must not receive new Mosaic changes.

Do not use Render deployment settings for Mosaic releases.

## 7. Authorization and safety

Keep authentication enabled. Never expose credentials or secret values. Destructive data operations, billing changes, production access-control changes and infrastructure deletion remain separately gated. Documentation-only changes do not require package version or lockfile churn unless a documented check explicitly requires it.


## 8. Artifact delivery policy

- Do not report a generated artifact as complete SUCCESS until required generation stages and validators pass and the artifact has been created and verified.
- For PARTIAL or FAILED outcomes, state what is incomplete and why; do not imply completion.
- Verify artifact ownership, operation/build identity, archive integrity and expected files where applicable.
- Missing or corrupt artifacts must produce a truthful error, not a success-shaped response.
- Refusal controls and negative cases (unconfirmed prerequisites, missing artifact, unauthorized access) are part of release evidence.
