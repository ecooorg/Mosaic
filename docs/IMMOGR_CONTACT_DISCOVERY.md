# ImmoGR — Deep Public Contact Discovery Runbook

**Status:** Owner-authorized manual research procedure for existing canonical cards. This does not change the archive-only application button or scheduled collector.

## 1. Objective and target definition

A **missing phone/email** card has neither a public phone number nor a public email address, even if it already has a listing URL or named advertiser.

Find the most useful publicly published route to a relevant party for each existing card lacking a public telephone number and email address. A route may lead to an owner/landlord, host, property manager, letting agency, named advertiser or listing platform. The objective is a defensible contact path, not an unsupported ownership claim.

- Inventory: `data/immogr/registry/properties.jsonl`.
- In scope when no non-empty contact has type `phone` or `email`. A website, portal URL, named person or other contact type does not satisfy this test.
- Recalculate the target set at each campaign start. Never reuse an old count as current truth.
- Campaign baseline on 2026-12-06: **188 of 563 cards** lacked phone/email. This is a dated baseline only.
- Preserve canonical order and every `propertyId`. Never merge, suppress or delete a card.

## 2. Authority and mode separation

Read `AGENTS.md`, `docs/AGENTS_IMMOGR.md`, `docs/IMMOGR_MISSION_AND_METHOD.md`, `docs/IMMOGR_SOURCE_REGISTRY.md` and `docs/IMMOGR_QUALITY_STANDARD.md`.

This is **manual public-web enrichment**, explicitly authorized by the Owner. It is separate from the local-archive-only application button, the registered-source scheduled collector and general property discovery. Do not change those modes.

Use public pages and public professional contact details only. Do not bypass authentication, paywalls, CAPTCHA, robots restrictions or technical controls. No calls, emails, messages, enquiry forms, booking/viewing requests or other outreach. Do not seek private/non-public contact data or infer sensitive facts.

## 3. Deep-search sequence

### A. Inspect existing evidence first
1. Read the full canonical record: contacts, roles, evidence, aliases, rental episodes, source URLs/IDs, building context and previous research.
2. Reopen exact listing URLs and IDs before broad searches. Search snippets are leads, not evidence.
3. Record existing advertiser names, agencies, managers, hosts and platform routes. A card remains in scope if it lacks phone/email.

### B. Recover exact and historical listings
Search combinations of exact street + number + postcode + locality; spelling/abbreviation and historic street variants; listing title; room count/area; distinctive description text; listing ID; named advertiser. Search German, French, Italian and Romansh variants where relevant. Inspect original pages and PDFs, not only aggregators. Search expired/archived listings and prior brochure versions. Keep publication and retrieval dates separate.

Portal families to check when relevant: Homegate, ImmoScout24, Newhome, Comparis, Flatfox, Lookmove, RealAdvisor and the portal referenced by the card. Prefer the original listing over an aggregator copy.

### C. Resolve named advertisers and organisations
For an exact listing's named person/company, search its exact name with the property/locality and terms such as `Immobilien`, `Vermietung`, `Verwaltung`, `Liegenschaftsverwaltung`, `Hausverwaltung`, `Bewirtschaftung`, `Kontakt`, `Impressum`. Inspect the organisation's official website, team page, contact page and legal notice.

Use an employee's published business contact only when the exact listing or corroborated management evidence links that employee to the property/organisation. Same-name matching alone is insufficient. If an organisation moved, changed management or became inactive, preserve the historical link and do not imply a current mandate. Generic switchboards/mailboxes are intermediary routes, not owner contacts.

### D. Swiss registers and directories — field-specific use
- **Zefix / cantonal commercial registers / SHAB:** legal entity name, UID, registered office, status, purpose and dated management changes. These do not prove a current property mandate and generally do not supply phone/email.
- **UID register:** identity/status cross-check for a known entity, not a contact directory.
- **local.ch / search.ch:** published business telephone, website and email searches by exact name/address. Check advertising-restriction markers and terms before retaining/using a number. Missing directory results do not prove no contact exists.
- **Official company websites and public professional directories:** preferred contact source. Save the page that publishes the value.
- **Public map/place data:** discovery lead only; independently confirm business identity and property relationship.

A registered office at a property address is not proof of management. A directory listing at the same address may describe a tenant, clinic, shop, office or another unit.

