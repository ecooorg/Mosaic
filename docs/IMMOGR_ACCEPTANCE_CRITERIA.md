> **Document control (2026-12-05):** These are ImmoGR acceptance checks. All persistence and rendering checks must enforce the non-destructive `propertyId` invariant in `docs/AGENTS_IMMOGR.md` §4.

# ImmoGR — Acceptance Criteria

**Governing contract:** `docs/IMMOGR_MISSION_AND_METHOD.md`. These criteria assess the direct-to-owner prospect register, not a current-listing search engine.

## A. Correct business outcome
- [ ] Output is a register of independent residential properties with rental history and owner/contact intelligence.
- [ ] Historical-only properties are retained when rental evidence falls within the period.
- [ ] No current ad, price, room count, capacity, or availability is required.
- [ ] The report is not dominated by agency/aggregator inventories or URL counts.

## B. Independent source discovery
- [ ] Search begins from locality profile and independently discovered source families, not an existing property list, benchmark, or portal-only seed list.
- [ ] Historical local accommodation brochures/directories, public PDFs, municipal/tourist-office archives, Wayback snapshots, local classifieds, and old owner websites are explicitly searched.
- [ ] Direct owner websites and property-specific public documents are searched.
- [ ] Current tourist directories and booking/aggregator portals are supporting sources only.
- [ ] Each source's dates, page count, pagination, attachments, locality coverage, and retrieval status are recorded.

## C. Complete historical catalogue processing
- [ ] Every available issue/version in the research period is inventoried.
- [ ] Every page, section, appendix, and linked public document is accounted for.
- [ ] Every individual accommodation entry is extracted, not just selected records or entries with live pages.
- [ ] Each entry maps to a property, duplicate, exclusion, or unresolved lead.
- [ ] PDF/OCR limitations are reported page-by-page.

## D. Property and geography validity
- [ ] Each card describes one independent self-contained residential unit.
- [ ] Exact locality is independently verified for each property.
- [ ] Historical/current addresses are reconciled with public official evidence where available.
- [ ] Hotel rooms, beds, hostels, and commercial inventory as a whole are excluded; separately rentable apartments marketed by commercial operators remain eligible.
- [ ] Separate apartments in the same building are not merged without evidence.

## E. Owner/contact intelligence
- [ ] Owner/landlord, host, manager, agency, platform, and tourism-office roles are distinguished.
- [ ] Every owner attribution has exact evidence and confidence.
- [ ] Direct public contacts are separated from intermediary contacts.
- [ ] Unknown owner/contact does not suppress the property.
- [ ] No automated outreach or non-public personal-data collection occurs.

## F. Rental history and status
- [ ] Every rental episode has a date/year or bounded interval, season/format, price period if stated, and source evidence.
- [ ] Document publication date is not automatically treated as rental date.
- [ ] Current status is CURRENT_PUBLIC_OFFER_FOUND, HISTORICAL_ONLY_IN_SEARCHED_SOURCES, or CURRENT_STATUS_UNKNOWN.
- [ ] “No current listing found” is bounded to sources and date actually searched.

## G. Deduplication and reporting
- [ ] Property identity and offer identity are modelled separately.
- [ ] One property can have multiple historical/current offers.
- [ ] Every source entry maps to a propertyId-linked record, a non-destructive possible-identity annotation, a genuinely non-residential pre-admission classification, or an unresolved lead.
- [ ] Property cards appear before methodology commentary.
- [ ] Metrics separately count saved propertyIds, source records, offers, owner attributions, direct contacts, intermediary-only contacts, no-contact cases, unresolved leads, pre-admission non-residential classifications, possible-duplicate annotations and pending work.
- [ ] Every write, migration, export and UI projection preserves the complete pre-existing propertyId set.
- [ ] Distinct propertyIds with matching addresses, URLs, rooms, areas or building identifiers remain separate visible cards.
- [ ] Existing ambiguous, incomplete, aggregate-looking and building-level records remain visible with review status; the exclusion ledger never suppresses them.
- [ ] URL counts are never presented as property counts.
- [ ] Completeness claims match actual source/page coverage.

## H. Prohibited regression
- [ ] No former Surface A / Surface B split.
- [ ] No five-fact monthly CHF / 3.5–5.5 room gate.
- [ ] No portal-first or agency-first strategy.
- [ ] No benchmark or existing `data/` property list as search seed, hint, enrichment, or validation input.
- [ ] No current-availability requirement.

## Crawl discipline and universality
- [ ] No URL is queued without a locality or property signal; the report shows the share of queued URLs that are on-locality and the count dropped with reasons.
- [ ] External pages reached through search engines or aggregators are read once and not crawled onward.
- [ ] Sources, candidates and verified properties are reported as three separate counts.
- [ ] The report shows new verified properties per 100 fetched pages and the yield per source.
- [ ] Rotating catalogues are re-read until repeated loads reveal no new entries.
- [ ] The same method runs on a second locality without code changes.
- [ ] A comparison with a reference list, if the Owner asked for one, is made only after results are frozen and lists found, missed and reason per reference property.

## Deliverable form
- [ ] The output is a numbered list of property cards with the card count in the first line, in the layout of the Owner's sample; there is no essay or overview report.
- [ ] Homes advertised today are included and flagged; short-term and long-term rental history both qualify.
- [ ] Output cards carry rental history, role and confidence, and marketing status in addition to the sample fields.


## I. Compact card presentation

- [ ] The original full HTML archive remains unchanged as a backup.
- [ ] The compact HTML file is generated from the canonical JSONL registry.
- [ ] The locality index appears before any explanatory copy, has four desktop columns, is alphabetically sorted and shows counts for all 45 target localities, including zero counts.
- [ ] Cards are grouped by locality and alphabetically sorted within each locality.
- [ ] Every card uses the same visible field order: address, room count, price, Google Maps link, contact information and short description; no additional title or duplicate locality field appears.
- [ ] Non-primary supplementary information and provenance are hidden in a collapsed “Additional details” section.
- [ ] High-probability characteristics marked `requires_confirmation` appear immediately in the visible card, separate from confirmed characteristics, with confidence, explicit confirmation warning and source link when available.
- [ ] Provisional room count and dwelling area are visibly marked as preliminary when their field-level evidence requires confirmation.
- [ ] Every card has the same primary field structure even when values are missing or source metadata varies.
- [ ] Application screen and compact HTML export use the same presentation contract.
- [ ] All links and disclosure summaries use standard blue link styling.
