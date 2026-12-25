> **Current plan clarification (2026-12-05):** This is the sole active ImmoGR roadmap. It describes targets, not verified implementation. Preserve every saved `propertyId` and plausible residential lead; identity similarities are review annotations, not destructive merges or exclusions. See `docs/AGENTS_IMMOGR.md` §4.

# ImmoGR — Product and Engineering Roadmap

**North-star outcome:** an evidence-backed direct-to-owner rental prospect register. Historical rental discovery and owner/contact intelligence take precedence over current portal inventory.

**Presentation and identity quality:** the canonical card renderer applies bounded field budgets with expandable overflow; shared source documents are not dwelling identities; catalogue aggregates are preserved for audit and plausible residential leads remain in the canonical registry and rendered inventory with review annotations, never destructively excluded.

## P0 — Research foundation
- Implement a locality profile with exact boundaries, historic names, address renumbering, local language vocabulary, and research period.
- Build independent source discovery for local tourist-office archives, accommodation brochures, historical PDFs, municipal documents, local classifieds, Wayback snapshots, and owner sites.
- Create a source/page coverage ledger with issue, page, pagination, attachment, retrieval, and extraction status.
- Fully parse every entry in high-value historical catalogues.

## P1 — Property and rental-history resolution
- Model Property, SourceRecord, RentalOffer, Person/Organisation, PropertyRole, ContactPoint, Evidence, and ProspectAssessment separately.
- Verify self-contained residential unit and exact locality.
- Reconcile historical/current addresses.
- Preserve each rental episode with dates, season, format, and price period if stated.
- Preserve distinct propertyIds as distinct cards. Identity similarities may be annotated for review but do not merge or hide records.

## P2 — Owner/contact intelligence
- Attribute owner/landlord only with evidence.
- Separate owner/landlord from host, manager, agency, platform, and tourism office.
- Discover public direct contact points and classify direct vs intermediary-only.
- Preserve unknowns and confidence.
- Apply privacy, lawful-access, and retention controls.

## P3 — Prospect assessment and reporting
- Record bounded current marketing status without claiming universal absence.
- Prioritise historical-only prospects with strong rental history and direct owner contact as a hypothesis.
- Report properties, offers, owner attributions, direct contacts, intermediary-only contacts, no-contact cases, unresolved candidates, exclusions, and source/page coverage separately.
- Put property cards before methodology commentary.

## Explicitly not roadmap priorities
- More aggregator/portal integrations as the primary discovery strategy.
- Agency inventory expansion or agency lead lists.
- Monthly rent / CHF 2,000 / 3.5–5.5 room qualification.
- Current availability filters.
- Benchmark-driven discovery or optimization to a fixed historical list.

## Implementation status (PATCH 2, 2026-12-01)
This is a target plan. Status per phase:
- **IMPLEMENTED / PARTIAL:** a locality-derived profile carries canonical locality, optional aliases, explicit excluded localities, boundary policy, and research period; the runtime generates historical/local source-family search seeds for accommodation directories, brochures, PDFs, municipal/tourism archives, independent owner sites, classified archives, web archives, and historical rental offers. The existing bounded public fetcher and locality-containment crawler remain in use.
- **PARTIAL:** source search results are still retrieved via DuckDuckGo HTML; search-provider availability, result pagination/coverage, complete historical issue inventory, and source validation ledger are not yet implemented.
- **NOT_IMPLEMENTED:** locality profile storage with verified postal/address history and boundary evidence; archive-specific acquisition adapters; exhaustive brochure entry extraction/OCR with page-level provenance; Property, RentalOffer, Person, ContactPoint and Evidence entities; owner/contact resolution; register UI.
- **PATCH 2 validation:** pure tests cover query generation, locality/alias/exclusion handling, source-family coverage, historical date window, and exclusion of portal-first seeds. Full CI and deployed smoke must be checked for the exact commit before marking PASS.
Do not mark a phase complete without code inspection, regression tests and a run on the deployed commit.


