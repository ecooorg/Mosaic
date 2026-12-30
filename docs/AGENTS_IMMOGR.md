# ImmoGR — module instructions

**Scope:** ImmoGR code, UI, API, archive, data, research, tests and all ImmoGR documentation. These rules are module-specific and supplement repository-root `AGENTS.md`. They do not define a fourth BiForge agent.

## 1. Mission and authority

The mission is a Potential Landlord Register: independently identify residential units with rental history in a selected locality, preserve evidence and rental episodes, and research evidenced owner/landlord/host/manager roles and public contact routes. The canonical mission and method are `docs/IMMOGR_MISSION_AND_METHOD.md`; read it for product/research tasks. The module's ten canonical domain documents are:

- `docs/IMMOGR_MISSION_AND_METHOD.md` — mission, research method and source-independent workflow.
- `docs/IMMOGR_PRODUCT_SPECIFICATION.md` — user outcome, capabilities and non-goals.
- `docs/IMMOGR_ARCHITECTURE.md` — components, data flow and implementation status.
- `docs/IMMOGR_SOURCE_REGISTRY.md` — source families, collection and coverage states.
- `docs/IMMOGR_DATA_MODEL.md` — entity definitions and relationships.
- `docs/IMMOGR_QUALITY_STANDARD.md` — evidence, confidence, quality and identity preservation.
- `docs/IMMOGR_ACCEPTANCE_CRITERIA.md` — verifiable module acceptance criteria.
- `docs/IMMOGR_DECISIONS.md` — current and historical Owner decisions.
- `docs/IMMOGR_KNOWLEDGE_EXTRACTION.md` — lessons and anti-regression guidance.
- `docs/IMMOGR_CONTACT_DISCOVERY.md` — deep public-contact discovery method, Swiss source roles, attribution/confidence, provenance and batch integration.
- `docs/IMMOGR_ROADMAP.md` — ordered module work and evidence-backed status.

Use `docs/DOCUMENTATION_HIERARCHY.md` for the broader subject map and conflict resolution.

## 2. Explicit task-mode matrix

| Mode | Trigger / scope | Network policy | Allowed work | Forbidden work |
|---|---|---|---|---|
| Code, UI and API | ImmoGR registry view and external search | The registry view reads only the saved canonical registry. External search is an explicit separate action that discovers public-web candidates and stages them as unverified leads. | Local registry reads; explicit external discovery; evidence validation and review before any canonical import. | Hidden provider calls from the registry view; treating snippets as evidence; automatic import of external candidates. |
| Scheduled archive collection | Approved collector/workflow, separate from the button | Only the source/provider adapters and public endpoints explicitly registered and permitted by the current source strategy/configuration. | Discover/capture sources, persist source/page coverage and extracted evidence; bounded and resumable processing. | Unregistered provider expansion, access-control bypass, unbounded crawling, automated outreach. |
| Manual public-web enrichment | Explicit Owner request to research/enrich a defined set of current cards or contacts | Open-web search is permitted for the requested manual research, subject to law, privacy, source terms and access controls. | Inspect public pages, property detail pages, official agency/manager pages, public business directories and contact/imprint pages; capture role, directness, provenance and date checked. | Treating snippets as evidence; crawling onward indiscriminately; inferring ownership from a contact; calls/messages/forms/outreach; sensitive or non-public data. |
| Local archive review / audit | Inspect existing archive, source, card or evidence records | Local/repository data only unless separately authorized as manual enrichment. | Validate provenance, coverage, parser output, conflicts and gaps. | Using benchmark/reference property lists as discovery seeds or enrichment inputs. |

If the task does not clearly identify a network mode, default to the least network-capable mode that can complete it. Do not let the manual-enrichment permission leak into the application button or scheduled collector.

## Binding Owner requirements: open view and manual page capture (2026-12-25)

These two requirements were stated by the Owner repeatedly and were lost from the documentation before. Do not remove, weaken or replace them without a new explicit Owner instruction. A test in `tests/cloudflare-private-immogr-source.test.mjs` guards them.