### E. Building and address cross-check
Exact street number + locality + matching listing characteristics can support a property link. Same building without apartment/unit match is only a building-level lead. Nearby address, similar name or same street is low confidence. A clinic, shop, parking-space listing or room in a shared flat is not the apartment contact unless the exact unit/role is independently linked. GWR/EGID/EGAID/EGRID identify buildings/entrances; they do not disclose owners or contacts and do not identify the apartment by themselves.

**EXACT-ADDRESS OWNER OVERRIDE (2026-12-06; retained):** retain every public phone number and email associated with an exact property-address match, even when the person's or organisation's role is not yet proven. Add each value to that property's `contacts` array as an `address_candidate` with `role: public_contact_role_unverified`, `confidence: low`, `reviewStatus: requires_confirmation`, and an explicit note beginning `Requires clarification:`. Preserve the source URL/title and any available name. This is a candidate contact, not a claim of ownership, tenancy, management or mandate. Do not attach contacts for nearby/different addresses or unrelated entities without a property-address link.

**CURRENT BUILDING-LEVEL OWNER OVERRIDE (2026-12-07):** in addition to exact-address candidates, add a public contact to an existing apartment card when a source ties the exact same building or documented building complex to an organisation/person that is plausibly responsible for letting, property management, marketing or administration. Use a building-level/intermediary role, normally `confidence: medium` and `reviewStatus: requires_confirmation`, with a note that names the source, states why the link is plausible, and explicitly says when the mandate for the individual unit is not established. A contact on a different apartment in the same building is a building-level lead, not an exact-unit contact. Do not transfer contacts across adjacent house numbers, neighbouring buildings or merely similar addresses without evidence that they belong to the same building/complex. Confidence describes the strength of the contact-to-property/building link, not merely whether the phone/email is publicly published.

Named people who appear in source-backed `roles` remain useful candidates even when no personal phone/email is published. Surface them in the primary card contact area with their role, qualitative confidence, explanatory note and source link; do not invent contact values or email patterns. The primary card and compact HTML must show all available phone/email/website routes and named-party candidates, together with confidence, note and provenance. Do not hide this information exclusively inside collapsed evidence details. No outreach is performed.

### F. Historical and non-obvious sources
Check prior portal versions, agency PDFs, brochures, price lists, house rules, owner/host sites, municipal/tourism accommodation directories, local association publications, Wayback/public archives and public PDF metadata/contact blocks. OCR scanned material with page-level provenance. Historical contacts must be labelled historical and not represented as current without corroboration.

### G. Source-ladder principle: portals are leads, not the destination

Property portals (Homegate, ImmoScout24, Comparis, Newhome, Flatfox, RealAdvisor, Lookmove and similar) usually hide the advertiser's phone/email behind a contact form. Treat them as **identity and lead sources** (exact listing text, named advertiser, object reference, dates). The public contact is normally published somewhere else: on the advertiser's own site, in a registry, in a municipal or tourism publication, in a project/developer site, in a PDF or in an archived page. A card must not be closed as "no public contact" after portal-only searching.

Work in this order and stop climbing only when a source-backed phone/email is captured or the checklist in §3.L is satisfied:

1. **Identity first.** Establish *who* publishes, builds, manages or hosts the object (advertiser, agency, developer/Bauherrschaft, property manager, host, cooperative, institutional owner, municipality). Contact retrieval comes after identity.
2. **Own-channel contact.** Find the identity's own official website, imprint/Impressum, team page, project page or public business profile and read the contact value there.
3. **Neutral publications.** Municipal, cantonal, tourism and association publications that name the party and publish a business contact.
4. **Document and archive layer.** PDFs, brochures, archived portal/agency pages and web-archive captures.
5. **Directory layer.** Public business directories and registries (identity cross-check and business phone/website).

### H. Non-portal source families

Use every family that is plausible for the card. Each family has a short code for recording in findings (see §3.L).

