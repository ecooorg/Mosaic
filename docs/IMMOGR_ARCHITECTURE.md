> **Authority correction (2026-12-05):** This architecture describes components and implementation status, not permission for destructive identity resolution. The canonical card key is `propertyId`; preserve every ID, never merge distinct IDs, and keep uncertain or aggregate-looking saved cards visible with review status. See `docs/AGENTS_IMMOGR.md` §4.

## Canonical residential property registry (Owner directive 2026-12-04)

`data/immogr/registry/properties.jsonl` is the only source of ImmoGR property cards. The application screen, search endpoints, saved-card API and compact HTML view read this full canonical registry and no other card store. Locality `properties.jsonl` files are ingestion staging only; `saved-cards.json` and the Markdown card export are retired. The only derived card file retained in the repository is `data/immogr-properties-compact.html`.

The screen and HTML view are generated from the canonical registry. They do not merge legacy cards, read locality staging as a fallback, or read the recovery archive directly. The immutable recovery document and per-locality staging files are source/provenance material only; `excluded-properties.jsonl` is an audit ledger, not a second source of user-facing cards.

The compact screen and HTML cards show property type and characteristics in the primary visible area. They also show a separate `Property page` link only when the canonical evidence contains a stable property-specific detail URL and the source title/entry/quote matches the card's property identity. Locality/category feeds, portal matching lists, agency home pages, and contact/impressum pages are not accepted as object links; cards without a verified direct detail URL display `No direct link found`. Other provenance and supplementary attributes remain in the collapsed `Additional details` section.

Canonical user-facing identity is keyed by `propertyId`. Preserve every existing ID and keep distinct IDs as distinct cards. A listing URL, EWID, exact address, room count, dwelling area or other similarity may be recorded as a candidate identity signal or possible-duplicate annotation, but must never merge distinct IDs or remove/hide a card. Additive evidence enrichment is allowed only for the exact same `propertyId`. Existing uncertain, incomplete, aggregate-looking, building-level or validation-flagged records remain in the canonical registry and rendered inventory with review status. The exclusion ledger is audit-only and never suppresses a card. This is the operative identity contract; earlier merge/exclusion heuristics are superseded.

# ImmoGR — Architecture and Implementation Boundary

**Product authority:** `docs/IMMOGR_MISSION_AND_METHOD.md`. This document distinguishes the required target architecture from capabilities verified in the current implementation.

## 1. Product workflow

`locality profile → approved source families → relevance-gated source queue → document/page capture → catalogue-entry extraction → independent residential-unit candidates → property/owner resolution → evidence-backed register`.

ImmoGR is a historical-first, direct-to-owner prospect research system. The user-facing view loads cards only from the full canonical registry when a locality is selected. **Local search** refreshes that saved registry view for the selected locality and never launches web search. **External search** is a separate explicit action that discovers and stages current-listing candidates as unverified leads, then displays them in a separate candidate section; it does not merge them into local results or silently import them into the canonical registry. Raw captured-document extraction and canonical persistence remain in the separate scheduled archive-processing workflow; foreground invocation of that processor is not yet implemented.

## 2. Target components

1. **Locality profile:** canonical locality, boundary, postal code, aliases, historical names, language variants, exclusions and research period.
2. **Independent source discovery:** historical accommodation brochures, tourist-office archives, municipal documents, local newspapers/classifieds, individual owner sites and permitted archive infrastructure.
3. **Source inventory/coverage ledger:** publisher, source family, dates, issue/version, page count, pagination, attachments, locality evidence and retrieval/extraction status.
4. **Document/catalogue extractor:** enumerate pages and individual accommodation entries; preserve page-level provenance and report unsupported/OCR gaps.
5. **Property resolver:** resolve each catalogue entry to one independent residential unit and confirm exact locality/unit type.
6. **Rental-episode resolver:** attach dated rental offers to a property without confusing publication date with rental date.
7. **Owner/contact research:** distinguish legal owner, landlord, host, manager, agency, platform and tourism-office contact.
8. **Deduplication:** keep property, rental offer, person, contact and source-record identities separate.
9. **Prospect assessment:** bounded current-marketing status, evidence strength, direct-contact availability and outreach-priority hypothesis.
10. **Audit/report:** source/page/entry coverage, candidates, exclusions, conflicts and unresolved work.