1. **One view for everyone.** ImmoGR is the Owner's private notebook, used from many devices, some without his GitHub account. A guest and a signed-in user see the same information, including published phone numbers and e-mail addresses. No sign-in and no guest choice is needed to read ImmoGR, and stored listing text is not masked. This overrides older ImmoGR privacy and guest restrictions. Exception (Owner, 2026-12-27, D-IMMOGR-091): the guest screen has no top menu and no Candidates button; the cards and their information stay the same.
2. **Manual page capture.** Every card, in the registry and in Candidates, that misses information and links to a page shows a clear red banner. The Owner presses it, the page opens on his device, and what it says is saved into ImmoGR and fills the empty fields without further steps. The Owner opening the page himself is the method for pages that automation cannot read; the application never circumvents a site's block. A browser does not let ImmoGR read another site's tab, so the installed helper `public/immogr-helper.user.js` reads the page the banner opened, and only that page. Pasting the page text is the fallback where no helper can be installed. The Owner does not need to see the listing: pressing a banner keeps him on the list, the helper loads the page in a background tab, saves it and closes the tab, and the banner goes and the card updates without reloading ImmoGR. He can press the next banner at once. The tab comes forward only when it needs him (a “human” check, or a page that stays empty off screen); a page that cannot be saved stays in the background and its card says so. A removed listing gives a card no data. Once a card's page has been saved its red banner is gone, even if the page lacked some fields. A link to the building register, a contact page, a document or a homepage gets no banner. A link to a list gets the banner “PARSE THE LIST” (Owner, 2026-12-25): the list is split into its entries, a card takes only the single entry that names it (its link and weekly price), other entries become candidates, and nothing else is filled from a list. A card with a link to one object opens that object rather than a list. Holiday accommodation stays in ImmoGR: its owners are potential long-term landlords reached before a flat appears on a portal. The “Next 20” button at the top loads the next 20 red banners of the open view in the background (Owner requirement 2026-12-25). Candidates holds only listings the Owner has still to load; every other candidate moves to the registry, is left out, or is decided by the session every 12 hours (Owner, 2026-12-30, D-IMMOGR-093).

## 3. Canonical archive and card flow

- **The registry view** loads the saved canonical registry by itself; it does not call external providers or write data. Localities are chosen in Settings (D-IMMOGR-089). Empty results mean “no saved canonical cards”, not “no properties exist”.
- **External search** is an explicit, separate action in Settings, for one locality. It stages public-web candidates as unverified discovery leads and displays them in a separate candidate section; it never imports them into the canonical registry automatically.
- The registry view does not process raw captured documents. That extraction remains in the separate scheduled archive-processing workflow.
- The canonical user-facing property-card registry is `data/immogr/registry/properties.jsonl`. Locality archives are ingestion/provenance material; `excluded-properties.jsonl` is audit metadata only.
- Selecting a locality loads existing saved cards. New search extracts from already captured documents for that locality, persists evidence and refreshes cards; it does not discover external sources.
- Scheduled collection and extraction are separate resumable processes. Respect bounded batch, memory, time and cache budgets recorded in the current architecture/operations docs.
- Keep source records, physical properties, rental offers, people/organisations, roles, contacts, evidence and prospect assessments as separate entities.

## 4. Non-destructive identity and preservation invariant

One exception: a card the Owner explicitly asks to remove (D-IMMOGR-057). It stays in the excluded file, marked `removedByOwner`, and can be restored.

This rule supersedes every earlier merge, deduplication, exclusion or aggregate-handling rule wherever it conflicts.

1. Every existing `propertyId` must remain represented after every successful write, migration, canonicalization, export and UI projection.
2. Distinct `propertyId` values are distinct cards. Never merge, collapse, overwrite, suppress, hide or omit one ID because address, URL, title, rooms, area, building or other attributes appear similar.
3. For the exact same `propertyId`, enrich additively: union new evidence, aliases, rental episodes, roles and contacts with provenance; preserve prior values and conflicts.
4. Similarity, exact-address matches, listing URLs, EWID, unit references and aggregate/building heuristics may generate review annotations or candidate links only. They are not permission to merge distinct IDs.
5. Incomplete, ambiguous, aggregate-looking, building-level or questionable records remain in the canonical registry and rendered inventory if they are already saved or are plausible residential leads. Add review flags and uncertainty; do not delete them.
6. A definitely non-residential newly extracted item may be classified as non-property only before it is admitted as a plausible residential lead. That classification must not remove or hide an existing saved `propertyId`.
7. The exclusion ledger is never a substitute for a user-facing record and never suppresses the same record from the canonical registry or compact HTML.
8. Every registry write must compare pre-write and post-write `propertyId` sets and fail closed if any pre-existing ID is missing. Regression tests cover incomplete, ambiguous, aggregate-looking, building-level, flagged and same-address/different-ID cases.
9. Every locality archive write must union the worker proposal with the latest remote snapshot before commit; stale workers must not overwrite newer records.