| Code | Family | What it can give | Notes |
|---|---|---|---|
| S1 | Advertiser's / agency's own website | Contact page, Impressum, team page, own "Objekte / Vermietung / Aktuelle Angebote" page, own copy of the listing with a named contact person | Resolve the advertiser name from the portal, then find the official domain by searching `"<exact name>" <locality> Kontakt Impressum`. Prefer this family above all others. |
| S2 | Developer / project / builder sites | Dedicated "Vermietung" pages of new-build projects (Überbauung, Quartierbebauung), contractor/architect references, rental office phone | Search project name, street, development name, Baugenossenschaft, Generalunternehmer, Architekt. A project page links units to a letting contact; keep unit-level and building-level links distinct. |
| S3 | Municipal sources | Gemeinde websites: Amtsblatt/Mitteilungsblatt, Baugesuche and Bauausschreibungen (Bauherrschaft, Grundeigentümer, Architekt), Gemeinde-owned housing, housing-market pages, local bulletin "zu vermieten" notices, Gemeindeversammlung papers | Publications are public by design. Use the named party as an identity lead, then resolve its business contact via S1/S9. Never contact the municipality. |
| S4 | Cantonal and federal registers | Kantonsamtsblatt, SHAB, Zefix/cantonal commercial register, UID register, public building-permit notices | Identity, UID, seat, status and dated management changes; rarely phone/email. |
| S5 | Tourism and accommodation directories | Regional tourism office accommodation lists, holiday-flat directories, guest-tax/Beherbergungsverzeichnisse, hosts' own booking pages, local "Ferienwohnung" sites | Best for hosts and holiday lets. A host's own published business contact on the property's page is a direct-host route. |
| S6 | Secondary and regional classifieds | anibis, tutti, ricardo, regional newspaper classifieds and online notice boards, municipality or Dorfladen notice-board pages, WG/room sites, expat and student housing sites | Smaller sites often publish the phone number that big portals hide. Match the exact listing text/address, not just the area. |
| S7 | Professional and trade associations | Member directories of landlord, property-management, trustee/fiduciary, architect and builder associations (for example regional HEV, SVIT, SIA/BSA, Treuhand associations) | Identity and official business contact for a known firm; does not prove a mandate. |
| S8 | Institutional and non-profit owners | Housing cooperatives, pension funds, insurers, foundations, parishes/Kirchgemeinden, Bürgergemeinden, corporations, alpine/agricultural co-operatives | Their sites often list properties, caretakers (Hauswart) and a management office with a published phone. |
| S9 | Public business directories and map data | local.ch, search.ch, company-information aggregators, official business profile pages, OpenStreetMap `contact:*` tags | Discovery and cross-check only; confirm identity and property relationship on a primary source. Record advertising-restriction markers. Absence from a directory proves nothing. |
| S10 | Public documents | House rules, rent price lists, application/registration forms, brochures, tender documents, municipal PDFs, annual reports, minutes that name a manager or caretaker | Search quoted address + `filetype:pdf` style phrasing and distinctive text. Use page-level provenance and OCR where needed. |
| S11 | Web archives and past versions | Wayback/public archive captures of the listing, the agency site and older contact pages; Common Crawl captures where the project's existing adapters apply | Older captures may show the contact that the current page hides. Label contacts from archives as historical until corroborated. |
| S12 | Local news and community publications | Regional newspapers, village newsletters, club/association pages, project announcements that name the Bauherr, developer or manager | Identity lead; resolve through S1/S4/S9. Do not treat a name in an article as a mandate. |
| S13 | Business social/profile pages | Official business pages of the identified firm or host (about/contact section) | Business pages only. Do not use private individual profiles, personal pages, or non-public groups. |

### I. Query playbook (templates, not an allowlist)

Run queries in German first, then French, Italian and local-language variants where the locality warrants it. Quote exact strings. Vary one element at a time.

- Distinctive-text query: a unique quoted sentence from the listing, searched without portal names. Copy-pasted descriptions often appear on the agency, owner or tourism site.
- Advertiser resolution: `"<advertiser>" <locality> Kontakt`, `"<advertiser>" Impressum`, `"<advertiser>" Vermietung <street>`.
- Own-site listing: the listing title or object type plus street/locality plus the advertiser's domain once known.
- Project-level: `<street> <number> Neubau Vermietung`, `<project name> Vermietung`, `Überbauung <locality> <developer>`.
- Municipal: `<locality> Baugesuch <street> <number>`, `<locality> Bauausschreibung <street>`, `<locality> Mitteilungsblatt zu vermieten`.
- Tourism: `<locality> Ferienwohnung <street>`, `<locality> Gastgeber Verzeichnis`, `<exact host or house name>`.
- Document: `"<street> <number>" <locality> Hausordnung`, `"<street> <number>" Mietzinsliste`, `"<street> <number>" Verwaltung`.
- Archive: look for the listing ID or URL in archive captures; check older versions of the agency's contact page.
- Entity from address: `"<street> <number>" <postcode> <locality>` combined with `AG`, `GmbH`, `Immobilien`, `Treuhand`, `Verwaltung`, `Stiftung`, `Genossenschaft`.

