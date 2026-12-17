# Documentation hierarchy and authority

This document is the repository's navigation map. It resolves document overlap; it does not replace the domain contracts named below.

## 1. Layers

1. **Repository conduct:** root `AGENTS.md` controls assistant/contributor behaviour, safety, authorization and proportional workflow.
2. **Cross-product requirements:** `TECHNICAL_SPECIFICATION.md` controls BiForge product outcomes and the three user-facing agents, except where a dedicated module authority owns a module-specific contract.
3. **Module contract:** `docs/AGENTS_IMMOGR.md` controls ImmoGR task modes and module invariants; `docs/IMMOGR_*.md` controls the domain subjects in §3.
4. **Specialist cross-cutting contracts:** architecture, API, testing, security, operations, data, decisions and user-value docs govern their named subjects.
5. **Implementation and evidence:** source, configuration, tests, CI, workflow runs and observed deployment establish what is implemented; they do not silently rewrite the product contract.
6. **History:** changelog, withdrawn decisions, historical roadmaps, old specifications and audit reports explain provenance only where not explicitly current.

## 2. Conflict resolution

- Safety, privacy, law and platform boundaries cannot be waived by project documentation.
- The latest explicit Owner instruction for the task supersedes older project rules only within its scope.
- Root `AGENTS.md` governs conduct. The subject's canonical document governs the domain. A module-specific rule may refine but cannot waive a universal safety gate.
- When an older clause conflicts with a current contract, label it **SUPERSEDED / HISTORICAL** and point to the current authority. Do not leave both clauses presented as current.
- When implementation differs from requirements, report a gap; do not silently weaken the requirement to match code.

## 3. Canonical subject map

| Subject | Canonical document | What it owns |
|---|---|---|
| Contributor instructions | `AGENTS.md` | Conduct, authorization, task protocol, repository workflow |
| ImmoGR module instructions | `docs/AGENTS_IMMOGR.md` | ImmoGR-specific modes, invariants, evidence, research and delivery rules |
| BiForge product/agent requirements | `TECHNICAL_SPECIFICATION.md` | Product contract for Conversational, Expert and Architect |
| Global programme / BiForge roadmap history | `ROADMAP.md` | Cross-product programme; ImmoGR detailed plan is elsewhere |
| Repository history | `CHANGELOG.md` | Chronological changes and verification facts |
| Architecture | `docs/ARCHITECTURE.md` | Cross-product system architecture |
| API | `docs/API_CONTRACTS.md` | HTTP/API request and response contracts |
| Test strategy and acceptance | `docs/TESTING_AND_ACCEPTANCE.md` | Test layers, release gates and acceptance method |
| Test file placement | `docs/TEST_MAP.md` | Category suites and test ownership |
| User value | `docs/USER_VALUE_EVALUATION.md` | Outcome evidence and OBSERVED/INFERRED/NOT_RUN labels |
| Security/privacy | `docs/SECURITY_AND_PRIVACY.md` | Security, privacy, data access and retention |
| Operations/releases | `docs/OPERATIONS_AND_RELEASES.md` | Render, CI/CD, release, backup and deployment procedure |
| External infrastructure bootstrap | `docs/INFRASTRUCTURE_SETUP.md` | Owner-only Cloudflare/GitHub App setup, source database snapshot and provider-secret checklist |
| Data/artifacts | `docs/DATA_AND_ARTIFACTS.md` | Data ownership, schemas, artifact lifecycle |
| Active BiForge decisions | `docs/DECISIONS.md` | Cross-product active decisions and decision history |
| Model registry | `docs/MODEL_REGISTRY.md` | Model registry summary; code/config remain runtime authority |
| ImmoGR mission/method | `docs/IMMOGR_MISSION_AND_METHOD.md` | Sole mission, research method, source-independent workflow |
| ImmoGR product | `docs/IMMOGR_PRODUCT_SPECIFICATION.md` | User outcome, capabilities and non-goals |
| ImmoGR architecture | `docs/IMMOGR_ARCHITECTURE.md` | Components, data flow, implementation status |
| ImmoGR data model | `docs/IMMOGR_DATA_MODEL.md` | Entity definitions and relationships |
| ImmoGR evidence/quality | `docs/IMMOGR_QUALITY_STANDARD.md` | Evidence, confidence, quality and identity preservation |
| ImmoGR sources/coverage | `docs/IMMOGR_SOURCE_REGISTRY.md` | Source families, collection and coverage states |
| ImmoGR public contact discovery | `docs/IMMOGR_CONTACT_DISCOVERY.md` | Deep manual contact search, Swiss sources, attribution/confidence, provenance and batch integration |
| ImmoGR acceptance | `docs/IMMOGR_ACCEPTANCE_CRITERIA.md` | Verifiable module acceptance criteria |
| ImmoGR active decisions | `docs/IMMOGR_DECISIONS.md` | Latest active Owner decisions; withdrawn rules are not active |
| ImmoGR plan | `docs/IMMOGR_ROADMAP.md` | Ordered module work and evidence-backed status |
| ImmoGR lessons | `docs/IMMOGR_KNOWLEDGE_EXTRACTION.md` | Lessons and anti-regression guidance; mission remains authority |
| Local fetcher details | `docs/IMMOGR_LOCAL_PAGE_FETCHER.md` | Fetcher-specific contract, subordinate to module safety/mode rules |
| Probe readiness | `docs/IMMOGR_PROBE_READINESS.md` | Probe readiness snapshot, not product authority |
| Strategy | `docs/VIX-CONCEPT.md` | Strategic context only |
| Experiments and audits | `docs/EXPERIMENTS.md`, `docs/audit*.md`, `data/other/agentsmd_audit.md` | Non-normative evidence/recommendations unless adopted by a current authority |