Do not describe this as “deduplication of cards”. Identity resolution may suggest that two records refer to the same real-world dwelling, but until an explicit Owner-approved migration policy says otherwise, preserve both IDs and annotate the possible relationship.

## 5. Research and evidence rules

- The research unit is an independent self-contained residential unit, not a URL, page, listing, source or agency.
- Historical-only rental evidence is valid. Current availability, monthly rent, price, room count, capacity, known owner/contact and live detail-page status are not admission gates.
- Preserve every relevant catalogue page and entry with source, page/entry locator, quotation/field, publication/retrieval dates and confidence.
- Separate owner, landlord, former owner, host, co-host, manager, agency, platform, broker and tourism-office roles. A contact is not automatically an owner.
- Keep unknown facts unknown. Do not invent property addresses from contact postal addresses.
- Report source/page/entry coverage, candidates, verified units, unresolved records, owner-role attributions and direct/intermediary contacts separately. Never count URLs or pages as properties.
- Reference lists and benchmark targets are not search inputs. Any post-hoc comparison requires explicit Owner authorization after the result set is frozen.

## 6. External access, privacy and outreach

Use lawful public retrieval only. Respect robots, authentication, paywalls, CAPTCHA, rate limits, privacy, copyright, retention and technical controls. No sensitive-data inference. No automated outreach, enquiries, bookings or contact submissions. Manual research means reading public material, not contacting people.

## 7. Evidence recency gate for search-quality claims

For every ImmoGR search review, result analysis, quality assessment or claim that a code change improved/worsened search output:

1. Establish the exact latest relevant commit SHA and its successful deployment/live timestamp in the environment being evaluated.
2. Use only runs whose start time is later than that deployment timestamp and that can be shown to have run that exact commit/environment.
3. If the run's commit/environment cannot be established, mark it INELIGIBLE / NOT_VERIFIED and do not use it as post-change evidence.
4. Pre-deployment runs, cached cards, old snapshots and historical counters are historical evidence only; do not mix them into post-change totals.
5. If no eligible run exists, state that no valid post-commit search has been analyzed.
6. A newer relevant commit resets the evidence boundary.
7. Report eligible run IDs, start times, deployed SHA and per-run counters when available.


## 8. UI and delivery

- Application cards and compact HTML use the same canonical display model.
- Explicit user-selected presentation filters may temporarily narrow the visible result set; they must never mutate or suppress records in the canonical registry. Unknown values remain visible unless the user activates a filter on that field. Collapsed detail sections may hide supplementary fields, not the existence of an unfiltered saved card.
- Distinguish code status, tests, CI, deployment, archive coverage and user-value outcomes.
- For any manual research task, deliver the requested records/results before ending; do not force a “Next actions” block on every response.


## 9. Counted manual enrichment runbook

This runbook applies only when the Owner explicitly requests research/enrichment for a specified number of existing canonical cards (for example, “research the next N cards”). It does not change the application button, scheduled collector or discovery scope.

