# Mosaic Cloudflare Worker

Staging API for the Mosaic Pages application. This Worker is isolated from BiForge and is not a production cutover.

## Implemented

- `GET /health`: reports runtime bindings.
- `POST /api/login`: validates a GitHub fine-grained PAT against the private `ecooorg/Mosaic-data` repository and creates an opaque D1 session. The PAT is not stored in D1.
- `GET /api/session` and `POST /api/logout`: session lifecycle.
- `POST /api/conversation`, `/api/agent/conversational`, `/api/agent/expert`, `/api/agent/architect`: one shared AI Core with workspace instructions. Simple uses `@cf/ibm-granite/granite-4.0-h-micro`; Expert and Architect use `@cf/google/gemma-4-26b-a4b-it`. If the primary model errors or returns an empty response, the Worker retries with the other model already available on the Workers AI binding.
- Inference uses the Workers AI Free allocation (10,000 neurons/day); on the Free Workers plan, requests stop when that daily allocation is exhausted. No paid billing method was added.
- `/api/projects`: D1 project list/create/read/update/delete and optimistic state versioning. Architect also persists plans, plan approvals, tasks, project decisions, settings, budgets, event history and versioned artifacts in D1/R2. Plans create a five-stage task graph; the owner must approve before tasks become runnable. Task execution is queued, produces a Markdown deliverable, and pauses at human validation with evidence before completion.
- `POST /api/immogr/search-all`: refreshes the canonical JSONL registry read-only from `ecooorg/Mosaic` (with the legacy `ecooorg/bf` copy as initial fallback), stores it in private R2 and streams cards in bounded pages. It appends separately labelled, unverified discovery leads from D1.
- `GET /api/immogr/status` reports collection cadence, last run and discovery counts. `POST /api/immogr/process` runs a bounded locality search on demand. A Worker Cron Trigger runs every three hours and searches five of 45 Graubünden localities per cycle using Tavily/Brave. Results are deduplicated by canonical listing URL and stored with source URL, provider, publication metadata and discovery timestamps. They remain unverified until a person checks the original listing.
- Web Search: explicit web-search requests and clearly current-information queries use Tavily (preferred when `TAVILY_API_KEY` is configured) or Brave Search (`BRAVE_SEARCH_API_KEY`; set `WEB_SEARCH_PROVIDER=brave` to force it). News-intent requests use the provider's news/freshness mode with a one-day window where supported. Results are bounded to five HTTPS sources, passed to the model as untrusted evidence, and returned in response metadata. The model is instructed to cite exact article URLs, disclose unknown publication dates, and never claim a result is from today without evidence. Search failures never block normal AI generation.\n- Weather: current-weather intent is detected separately from general weather education. A live lookup is attempted only when a supported location is present; a missing or unresolved location is disclosed instead of guessed. Provider failures do not block normal AI generation.
- CORS is restricted to the Mosaic GitHub Pages origin and localhost development.
- Structured, content-minimized request logs; no prompts, credentials or property contact records are logged.

## Not yet implemented

- Executable ZIP/code-builder generation and continuation on the Cloudflare runtime (the Architect task workflow currently creates reviewable Markdown deliverables; the full Node AppBuilder pipeline remains in the main backend).
- Deep extraction of every portal-specific field and automated identity/availability verification for ImmoGR leads. Automated discovery is deliberately marked unverified; human review remains required.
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

## Guest access in staging

When the browser is in explicit guest mode, the adapter forwards the guest header for the conversational, Expert and Architect chat routes, the stateless Expert analysis routes, and the read-only ImmoGR registry routes. The Worker rate-limits these requests with the existing guest limiter. Project CRUD, plan approvals, task execution and artifact writes require a signed-in session. ImmoGR search and collection status are read-only guest routes; on-demand discovery is rate-limited.

The bounded web-search provider timeout is 12 seconds. If the model cannot produce citations that exactly match retrieved sources after one repair attempt, the Worker returns a deterministic list of the retrieved source titles, exact URLs, available dates and snippets rather than unsupported links. Architect queue retries are capped at three attempts and route failed messages to the configured dead-letter queue.

## Search diagnostics

- Every requested live search writes a bounded record to D1 `search_diagnostics` (14-day retention). It includes request ID, provider/status/latency, source title/URL/publication date/snippet, a one-way prompt hash and query length, citation/date-claim quality counters, and whether the citation-repair pass was attempted and succeeded.
- Raw prompts, model replies, user identifiers, API keys and authorization headers are never stored in the diagnostic table.
- The table is created by migration `migrations/0002_search_diagnostics.sql`. Operators can read it through the Cloudflare D1 API or the connected Cloudflare tools; records can be joined to Worker request logs using `request_id`.
- Quality statuses distinguish provider failure/unavailability, missing model citations, unsupported links, and citations that match supplied search results. This is instrumentation, not a guarantee that a source is trustworthy or that its claims are true.

- The Pages browser smoke has a one-shot live Tavily probe. A push commit whose message contains `[live-search-smoke]` enables it for that run only; the probe reports request ID, provider, latency and source counts without printing prompts, answers or secrets.

- The one-shot live smoke also exercises the search-answer citation repair pass and writes its result/source audit to D1 for operator review.