Practical tool note: page-opening tools may open only URLs that already appeared in search results or were supplied by the Owner. To open an official site, first make a search whose results include that domain (name + locality + `Kontakt`/`Impressum`), then open the returned link. Use the more thorough search mode when a standard search is thin or off-target.

### J. Building-level and project-level amortisation

Cards in the same building or development typically share a manager or letting office. Research the building/project once, record the finding with provenance, and attach to each card only what that card's own evidence supports. A building-level contact without unit-level linkage remains a building-level lead (see §4) and is never merged into another `propertyId`. Preserve every `propertyId`; do not infer that distinct IDs are the same dwelling.

### K. Safe-use limits for non-standard sources

These limits apply to all families in §3.H.

- Public business and professional contact details only. Do not use leaked or breached data, data-broker profiles, reverse-phone lookups on private persons, personal social-media accounts, private groups, or any source behind authentication, paywall or CAPTCHA.
- A private individual's phone number is retained only when that person published it themselves in an offer for this property or accommodation, on a page about this property. A directory entry for a private person at the same address is an address candidate, not a contact.
- Do not guess email patterns, construct phone numbers, combine fragments from different sources into a contact, or promote an unverified aggregator copy over the primary page.
- Record advertising-restriction markers or opt-out notes shown by a directory. No calls, messages, forms, viewing requests or other outreach. Reading public pages is the only permitted interaction.
- Do not store a value that appears only in a search snippet. Open the source page; snippets are leads.

### L. Minimum checklist for a no-new-contact result

A card may be recorded `COMPLETE` with no new phone/email only when the bounded searches below were actually performed and the finding lists them by code:

1. Exact listing/evidence re-opened (and the original source, not only an aggregator copy, where reachable).
2. Named advertiser/agency/manager/host resolved to an official website and its Kontakt/Impressum/team page opened, or the resolution failed for a stated reason.
3. At least **three** non-portal families from §3.H (S1–S13) searched, with at least one of S1/S2/S3 included where the card has a named party or a new-build project.
4. Archive check (S11) for removed listings, or a stated reason it was not possible.
5. Access limits and unopened leads stated in the finding.

If step 2 or 3 cannot be completed because of a tool or access limit, record `PARTIAL` (useful lead, unresolved material check) rather than `COMPLETE`. Never close a card on portal-only searching.

Write the searched families into the `finding` text, for example: `Searched S1, S2, S3, S11; S9 directory check negative; official site not reachable in this session.` No schema change is needed for this convention.

## 4. Attribution and confidence

| Category | Meaning |
|---|---|
| Direct owner/landlord | Exact property evidence explicitly states owner/private landlord and publishes the route |
| Direct host | Exact property page identifies host and publishes their own public contact |
| Property manager | Property/building-specific mandate or listing links manager to the property |
| Agency/broker | Exact listing names agency/agent; contact comes from official business page |
| Named advertiser | Exact listing names advertiser but no public phone/email is exposed |
| Platform route | Exact listing has a contact mechanism but no public phone/email |
| Address candidate | Person or organisation with a public phone/email published at the exact property address, but without a proven unit/role link; must be retained in the contact array as an unverified candidate |
| Developer / Bauherr route | A project or building-permit source names the developer, owner or builder of the exact building and publishes a business contact; unit-level mandate not proven |
| Municipal / tourism route | A municipal or tourism-office publication lists the exact accommodation or municipally managed housing and publishes a business route |
| Institutional owner route | Cooperative, foundation, pension fund, parish or similar owner's own page lists the exact building/unit and its management contact |
| Building-level lead | Exact street number and locality match, but unit-level linkage is not proven |
| Historical contact | Contact seen only in an archived or superseded source; keep labelled historical |