1. Treat N as the exact number of next not-yet-completed canonical cards. Use `data/immogr/registry/properties.jsonl` as the target inventory and preserve canonical order.
2. Use `data/immogr/enrichment/manual-research/progress.json` as the durable cursor/completion ledger when present. Reconcile it against Git history and the registry if missing or inconsistent; never guess or silently skip an unresolved card.
3. Complete all N selected cards in the run where feasible. A no-new-finding card counts only after the required searches/checks were actually performed and the searched scope/limits were recorded. If blocked or time prevents completion, mark PARTIAL/BLOCKED and do not advance the completion cursor past it.
4. Do not expand or shrink N based on quality, locality, similarity or ease. Never delete, hide, suppress, merge away or omit a selected card.
5. Inspect the full canonical record and source context. Search exact/variant names, aliases, locality/address/building and historical references in relevant local languages. Open the underlying public pages; snippets are leads, not evidence.
6. Capture all evidenced public professional contacts and roles relevant to renting/hosting/marketing/managing/brokering/administering the property. Preserve source URL/title, retrieval date, supporting passage, exact published contact, role, directness, property linkage, confidence and review status.
7. Do not infer legal ownership or current mandate. Keep property-linked contacts distinct from building/address candidates, regional routing contacts and historical contacts. Do not replace reliable facts with weaker conflicting evidence.
8. Record narrow negative findings and access limits. No outreach, messages, forms, calls, sensitive-data collection or access-control bypass.

### Write and completion

- Make additive, provenance-backed changes to the canonical registry and progress ledger. Verify JSONL parsing, processed IDs, provenance and full pre-write/post-write propertyId preservation.
- Commit ImmoGR product changes directly to GitHub `main`; do not create branches or PRs. A product change raises `VERSION` as `AGENTS.md` §9.1 says; data-only batches do not. Never hand-edit dependency records.
- Do not modify application code, collector behaviour, scheduled workflows or Render settings during a counted enrichment batch unless separately requested.
- Report requested N and exact COMPLETE/PARTIAL/BLOCKED count; list each processed card and findings or bounded no-finding result; separately count new owner attributions, direct contacts, intermediary contacts and unresolved cases. Link the direct `main` commit. Never claim completion when any selected card is blocked or partial.

## 10. ImmoGR presentation and response contract

- Application cards and compact HTML use the same canonical display model. Presentation limits may collapse supplementary fields but must never hide the existence of a saved card or mutate canonical data.
- The compact index covers all 45 configured target localities, including zero-count localities. Group and sort cards consistently with the current display contract in `docs/IMMOGR_QUALITY_STANDARD.md`.
- Show property facts and evidenced property-specific links; never substitute locality/category feeds, agency home pages or contact pages for an object detail URL.
- For discovery output, put the property-card count first and present numbered cards before methodology commentary. Separate counts for propertyIds, source records, offers, owner-role attribution, direct contacts, intermediary contacts, unresolved candidates and pending source/page work.
- Do not force a “Next actions” block at the end of every response. State concrete remaining gaps only when they materially affect the requested outcome.


## 11. Large canonical registry writes and atomic enrichment completion (mandatory)

The canonical registry is larger than the reliable payload limit of GitHub's Contents API. **Never use the Contents API `create_file` or `update_file` actions to write `data/immogr/registry/properties.jsonl` or other multi-megabyte generated artifacts.** Do not stop after staging research results because a large-file write failed.

### Standard manual-enrichment delivery

1. Research exactly the requested N existing canonical cards and save one dated JSONL batch under `data/immogr/enrichment/manual-research/`.
2. Update `progress.json` with the exact selected IDs, counts, staged file path and `canonicalRegistrySync: "PENDING"`. Do not mark the batch integrated or advance the cursor.
3. Commit the small batch/progress changes to `main`. The serialized `.github/workflows/immogr-compact-render.yml` workflow automatically detects the pending batch and applies it.
4. The workflow's integration script additively writes source-backed evidence, public contacts and optional `fieldUpdates` to exact matching IDs. Field updates are restricted to the documented allowlist (including address, room/area, price, building and renovation facts, floor text, official GWR metadata and agency roles), treat explicit placeholders such as `Not recorded` as empty, fill empty fields only, attach per-field provenance, and preserve populated-value conflicts for review; PARTIAL/BLOCKED statuses remain intact. It verifies JSONL validity, exact batch coverage, uniqueness and the full pre-write/post-write `propertyId` set.
5. The same workflow runs `npm run immogr:export-cards` from the updated canonical registry, verifies the compact HTML card count and presentation, runs ImmoGR archive tests and typecheck, then commits `properties.jsonl`, `progress.json` and `immogr-properties-compact.html` together.
6. Completion is reported only after the workflow commit is visible on `main` and Render deploys that commit. If the workflow fails, the batch remains pending; inspect its logs and fix/re-run the workflow. Never claim that staged JSONL equals integrated cards.

