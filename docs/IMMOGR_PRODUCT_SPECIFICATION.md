> **Authority clarification (2026-12-05):** This document defines the ImmoGR user outcome and capability contract. It must be read with the non-destructive `propertyId` invariant in `docs/AGENTS_IMMOGR.md` §4: “deduplicated register” means candidate identity analysis and additive enrichment, never merging or hiding distinct saved IDs. Mode/network boundaries are defined in `docs/AGENTS_IMMOGR.md` §2.

# ImmoGR — Product Specification

**Current owner-directed contract.** Full binding method: `docs/IMMOGR_MISSION_AND_METHOD.md`.

## 1. Product purpose
ImmoGR is a **direct-to-owner rental prospecting research system**. For a selected locality, it discovers independent residential properties with evidence that they were offered or used for rent during the research period, especially historical tourist/seasonal/short-stay properties. It then researches owners/landlords and public direct contact routes so the user can personally propose long-term rental.

The target is **property + rental history + owner/contact intelligence**, not currently available advertisements. Historical-only properties are valuable prospects and must not be discarded because they are absent from current portals.

## 2. Sole product outcome
The only primary deliverable is a deduplicated **Potential Landlord Register**:
- one record per independent residential unit;
- all known current and historical rental offers attached to the unit;
- evidence-backed owner/landlord identity and role;
- public direct contacts, separated from intermediaries;
- bounded current public marketing status;
- outreach-priority hypothesis and uncertainty.

There is a single result type, the property record. No result-surface split and no monthly-rent or room-count admission contract exists; never apply such a gate to ImmoGR research.

## 3. Included properties
Include independent apartments, self-contained holiday apartments, houses, chalets, and other separately rentable residential units with rental evidence in the requested period. Include such units even when marketed through a commercial operator.

Exclude hotel rooms, beds, hostels, commercial resort inventory as a whole, and non-residential services. A separately rentable self-contained apartment remains eligible even if its operator is commercial.

## 4. No current-listing or numeric admission gate
A property is not rejected because no current ad exists, an old URL is dead, price/rooms/area/capacity are unknown, the rental was nightly/weekly/seasonal, the owner/contact is unknown, or the ad was published by an agency/platform. These are attributes, gaps, or prioritisation signals—not admission gates.

## 5. Geography and period
Search only the exact selected locality and approved boundary. Default horizon is 20 years; for Tschiertschen use 2006–2026 unless the Owner changes it. Older evidence may support identity/address continuity but is labelled pre-period. Do not silently expand to adjacent settlements.

## 6. Source priorities
1. Historical local accommodation brochures/directories, tourist-office archives, old PDFs, municipal/tourism pages, local classified/newspaper archives, Wayback snapshots.
2. Individual owner/landlord websites, historical property pages, direct public contacts, property-specific documents.
3. Municipal/address records and local organisations for identity/address resolution.
4. Current tourism/accommodation directories and booking catalogues.
5. Current rental portals, aggregators, agency and management-company sites as supporting discovery/corroboration only.

Aggregators are not owners and their inventory is not the product target.

## 7. Owner/contact semantics
Owner, landlord, host, manager, agency, platform, and tourism-office contact are distinct roles. A public name on an accommodation listing is not automatically the legal owner. A contact is direct only when evidence supports that it reaches the owner/landlord or their own letting business. Unknown ownership is retained as unknown.

No automated outreach, contact-form submission, calling, or messaging is authorized.

## 8. Evidence and privacy
Every property, offer, owner attribution, contact, address, and status claim must link to exact public evidence and a date. Preserve unknowns and conflicts. Use lawful public sources only; do not bypass authentication, paywalls, CAPTCHA, robots, or technical restrictions. Collect proportionate public contact data and comply with Swiss data-protection and marketing rules.

## 9. Non-goals
A live rental inventory; a general property portal; an agency directory; a monthly CHF/room-count rental filter; automatic judgement that an owner will accept a long-term tenant; automated outreach.


## Archive-first execution contract (Owner decision 2026-12-01)

The ImmoGR button searches only the selected locality's GitHub archive under `data/immogr/archive/<locality-id>/`. It does not call external search engines, grounding providers or the shared BiForge search carousel, and it never falls back to remote search. The archive manifest reports source-family coverage and unresolved work. Search returns only evidence-backed independent residential-unit records from the archive. Collection, archival-index queries, PDF/OCR extraction and property resolution are separate workflows. Large originals may be referenced by stable URLs and checksums rather than stored as Git blobs. Simple Direct, Expert and Project Mode remain unchanged.


## 10. Compact property-card presentation (Owner directive 2026-12-04)

The full HTML archive is retained unchanged as a backup. The compact HTML export and application screen share a uniform card contract. The first visible content is an alphabetical four-column locality index with per-locality object counts, including zero-count target localities. Property cards are grouped by locality and sorted alphabetically by title. The visible card contains the group locality heading, address, room count, price, Google Maps link, contact information and a short description. A dedicated visible provisional-characteristics block also appears when field-level evidence marks a high-probability value or feature lead as `requires_confirmation`; it shows the candidate value, confidence, an explicit confirmation warning and a source link when available. Such candidate characteristics must not be hidden only inside “Additional details”. Remaining supplementary property, contact-role, rental-history, review and source-provenance information stays inside the collapsed “Additional details” section. All links use standard blue link styling. Presentation-only compaction must not mutate the canonical registry. On the all-localities screen, users may explicitly filter the visible card projection by inclusive room-count range (in half-room increments), CHF price range and dwelling-area range. Filters intersect, retain locality grouping and recalculate visible locality counts; unknown values remain visible unless a filter for that field is active. Filter application never changes eligibility, canonical records, property IDs or source evidence. Reported/building area is not substituted for dwelling area.
