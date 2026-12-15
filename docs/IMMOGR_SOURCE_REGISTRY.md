> **Authority clarification (2026-12-05):** This document governs source families and coverage, not property identity. The app button is local-archive-only; scheduled collection uses registered permitted adapters; manual public-web enrichment is a separate mode requiring an explicit Owner request. See `docs/AGENTS_IMMOGR.md` §2.

# ImmoGR — Source Strategy and Coverage Registry

**This document defines source priorities, not a fixed list of portals.** Binding method: `docs/IMMOGR_MISSION_AND_METHOD.md`.

## 1. What makes a source valuable
A source is useful if it provides historical evidence that an independent residential unit was rented; a complete local accommodation catalogue; owner/landlord identity or direct public contact; property-specific address/alias evidence; or corroboration of rental episodes/current marketing.

Do not rank sources by raw URL volume or current listing count.

## 2. Mandatory source families and priority
1. Local/regional historical accommodation brochures and directories, including every available issue/version.
2. Municipal and tourist-office archives, old public PDFs, local publications, local classified/newspaper archives.
3. Archived individual owner websites, old owner pages, price lists, booking terms, and Wayback snapshots.
4. Local association directories and public address/renumbering records.
5. Direct current owner/landlord websites and property-specific public pages.
6. Current tourism accommodation directories and booking catalogues.
7. General property portals, aggregators, agencies, and management-company inventories as supporting discovery/corroboration only.

A source family is not complete until relevant issues, pages, pagination, sections, and entries are processed or explicitly recorded as unavailable.

## 3. Per-source coverage ledger
Record: source ID; publisher; source family; URL/document ID; date range; locality coverage; issue/version; page count; pagination/attachments; retrieval status; extraction/OCR status; entries extracted; property candidates; owner/contact yield; unresolved pages; access restrictions; last checked.

## 4. Legacy configuration warning
Existing `config/immogr/sources.json` and `config/immogr/tschiertschen-source-seeds.json` were created for earlier technical search experiments. They are not a complete research inventory and must not dictate source priority or target universe. Their portal-heavy composition is not the approved method. Any reuse requires explicit review against the current mission.

`config/immogr/tschiertschen-benchmark-targets.json` and archived property lists are reference/evaluation material only. Do not read them as discovery inputs, seeds, names, hints, enrichment, or validation during a search. Post-hoc comparison requires explicit Owner authorization after the result set is frozen.

## 5. Discovery and expansion
Discover source families independently from the locality profile. Search in relevant local languages and spelling variants. Follow public links, pagination, attachments, archived versions, and individual entries within lawful access boundaries. Record every source/page outcome. A search-engine result is a lead; inspect the underlying page/document before extracting facts.

## 6. Sources that must not dominate
General portals, aggregator indexes, agency landing pages, and management-company directories are not primary targets. They may reveal a property name or intermediary contact, but do not count them as owner discoveries and do not let them displace historical local catalogues or direct owner research.


## 7. Archive-first collection and coverage

The ImmoGR button never performs source discovery. It searches only the selected locality's checked-in archive under `data/immogr/archive/<locality-id>/`. Collection is a separate process and updates the source registry, document records and coverage manifest in GitHub `main`.

Track independently: historical accommodation catalogues/brochures; municipal and tourist-office archives; public PDFs/maps/address records; local newspapers/classifieds; owner websites; Wayback snapshots; Common Crawl; local associations/directories; current tourism catalogues; supporting property/intermediary sources; permitted owner-supplied public exports.

Coverage states: `not_started`, `sources_discovered`, `partially_collected`, `collected`, `unavailable`, `manual_review`. A family is not complete merely because a search returned zero. Preserve issue/page/entry coverage and retrieval/extraction failures. General web-search engines are not part of the application button or scheduled collector. Manual public-web enrichment is a separate mode and is permitted only when explicitly requested by the Owner.

## 8. Owner-authorized external contact enrichment

Manual public-web research is permitted only when explicitly requested by the Owner for contact enrichment of the current canonical inventory, separately from the archive collector and the ImmoGR button. For each card with missing/incomplete contacts, search exact property name, aliases, street address, building name, locality and historical/current listing references. Search portal detail pages, official agency/manager websites and contact/imprint pages, tourism accommodation/booking directories, local public business/telephone directories, and property-specific host websites. Search result snippets are leads only; inspect the underlying page.

Record all public contacts that can route an enquiry: named advertisers, host contacts, property managers, Hausverwaltungen, agencies, brokers, booking operators and tourism-office desks. Preserve contact role, directness, source URL/title, date checked and review status. Distinguish property-linked contacts from same-address candidates and regional routing contacts. Same-address candidates may be retained at medium confidence as unverified leads; do not claim a management mandate or legal ownership without explicit evidence. Do not send enquiries, calls, messages or forms, and do not bypass technical restrictions. The manual contact workflow does not alter the archive-only button or scheduled collector.
