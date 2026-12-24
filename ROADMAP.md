> **Document control (2026-12-24):** Short cross-product programme plan. The full history up to 2026-12-24 (phases P106–P120, cycles C121–C131) is kept unchanged in `ecooorg/Mosaic-data` `archive/ROADMAP-until-2026-12-24.md`. The sole active ImmoGR plan is `docs/IMMOGR_ROADMAP.md`. See `docs/DOCUMENTATION_HIERARCHY.md`.

# Mosaic roadmap

## CURRENT ROADMAP CONTROL — 2026-12-24

This file owns the ordered plan and open programme items. Requirements live in `TECHNICAL_SPECIFICATION.md`, observed state in `docs/CURRENT_STATE.md`, decisions in `docs/DECISIONS.md`, rules in `AGENTS.md`. A plan entry is not an assignment for the next session.

There is no persistent `NEXT_PATCH.md`: every session reconstructs the current state and chooses its task according to `AGENTS.md`.

### Open work, in recommended order

| Item | State | Done when |
|---|---|---|
| Signed-in browser walkthrough (Simple, Expert, Architect, ImmoGR) | NOT_VERIFIED | A person or an authorised session completes each journey and the result is recorded |
| Queue consumer, retries and dead-letter queue with a real task | NOT_VERIFIED | One failing and one succeeding task observed in the deployed environment |
| Staged App Builder core (`appBuilder/`) | Not connected to the Worker; owner decision pending | Ported to the Worker with live evidence, or removed |
| Legacy task worker in `Mosaic-data` | Owner decision pending | Workflows and scripts retired, or a current use is recorded |
| Type safety: `any` and empty `catch` blocks | Open | Reduced module by module when a module is changed anyway |
| Large files (`cloudflare/worker/worker.js`, `src/ExpertStepScreens.tsx`, `server/immogr/archive-collector.ts`) | Open | Split along existing responsibilities, without behaviour change |
| Major dependency versions (TypeScript 7, `@google/genai` 3, `lucide-react` 1, `unpdf` 3) | Open | One upgrade per delivery with the full gate |
| Retention of logs and backups in `Mosaic-data` | Deferred by the Owner | Revisit when the repository reaches about 500 MB |

### Completed on 2026-12-24

Single `VERSION` file; run-log archive; generated `AGENTS.md`; workflow failure issues; pinned actions; rehearsed D1 and R2 restore; retired Express server, PostgreSQL schema, unused modules and never-run workflows; dependency updates; strict null checks; short registers with archived history. Details: `docs/DECISIONS.md` and git history.

## Current known high-priority product gap (revalidate every session)

Source and tests do not prove user outcomes. The last known gaps are the unverified signed-in journeys above and answer quality, which only the live Product Lab observes (`docs/USER_VALUE_EVALUATION.md`).

## Standing stages

- **Repository language:** maintained source, tests, scripts and documents are in English; product language support must not shrink because of it. Replace language-specific keyword rules only when an equivalent contract with regression tests exists.
- **Repository minimalism:** keep what current behaviour, verification, security and operations need. Before removing something, trace imports, scripts, workflows in both repositories, unique coverage and every Owner decision the code enforces: D-2026-11-04-02 was lost unnoticed when the Worker replaced the Express server. Retired documents go to `ecooorg/Mosaic-data` `archive/`; retired code stays in git history.

## Roadmap and history rules

- Keep only current and open items here. When an item closes, record the decision in `docs/DECISIONS.md` and remove the row in a later delivery; git keeps the text.
- Never rewrite archived records. They describe their own time and are not instructions.
- `UNKNOWN`, `NOT_RUN`, `BLOCKED`, `TIMEOUT` and `PARTIAL` are never reported as `PASS`.
