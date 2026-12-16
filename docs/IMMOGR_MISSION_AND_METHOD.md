> **Current method clarification (Owner instruction, 2026-12-05):** The application button is local-archive-only; scheduled collection uses approved registered sources; manual public-web contact enrichment is a separate explicitly requested mode. Preserve all saved `propertyId` values and plausible residential leads. Similarity is a review signal only; distinct IDs are never merged or suppressed. See `docs/AGENTS_IMMOGR.md` §§2–4.

# ImmoGR — Product Mission and Binding Research Method

**CURRENT OWNER-DIRECTED AUTHORITY (2026-12-02).** Selecting a locality displays its saved cards. Pressing New search runs property extraction against that locality's already captured GitHub archive documents, persists new/updated cards, and refreshes the view. Repeated presses skip unchanged documents by parser-version and extracted-text SHA-256. Parser updates bump the parser version so prior zero-candidate documents are reconsidered under the corrected extraction logic. Locality-scoped historic directories use the locality in their metadata/header as context; off-locality owner contact addresses do not cause their property entries to be discarded. Current tourism catalogues continue to require entry-level locality matching. A residential unit with unknown unit type is retained for review; room-count metadata alone never classifies it as a hotel room. The button never performs external web search or source discovery; scheduled source collection remains separate.

## 0. In plain words (read this first)

- Anyone can open a property portal or aggregator and find ordinary apartments for rent. That is **not** this project and not its goal.
- The goal is the opposite: find homes that are **not openly offered for long-term rent** but plausibly could be, above all holiday and tourist homes with a rental history, and find **who owns them and how to reach that owner directly**, so the Owner can personally propose a long-term lease.
- The unit of work is **one physical home** with its owner and contact evidence. It is never a listing, URL, page, agency or portal.
- Old brochures, archives, owner websites and municipal documents are the main sources. Portals, aggregators and agencies only give hints.
- Success is the number of verified homes with owner and contact evidence. Never report URLs, pages, cards or sources as results, and never add them together.
- Tschiertschen is only the calibration locality. Everything must work for any locality (section 12).
- **Why this exists (Owner):** people who look for housing through portals and agencies compete under conditions that favour high incomes and paid agency contracts. This tool lets any person take one locality and find all homes that are not being offered on portals now but were once rented, then write or call the owner directly: "you once let this home to tourists, would you consider a long-term tenant?" If one owner in ten or twenty says yes, the seeker is the first and only candidate before any agency or queue exists. Portals cannot give this result.
- **The result is a counted list of cards**, not a report or an article (section 8a).

**Mistakes assistants have made here. Do not repeat them:**
1. Searching portals and aggregators for ordinary current listings, or analysing agencies.
2. Requiring a current ad, price, room count or availability.
3. Counting URLs, pages, cards or catalogue hits as results.
4. Letting the crawl follow external links until thousands of off-locality or foreign URLs were queued (a single run on 2026-12-01 discovered 3,461 links, mostly booking.com and ferienhausmiete.de pages; 3,356 were never fetched).
5. Treating a whole brochure or catalogue as one result instead of one record per home.
6. Using files in `data/` as search seeds or hints.
7. Claiming a capability exists because a document describes it.
8. Ending a session with the work left only in chat (section 15).
9. Writing an overview report or essay instead of a numbered list of property cards.
10. Ranking a historic accommodation brochure as a secondary source. It is often the main list of homes that can be rented.
11. Writing a method or code that is specific to one locality.
12. Using the contents of `data/archive/` as search input; that file is a format sample only (section 8a).

## 1. Sole purpose — archive-first ImmoGR

ImmoGR is a locality historical archive and evidence-backed property register. Its user-facing button reads only `data/immogr/archive/<locality-id>/` in the checked-in GitHub repository. It performs no remote web search and does not call Serper, Gemini grounding, DuckDuckGo or BiForge's shared search carousel. Archive discovery and collection run separately, persist source/document/page/entry inventory, and must be resumable. The search result is a propertyId-preserving record of one independent residential unit with rental history and exact source evidence; possible identity matches are review annotations, not destructive merges.



ImmoGR is a **direct-to-owner rental prospecting research system**. For a user-selected locality, it discovers independent residential properties that have been offered or used for rent during the research period, especially properties historically rented to tourists, holidaymakers, skiers, cyclists, and other short-stay visitors. It then identifies the owners/landlords and their publicly available direct contact routes so the user can personally propose long-term rental.