Confidence applies to the particular claim, not the whole relationship:
- **HIGH:** exact listing + official source publishing the named advertiser/agency contact, or explicit property-specific owner/host page.
- **MEDIUM:** exact property/address plus corroborated organisation link, but mandate/unit-level link remains uncertain.
- **LOW:** same-address candidate, similar name, historic-only relationship or indirect clue.
- **UNASSESSED:** not yet sufficiently reviewed.

A high-confidence agency phone does not make the agency the owner. Exact-address candidate phone/email values must be retained with low confidence and `requires_confirmation`; do not silently discard them. Do not guess email patterns, construct numbers, scrape hidden/private fields, infer family links or promote data-broker guesses. A form/platform URL is a route, not a phone/email.

## 5. Provenance per finding

Record propertyId and canonical position; research date/status (`COMPLETE`, `PARTIAL`, `BLOCKED`); exact source URL/title; exact published value/type; person/organisation; role/directness; supporting passage/property link; publication and retrieval dates; confidence/review status; direct/intermediary/platform/historical/address-candidate classification; bounded search scope and access limits.

Open the source page. A snippet alone is insufficient. If the page cannot be opened, retain it only as a lead and mark PARTIAL/NOT_VERIFIED.

## 6. Batch integration and accounting

1. Select exact target IDs from the current registry using §1 predicate. Record canonical positions and IDs.
2. Inspect Git history and existing progress. The legacy sequential property-review cursor (`nextPosition`) is not the contact-discovery cursor; contact batches may recheck previously reviewed cards.
3. Write a dated JSONL batch under `data/immogr/enrichment/manual-research/`. Each row requires `position`, `propertyId`, `researchStatus`, `finding`, `sourceUrl`, `sourceTitle`; optional `contactsAdded` and allowed `fieldUpdates`.
4. Update `progress.json` `lastRun`; append run metadata to `runHistory` and `contactResearchHistory`; set `canonicalRegistrySync: "PENDING"`; record starting/remaining missing-phone-email counts. Do not advance the old consecutive cursor on contact-only rechecks.
5. Commit batch + progress to `main`. The serialized `.github/workflows/immogr-compact-render.yml` integrates additively, regenerates compact HTML and verifies propertyId preservation.
6. Verify workflow commit and deployment evidence. Staging is not integration. If integration fails, leave pending and repair/re-run; never write the large registry through GitHub Contents API.

Current integration supports contact types `phone`, `email`, `website`; role/directness enums are enforced by `scripts/immogr-manual-research-fields.mjs`. Named people without phone/email belong in evidence/roles, not invented contacts. For an exact-address-only association, every discovered phone/email is still integrated as `address_candidate` / `public_contact_role_unverified`, `confidence: low`, `reviewStatus: requires_confirmation`, with a `Requires clarification:` note and source provenance. Never downgrade this to an evidence-only lead.

A no-new-contact result is COMPLETE only when the bounded searches were actually performed and recorded. PARTIAL means a useful lead exists but a material check is unresolved/blocked; BLOCKED means identity/access prevents meaningful research. Report separately: cards researched; new phones/emails; direct owner/host; intermediary contacts; named advertisers without phone/email; platform routes; address candidates; no-public-contact outcomes. Recalculate the remaining set from canonical contacts after integration; never use `contacts.length`.

Additional accounting for non-portal research (convention, no schema change):
- Report, per batch, which source families (S1–S13) produced each new phone/email, and which families were searched without result. This yield data decides which families to prioritise next; it is operational information, not a completeness claim.
- Report separately: contacts found on the advertiser's own site (S1), project/developer sites (S2), municipal or tourism publications (S3/S5), documents (S10), archives (S11), and directories (S9).
- Report cards left `PARTIAL` because an official site could not be opened or a material family was not searched, so they can be re-run in an environment with broader page access.
- Use a two-pass approach for large campaigns: a bounded first pass (identity resolution, S1, S2, S3, S11) over all target cards in canonical order, then a deep pass over cards whose first pass yielded a named party, project or lead. Record the pass in the run note. The first pass does not close a card without the §3.L checklist.

## 7. Initial campaign findings (2026-12-06)

The first bounded pass covered five cards in canonical order. It found two new professional contact fields for one exact listing: Auwiesen employee Nadja Schellenberg's published work telephone and email, corroborated by the exact Welschdörfli 9 listing. Four other reviewed cards did not yield a safely attributable public phone/email. Exact advertiser names and portal routes remain useful but are not phone/email discoveries.

