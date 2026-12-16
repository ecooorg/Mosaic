# Mosaic Cloudflare Worker

Staging API for the Mosaic Pages application. This Worker is isolated from BiForge and is not a production cutover.

## Implemented

- `GET /health`: reports runtime bindings.
- `POST /api/login`: validates a GitHub fine-grained PAT against the private `ecooorg/Mosaic-data` repository and creates an opaque D1 session. The PAT is not stored in D1.
- `GET /api/session` and `POST /api/logout`: session lifecycle.
- `POST /api/conversation`, `/api/agent/conversational`, `/api/agent/expert`, `/api/agent/architect`: one shared AI Core with workspace instructions. Simple uses `@cf/ibm-granite/granite-4.0-h-micro`; Expert and Architect use `@cf/google/gemma-4-26b-a4b-it`. If the primary model errors or returns an empty response, the Worker retries with the other model already available on the Workers AI binding.
- Inference uses the Workers AI Free allocation (10,000 neurons/day); on the Free Workers plan, requests stop when that daily allocation is exhausted. No paid billing method was added.
- `/api/projects`: D1 project list/create/read/update/delete and optimistic state versioning.
- `POST /api/immogr/search-all`: lazily copies the canonical JSONL registry read-only from `ecooorg/bf` to private R2 and streams cards in bounded pages.
- Web Search: explicit web-search requests and clearly current-information queries use Tavily (preferred when `TAVILY_API_KEY` is configured) or Brave Search (`BRAVE_SEARCH_API_KEY`; set `WEB_SEARCH_PROVIDER=brave` to force it). Results are bounded to five HTTPS sources, passed to the model as untrusted evidence, and returned in response metadata. Search failures never block normal AI generation; the assistant must disclose when current information could not be verified.\n- Weather: current-weather intent is detected separately from general weather education. A live lookup is attempted only when a supported location is present; a missing or unresolved location is disclosed instead of guessed. Provider failures do not block normal AI generation.
- CORS is restricted to the Mosaic GitHub Pages origin and localhost development.
- Structured, content-minimized request logs; no prompts, credentials or property contact records are logged.

## Not yet implemented

- Queue consumer and durable asynchronous task lifecycle.
- Full Architect plans, approvals, tasks, code generation/review and artifact workflows.
- ImmoGR new source acquisition, extraction, enrichment and scheduled maintenance.
- External AI-provider fallback (the current fallback is between two Workers AI models only; no external provider credentials are wired into this staging Worker).\n- Automatic broad web-search planning, query rewriting, multi-query retrieval, source trust scoring and full BiForge search-provider parity (the Worker currently supports one bounded Tavily/Brave lookup).
- Authenticated GitHub OAuth round-trip and real user-session browser-to-Worker acceptance. The Pages browser smoke now exercises the public guest AI path against staging; it does not simulate a signed-in user session.\n\nImmoGR remains its own property-research product workflow, not a fourth conversational agent. Architect chat routing is present, but the full Architect project/task/artifact workflow is not yet ported.

## Resources

- D1: `mosaic-staging-db`
- R2: `mosaic-staging-objects`
- Queues: `mosaic-tasks-staging` and `mosaic-dlq-staging`
- Workers AI binding: `AI`
- Worker: `mosaic-api-staging`

The immutable `ecooorg/bf` repository, the production `biforge` Worker, and the existing `aether-chat-api` Worker are not modified.
\n\n## Optional search secrets\n\nConfigure one provider in the `mosaic-api-staging` Worker environment: `TAVILY_API_KEY` (preferred by default) or `BRAVE_SEARCH_API_KEY`. Optionally set `WEB_SEARCH_PROVIDER=brave` to force Brave. Without a configured key, explicit live-search requests still receive a normal AI response, but the model is instructed to disclose that live sources could not be verified. Never place provider keys in frontend variables or source control.\n