The deliverable is a **Potential Landlord Register**: properties + rental history + owner/role evidence + public direct contacts + source evidence + bounded current marketing status + outreach-priority hypothesis.

A property absent from current portals may be especially valuable. Current availability is not the target.

## 2. Non-negotiable rules

1. A current listing is not required. Historical rental evidence is sufficient.
2. Owners/landlords are the commercial target. Agencies, aggregators, booking platforms, tourism offices, and managers are sources or intermediaries, not the desired final contact.
3. Historical local accommodation brochures/directories, tourist-office archives, old PDFs, municipal publications, local classifieds, archived owner websites, and Wayback snapshots are **primary, high-priority sources**.
4. Current portals and aggregators are supporting clues only. They must not define the target universe, dominate research time, or become the final deliverable.
5. Never filter a property by price, monthly rent, price period, room count, capacity, current availability, minimum lease term, or whether a live page exists. Unknown values remain unknown.
6. Do not require a declared private-owner label. Unknown ownership or company ownership does not exclude a residential unit. Identify role and confidence accurately.
7. Include independent apartments, self-contained holiday apartments, houses, chalets, and separately rentable residential units. Exclude hotel rooms, beds, hostels, and commercial accommodation inventory as a whole. Include a self-contained apartment even if a commercial operator markets it.
8. One independent physical unit = one property record. Multiple rental offers attach to it. Separate apartments in one building remain separate unless evidence proves they are one unit.
9. “No current listing found” is only a bounded observation about sources actually searched; it is not proof that the property is unavailable or unadvertised everywhere.
10. Never substitute an agency directory for owner research. Agency/manager contacts must be typed as intermediaries.
11. No automated outreach, calls, messages, enquiry submissions, or booking actions.
12. Do not use existing property lists, benchmark manifests, or property names/URLs/addresses/contacts in `data/` as search seeds, hints, enrichment, validation, or discovery targets. Begin from the locality and independently discovered source families. Post-hoc comparison requires explicit Owner authorization after results are frozen.

## Historical rental evidence is not stale evidence

The research target is every independently identifiable residential unit with evidence of rental during the applicable 20-year period (default 2006–2026), whether the offer is current, expired, withdrawn, or preserved only in an archive. Current availability is not a qualification criterion. An old brochure, archived listing, historical host directory, or dated rental offer remains valid evidence of a rental episode within the period. A card's `needs_review` status describes unresolved identity, locality, unit, date, or source-confidence questions; it does not mean the property is obsolete, irrelevant, or excluded. Never prioritize current ads over historical rental evidence merely because they are current.

## 3. Geography and period

- Search only the exact selected locality and approved boundary; do not silently include adjacent villages, municipalities, postal regions, or tourist regions.
- Reconcile historical/current addresses using lawful public municipal address registers, street lists, renumbering documents, official maps, and other reliable public evidence.
- Default horizon: most recent 20 years. For Tschiertschen use **2006–2026** unless the Owner changes it.
- Older sources may support property identity, ownership, or address continuity, but rental evidence outside the period must be labelled **PRE_PERIOD_HISTORICAL_LEAD**.
- Record rental year/date separately from document publication date.

## 4. Source priorities

### Tier 1 — historical local accommodation evidence (mandatory)
- Every available issue/version of local or regional tourist-office accommodation brochures and directories.
- Unterkunftsverzeichnisse, Unterkunftsbroschüren, Ferienwohnungsverzeichnisse, host directories, printed visitor guides, seasonal catalogues.
- Archived municipal and tourist-office accommodation pages.
- Public historical PDFs, local newsletters, municipal publications, association directories, local newspapers and classified archives.
- Wayback snapshots of former owner websites, tourism listings, and accommodation catalogues.

### Tier 2 — direct owner/property sources (mandatory)
- Individual property websites and personal/family landlord sites.
- Historical and current individual property pages.
- Public contact/imprint pages, price lists, booking terms, calendars, downloadable property documents.
- Lawfully accessible public business-register evidence where it helps identify the letting entity.

### Tier 3 — local institutional/address evidence
- Municipal/tourism-office records, official street/address registers, renumbering lists, public maps, local associations, ski/cycling/activity organisations that identify properties or hosts.

### Tier 4 — current tourism/accommodation catalogues
- Current tourist-office directories and booking catalogues. Enumerate every individual entry and follow evidence back to owners.