## 3. Evidence boundaries

- Every fact must retain its source URL/document ID, exact page/section or entry, quotation/field, publication date when known, retrieval date and confidence.
- A source record, URL, page or catalogue is never a property count.
- A catalogue with multiple eligible entries must yield multiple candidate units; possible identity matches are annotated for review and distinct propertyIds are never merged.
- A search-result snippet is a lead, not property or owner evidence.
- A host/contact is not automatically the legal owner.
- Missing owner/contact/current listing does not exclude a supported historical rental candidate.
- Separate self-contained apartments in one building remain separate properties.
- Hotel rooms, beds, hostels and group dormitories are not independent residential units. A self-contained apartment remains eligible even when marketed by a hotel/operator.

## 4. Public retrieval and privacy

Use lawful public retrieval only. Respect robots, authentication, paywalls, CAPTCHA, rate limits, SSRF protections, timeouts and response-size limits. Never bypass technical restrictions. Do not collect sensitive personal information. No automated messages, calls, enquiries, bookings or outreach.

## 5. Verified implementation status (2026-12-02)

Current implementation status must be verified against the current source tree and deployed commit before this table is treated as evidence. This is a dated implementation snapshot, not a runtime health assertion.

| Capability | Status | Evidence / boundary |
|---|---|---|
| Canonical-registry-only locality view | IMPLEMENTED | Application startup loads the canonical registry, groups cards by locality, and filters the same records for the selected locality. Locality staging, recovery documents and legacy saved-card files are not screen read sources. |
| 45 locality profiles | IMPLEMENTED | The locality index contains the four calibration localities plus 41 additional targets; every target has a dedicated archive workspace. |
| Scheduled source collection | IMPLEMENTED / PARTIAL | GitHub Actions runs every five minutes; each cycle selects five localities sequentially, prioritizes empty-card archives, probes registered providers and captures up to one pending source per locality within a 240-second budget. Nine successful cycles cover the 45-locality target set in approximately 45 minutes. Render KeepAlive remains liveness-only. Coverage and source-family completeness are not yet achieved. |
| Admission/relevance filtering | IMPLEMENTED | Whole-phrase locality signal, date-window checks, junk-title and search-index rejection run before queue admission; current-tourism links are restricted to accommodation-related sources; non-accommodation tourism pages and IIIF stubs are excluded; captured content is checked before archiving. |
| Queue ordering | IMPLEMENTED | New child links are not admitted while any relevant old pending source remains. Empty-card localities are prioritized for scheduled discovery. Collection and property processing have in-process locks. |
| Concurrent GitHub persistence | IMPLEMENTED / PARTIAL | Non-force `main` updates, bounded fast-forward conflict retry and batch continuation after source errors are covered by regression tests. A transient GitHub 403 has been observed and must remain monitored. |
| Automated text/PDF extraction | IMPLEMENTED / PARTIAL | Public text and text-layer PDFs are extracted up to 100,000 characters (owner PDFs: 1,500,000). The former 2,000-character local cap is absent. E-Periodica navigation-only shells are not treated as full text; IIIF canvases are image references, not OCR. Image-only PDFs still require manual review or OCR. |
| Owner-supplied PDF intake | IMPLEMENTED | Files in `data/immogr/archive/manual_uploads/` are routed by locality filename aliases, checksummed and text-extracted up to 1,500,000 characters. The original-binary rights gate remains separate. |
| Catalogue and historic-archive entry parser | IMPLEMENTED / PARTIAL | Numbered and unnumbered residential entries from historical/current tourism catalogues, newspapers/classifieds, Wayback, E-Periodica, SwissCollections and owner-supplied PDFs can become evidence-linked `needs_review` candidates. Hotel/group rooms are excluded; locality-specific entries in regional guides must carry locality/postcode evidence. |
| Local archive search | IMPLEMENTED | Local search refreshes the saved canonical registry and displays cards for the selected locality. It does not invoke web search or mutate data. |
| External discovery candidates | IMPLEMENTED / PARTIAL | Explicit external search uses Tavily first and Brave as fallback when configured. Candidate leads are stored separately as unverified discovery records; no automatic canonical import occurs. |
| Owner/landlord resolution and direct-contact attribution | NOT_IMPLEMENTED end-to-end | Roles and contacts are part of the target model; systematic resolution/verification remains unfinished. |
| Historical address reconciliation and complete rental episodes | NOT_IMPLEMENTED end-to-end | No complete locality-wide reconciliation/episode verification has been demonstrated. |
| Full 2006–2026 source/page/entry coverage | NOT_IMPLEMENTED | The year ledger is generated, but empty years and unprocessed issues remain explicit gaps. |

