> **Document control (2026-12-05):** ImmoGR lessons/anti-regression notes; mission and current module instructions remain authoritative. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

# ImmoGR — Research Lessons and Binding Corrections

## 1. Central lesson
Previous research drifted toward current portal pages, agency inventories, and catalogue URLs because the task was framed as listing discovery. That framing is wrong.

ImmoGR is a **direct-to-owner rental prospecting register**. The valuable unit is a historically rented independent residential property with evidence-backed owner/landlord attribution and a public direct contact route. A property absent from current portals can be more valuable than a live aggregator listing.

## 2. Retain
- Separate source records, physical properties, rental offers, people/organisations, contacts, and evidence.
- Preserve exact provenance and field-level evidence.
- Fully enumerate catalogues and PDFs; one document can contain many independent properties.
- Verify physical locality and historical/current address continuity.
- Distinguish owner, landlord, host, manager, agency, and platform.
- Keep unknown facts unknown; do not suppress a property because contact or price is missing.
- Deduplicate physical units conservatively; separate apartments in one building remain separate.
- Report source/page coverage and unresolved work honestly.

## 3. Prohibit recurrence
- Portal-first or aggregator-first search.
- Agency analysis as a substitute for owner identification.
- Treating current listings as the target universe.
- Treating historical brochures as secondary references rather than primary discovery material.
- Requiring a current individual listing page.
- Monthly rent, room count, price, capacity, or availability admission filters.
- Attributing a host/booking contact to the legal owner without evidence.
- Reporting URLs or agency listings as property discoveries.
- Using pre-existing data-folder property lists as discovery seeds or validation.

## 4. Implementation warning
Earlier source-first crawler experiments and benchmark reports are not equivalent to the required research method. A crawler can fetch many URLs while failing to extract every historical catalogue entry or identify owners. Measure success by unique residential units, rental episodes, owner attributions, and direct public contacts—not pages fetched or portal URLs discovered.

## 5. Authority
Old implementation notes and owner decisions remain historical evidence only where they conflict with the current mission. Do not copy their prompts into active workflows. The binding method is `docs/IMMOGR_MISSION_AND_METHOD.md`.


## 4. Catalogue contact addresses are not property addresses

Historical accommodation directories frequently print the host/proprietor name and a separately labelled postal/contact address. Extract the name and contact address into a role record even when the address is outside the selected locality. Preserve published telephone/email contacts as contact points. Do not silently assign an off-locality host postal address to the rental unit's physical address. If the directory explicitly states that its contact address is null or unavailable, retain it as unknown rather than fabricating one. Parser changes must bump the parser version to reprocess previously checkpointed archive text.
