> **Document control (2026-12-05):** This is the ImmoGR entity model. The non-destructive identity contract in `docs/AGENTS_IMMOGR.md` §4 governs all canonical writes and projections.

# ImmoGR — Data Model

**Purpose:** persist a direct-to-owner rental prospect register. This is the target conceptual model; implementation/schema status must be verified separately.

## 1. Principles
- A property contact person is not required to be the legal owner. Capture all property-linked public contacts, including hosts, landlords, managers, management companies, agencies, brokers and tourism-office representatives.\n- Every contact retains its role, directness, source URL/document/page and review status; intermediary-only contacts remain valuable even when ownership is unknown.
- Property, rental offer, person/organisation, contact point, source record, and evidence are distinct entities.
- One property represents one independent self-contained residential unit.
- One property may have many historical/current rental offers and source records.
- One building may contain multiple independent property records.
- Missing price, rooms, capacity, current offer, owner, or contact is not a deletion/admission condition.
- Preserve provenance, conflicts, unknowns, and source-page history.
- Collect only proportionate public contact information; enforce access controls and retention.

## 2. Conceptual entities

| Entity | Core fields |
|---|---|
| Locality | canonical ID/name, boundary, postal code, aliases, historic names, exclusions, language variants |
| Source | publisher, source family, canonical URL/domain, historical/current scope, publication period, locality coverage, access policy |
| SourceRecord | source ID, exact URL/document ID, issue/version, page/section, publication date, retrieval date, page count, extraction status, fingerprint |
| Property | stable property ID, published name, aliases, unit type, self-contained flag, current/historical address, locality ID, characteristics, identity confidence |
| RentalOffer | offer ID, property ID, date/year range, season, rental format, price, price unit/period, terms, current/historical status, evidence |
| PersonOrOrganisation | entity ID, name, type, public business identity, confidence |
| PropertyRole | property/entity relationship: owner, landlord, lessor, host, manager, agency, platform, tourism office; evidence and confidence |
| ContactPoint | public phone/email/form/site/business postal contact, attributed entity, direct/intermediary classification, source, verification date |
| Evidence | source record, exact quote/field/page, fact supported, retrieval/publication date, confidence, conflict group |
| ProspectAssessment | current marketing status, source-search scope/date, evidence strength, contact status, outreach-priority hypothesis, rationale |
| ResearchRun | locality, period, sources selected, coverage counters, errors, pending work, completion status |

## 3. Required relationships
- Source 1:N SourceRecord.
- SourceRecord may support multiple Properties; each relation carries evidence.
- Property 1:N RentalOffer.
- Property M:N PersonOrOrganisation through PropertyRole.
- PersonOrOrganisation 1:N ContactPoint.
- Every role and contact attribution references evidence.
- Property 1:N ProspectAssessment over time.

## 4. Identity relationships and preservation

The canonical registry key is `propertyId`. Distinct IDs always remain distinct records and cards. Similarity across exact address, historic/current address mapping, unit name, building/unit identifiers, owner/landlord evidence or property-specific characteristics may be represented as a `possible_duplicate_of` or review relationship only. It must not merge, overwrite, suppress or hide records with different IDs. Additive enrichment is allowed only when the incoming and stored `propertyId` values match exactly. Preserve uncertainty and conflicting evidence. Never infer identity from owner name, title or shared building alone. The registry write contract must assert that all pre-write IDs remain in the post-write set.

## 5. Status labels
Marketing status: CURRENT_PUBLIC_OFFER_FOUND, HISTORICAL_ONLY_IN_SEARCHED_SOURCES, CURRENT_STATUS_UNKNOWN.

Owner/role status: OWNER_CONFIRMED, LANDLORD_CONFIRMED, HOST_ONLY, MANAGER, AGENCY, PLATFORM, OWNER_UNKNOWN.

Contact status: DIRECT_PUBLIC_CONTACT_FOUND, INTERMEDIARY_ONLY, NO_PUBLIC_CONTACT_FOUND, CONTACT_ROLE_UNCLEAR.

“Not currently advertised” may only be stated with explicit source scope and date; it never means “unavailable”.

## 6. Privacy and retention
Public accessibility does not mean unrestricted use. Store only necessary public contact data, retain exact source and retrieval date, restrict access, and define deletion/retention. Do not ingest sensitive data or private databases without lawful authority. Automated outreach is prohibited.


## 7. Archive storage model

Each locality folder under `data/immogr/archive/<locality-id>/` contains a manifest, source registry, document JSONL and property JSONL. Document records retain publisher, source family, canonical/archive URLs, issue/version, publication/retrieval dates, page/entry provenance, checksum, access/rights state and extracted text or a text reference. Property records retain one independent residential unit, rental episodes, role/contact attribution and exact evidence references. A URL, document or catalogue entry is not automatically a property record.


## 8. User-facing display projection

PropertyDisplayModel is the shared read-only projection for the application card and Markdown export. It is not a replacement for the archive schema and must never mutate or discard provenance. It groups property facts, confirmed owner/landlord attribution, other parties, public contacts, rental history, status, last-check date and source links into one stable presentation contract.

Internal identifiers, aliases, map references, raw role payloads, source/document IDs, parser/extraction metadata, confidence internals, checksums and deduplication keys remain in archive records but are excluded from user-facing exports. Property postal address and party postal address remain separate fields. Owner/landlord display requires explicit role semantics and strong attribution confidence.


## Implemented canonical registry projection (2026-12-03)

The runtime property-card store is `data/immogr/registry/properties.jsonl`. It contains one record per evidenced residential unit and is rebuilt by `buildCanonicalRegistryFromCheckout` after scheduled extraction and contact enrichment. Locality archive files are ingestion staging, not runtime query sources. The canonicalizer enriches a record only when `propertyId` matches exactly, unioning new evidence, aliases, rental episodes, roles and contact points without losing provenance. Distinct IDs are never merged; similarity is recorded as a review relationship. It does not merge apartments merely because they share a building address or EGID/EGAID. Legacy saved cards are migration-only input and are included only when a residential unit can be identified; extracted legacy contacts retain source attribution and require confirmation.


## 9. Canonical JSONL implementation snapshot — 2026-12-17

The conceptual entities above remain the domain model; the checked-in canonical runtime projection is currently a denormalized JSONL record keyed by propertyId, rather than a claim that every conceptual entity is stored in a separate relational table.

The current data/immogr/registry/manifest.json declares:
- sourceOfTruth: data/immogr/registry/properties.jsonl;
- canonicalResidentialUnits: 563;
- stagedPropertyRecords: 270 across 45 localities;
- canonicalPropertyFieldCount: 45;
- canonicalPropertyShape: uniform top-level key set, with missing optional arrays represented as empty arrays and missing scalar/object fields as null;
- derivedCardOutputs: data/immogr-properties-compact.html and the ImmoGR application screen.

Locality-level properties.jsonl records are staging inputs. They are not a second runtime source of truth. Recovery archives and exclusion ledgers are not read by user-facing card projections. The manifest's excludedRecordsAuditCount (216 in this snapshot) is an audit statistic, not a statement that 216 canonical cards are hidden.

The canonical registry preserves distinct propertyId values. Enrichment is additive only for an exact same ID; similarity or shared building/address signals may create review annotations but must not merge or suppress cards. The current contact-enrichment report is scoped to 270 staged cards and reports 0 new addresses, 0 new property phones and 0 new property emails in that run; do not generalize those counters to all 563 canonical units.