Latest source-year evidence is still sparse: Tschiertschen's main catalogue is 2015/16; Praden has three current regional-directory entries but no identified historical Praden catalogue; Chur candidates come from 2023, 2023/24 and 2024 guides; Passugg has no unit-level rental evidence. The configured 2006–2026 period is therefore not a completed 20-year archive.

The live per-locality counts, pending/captured/manual-review source counts, family breakdown and 2006–2026 year coverage are in `data/immogr/archive/queue-summary.json` and the 45 locality manifests. Those files are the source of truth for changing counts; do not hard-code a previous snapshot into this document.

## 6. Retired product concepts

The former Surface A / Surface B split, five-fact monthly-rent gate, 3.5–5.5 room gate, agency/aggregator-first source registry, benchmark-driven retrieval and old foreground discovery decisions are retired. Historical records may remain for audit only; they are not current requirements or discovery inputs.

## 7. Owner-approved archive-first architecture

The ImmoGR button invokes locality-scoped extraction over already captured `documents.jsonl` and extracted text in `data/immogr/archive/<locality-id>/`, persists new/updated `properties.jsonl` records on `main`, then reloads the locality archive. It never invokes the shared BiForge search carousel, external search engines, or source discovery. Repeated clicks skip unchanged documents by parser-version + extracted-text SHA-256 and enrich only the exact same propertyId; similarity matches are review annotations, never destructive merges.

Archive collection is separate and resumable. Durable locality files include `manifest.json`, `source-registry.json`, `documents.jsonl` and `properties.jsonl`. The global source inventory and queue/year-coverage summary live under `data/immogr/archive/`. Missing files or empty catalogues mean “not yet archived”, not “no property exists”.

## 8. Owner-supplied manual PDF processing

`data/immogr/archive/manual_uploads/` is a shared intake folder. The indexer identifies PDFs by explicit locality filename aliases, extracts text, computes SHA-256 and presents the documents to the scheduled property processor. Manual PDFs are not merely attached as search evidence: the catalogue parser also examines their numbered and unnumbered residential entries and can create evidence-linked `needs_review` candidates. It does not fabricate a property when the document contains no eligible rental entry.

For regional/multi-locality catalogues, an entry must identify the target locality or postal code; neighbouring-locality entries remain unassigned. Image-only, encrypted, corrupt, oversized or inaccessible PDFs are not silently treated as processed; they remain skipped or manual-review gaps. Original binary retention remains subject to the repository rights gate.


## 9. Runtime diagnostics and bounded processing (2026-12-02)

The production archive collector and property-card processor emit structured JSON events prefixed with `[ImmoGRDiagnostics]` to Render application logs. Events carry a run/request ID and cover cycle start/end, GitHub tree snapshot identity, locality batch selection, per-locality document/property counts, per-document extraction outcomes, candidate-card formation, archive write paths/byte counts/commit SHA, local archive search counts, durations and process memory snapshots. Logs must never include access tokens, raw page bodies, extracted full text, or private contact payloads.

