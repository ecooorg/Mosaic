> **Documentation entry point (2026-12-05):** Start with `AGENTS.md` for repository conduct, then use [`docs/DOCUMENTATION_HIERARCHY.md`](docs/DOCUMENTATION_HIERARCHY.md) to find the canonical product, module, architecture, testing, security and operations authority. For any ImmoGR task, also read `docs/AGENTS_IMMOGR.md` and `docs/IMMOGR_MISSION_AND_METHOD.md`. ImmoGR is a module, not a fourth BiForge agent.

# BiForge

BiForge is the repository containing the active ImmoGR product and other project tooling.

## Canonical ImmoGR instructions

**ImmoGR is a direct-to-owner rental prospecting research system.** It discovers independent residential properties that have been rented historically or currently, then identifies owners/landlords and public direct contact routes so the user can personally propose long-term rental.

Read before any ImmoGR task:
1. `AGENTS.md` — binding assistant/repository rules.
2. `docs/IMMOGR_MISSION_AND_METHOD.md` — sole binding mission and research method.
3. `docs/IMMOGR_PRODUCT_SPECIFICATION.md` — product outcome.
4. `docs/IMMOGR_ACCEPTANCE_CRITERIA.md` — acceptance.
5. `docs/IMMOGR_ARCHITECTURE.md` and `docs/IMMOGR_DATA_MODEL.md` — target architecture and entities.
6. `docs/IMMOGR_QUALITY_STANDARD.md` and `docs/IMMOGR_SOURCE_REGISTRY.md` — evidence and source strategy.
7. `docs/IMMOGR_DECISIONS.md` — history; older conflicting decisions are superseded.
8. `data/immogr_universal_search_methodology.md` — compatibility pointer to the canonical method.

Historical crawler reports, old prompts, benchmark files, portal registries, and property lists are not search instructions or discovery seeds. Do not use property lists under `data/` as search inputs.

## Project history

`CHANGELOG.md` is the single canonical history for product changes, technical implementation details, and verification evidence. The former `TECHNICAL_REPORT.md` has been retired; its historical records are consolidated into `CHANGELOG.md`.


## Repository conventions

- New and modified source code, tests, scripts, configuration, and maintained technical documentation outside the top-level `data/` directory use English. This is a repository-artifact rule only; it does not restrict runtime text.
- Runtime data from user input, APIs, databases, uploads, and import/export formats may contain any language and valid Unicode, regardless of its storage location. Preserve original spelling, diacritics, and punctuation; use NFC normalization and optional accent-insensitive search keys without changing stored/display values.
- Nested directories are allowed at any depth within approved top-level project directories. Unsafe paths and unapproved top-level directories remain prohibited.
- Repository preflight and runtime Unicode behavior are covered by regression tests in `tests/providers-models.test.mjs`; reusable runtime helpers are in `server/unicodeText.ts.
