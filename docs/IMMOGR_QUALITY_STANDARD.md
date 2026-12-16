> **Authority correction (2026-12-05):** This quality standard is subordinate to the non-destructive `propertyId` invariant in `docs/AGENTS_IMMOGR.md` §4. Similarity may annotate; it never merges distinct IDs or suppresses a saved/plausible card. The exclusion ledger is audit-only.

# ImmoGR — Quality and Evidence Standard

The quality target is a trustworthy **owner-prospect register**, not maximum current listing count.

## 1. Property evidence
A property record requires evidence of an independent self-contained residential unit and evidence that it was offered/used for rent in the requested period. Evidence may come from a historical brochure, archive, individual owner site, tourist directory, public PDF, old classified advertisement, or current property page. A live detail page is not mandatory.

A search-result snippet or generic locality page alone is insufficient. For catalogue/PDF records, cite the exact entry and page/section; the entire catalogue must be enumerated.

## 2. Owner and contact evidence
- **Contact-person completeness is independent of owner verification.** A property contact may be a host, landlord, manager, management company, letting agency, broker, tourism-office representative or other intermediary; capture it even when the legal owner is unknown.
- Search the full archived text around each matching property entry, not only the shortened evidence quote. Preserve relevant named people/organisations and public phone, email, website or business contact address with source provenance. Do not attach unrelated footer or neighbouring-listing contacts.
- Attribute legal owner only when a source supports that relationship.
- Distinguish owner, landlord, host, manager, agency, platform, and tourism office.
- A public accommodation contact is not automatically the owner.
- Direct contact requires evidence that the route reaches the owner/landlord or their own letting business.
- If attribution is uncertain, label HOST_ONLY, MANAGER, AGENCY, PLATFORM, or CONTACT_ROLE_UNCLEAR.
- Missing owner/contact never excludes the property.

## 2.1 External contact research (Owner-authorized)

For a dedicated contact-enrichment run, search the public web for every existing canonical card with missing or incomplete contact details. Use exact and variant queries built from the property's display name, aliases, street address, building name, locality and source listing IDs. Search in German, Romansh, Italian, French and English as appropriate.

Required source families:
- Current and archived listing details on Homegate, ImmoScout24, Newhome, Comparis, Flatfox, Lookmove, RealAdvisor and other locally relevant portals.
- Official websites and contact/imprint pages of property managers, Hausverwaltungen, letting agencies, brokers and rental operators.
- Regional and municipal tourism/accommodation directories, official booking pages and property-specific host websites.
- Public business directories and telephone directories where the business/person is listed at the exact property address.
- Public company-register and professional pages only when they establish a defensible link to a named listing contact or an address-associated candidate.

For every captured contact, preserve the underlying page URL/title and retrieval date. Separate:
- `property_linked`: the source explicitly names the property/listing and contact.
- `building_or_address_candidate`: the contact is published at the same address or in the same building but no management/letting mandate is proven.
- `regional_routing_contact`: tourism office or destination desk that can route an enquiry but is not the property manager.
- `historical_contact`: a dated public contact whose current status needs confirmation.

Use role/directness values that distinguish `owner_landlord`, `host`, `property_manager`, `agency`, `tourism_office`, and `public_contact_role_unverified`. An advertiser or host is not automatically an owner. Address matches alone do not prove a management mandate. Keep plausible candidates with medium confidence and `requires_confirmation`; do not discard them merely because they are not proven owners. Do not copy full listing descriptions or unrelated personal data.

Search-result snippets are discovery leads only. Open the actual detail page or official directory record before extracting a phone/email/name. If the portal masks a phone or requires a form, record the named contact and the public portal contact route without attempting to bypass the mask or submit a form. Respect robots, paywalls, CAPTCHA, rate limits and access controls. No calls, messages or automated outreach.

## 3. Historical evidence and time
Record publication date separately from rental date. Record exact rental year/date or bounded interval when supported. A brochure published in 2015 proves publication in 2015; it does not by itself prove the property was rented throughout 2015 unless the entry establishes the offer period. Label pre-period evidence separately.

## 4. Current marketing status
Use only CURRENT_PUBLIC_OFFER_FOUND, HISTORICAL_ONLY_IN_SEARCHED_SOURCES, or CURRENT_STATUS_UNKNOWN. Never infer universal absence from a finite search. State searched sources and last-check date. Current availability is not an admission gate.

## 5. Source completeness
For every source, record what was processed: issue/version, pages, sections, entries, pagination, attachments, extraction/OCR status, and failures. A source is not fully processed if pages or entries remain unexamined. OCR confidence and manual visual review must be reported. A blocked source is unknown, not empty.

Historical catalogues and direct owner sources outrank generic portal/agency inventory. Portals are supporting sources; their page volume must not crowd out historical processing.

## 6. Identity resolution and non-destructive preservation

Keep Property identity separate from RentalOffer, SourceRecord, Person/Organisation, ContactPoint and Evidence identity. The canonical registry key is `propertyId`.