Property-card processing is round-robin and bounded to one locality per cycle. It must not parse all 45 locality document/property archives into one Node.js heap at once. The raw GitHub text cache is bounded by both entry count and total bytes and excludes large blobs. Locality selection advances in-process between cycles; a process restart may restart the round-robin cursor without losing archive data or processing eligibility.

Diagnostic counts distinguish source documents, extracted candidates, saved property records, evidence, rental episodes, owner-role attribution, and public contacts. A candidate is not a verified property or an owner record. Render memory and run diagnostics are operational evidence, not proof of complete archive coverage.


## 10. Incremental discovery and extraction budgets (2026-12-02)

- Selecting a locality reads saved `properties.jsonl` records before the user presses New search. New search runs targeted extraction over the selected locality's already captured documents, then refreshes the cards. It does not clear cards or invoke external search/source discovery.
- The collector rotates one locality per discovery cycle, persists provider cursors even when a page contains no new leads, and deduplicates against the saved source inventory. Wayback CDX has a 24-hour per-locality cooldown.
- Each KeepAlive collection cycle captures at most two sources within 150 seconds. Property processing remains one locality per 10-minute cycle; its round-robin cursor is persisted to the GitHub inventory even when a locality has no new evidence.
- A document extraction checkpoint records parser version, text SHA-256 and candidate count. Unchanged documents are skipped on repeated button presses; only new or changed evidence is processed. Existing property records are loaded first and enriched additively only when propertyId matches exactly; distinct IDs remain distinct.


The canonical `properties.jsonl` file is strict JSONL (one complete JSON object per physical line). `manifest.json` records the source-row count, exclusion counts and final canonical residential-unit count. A successful build commits the canonical registry, exclusion ledger and single compact HTML derivative to `main`.


## Print-source intelligence extension

The six-stage target flow is source discovery, bounded document capture, document intelligence (PDF extraction/OCR), individual property extraction, evidence and non-destructive identity review, and archive persistence plus source-yield feedback. Reusable primitives are in `server/immogr/source-intelligence.ts`. PDF OCR is called by scheduled collection; the runner installs Poppler/Tesseract when missing, and document records preserve OCR method/language/page diagnostics, including pages that required the alternate OCR layout pass. A one-time queue reactivates legacy scanned PDFs that were previously marked OCR-required. Common Crawl is now part of scheduled discovery and retrieves the indexed WARC byte range rather than treating the original dead URL as the archive payload. Registered Swiss catalogue templates are also probed in the scheduled fan-out, with entry-level locality evidence required before admission. Discovery results now expose per-family lead yield. The six-stage runner remains a callback contract rather than the collector's top-level orchestrator; scanned-PDF backfill and real-world yield are pending runtime evidence.
\n\n### Scheduled print-source pipeline integration (2026-12-05)\nThe scheduled archive collector now invokes the six-stage runner under its existing writer lock. Common Crawl WARC retrieval and registered Swiss archive catalogue search are in the discovery fan-out. Document intelligence accepts born-digital/scanned PDFs and raster scans (PNG/JPEG/TIFF/BMP), with Tesseract TSV line geometry and alternate page segmentation for sparse pages. Per-provider yield and failure telemetry is persisted. A successful production OCR backfill remains a separate acceptance gate.\n

## Implementation reconciliation — 2026-12-17

The implementation has moved beyond the older 2026-12-02 status table above. Treat that table as a dated historical snapshot, not a current status report. The source-backed snapshot is docs/CURRENT_STATE.md; the current product mission remains IMMOGR_MISSION_AND_METHOD.md.

### Current canonical registry

The current manifest at data/immogr/registry/manifest.json identifies data/immogr/registry/properties.jsonl as the sole user-facing card source and data/immogr-properties-compact.html plus the ImmoGR application screen as derived projections. Locality archive files are staging/provenance; recovery and exclusion files are audit/recovery material, not fallback card stores.