## PATCH 3 — document coverage observability
- **IMPLEMENTED:** source observations and run summary expose HTML/PDF text coverage, PDF page counts, locality-filtered extracted-entry candidate counts, catalogue pages, and pages with cards.
- **PARTIAL:** page/entry coverage is not yet a persisted catalogue ledger with per-page coordinates or issue-level completion; OCR for image-only documents is not implemented.


## PATCH 4 — property registry and rental history
- **IMPLEMENTED:** property candidate grouping by normalized name + exact locality; distinct source URLs; separate source-observed rental episodes; quote/source provenance; database tables for properties, episodes, and evidence.
- **PARTIAL:** property identity remains heuristic without address/property-number corroboration; candidates are emitted in run reports but are not yet persisted into the new registry tables automatically.
- **NOT_IMPLEMENTED:** confirmed address reconciliation, verified separate-unit status, owner/landlord entity resolution.


## PATCH 5 — public owner/contact intelligence
- **IMPLEMENTED:** public email/phone extraction from retrieved text; exact-source association to property candidates; evidence-backed role classification and intermediary/directness labels; timestamps and quote provenance; schema for persisted contact points.
- **PARTIAL:** no separate contact-page traversal yet; candidate contacts are emitted in run reports but not yet automatically inserted into the registry.
- **NOT_IMPLEMENTED:** verified owner identity, person/organization resolution, owner-contact validation, outreach status tracking.


## PATCH 6 — prospect register and coverage UI
- **IMPLEMENTED:** separate property prospect register; rental episode history and evidence; source links; contact role/directness display; counts; filters for owner-role direct contact, intermediary, historical, and no-contact.
- **PARTIAL:** UI reads candidates from the latest run report; durable database-backed prospect list and status editing are not yet wired.
- **NOT_IMPLEMENTED:** outreach CRM, follow-up state, verified owner contact status, coverage map.

## PATCH 7 — owner-authorized archive collection and manual PDF candidates (2026-12-02)

- **IMPLEMENTED in code:** restored the full ImmoGR collector; locality evidence and known-noise filtering before queue admission; drain pending downloads before queue expansion; multi-attempt GitHub fast-forward conflict recovery; source-error continuation within a bounded batch.
- **IMPLEMENTED in code:** queue summary generation by locality and source family, with pending/captured/metadata-only/manual-review counts and separate source-period claims vs explicit publication-year/property-candidate coverage for 2006–2026.
- **IMPLEMENTED in code:** locality-routed owner PDFs are extracted in full for the personal archive and dated residential catalogue entries become needs_review candidates with evidence. Hotel/group accommodation, pre-period entries, unassigned PDFs, and regional-guide entries without the target locality/postcode are excluded.
- **PARTIAL / NOT YET VERIFIED:** Chur and Praden still require locality-specific historical accommodation directories; Passugg currently has no verified private residential catalogue. Five previous Passugg candidates from a Rätisches Museum report were removed because their evidence placed them in Malix. No claim of full 2006–2026 coverage is made.
- **NOT_IMPLEMENTED:** OCR for image-only PDFs, complete page/entry coverage ledger, verified unit/address resolution, owner/landlord attribution, and confirmation of all four locality catalogues.
- **Acceptance:** green Core CI and a live Render deployment of the exact main HEAD are required before declaring the collector release complete.

## Planned — lists served from a ready file, not from the database (Owner, 2026-12-25)

- **Why:** viewing the registry and the candidates must not spend the database's daily read limit (D-IMMOGR-070).
- **Scope:** the scheduled collection writes a ready copy (registry with saved pages applied, and open candidates) to
  private storage; the screens read that copy; the database is used to save. Contacts never go to a public place. A
  page just saved must still show on its card at once.
- **When:** after one full day of measured reads with 1.18.1 (measure on 2026-12-27).
- **Status:** NOT_IMPLEMENTED.