### Tier 5 — portals, aggregators, agencies (supporting only)
- Property portals, classifieds, booking aggregators, agency sites, and management-company inventories may reveal names, addresses, aliases, operators, or owner-site links.
- They are not primary targets and must not displace unfinished historical catalogue or direct-owner research.
- Do not count an agency or aggregator as an owner discovery.

External search engines are retired for ImmoGR and MUST NOT be called by the button or archive collector. Permitted archival indexes such as Wayback CDX and Common Crawl may be queried directly as archive infrastructure, not as general web-search engines. They return leads/captures, not property evidence. Collection starts from independently validated locality institutions, domains and source records.

## 5. Effective end-to-end method

**Backbone (Owner's algorithm): Sources, then Pages and entries, then Objects, then Verified cards.** (1) Build a base of sources that are proven to mention the locality. (2) Search only inside that base for pages and entries that mention the locality. (3) Turn them into cards. (4) Verify and clean the cards: reject errors, send doubtful ones to a review list. (5) Grow the base only by validating a new source separately first; a good object found on an unregistered source proposes that source, which is admitted only after validation. Each stage works only with the output of the previous one. Search never starts as a search for property across the whole internet.


### A. Locality profile
Confirm exact boundary, postal code, exclusions, languages, spelling variants, historical names, address renumbering, property types, and research period. Build a locality vocabulary before property discovery.

### B. Independent source discovery
Find local historical accommodation archives, brochures, municipal documents, tourist-office archives, local classified/newspaper archives, Wayback snapshots, individual owner sites, and direct property documents. Record publisher, source type, dates, locality coverage, issue/version, page count, pagination, attachments, archive status, and access constraints.

### C. Complete historical catalogue processing
1. Inventory every relevant issue/version in the period.
2. Enumerate every page, section, appendix, pagination route, and linked public document.
3. Extract **every individual accommodation entry**, including entries with no live page today.
4. Capture published name, property type, address/location, owner/host/landlord, public phone/email/site, features/capacity, price and price period if stated, publication year, exact page/entry, and source link.
5. A 30-entry brochure must yield 30 candidate property records, with possible identity matches annotated for review, never merged across distinct propertyIds—not one “brochure result”.
6. Track page-by-page extraction/OCR failures. Do not claim unreadable pages were processed.

### D. Property resolution
Verify each entry is a self-contained residential unit and physically in the selected locality. Resolve historic/current address changes with official evidence. Search the property's exact name, address, historic address, host/landlord name, and public contact identifiers across open sources and archives. Attach additional historical offers, price lists, calendars, and owner pages.

### E. Owner/contact intelligence
Record separately:
- legal owner, landlord, lessor;
- named host/person in historical accommodation material;
- current public contact person;
- property manager, tourism office, booking platform, agency.

Use role labels **OWNER_CONFIRMED**, **LANDLORD_CONFIRMED**, **HOST_ONLY**, **MANAGER**, **AGENCY**, **PLATFORM**, **OWNER_UNKNOWN**. A host or booking contact is not automatically the legal owner. Do not infer ownership from surname, address, or company name alone.

A contact is “direct” only when evidence supports that it reaches the owner/landlord or their own letting business. Otherwise label it intermediary-only. Preserve properties with no known owner/contact.

### F. Current marketing and prospect priority
Current marketing status:
- **CURRENT_PUBLIC_OFFER_FOUND**
- **HISTORICAL_ONLY_IN_SEARCHED_SOURCES**
- **CURRENT_STATUS_UNKNOWN**

Never say “not on the market” or “not advertised anywhere” based on a finite search. Name the sources and date checked.

Outreach priority is a hypothesis, not a fact:
- **HIGH** — independent residential unit; strong rental history; owner/landlord supported; direct public contact; no current offer found in the searched sources or a plausible long-term proposition.
- **MEDIUM** — strong property/rental evidence but ownership/contact incomplete or intermediary-only.
- **LOW_REVIEW** — property identity, locality, residential status, or rental history uncertain.
- **EXCLUDE_COMMERCIAL** — hotel room, bed, hostel, commercial inventory, or non-residential service.

Never claim the owner is willing to switch to long-term rent; only a lawful human conversation can establish that.

### G. Identity analysis without destructive deduplication

Keep Property, RentalOffer and SourceRecord identities separate. The canonical registry preserves each `propertyId` as a distinct card. Never merge, collapse, overwrite, suppress or hide different IDs because locality, address, title, URL, room count, area, EWID or building appear similar. These attributes may create a possible-duplicate annotation and a review task only. Add evidence, aliases, offers, roles and contacts to an existing record only when the `propertyId` is exactly the same. Preserve incomplete, ambiguous, aggregate-looking and building-level records already saved or admitted as plausible residential leads; mark them for review instead of excluding them. This rule supersedes older merge/deduplication language in this document.

### H. Completeness and quality control
Every extracted source entry must map to a propertyId-linked record, a non-destructive possible-identity annotation, a genuinely non-residential classification made before plausible-lead admission, or an unresolved lead. A classification must never remove an existing saved propertyId. A search is incomplete while high-priority historical catalogues have unprocessed pages/entries or material pending work. Report exact source/page coverage, blocked sources, unsupported PDFs, OCR gaps, unresolved identities, and address conflicts.

## 6. Entity model

Keep these distinct:
- **Source** — publisher, archive, catalogue, portal, owner site, authority, newspaper.
- **SourceRecord** — specific page, PDF issue/page, printed entry, archive snapshot.
- **Property** — one independent physical residential unit.
- **RentalOffer/Episode** — one dated historical/current offer for that property.
- **Person/Organisation** — owner, landlord, host, manager, agency, platform, or unknown actor.
- **PropertyRole** — evidence-backed relationship between property and person/organisation.
- **ContactPoint** — public phone, email, form, website, or business postal contact, attributed to a role.
- **Evidence** — exact URL, page/section, quote/field, publication date, retrieval date, confidence.
- **ProspectAssessment** — current marketing status, contact status, evidence strength, outreach-priority hypothesis.

One catalogue may contain many properties; one property may have many rental episodes, people, contacts, and sources. Never flatten these entities into a single “listing”.

## 7. Required property card

For every property, record where known:
1. Stable Property ID.
2. Name as published and aliases.
3. Unit type and self-contained status.
4. Exact locality, current address, historical address(es), postal code.
5. Characteristics: rooms, bedrooms, area, capacity, facilities (unknown is valid).
6. Rental history: year/date range, season, rental format, price and price unit/period if published.
7. Current public marketing status and exact source scope/date checked.
8. Owner/landlord/person/company name.
9. Role attribution and confidence.
10. Public direct contact(s), with attribution.
11. Intermediary contacts, separately labelled.
12. Exact source links and PDF page/section references.
13. Evidence class, conflicts, unresolved questions.
14. Duplicate/related-property links.
15. Outreach priority and evidence-based rationale, explicitly a hypothesis.

Missing phone, email, price, rooms, area, exact address, or current listing never suppresses an otherwise supported property candidate.

## 8. Required report metrics

Show property cards first, then source/method coverage. Count separately:
- unique independent residential properties;
- source records/catalogue entries processed;
- rental offers/episodes;
- owners/landlords attributed;
- direct public owner/landlord contacts;
- intermediary-only contacts;
- no-contact cases;
- historical-only-in-searched-sources prospects;
- current public offers found;
- unresolved candidate records;
- commercial/hotel records excluded;
- possible-duplicate relationships annotated without merging distinct propertyIds;
- sources/pages not processed, blocked, unsupported, or pending.

Never use URL, page, agency, or catalogue counts as property counts. State numerator, denominator, dates, and limitations. Do not claim completeness from partial processing.

## 8a. Deliverable form (Owner format)

The result of every research run is a **numbered list of property cards**. The first line states the number of cards. No essay, overview or source commentary comes before the cards; a short coverage line (section 8 metrics) may follow them. When the Owner asks for an experiment, show the card list in chat first.

The layout sample is `data/archive/tschiertschen_rentals.md`: heading `### N. Name`, then Address, Owner, Contacts, Characteristics, Price / tariff, Sources, with present data and missing data visually distinguished (blue / red in the sample). Cards are written in the Owner's language. Add three lines after Sources: rental history (year or season and source), role and confidence, current marketing status with source and date checked. **The sample may be read for its layout only; its property names, addresses, contacts and URLs are never an input.**

**Card presentation standard:** use a responsive 440–560 px desktop card (single column on mobile), 13 px body text, 17 px title and approximately 1.4 line-height. Keep title to 96 characters/two lines; address 120; description 240; characteristics 6 items × 64; other parties 4 visible; public contacts 6 visible (3 phones, 2 emails, 1 website); rental history 3 visible; sources 4 visible. Each party name/role/address is limited to 64/64/96 characters; contact values and source titles to 96. Put overflow behind expandable details and show the omitted count. These limits apply only to rendering/export; preserve full Unicode text and all original records in the canonical registry. Never merge separate properties because they share a brochure, PDF or catalogue URL.

## 9. Prohibited drift

No portal-first or aggregator-first crawl; no agency inventory as substitute for owners; no current-listing-only rule; no former Surface A/Surface B split; no monthly CHF, room-count, price, capacity, or availability gate; no rejection because owner/contact is unknown; no treating historical brochures as secondary; no treating a host as legal owner; no benchmark or data-folder list as a discovery seed; no invented owner/contact/address/rental period; no automated outreach.

## 10. Lawful research and privacy

Use only lawful public sources for this defined purpose. Respect robots, authentication, paywalls, CAPTCHA, rate limits, SSRF protections, and technical restrictions. Collect only proportionate public contact data, retain source and retrieval date, restrict access, and apply retention/deletion controls consistent with Swiss data-protection and marketing rules. Do not infer or collect sensitive personal data. No automated contact is authorized.

## 11. Implementation honesty

This document defines the required outcome; it does not prove the current crawler, UI, database, or workflows implement it. Inspect actual code and report each phase as **IMPLEMENTED**, **PARTIAL**, or **NOT_IMPLEMENTED**. An old endpoint, benchmark workflow, saved-card archive, or portal-heavy source registry is not proof of compliance.

If any other ImmoGR document, old decision, archive, prompt, source list, benchmark, or assistant summary conflicts with this document, this document and the latest Owner instruction win.

## 12. Calibration locality and universality

Tschiertschen is the test locality only. No locality-specific name, URL, seed, postal code or special case may appear in algorithms, code or tests; locality knowledge belongs in a locality profile (section 5.A) and in source data. A method counts as accepted only after it also works on a second locality without code changes.

## 13. Crawl discipline (binding for every implementation)

1. **Admission before queue.** A URL enters the fetch queue only if it comes from an approved source family or is a same-site link of an approved page, **and** a locality signal (name, postal code, historic name) or a direct property signal appears in its address, anchor text, title or parent context. Generic words such as holiday home, apartment, rent never qualify on their own. Off-locality, foreign-country, advertising and tracking URLs are dropped before queueing and counted with a reason.
2. **No onward crawling of external sites.** Pages reached through search-engine results or aggregators are read once; their outgoing links are not followed. Expansion happens only inside an approved catalogue, archive, tourist-office or owner site.
3. **Three separate queues.** Sources (approved sites and document families), Candidates (discovered links or entries with parent URL, origin and locality evidence), Properties (verified units). A candidate never becomes a property without verification.
4. **One property at a time.** Take a candidate, confirm locality and that it is a self-contained unit, find its primary page or entry, find other pages and offers of the same unit, attribute owner and contact roles, annotate possible identity matches without merging distinct propertyIds, save the complete record with evidence, then continue. Missing price, rooms or contact never blocks saving.
5. **Caps and stop rules.** Per-source and global queue caps are mandatory. A source stops after a configured number of consecutive pages with no new property or evidence, and the stop reason is reported.
6. **Specialised extractors** by source type: catalogue with enumeration and pagination, tourist-office shop, brochure or PDF (entry by entry), owner site, archive snapshot, search-engine results (links only), aggregator (hints only).
7. **Rotating catalogues.** If a catalogue returns a different subset on each load, re-read it until repeated loads reveal no new entries. Observed on the Chur Tourismus shop on 2026-12-01: two runs saw 24 and 11 detail pages, 27 together.
8. **Efficiency metrics in every report:** share of queued URLs that are on-locality; new verified properties per 100 fetched pages; yield per source; possible-duplicate annotations. These are reported next to, never instead of, the counts in section 8.

## 13.9 Scheduled archive throughput (Owner directive, 2026-12-03)

The GitHub Actions collector runs every five minutes and handles five localities sequentially per cycle. It prioritizes locality archives with zero saved property cards, then advances a durable round-robin discovery cursor across the 45 configured localities. For each selected locality, registered archival/catalogue providers are probed and up to one pending source is captured before moving to the next locality. Nine successful on-time cycles therefore cover all 45 localities in approximately 45 minutes. The 240-second cycle budget, provider latency, GitHub rate limits, failed captures and Actions scheduling delays can extend elapsed time; a scheduled cycle is not proof of completed source coverage. Property extraction remains a separate ten-minute workflow. The manual New search button remains archive-only and is not changed by this scheduler.

## 14. Comparison with a reference list

A reference list in `data/` is never a search input. Only when the Owner explicitly asks, after the result set is frozen, compare results with it and report per reference property: found or not, by which independent path, and why it was missed. A miss may justify a general mechanism fix (for example an unhandled source type), never a rule, seed or URL specific to one property.

## 15. Session end

Before its final message an assistant must deliver its work directly to GitHub `main`; do not create branches or PRs. Ordinary Render Auto-Deploy from product-code commits is accepted. Every product-code delivery must increment `package.json` `patch` by one 0.1 step, synchronize `package-lock.json`, and add a CHANGELOG entry in the same commit. Work left only in chat is a failed session. When context is nearly exhausted, export first and summarise afterwards.

## 16. Scope (Owner, 2026-12-01)

Every residential home in the locality that has ever been rented, short-term or long-term, historical or still existing, and is theoretically rentable now. Homes that are advertised today are listed too, with their marketing status, because the register must be complete. Rental history is the eligibility test: a home with no rental evidence at all is outside the scope; note such a lead as LOW_REVIEW and do not research it further.


## 17. Owner architecture decision — GitHub locality archive

1. The ImmoGR button is a local archive query, not a web-search trigger. `POST /api/immogr/search` reads only the selected locality's checked-in archive. No external-search fallback is allowed.
2. Each locality archive is stored beneath `data/immogr/archive/<locality-id>/`: `manifest.json`, `source-registry.json`, `documents.jsonl`, `properties.jsonl`, and optional `blobs/` for permitted small originals.
3. Source inventory and collection state are first-class data. Every family is tracked as not started, sources discovered, partially collected, collected, unavailable, or manual review. An empty result never means complete coverage.
4. A document record preserves publisher, URL, archive URL, issue/version, publication/retrieval dates, page count, checksum, access/rights status, extraction state and source provenance. A property record represents one independent self-contained residential unit and links rental episodes, roles, contacts and exact evidence.
5. Store normalized metadata and extracted text in Git when size and rights permit. For large originals, preserve stable URLs and SHA-256 checksums; do not commit unbounded binary collections or bypass access restrictions.
6. Historical saved-card registers and failed-run snapshots are not promoted automatically into the archive. Every imported record must have source provenance and pass locality/unit/evidence validation.
7. Simple Direct, Expert and Project Mode are out of scope and must remain behaviorally unchanged.
8. The initial Tschiertschen archive manifest is an empty inventory workspace (2006–2026), not a claim that source collection is complete or that no properties exist.


## 18. Incremental archive and processing contract (Owner, 2026-12-02)

1. For every locality, load and return existing saved property records from `properties.jsonl` first. These records remain visible while archive collection continues separately; do not clear or rebuild a locality's saved cards when a new search is requested.
2. The button starts deterministic, locality-scoped extraction over documents already present in that locality archive, persists new/changed property evidence, then reloads saved cards. It must not start external search/source discovery or treat an existing card as a new discovery seed.
3. Collection resumes from persisted locality and provider cursors in the GitHub `main` inventory. Discovery handles one locality per collector cycle; catalogue page cursors advance even when a page contains no new leads. Previously recorded URLs are excluded from new queue admission. Wayback CDX is re-probed no more than once per locality per 24 hours.
4. The external GitHub Actions collector runs every 5 minutes, captures at most two pending sources per cycle, and uses a 150-second work budget. A separate GitHub Actions processor runs every 10 minutes and extracts one locality per cycle with a durable round-robin cursor. Both workflows write to GitHub `main` using the workflow-scoped repository token and non-force ref updates. Render KeepAlive is liveness-only by default and is not the source-collection scheduler. A manual New search request runs extraction immediately for exactly the selected locality and does not move the scheduled cursor. Keep the GitHub text cache byte-bounded and never load all locality archives into one process heap.
5. Property extraction checkpoints each document by parser version and extracted-text SHA-256. If neither changes, skip parsing it. A second manual search therefore processes only new/changed documents; genuinely new evidence is added to the exact same `propertyId` only; distinct IDs remain separate. Increment the parser version only for deliberate full reprocessing.
6. New evidence enriches an existing property only when `propertyId` matches exactly. Do not merge distinct IDs or create a new ID merely because another source or catalogue entry was discovered. Keep all archive writes on GitHub `main` with non-force ref updates.
