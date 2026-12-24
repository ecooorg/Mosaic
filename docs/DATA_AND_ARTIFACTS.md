> **Document control (2026-12-05):** Data ownership, schema and artifact lifecycle; ImmoGR card identity is additionally governed by docs/AGENTS_IMMOGR.md. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

## Rule: GitHub holds a complete, restorable copy of all project data

Cloudflare (D1, R2, Workers) and Render are runtime hosts only. They may be replaced at any time, so nothing that matters may exist only there. The owner makes local backups from GitHub, so GitHub must hold everything needed to rebuild a working system:

- **Code and agents:** `ecooorg/Mosaic` (this repository).
- **All data:** the private `ecooorg/Mosaic-data` repository.
  - `backup/d1/<table>.jsonl` — every D1 table, one JSON row per line, plus `backup/d1/_schema.sql`. Login sessions are the only exclusion because they hold hashed tokens.
  - `backup/r2/files/...` — every R2 object (build ZIPs, project artifacts, attachments), with `backup/r2/_manifest.json` mapping keys to files. Objects are never removed from the repository, even if they later vanish from R2.
  - `backup/manifest.json` — row counts per table at backup time.
  - Dialogues: Simple, Expert and Project chats are copied from the browser to the D1 table `conversations` (routes `/api/conversations`), so they are included in the D1 dump.
  - `logs/` — archived workflow run logs; `archive/` — retired documents and the full history of shortened ones.
  - `data/immogr-candidates.html` — readable list of external-search candidates.
- **Schedule:** `.github/workflows/data-backup.yml` runs nightly and on demand. `rehearse_restore` restores the backup into temporary D1 and R2 resources, compares counts, and deletes them.
- **Restore:** `node scripts/data-restore.mjs <backup-dir> <d1-database-id> <r2-bucket>` (see `scripts/data-restore.mjs`). Deploy the Worker, restore the data, then set the secrets listed in `docs/INFRASTRUCTURE_SETUP.md` (names only; values are never stored in GitHub).
- **Local runs:** a checkout of private data in `data/` or `private-data/` is ignored by git; CI removes it before publishing anything. Never commit it to this public repository.
- **Rule for new features:** any new table, bucket prefix or stored file must be covered by the backup in the same change.


## Property-search data boundary (2026-11-27)
Legacy immofinder_* database tables and historical diagnostic reports/logs are preserved read-only; ImmoGR MUST NOT read or write them. The retired encrypted listings snapshot and its publisher are removed from the active branch. New records and evidence belong only to the immogr_* schema and data/immogr/ namespace.

> **Property-search status — owner decision 2026-11-27:** ImmoFinder is permanently retired and must not be run, developed, or used. Any ImmoFinder material below is historical archive only: it is not a current requirement, roadmap, technical instruction, or source of decisions. ImmoGR is the sole active property-search project; its current authority is the docs/IMMOGR_*.md document set.

# Data, Schemas, and Artifacts

## Data and schemas

- Treat the JSON schema files in `docs/schema-*.json` as machine-consumed contracts. Validate schema changes with the repository's schema validators and impact-plan workflow.
- Preserve schema versioning, compatibility, migration planning, evidence provenance, and explicit approval decisions. A schema change is not complete merely because the JSON parses.
- Generated inventories/graphs are outputs of scripts. Regenerate them through `npm run docs:generate` and validate through `npm run docs:check`; do not hand-edit generated outputs unless the generator itself is being changed.
- The root `VERSION` file is the only version identity source; `package.json` mirrors it.

## Project artifacts and ZIPs

Project Mode's artifact workspace is backed by `artifacts` and `artifact_manifests`; the manifest is the inventory authority for immutable artifact versions. `GET /api/projects/:projectId/artifact-versions` lists every registered version in the selected project. Artifact inspection returns manifest integrity status and, for ZIPs, the entry listing. Downloads may specify `?version=N`; omitting the version selects the latest. Every read must verify project ownership and artifact integrity before returning content. Never infer an artifact from a temporary URL or UI state.


The Architect's principal user value is a useful, downloadable software artifact. Delivery evidence should record the operation/build identity, final status, files included, validator outcomes, ZIP integrity (including CRC/entry checks where implemented), and whether the archive can be downloaded and used. Do not report a successful artifact if generation failed or the archive is missing/corrupt.

## Delivery states

- `SUCCESS`: required stages and validators passed; the complete artifact is available and verified under the delivery contract.
- `PARTIAL`: a useful partial result exists but one or more required stages/validators did not pass. Explain the limitations and apply the explicit PARTIAL download policy.
- `FAILED`: no result satisfying the minimum delivery contract was produced; explain the failure and recovery path.

These definitions are the product-facing meaning. A test/workflow may have its own execution status, but that must not be confused with artifact status.

## Client workspace and Google Drive

- **Workspace (browser, keep):** user project/files held locally (IndexedDB) for agent context and ChangeSet workflows. Artifacts here are client-side; they are not a substitute for Architect server-built ZIP delivery.
- **Google Drive (keep):** backup and cloud save of user files. Operational and product feature; secrets and OAuth remain outside repo artifacts.
- Server Architect delivery ZIPs and validators remain under “Project artifacts and ZIPs” above; do not conflate them with workspace export or Drive backup.


## Machine-readable assets retained

`schema-common.json`, `schema-intent-policy-contract.json`, `schema-change-impact-plan.json`, `schema-verification-plan.json`, `schema-evidence-record.json`, `schema-artifact-manifest.json`, `schema-handoff-report.json`, `schema-approval-decision.json`, `verification-manifest.json`, architecture rules/violations, and generated route/env/migration/module/check/capability inventories remain machine assets, not prose source-of-truth documents.

## Repository config files

Checked-in, non-secret configuration under `config/`:

- `model-sources.json` — model catalog (sole format; no parallel yaml).
- `source-policy.json` — domains excluded from search evidence (D-2026-11-04-02); used by the Worker.
- `config/connectors.yaml` — inventory of external connections for `verify:connections` (JSON body with `#` line comments; **no secrets**).

Do not put API keys or tokens in these files.

## Retired ImmoFinder artifacts

ImmoFinder schema descriptions, migrations, snapshots, and operational procedures are historical only. They are not implementation guidance and must not be recreated. Existing legacy database tables remain untouched. Historical diagnostic reports/logs may remain read-only; no new ImmoFinder runs or snapshots are permitted.

## ImmoGR card list and the dormant Drive export

The delivered list of all cards is `data/immogr-properties-compact.html` in the private `Mosaic-data` repository. The Drive export below is not in use (owner, 2026-12-17) and runs only when started by hand.

`.github/workflows/immogr-drive-export.yml` overwrites a Google Sheet and a Google Doc that the owner created in the folder `IMMOGR_DRIVE_FOLDER_ID` and shared with the service account `GOOGLE_SERVICE_ACCOUNT_JSON`. The files contain contact data: their sharing settings are the owner's responsibility. Workflow logs show counts and status codes only.
