
## Project rules — Mosaic-data

### First steps

1. This is the private data repository of `ecooorg/Mosaic` (see `README.md`, `DATA_CLASSIFICATION.md`, `DATA_CONTRACT.md`). Private data in this repository must never be published or copied to a public repository.
2. Code and workflows of the application live in `ecooorg/Mosaic`; this repository holds data, the data-handling scripts and the private task workflows.
3. `main` is the only branch (Core C2). Do not rewrite Git history and do not change the repository visibility without the Owner's explicit authorization.

### What is stored

| Path | Content | Written by |
|---|---|---|
| `data/immogr/`, `data/immogr-properties-compact.html` | ImmoGR registry (verified properties) and its compact HTML | ImmoGR workflows in `ecooorg/Mosaic` (token `MOSAIC_DATA_REPOSITORY_TOKEN`) |
| `data/immogr-candidates.html` | External-search candidates, same card layout as the registry | `immogr-candidates-export.yml` in Mosaic (nightly) |
| `data/other/` | Other project data files | Mosaic workflows |
| `backup/` | Full copy of Cloudflare D1 and R2: `backup/d1/<table>.jsonl`, `backup/d1/_schema.sql`, `backup/r2/files/`, `backup/r2/_manifest.json`, `backup/manifest.json` | `data-backup.yml` in Mosaic (nightly) |
| `logs/<repo>/workflow-logs/` | Run logs of both repositories: failures in full, other runs compacted (Core C2) | `archive-workflow-logs.yml` in Mosaic (every 3 hours) |
| `archive/` | Retired documents of Mosaic, kept unchanged; history, not instructions | Assistants |
| `AGENTS.md`, `.github/scripts/agents-core-check.mjs` | Generated in `ecooorg/Mosaic` (`config/agents/`); do not edit here | `publish-agents.yml` in Mosaic |
| `users/<id>/` | Per-user state | Application workflows |
| `migration/` | Preservation of the former public data tree and of the source PostgreSQL snapshot, with the archives themselves under `archive/`; `migration/git-branches/` holds the former `backup/*` branches as one verified Git bundle | Migration workflows and `copy-releases-to-main.yml` (keep as rollback copy) |
| `scripts/`, `.github/workflows/` | Private task worker (`mosaic-task-worker.yml`, dispatched) and recovery (`mosaic-task-recovery.yml`, scheduled); manual migration, preservation and acceptance workflows, each started by hand or by a push of its own trigger file under `.github/run-*`; the task-envelope contract test runs only when that code changes (Core C3). Nothing runs on data commits. | Assistants |

### Rules

- Writers are workflows and assistants only. Workflows that write data to this repository use the serialized group `immogr-private-data-writer` and never run in parallel. Exceptions that write only their own files: the log archiver (`logs/`) and the AGENTS.md publisher.
- Backup and restore (Core C2): the backup in `backup/` must restore to a working system. The restore procedure and the rehearsal are in `ecooorg/Mosaic` (`docs/OPERATIONS_AND_RELEASES.md` section 4, `scripts/data-restore.mjs`, `scripts/data-restore-rehearsal.mjs`). Never delete or shorten earlier backup copies.
- Data classes and what may be committed are defined in `DATA_CLASSIFICATION.md`; the record envelope, concurrency and recovery protocol in `DATA_CONTRACT.md`. Session tokens and secrets are never stored here (Core C2).
- A draft Release is not `main` (Core C2). The preserved public data archive and the source PostgreSQL bundle are copied into `main` under `migration/public-mosaic/archive/` and `migration/source-postgres/archive/` by the workflow `copy-releases-to-main.yml` (SHA-256 verified against the `latest.json` pointers). The draft Releases stay as extra copies: do not publish them, expose their assets to Pages or delete them. The Release-based task transport (`mosaic-result-*` drafts) is runtime plumbing; the results that matter are written to `main`.
- Never print private values (contacts, addresses, dialogue text, user data) in workflow logs, public issues or public artifacts.

## Recommended connectors — Mosaic-data

Connectors the AI assistant should have enabled for this project:

- **github**: the only connector needed: private data repo, commit directly to main; no checks of its own
- **Cloudflare**: read-only look at D1 `mosaic-staging-db` when checking the candidates export

Check what is actually connected with `ListConnectors` at the start of a session; if a needed connector is missing, say which one in one line instead of asking the owner to edit files. Bright Data is not a connector here: its key is a Worker secret (`BRIGHTDATA_API_KEY`) and it is reached only through the Mosaic Worker. Secret values are never printed or committed.
