# ImmoGR persistence and processing

## Canonical property registry

`data/immogr/registry/properties.jsonl` is the **only source of property cards** for every ImmoGR screen, search endpoint and internal card tool. It is strict JSONL: one complete JSON object per physical line. `manifest.json` records the canonical field set, source counts, exclusion counts and final residential-unit count.

The per-locality `archive/<locality>/properties.jsonl` files are ingestion staging and source-document provenance only. They are never served as property cards and are never a fallback read path. The retired `saved-cards.json` file is not read or written by current code.

The scheduled extraction workflow updates locality staging, then rebuilds the canonical registry and exclusion audit ledger. The compact HTML file and application screen are generated from that canonical registry. The only derived card file committed to the repository is `data/immogr-properties-compact.html`; no Markdown card export, second/full HTML export or legacy saved-card JSON is permitted.

## Recovery source and provenance

The immutable original 401-card document remains at `data/immogr/recovery/PROPERTY_CARDS_ARCHIVE_401.original.md` for audit/provenance only. Its one-time migration is complete; current rebuilds and runtime rendering never read it. Every card presented to the user must exist in `registry/properties.jsonl`; the UI and HTML must not read the recovery source or locality staging directly. `excluded-properties.jsonl` is an audit ledger of records withheld from the canonical residential register, not a second card source.

The recovery manifest records source-section counts, recovered residential records, excluded records and source SHA-256. Unclassified records remain available for manual review; known non-residential records and aggregate catalogue rows are excluded from the runtime registry. Shared brochure/catalogue URLs are evidence only and cannot be used as dwelling identity.

## Identity and residential admission rules

- Do not show whole multi-unit building-level candidates as apartment cards unless a specific dwelling unit is identified.
- Retain plausible residential leads even when address, room count, rent/price or dwelling area is missing. Mark `needs_review` and investigate missing data; missing information alone is not an exclusion criterion.
- Normalize review metadata wording to `требует подтверждения`; `reviewStatusRaw` is the single canonical field name.

- Admit only independently identifiable apartments, houses and chalets. Reject hotel rooms, parking, garages, lift access, offices, commercial premises, generic accommodation search results and other non-dwellings.
- Merge only on a property-specific listing-detail URL, a unique GWR dwelling EWID, or exact locality + normalized full address + exact room count + exact dwelling area. Titles, prices and portal URLs do not block an otherwise exact merge.
- If room count or dwelling area is missing, do not merge on address alone. Agency contact pages, impressum pages, generic locality search/category pages, EGID and EGAID alone are not dwelling identifiers.
- Do not merge separate apartments in the same building. Retain ambiguous same-address candidates for manual review.

## Contact and evidence preservation

When records are merged, union unique public phone numbers, email addresses, contact roles, evidence, aliases and rental episodes. Preserve each contact's source URL, role, directness and review status. A public agency contact is not promoted to owner/landlord status. Phonebook entries, business-directory contacts, parking facilities, municipal footers and locality-wide catalogue contacts are not property contacts without a property-specific relationship.

## Diagnostic runs

Durable diagnostic runs live under `runs/<timestamp>_<runId>/`, each with `result.json` and `diagnostic.log`. Exactly the 10 newest complete run folders are retained. Diagnostic run snapshots are not a second property-card registry.