Manifest snapshot generated 2026-12-17 03:34:24 UTC:
- 45 localities.
- 270 staged property records.
- 563 canonical residential units.
- 45 canonical property fields with a uniform top-level JSONL shape.
- 216 audit-ledger records. This is an audit count, not a count of hidden canonical cards.

Do not conflate staged records and canonical residential units. Preserve every propertyId; distinct IDs remain distinct cards. Similarity, shared address/building or portal identifiers may be review evidence but never an automatic merge/suppression rule. Enrichment is additive only for an exact matching propertyId.

### Current acquisition and runtime surfaces

- server/immogr/ contains archive collection, canonical registry construction, locality profiles, bounded discovery, deterministic extraction, page classification/fetch/parse, owner/contact intelligence, source intelligence and run diagnostics.
- src/immogr/ contains UI-facing types, locality data, display projection and local page inspection; src/ImmoGR.tsx is the workspace surface.
- GitHub Actions contains dedicated manual/scheduled archive capture, collection, processing, discovery, enrichment and compact-render workflows. Their trigger policy and latest run must be checked before asserting operational cadence.
- The Cloudflare staging Worker has a separate bounded ImmoGR discovery path. Its unverified discovery leads are not interchangeable with the canonical historical archive registry.

Recent code changes tightened Homegate/ImmoScout result filtering: agency pages, category/search/list pages and pagination-style URLs are rejected as property-detail candidates; direct property URLs and portal-specific identifiers are retained. Regression tests cover these filters. This does not prove all portal records are correct or fully enriched.

The 2026-12-17 contact-enrichment report covers 270 staged cards and reports zero new addresses, phones or emails in that pass. It is a pass-specific counter, not evidence that all canonical properties have complete contact details.

## 11. Candidate reading, grouping and manual page capture (2026-12-25)

- `cloudflare/worker/immogr-fields.js` reads rooms, monthly rent, living area and street address from a listing's title and snippet when a card is built, names its kind (rent, sale, not a listing, not housing, removed, unclear) and groups records by listing number. Stored rows are not rewritten, so the same rules apply to records found later.
- Manual page capture: the red banner opens the listing; the helper `public/immogr-helper.user.js` (Tampermonkey or another userscript manager) posts its title, text, structured data and contact links to `POST /api/immogr/capture`; the pasted-text fallback uses the same route. Saved pages are kept in the D1 table `immogr_captures` (in the daily backup with every other table) and are applied to candidate and registry cards when they are read. A registry card matches by its id, or by a listing number. Recommendation blocks and portal-wide contacts are left out when a page is read. The canonical registry file is not changed by a capture.
- With the helper a banner opens the listing in a background tab (`GM_openInTab`), which saves and closes itself; the ImmoGR view marks the banner saved and reads its cards again without a reload. While a listing loads, the view asks `GET /api/immogr/capture?cards=…` every 3 seconds (for up to 3 minutes), because the helper's message between tabs did not arrive in Firefox on the Owner's Android tablet on 2026-12-25 although the page was saved within seconds. Several listings can load at once. A tab that stays empty for about 20 seconds, or whose save fails, comes to the front (`window.focus`). Checked with a simulated userscript manager; how a real phone or desktop browser treats background tabs is not yet checked.
- After a save the helper closes the listing tab (`window.close` grant) or, where the browser refuses, returns it to the ImmoGR page. A removed listing is recorded as removed only: its page shows other listings.
- A list page (decided by the address the banner asked for) is not read as one card. The helper (version 5) sends the site's links with the text around each; the Worker keeps the entries with their own link, adds those unknown to the registry and catalogue as candidates and stores the entries with the capture. A card sharing the list takes the one entry with its name. Checked with test data and the layout of chalet.myswitzerland.com; other list layouts are not yet checked.
- Checked on real pages saved by the Owner on 2026-12-25 (ImmoScout24 read correctly; a removed Newhome listing exposed the recommended-listings case above); the automatic closing was checked against a simulated page. A site that changes its layout can leave fields empty; the saved page text is kept for a later reading.
