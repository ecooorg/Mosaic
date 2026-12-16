# ImmoGR property-level valuation enrichment

## Purpose
Add evidence-backed facts useful for assessing an individual apartment or private house. This is a secondary research layer; it does not change ImmoGR's Potential Landlord Register mission or authorize canonical value replacement.

## Scope model
- **Dwelling/unit:** rooms, living area, apartment floor/location, dwelling construction date, kitchen, multi-floor layout, condition, renovation, balcony, terrace, private garden, parking, garage, view and furnishings.
- **Building:** EGID, entrance identifier, construction year, footprint/area, floors, category/class, number of dwellings and heating installations where published.
- **Parcel:** EGRID, parcel number, parcel area, zoning and land-use constraints. Parcel area is not footprint or living area.

For private houses capture net living area, usable area, plot area, storeys, rooms/bedrooms, bathrooms, cellar/attic, garage, parking, garden, auxiliary buildings, construction/renovation dates, heating and energy certificate. Preserve measurement standards.

## GWR identity and attribution
EGID identifies a building; EGAID/EDID identifies an entrance; EWID identifies a dwelling within a building. A dwelling identity uses EGID + EWID. Exact address/building match proves at most a building/entrance candidate. Even one dwelling candidate must be linked to the rental card using unit-specific evidence.

Review statuses: BUILDING_MATCH_ONLY, ONE_DWELLING_CANDIDATE_REQUIRES_CONFIRMATION, MULTIPLE_DWELLINGS_UNRESOLVED, UNIT_SIGNAL_MATCH_REVIEW_ONLY, UNIT_ATTRIBUTION_CONFIRMED (only with independent unit-specific evidence), NO_MATCH, ADDRESS_UNPARSEABLE.

Never transfer EWID, dwelling floor, dwelling year, dwelling area or room count solely from an address match, candidate count or fuzzy similarity.

## Evidence contract
Every fact should carry target propertyId and scope (dwelling/building/parcel), normalized and raw value, publisher, URL, page title, source type, exact quotation or page/PDF/table locator, publication/validity date where known, observation/retrieval date, extraction/matching method, confidence, review status and conflicts. Keep publication date distinct from retrieval date. Search snippets and broad catalogue pages are leads only.

## Valuation field priorities
Apartments: unit living area, rooms, floor/orientation, lift/accessibility, balcony/loggia/terrace/private garden, parking/garage/storage, dwelling construction and renovation dates, heating/energy, kitchen/bath condition, furnishings and dated rental evidence.

Private houses: net living area, usable area and plot area separately; rooms/bedrooms, bathrooms, storeys/layout; dated roof/façade/window/heating/kitchen/bath renovations; heating and energy rating; garage/parking, garden, outbuildings, cellar/attic, access, parcel identifiers and zoning.

## Source hierarchy
1. Official registers/cadastral/parcel data and energy certificates for fields they actually contain.
2. Exact-unit plans, sale/rental brochures, owner/developer documents and listing detail pages.
3. Property manager/agency pages identifying the exact unit.
4. Historical catalogues and archived exact entries with dates/locators.
5. Search snippets only as leads pending inspection.

## Candidate acceptance
Preserve all IDs and ordering. Stage research separately. Text extracted from evidence quotes remains a lead until the exact entry is checked. Keep conflicts and unknowns; do not infer a negative from an empty field. Do not merge distinct IDs. Before canonical integration require exact target identity, field-level provenance, explicit scope and measurement semantics, visible conflicts, JSONL validation, full propertyId set equality and independent review.