- Preserve every saved `propertyId`; distinct IDs remain distinct user-facing cards.
- Never merge, collapse, overwrite, suppress, hide or omit distinct IDs because their addresses, URLs, titles, room counts, areas, buildings or other attributes appear similar.
- Similarity signals may create a possible-duplicate relationship, review flag or investigation task only. They do not authorize a merge.
- Enrich the exact same `propertyId` additively, preserving previous values, conflicts, aliases, offers, roles, contacts and provenance.
- Existing incomplete, ambiguous, aggregate-looking or building-level records remain in the canonical registry and rendered inventory with review status.
- The exclusion ledger is audit metadata only and cannot suppress a saved card.
- Any registry write must prove that the pre-write `propertyId` set is a subset of the post-write set; otherwise fail closed.

This rule supersedes earlier address/room/area merge language and any aggregate-to-exclusion workflow in this document.

## 6.1 Provisional field enrichment

When the Owner explicitly authorizes enrichment from a prepared candidate, a field may be populated when the combined evidence makes the attribution highly probable even if it is not certain. Every such value must retain field-level source provenance, confidence and `reviewStatus: requires_confirmation`; the card must visibly identify the value as requiring confirmation. Existing populated values are never replaced by weaker evidence; conflicting proposals are retained in `fieldConflicts`.

Keep building, dwelling and parcel measurements separate. An exact GWR building-entrance match may populate building year, building footprint and building floors, but never apartment living area or apartment floor. A GWR dwelling EWID may be provisionally attached only when exactly one candidate at the exact matched entrance agrees with both the canonical room count and dwelling living area. That provisional attribution remains `requires_confirmation`; every other EWID candidate remains unassigned review evidence. Amenity quotations may be surfaced as possible characteristics with source links and a confirmation flag, but never as confirmed amenities based only on keyword presence.

## 7. Reporting
Report separate counts for unique properties, source entries, rental episodes, owners/landlords attributed, direct contacts, intermediary-only contacts, no contacts, unresolved candidates, commercial exclusions, duplicates, and pending source/page work. URL counts are never property counts.

## 8. Non-gates
Price, price period, rooms, bedrooms, area, capacity, current availability, long-term suitability, owner identity, direct contact, and live page status are not admission gates. They are fields, unknowns, or prioritisation signals.

## 9. Safety
Use lawful public sources only. Respect robots, access controls, authentication, paywalls, CAPTCHA, rate limits, and technical restrictions. Do not collect sensitive personal data. Do not send messages, calls, enquiries, or automated outreach.


## 10. User-facing property card contract

The application card and compact HTML export MUST use the same canonical display model (src/immogr/property-display-model.ts). The locality index is one continuous, wrapping sequence of links in the format `All-N, Locality-N, ...`; All is first, locality links are alphabetically ordered, and all counts are calculated from the current canonical cards. The default visible card is deliberately minimal and non-duplicative: locality/title, full property address, room count, price, Google Maps link when coordinates are valid, public contact details, and a short property description. All remaining fields (property type/area, owner and intermediary roles, rental history, marketing/review status, last-check timestamp, evidence and supporting documents) are placed inside a native collapsed “Additional details” disclosure. Never repeat an essential field inside the visible summary. Every clickable link uses the standard browser blue link colour.

An owner or landlord may be shown in that field only when the role is explicitly owner, property owner, landlord or lessor and the role evidence confidence is high/confirmed/verified. Names with host, manager, agency, platform, tourism-office, or unclear roles belong under other parties. An unverified owner label is not promoted to confirmed ownership. A person's postal/contact address is separate from the property's physical address.

### Compact card layout and field budgets

- Desktop cards use a responsive two-column grid where space permits, with a card width of 440–560 px; mobile uses one column and the available viewport width.
- Standard typography: body 13 px, title 17 px, line-height approximately 1.4. Long titles are limited to two visible lines.
- Visible text budgets: title 96 characters; property address 120; description 240; status 80; each characteristic 64 (maximum 6 visible); other parties 4 visible; public contacts 6 visible (up to 3 phones, 2 emails and 1 website); rental-history entries 3 visible; source links 4 visible.
- Other-party name/role/address budgets are 64/64/96 characters. Contact values are 96 characters; source titles are 96 characters.
- Overflow is collapsed behind native “show more” disclosures. The Markdown export uses the same preview limits and reports how many additional items remain in the source record.
- These are presentation limits only. Never truncate, delete, overwrite or reject canonical data, source quotes, contacts, provenance or user input. The full record remains in the registry and original sources.
- Deduplicate repeated display values by stable field identity before counting. A shared brochure, catalogue or PDF URL is provenance and MUST NOT be treated as a unique dwelling/listing identity.
- A source aggregate containing many unrelated names, contacts or aliases is not automatically one property. Preserve each already-saved card and every plausible residential lead in the canonical registry and rendered inventory. Add an aggregate/review annotation and keep the source in the audit ledger; segmentation is a research task, not a reason to suppress records.

Only user-facing facts and source links belong in the card export. Keep property IDs, aliases, raw role objects, raw map references, source/document IDs, parser versions, extraction metadata, confidence internals, checksums and deduplication keys in the underlying archive. Where a valid Swiss LV95/LV03 reference exists, derive a WGS84 Google Maps link for the card without overwriting the original coordinates; do not expose raw grid values as if they were latitude/longitude. Do not delete those fields from canonical records. Missing or invalid coordinates produce no map link and are never inferred.