### Large-file write fallback

When a direct Git write is unavoidable, use a real repository checkout and ordinary Git object/commit/push operations, or the Git Data API Blob → Tree → Commit → fast-forward ref sequence. For Git Data API writes, base the tree on the latest `main`, use the exact current head as parent, and update the ref with an expected-SHA lease. If `main` moved, reload and reapply; never force-push. A single logical enrichment delivery must include the canonical registry, compact HTML and progress ledger in one verified commit.

The compact-render workflow is the normal large-file writer. It is serialized with other ImmoGR archive writers and re-runs integration after rebasing on the latest `main`. The integration script is idempotent, so retries cannot duplicate evidence or contacts.


## 11. Printed-source intelligence and six-stage collection

For print-source, archive-discovery or OCR work, read `docs/IMMOGR_PRINT_SOURCE_INTELLIGENCE.md`. Discovery adapters produce bounded metadata leads, not property cards. Prefer embedded PDF text and fall back to page-rendered OCR where Poppler and Tesseract are installed. Preserve Unicode, page provenance, checksums, OCR method, language, page counts and review flags. Low OCR output is not proof that a document contains no properties. The six stages are source discovery, document capture, document intelligence, property extraction, evidence/identity review, and archive persistence/feedback. Keep New Search local-archive-only; scheduled collection remains in GitHub Actions under its writer lock. Do not store large originals without budget and rights checks.
\n\n### Print-source intelligence execution contract\nThe scheduled archive collector is the sole writer-locked entry point for the six-stage source pipeline. Keep source discovery locality-scoped, fetch Common Crawl WARC records only through the validated byte-range adapter, and admit Swiss catalogue links only with locality evidence. OCR may process born-digital/scanned PDFs and PNG/JPEG/TIFF/BMP; preserve extraction method, language, page count, fallback pages, review flag and bounded TSV geometry. Never treat OCR errors or empty output as proof that a source contains no relevant evidence. Keep rights checks and binary-storage budgets in force. Per-provider yield/error metrics are operational diagnostics, not completeness claims.\n

## 12. Deep public contact discovery

For Owner-authorized searches for missing phone/email on existing canonical cards, read `docs/IMMOGR_CONTACT_DISCOVERY.md` before searching. It defines the missing-contact predicate, deep-search sequence, the non-portal source ladder (portals are leads; contacts are sought on advertiser, developer, municipal, tourism, document, archive and registry sources), Swiss source roles, attribution/confidence, the no-contact closing checklist, provenance, batch accounting and canonical integration handoff. Do not confuse the legacy sequential property-review cursor with contact-discovery selection. Keep the application button and scheduled collector unchanged; manual contact enrichment is a separate authorized mode.


## 13. Interface language and source-data boundary

- All ImmoGR interface chrome must be English: navigation, menus, buttons, settings, accessible labels, card field names, fixed explanatory labels, empty-state messages, missing-value placeholders, and compact HTML headings/titles.
- The application card view and compact HTML export must use the same English presentation labels through the shared display model. Do not maintain divergent translations in the two renderers.
- Preserve source values verbatim. Property names, addresses, people and organisation names, descriptions, notes, quotations, contact values, evidence excerpts, source titles and other card text may remain in their original language. Do not translate, transliterate or rewrite these values as part of UI localization.
- Files under `data/` remain exempt from the repository's English-source convention and may contain any language. Localization must not modify canonical records, IDs, provenance, archive content or source documents.
- Add regression assertions for English interface labels in both the application renderer and compact HTML. Do not assert that the complete rendered card contains no non-English text, because original-language card values are intentionally preserved.

## Local page snapshots

A local page snapshot keeps its original public source URL, capture date, exact page or section and owner-reviewed provenance. A page fetcher is only a retrieval utility: it does not set source priorities, property admission, owner attribution or research completeness, and does not replace independent source discovery or full catalogue enumeration.