The Versamerstrasse 8 search surfaced a public TCM practice at the same address; it was not attached because the business-to-apartment relationship was not established. The Nocasa parking-space listing at Bahnhofstrasse 14C was not treated as proof of an apartment management mandate.

## 8. Starting references

- Zefix — https://www.zefix.ch/
- UID register — https://www.uid.admin.ch/
- SHAB — https://www.shab.ch/
- local.ch / search.ch — https://www.local.ch/ ; https://www.search.ch/
- Official Auwiesen team page — https://auwiesen.ch/auwiesen/team/
- Exact Welschdörfli 9 listing — https://www.immoscout24.ch/louer/4003348600
- Swiss Competition Commission — https://www.weko.admin.ch/

These are starting points, not an exhaustive provider allowlist. Prefer the official source for each specific field.

## 10. Methodology revision (2026-12-06) — exact-address candidate contacts

The Owner explicitly requires a comprehensive inventory of all public phone/email values linked to a specific property. This supersedes the earlier §3.E sentence that prohibited attaching an address-only contact to the card. Exact-address association is sufficient to retain the public value as a candidate, not sufficient to assert the party's role.

Mandatory handling:
- If a public directory, register, map/business profile, company imprint, archived listing or other source publishes a phone or email for a person/organisation at the exact street number and locality of a property, add that phone/email to that property's `contacts` array.
- Set `directness: address_candidate`, `role: public_contact_role_unverified`, `confidence: low`, `reviewStatus: requires_confirmation`. The note must begin `Requires clarification:` and state that the relationship/unit/role is not yet verified.
- Keep each distinct public phone/email, named party, and its source URL/title. Do not collapse different people or organisations into one contact. Deduplicate only identical type+value pairs while unioning all provenance.
- This does not assert the contact belongs to the landlord, owner, manager, or a particular apartment inside a multi-unit building. Keep the relationship unresolved until corroborated.
- Exact building address match qualifies as an address candidate; a nearby address, same street without matching number, or locality-only result does not. Retain the precise match basis in `note`/`finding`.
- Apply this rule retroactively to already researched cards and pending batches: any discovered exact-address phone/email left only in research findings must be promoted additively into the card contact array. Never remove or overwrite prior card data.

## 9. Methodology revision (2026-12-06) — non-portal source ladder

Observed in the first manual passes: exact portal listings were reopened, but Homegate, ImmoScout24, Comparis, Flatfox, Newhome and similar portals publish the advertiser's name at most and keep phone/email behind a contact form; some listing pages were already removed. Cards were therefore left with a named advertiser or platform route but no phone/email.

Changes introduced by this revision (additive; no earlier rule removed):
- §3.G–§3.L: portals are identity/lead sources; a source ladder moves from identity to the advertiser's own site, then neutral publications, documents/archives and directories.
- §3.H: thirteen non-portal source families (own sites, developer/project pages, municipal and cantonal publications, tourism directories, secondary classifieds, associations, institutional owners, directories/map data, public documents, web archives, local news, business profile pages) with record codes.
- §3.I: query templates and a note on how to reach an official website when the page-opening tool only accepts URLs already seen in results.
- §3.J: building/project-level research amortised across cards without merging any `propertyId`.
- §3.K: safe-use limits for non-standard sources.
- §3.L: a minimum checklist before a card may be closed with no new contact; portal-only searching can no longer yield `COMPLETE`.
- §4: extra attribution categories (developer/Bauherr, municipal/tourism, institutional owner, building-level lead, historical contact).
- §6: family-level yield accounting and a two-pass campaign approach.

## 11. Methodology revision (2026-12-06) — exhaustive exact-address contact retention

The Owner's latest instruction requires retaining all public contacts associated with a specific property, including people/organisations found only through an exact-address match. The previous no-attachment instruction is superseded. The required `address_candidate` classification and confirmation note are now enforced by the manual contact normalizer and regression-tested.

Known limits and possible future code work (not part of this documentation change):
- The manual-research row schema has no dedicated field for searched source families; the convention in §3.L records them in `finding`. A structured field would need a separate, approved integration-script change.
- The integration allowlist supports contact types `phone`, `email`, `website`; a developer/project letting page would be stored as `website` until a richer type is approved.
