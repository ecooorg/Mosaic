> **Document control (2026-12-05):** HTTP/API contracts; verify each contract against routes and regression tests. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

# API Contracts

**Authority:** Normative user-facing behavior and acceptance live in `../TECHNICAL_SPECIFICATION.md`; route ownership and input/output contracts must agree with the running source. This file is the navigation and implementation contract, not a parallel product spec.

## Contract rules

- All public/API routes must validate inputs, return documented status/error shapes, and apply the relevant authentication, CSRF, rate-limit, budget, and feature-gate policies.
- Keep model-provider credentials and direct provider requests server-side.
- User-visible agent identity is exactly Conversational, Expert, Architect. Internal legacy keys are implementation details and must not leak into the user-facing mode selector.
- Architect endpoints must implement one flow and a single completion contract. No API or client contract should require selecting novice/professional Architect modes.
- Download endpoints must enforce ownership/authorization, artifact existence, integrity, and status-specific delivery policy. A `PARTIAL` result must not be silently presented as a complete successful artifact.
- Error responses must be actionable, truthful, and distinguish invalid input, missing resources, authorization failure, provider/model failure, validation failure, and internal failure where supported.

## Source inspection

The current route inventory is generated at `generated-route-inventory.json`. Routes are dispatched in `cloudflare/worker/worker.js`; the Expert stages are in `server/expertStages.ts`. `TECHNICAL_SPECIFICATION.md` §4 remains the detailed normative API section. If this navigation summary and the source/spec diverge, record the discrepancy and resolve it in the authoritative spec before relying on either behavior.

## API change acceptance

For a changed endpoint, provide: contract tests for success and failure, authorization tests where applicable, a compatibility decision for existing clients, and realistic user-flow evidence if the endpoint affects user-visible outcomes. Test stubs do not establish deployed/live behavior.


## Generated route index (source inventory, not a complete API schema)

The table below is generated from `docs/generated-route-inventory.json`. It prevents routes from disappearing from the documentation map, but it does **not** claim that every endpoint has a fully specified request/response schema, auth matrix, or error catalogue. Until each row receives a detailed contract, use the implementation source and `TECHNICAL_SPECIFICATION.md` §4 as the authoritative behavior; do not infer a missing contract from this index.

<!-- BEGIN GENERATED ROUTE INDEX -->
| Method | Path | Registration source | Contract detail status |
|---|---|---|---|
| `POST` | `/__ops/immogr-diagnostics` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/__ops/provider-usage` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/__ops/queue-health` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/__ops/replay` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `ALL` | `/api/agent/architect` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `ALL` | `/api/agent/conversational` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `ALL` | `/api/agent/expert` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/attach` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `ALL` | `/api/conversation` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `ALL` | `/api/conversations` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/diagnostics` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/diagnostics/immogr` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/diagnostics/run` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/expand` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/experiment-draft` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/export-document` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/forecast-wording` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/health` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/immogr/candidates` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/immogr/external-search` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/immogr/process` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/immogr/search-all` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/immogr/status` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/knowledge-map` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/login` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/logout` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/neutralize` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/premortem` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `DELETE` | `/api/projects/:projectId` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/analyze` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/approvals` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/approvals/:id2/decision` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/artifact-versions` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/artifacts` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/artifacts/:id2/download` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/artifacts/:id2/inspect` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/artifacts/:id2/versions` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/artifacts/upload` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/budgets/:id2/:id3` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `PUT` | `/api/projects/:projectId/budgets/:id2/:id3` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/code` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/code/build` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/code/build/:id3` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/code/build/:id3/cancel` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/code/build/:id3/file` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/code/build/preview` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/code/continue` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/decisions` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/decisions` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/items/review` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/ledger` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/plans` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/plans` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/plans/:id2/tasks` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/settings` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `PUT` | `/api/projects/:projectId/settings` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `PUT` | `/api/projects/:projectId/state` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/tasks` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/projects/:projectId/tasks/:id2` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/tasks/:id2/queue` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/projects/:projectId/tasks/:id2/validate` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/radar` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/redteam` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/redteam-pair` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/review` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/revise-document` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `GET` | `/api/session` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/synthesis` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `POST` | `/api/understand` | `server/expertStages.ts` | Source inventory only; detailed request/response schema pending |
| `GET` | `/health` | `cloudflare/worker/worker.js` | Source inventory only; detailed request/response schema pending |
<!-- END GENERATED ROUTE INDEX -->


## Authenticated Worker runtime diagnostics (P133.97)

The Cloudflare Worker exposes the following read-only diagnostic endpoints behind the existing authenticated-session boundary:

- `GET /api/diagnostics` and `GET /api/diagnostics/run` — inspect Worker bindings, D1 query availability, ImmoGR R2 cache metadata, configured secret presence, GitHub token identity and private manifest readability.
- `GET /api/diagnostics/immogr` — run the same checks and force the full private ImmoGR source-to-R2 refresh path. This can update the existing staging R2 cache but does not modify the private GitHub source repository.

Each response includes a request ID, generation time, duration, overall health, per-check status and bounded diagnostic metadata. GitHub failures include HTTP status, sanitized response message, documentation URL, request ID, SSO and rate-limit metadata where supplied. Never return token values, Authorization headers, session material, request bodies, prompts or private registry records. Diagnostics must not enqueue jobs or invoke AI inference. Missing authentication returns the normal API authorization error; diagnostics are not guest-accessible.
