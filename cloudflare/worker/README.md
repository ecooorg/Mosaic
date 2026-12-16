# Mosaic Cloudflare Worker

Staging API for the Mosaic Pages application. This Worker is isolated from BiForge and is not a production cutover.

## Implemented

- `GET /health`: reports runtime bindings.
- `POST /api/login`: validates a GitHub fine-grained PAT against the private `ecooorg/Mosaic-data` repository and creates an opaque D1 session. The PAT is not stored in D1.
- `GET /api/session` and `POST /api/logout`: session lifecycle.
- `POST /api/conversation`, `/api/agent/conversational`, `/api/agent/expert`: Workers AI chat using `@cf/ibm-granite/granite-4.0-h-micro` for Simple and `@cf/google/gemma-4-26b-a4b-it` for Expert/Architect reasoning.
- Inference uses the Workers AI Free allocation (10,000 neurons/day); on the Free Workers plan, requests stop when that daily allocation is exhausted. No paid billing method was added.
- `/api/projects`: D1 project list/create/read/update/delete and optimistic state versioning.
- `POST /api/immogr/search-all`: lazily copies the canonical JSONL registry read-only from `ecooorg/bf` to private R2 and streams cards in bounded pages.
- Weather questions: obtains current evidence from Open-Meteo before generating the answer.
- CORS is restricted to the Mosaic GitHub Pages origin and localhost development.
- Structured, content-minimized request logs; no prompts, credentials or property contact records are logged.

## Not yet implemented

- Queue consumer and durable asynchronous task lifecycle.
- Full Architect plans, approvals, tasks, code generation/review and artifact workflows.
- ImmoGR new source acquisition, extraction, enrichment and scheduled maintenance.
- Full web search/provider routing and full BiForge model/provider parity.
- Full end-to-end runtime acceptance against the deployed public Pages site.

## Resources

- D1: `mosaic-staging-db`
- R2: `mosaic-staging-objects`
- Queues: `mosaic-tasks-staging` and `mosaic-dlq-staging`
- Workers AI binding: `AI`
- Worker: `mosaic-api-staging`

The immutable `ecooorg/bf` repository, the production `biforge` Worker, and the existing `aether-chat-api` Worker are not modified.
