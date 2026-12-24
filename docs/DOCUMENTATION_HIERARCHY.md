# Documentation hierarchy and authority

This document is the repository navigation map and resolves document overlap; it does not replace the domain contracts named below.

## 1. Current operating decision

As of 2026-12-18, the existing Mosaic Cloudflare resources and GitHub Pages deployment are the single primary operating environment. Historical `staging` resource names are retained. Do not create a duplicate production stack, rename resources or migrate live data merely to change terminology.

- `ecooorg/Mosaic` / `main`: application source and workflows.
- `ecooorg/Mosaic-data`: private data source, including ImmoGR data.
- GitHub Pages: frontend.
- Existing Cloudflare Worker, D1, R2, Queues/DLQ and auth broker: primary runtime.
- Render `forge`: paused by Owner; legacy only.
- `ecooorg/bf`: archived.
- Cloudflare Worker `biforge`: legacy resource; still exists and must be dependency-audited before suspension/removal.

This decision supersedes older statements that Mosaic is merely transitional, that BiForge must remain live, or that a future staging-to-production cutover/new production stack is required.

## 2. Layers and conflict resolution

1. Repository conduct: root `AGENTS.md`.
2. Product outcomes and requirements: `TECHNICAL_SPECIFICATION.md` and module-specific contracts.
3. Architecture: `docs/ARCHITECTURE.md` and `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md`.
4. API, security, testing, operations, data and decisions: their specialist documents below.
5. Implementation and evidence: source, configuration, tests, CI, workflow runs and observed deployment.
6. History: git history, archived changelog, archived plans, old specifications and audit reports; historical material is not current instruction when superseded.

The latest explicit Owner decision for a task supersedes older repository text within its scope. Mark conflicting old instructions historical; do not leave them presented as active.

### Conflict resolution

Resolve conflicts in this order: (1) safety, security, privacy and authorization constraints; (2) the latest explicit Owner decision for the task; (3) the current normative product and module contracts; (4) observed implementation and passing verification evidence; (5) historical plans, changelog entries and audit notes. A newer document does not automatically override a more authoritative contract. When sources disagree, preserve the evidence, label superseded guidance historical, and update the canonical authority rather than copying competing rules. Never resolve uncertainty about destructive, irreversible, production-access or data-loss actions by inference; require the applicable explicit authorization.

## 3. Canonical subject map

| Subject | Canonical document |
|---|---|
| Contributor instructions and release conduct | `AGENTS.md` |
| ImmoGR module instructions | `docs/AGENTS_IMMOGR.md` |
| Product requirements | `TECHNICAL_SPECIFICATION.md` |
| Programme status and open verification | `docs/CURRENT_STATE.md`, `ROADMAP.md` |
| Repository history | git commits, tags, CI (earlier: `Mosaic-data` `archive/CHANGELOG.md`) |
| Current implementation/evidence | `docs/CURRENT_STATE.md` |
| Architecture | `docs/ARCHITECTURE.md`, `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md` |
| API | `docs/API_CONTRACTS.md` |
| Test strategy and acceptance | `docs/TESTING_AND_ACCEPTANCE.md` |
| Test file placement | `docs/TEST_MAP.md` |
| Security/privacy | `AGENTS.md` §1.1 and §3 |
| Operations/releases/backup/recovery | `docs/OPERATIONS_AND_RELEASES.md` |
| External infrastructure bootstrap | `docs/INFRASTRUCTURE_SETUP.md` |
| Data/artifacts | `docs/DATA_AND_ARTIFACTS.md` |
| Active decisions | `docs/DECISIONS.md` |
| Model registry | `docs/MODEL_REGISTRY.md` |
| ImmoGR mission, product, architecture, data, quality and roadmap | Corresponding `docs/IMMOGR_*.md` authorities |
| Documentation navigation | `docs/DOCUMENTATION_HIERARCHY.md` |

## 4. Historical-document handling

- Old Render deployment instructions describe BiForge and are not Mosaic operating instructions.
- Earlier Cloudflare target-state sections that prescribe a second staging/production stack are superseded by the current single-environment operating decision.
- BiForge preservation/cutover requirements are historical; `ecooorg/bf` is archived and Render `forge` is paused.
- The remaining Cloudflare `biforge` Worker is legacy and is not to be stopped until its schedule, bindings and dependencies are inspected.
- Preserve historical records for provenance. Update the current-state and authority documents when implementation changes.

## 5. Evidence discipline

Use OBSERVED, SOURCE, OWNER-REPORTED and NOT_VERIFIED accurately. A resource's existence does not prove its health; a configured workflow does not prove a successful run; a successful D1 restore does not prove R2 recovery. See `CURRENT_STATE.md` and `OPERATIONS_AND_RELEASES.md`.


## 6. External audit adoption

The recommendations in `data/other/agentsmd_audit.md` have been reviewed and adopted where consistent with the current Owner decision:
- Root and module instructions are separated; ImmoGR module rules live in `docs/AGENTS_IMMOGR.md`.
- Task startup is proportional: read task-relevant authorities rather than a fixed bundle of large documents.
- ImmoGR network permissions distinguish application/button, scheduled collector and manual public-web enrichment modes.
- Conflict handling distinguishes ordinary documentation ambiguity from safety, irreversible, production and data-loss gates.
- Documentation/data-only changes do not require package-version, lockfile, full-build or deploy churn by default.
- Direct-to-main is the repository workflow; no branches or pull requests unless the Owner changes that instruction.
- Historical material is retained for provenance and labelled as historical, not silently treated as current authority.

## 7. Current implementation snapshot

`docs/CURRENT_STATE.md` is the concise, dated, source-backed snapshot of repository topology, infrastructure and observed verification boundaries. It is a status document, not a new normative product contract. Keep OBSERVED, OWNER-REPORTED, PARTIAL and NOT_VERIFIED distinctions explicit.