## 4. Roadmap and specification clarification

- Root `ROADMAP.md` contains extensive historical ImmoFinder/property-search material. Its historical entries are archive-only. Do not treat them as active ImmoGR requirements.
- `docs/IMMOGR_ROADMAP.md` is the only active ImmoGR programme plan.
- `TECHNICAL_SPECIFICATION.md` remains the cross-product specification. Its old ImmoFinder and pre-current ImmoGR clauses are historical. ImmoGR-specific current requirements are exclusively the linked `docs/IMMOGR_*.md` authorities.
- `docs/IMMOGR_SOURCE_FIRST.md` is not a current document and must not be referenced as an authority. Use `docs/IMMOGR_MISSION_AND_METHOD.md` and `docs/IMMOGR_SOURCE_REGISTRY.md`.

## 5. External audit adoption

The recommendations in `data/other/agentsmd_audit.md` have been reviewed and adopted as follows:
- Root and module instructions are separated; ImmoGR module rules are in `docs/AGENTS_IMMOGR.md`.
- Task startup is proportional: read task-relevant authorities, not a fixed bundle of large documents.
- ImmoGR network permissions are separated into application/button, scheduled collector and manual public-web enrichment modes.
- Conflict handling distinguishes ordinary documentation ambiguity from safety, irreversible, production and data-loss gates.
- Documentation/data-only changes do not trigger package-version, lockfile, full-build or deploy obligations by default.
- The session protocol includes a proportional fast-track for small, low-risk edits; obligation IDs and formal risk registers are reserved for work that needs traceability.
- ZIP archives are prohibited except when the Owner explicitly requests one because GitHub API access is unavailable.
- When npm is unavailable, lockfile synchronization is limited to the root package identity metadata; dependency records are never hand-edited.
- Direct-to-main workflow is the repository default; ordinary Render Auto-Deploy from approved product-code commits is accepted. Separately gated production, destructive, security and billing operations still require authorization.
- No mandatory Next actions block is required at every response.
- Historical material is retained and labelled, not silently erased.


## 6. Current implementation snapshot

- CURRENT_STATE.md is the concise, dated, source-backed snapshot of repository topology, Cloudflare staging capabilities, Architect workflow, ImmoGR canonical registry and observed verification boundaries.
- It is a navigation/status document, not a new normative product contract. If it conflicts with a canonical subject document, the subject document controls requirements; current source/tests/observed runs control implementation-status statements.
- Refresh it after material architecture or data-pipeline changes. Keep OBSERVED, PARTIAL and NOT_RUN distinctions explicit.
