> **Document control (2026-12-06):** This file records active ImmoGR Owner decisions. D-IMMOGR-052 is the current non-destructive identity directive; D-IMMOGR-055 governs Owner-authorized provisional valuation enrichment.

> ImmoFinder was permanently retired on 2026-11-27. ImmoGR is the sole active property-search product. This document is part of the current ImmoGR authority set.

# ImmoGR — Owner Decisions

> **Only decisions still in force are kept in this file.** Decisions that conflicted with the single mission (D-IMMOGR-049, D-IMMOGR-050) were deleted on 2026-12-01 and must not be reconstructed or applied. Mission: `docs/IMMOGR_MISSION_AND_METHOD.md`.

## D-IMMOGR-001 — Clean replacement, not ImmoFinder repair (2026-11-27)
ImmoFinder is permanently stopped and archived. ImmoGR is a new product with independent source code, engine, configuration, data, search processes, UI, API, and tests. Prior work may be studied only to extract abstract lessons; no legacy code or business logic may be imported, copied, or depended upon.

## D-IMMOGR-003 — Preserve legacy archive; no cross-read (2026-11-27)
Keep only historical reports, logs, and diagnostic evidence in Git. Executable source, configuration, migrations, tests, snapshots, and restore fragments are removed. Existing database tables remain untouched and are not accessed by ImmoGR.

## D-IMMOGR-007 — Remove retired executable implementation (2026-11-29)

The Owner directed removal of all retired executable property-search code, UI, configuration, scripts, tests, migrations, and restore artifacts. Only historical reports and diagnostic evidence remain in Git. Existing database tables are left untouched.

## D-IMMOGR-014 — Keep official locality names; add postcodes only (2026-11-27)

The Owner confirms that the existing official names for the 44 target localities are sufficient. Do not expand the locality catalogue with spelling aliases, historical names or language variants. A later additive enrichment may add verified official postal codes to the existing locality records without changing names, IDs, group assignments or search geography.

## D-IMMOGR-019 — One unified selector for all 45 target localities (2026-11-29)

The Owner supersedes D-IMMOGR-009 and D-IMMOGR-015 for user-facing selection. Chur is one of the 45 targets, not a separate selection mode. The UI exposes one unified collapsed checkbox list with no group selectors or group labels; the user may select any single locality or any combination. Historical group metadata may remain in the seed catalogue/database for traceability but must not shape user-facing search controls.

## D-IMMOGR-020 — Provider-free operational diagnostics (2026-11-29)

The Owner authorizes repurposing the existing `biforge-control` integration for ImmoGR diagnostics only. The initial implementation is manual-triggered and provider-free, limited to health/build identity, source/config validation, parser/test outcomes, event counters, and sanitized error codes. It must not publish listing contents, personal/contact data, raw page text, secrets, provider queries/results, or encrypted listing snapshots. Scheduled operation and paid Serper/Gemini calls require separate explicit approval, subject to later explicit Owner decisions. Verify app identity and least-privilege permissions before enabling repository writes.

## D-IMMOGR-021 — Final 45-locality scope confirmed (2026-11-29)

The Owner confirms the target scope is exactly 45 localities, with Chur included as one of the 45 in the same unified locality selector. This supersedes any older prose referring to 44 targets plus a separate Chur mode. Keep the existing 45 canonical runtime entries and seed data aligned; do not reopen the count decision.

## D-IMMOGR-024 — Capture Android/browser UI layout after search (2026-11-29)

After each completed ImmoGR search, persist a compact structured snapshot of the actual browser viewport and visible result layout, keyed by the search run ID. Capture viewport/orientation/DPR/zoom/scroll, selected filters, expanded sections, visible card labels/URLs and card geometry. Do not store raw DOM/HTML, full listing text or contact data. Do not claim that browser JavaScript captured a physical screenshot: a screenshot requires a separate explicit screen-capture permission or device-provided image.

## D-IMMOGR-029 — Newest Owner task supersedes conflicting prior rules (2026-11-29)

A new, specific Owner task immediately supersedes older Owner instructions, project decisions, hard rules and documentation wherever they conflict. Assistants must not preserve stale project rules or ask for redundant confirmation when the new task is explicit. Update AGENTS.md and affected authoritative documentation, implementation, configuration and regression tests in the same delivery where practical; preserve unrelated rules and historical records. This precedence governs project requirements only and does not authorize unlawful collection, access-control circumvention, privacy/security violations, secret exposure, unapproved spending or separately gated production/destructive actions.

## D-IMMOGR-049 — Single direct-to-owner rental prospecting mission (2026-12-01)

**Owner directive. This decision supersedes every earlier ImmoGR product-purpose, result-surface, source-priority, qualification, benchmark, and search-method decision wherever they conflict.**

ImmoGR's sole purpose is to discover independent self-contained residential properties that have been offered or used for rent in the selected locality during the research period, especially tourist, holiday, weekly, seasonal, and short-stay accommodation. It must then identify the owner/landlord role and publicly available direct contact routes so the user can personally propose long-term rental.

The deliverable is a deduplicated Potential Landlord Register: one record per independent residential unit, its rental history/episodes, owner/landlord attribution and confidence, direct public contacts, intermediary contacts separately labelled, evidence, bounded current public marketing status, and outreach-priority hypothesis.

**Binding source priority:** (1) historic local accommodation brochures/directories and tourist-office archives; (2) municipal/public PDFs, old local publications, local classified/newspaper archives, Wayback snapshots; (3) direct owner websites and property-specific public documents; (4) municipal/address evidence and local organisations; (5) current tourism/accommodation directories; (6) portals, aggregators, agencies and management companies as supporting clues only. Historical catalogues must be completely enumerated page-by-page and entry-by-entry. A 30-entry brochure is 30 property candidates, not one source result.

**Admission semantics:** current advertisement, availability, price, price period, monthly rent, room count, capacity, owner identity, direct contact, and live page status are not admission gates. Historical-only properties within the requested period remain valid prospects. Missing facts stay unknown. Exclude hotel rooms, beds, hostels, and commercial accommodation inventory as a whole; include independent self-contained apartments/houses even when a commercial operator markets them.

**Entity semantics:** Property, RentalOffer, SourceRecord, Person/Organisation, PropertyRole, ContactPoint, Evidence, and ProspectAssessment are separate. Separate apartments in one building remain separate properties. Owner, landlord, host, manager, agency, platform, and tourism-office roles must never be conflated.

**Search independence:** Do not use existing property lists, benchmark manifests, property names, URLs, addresses, or contact values in `data/` as seeds, hints, enrichment, validation, or discovery inputs. Start from locality and independently discovered source families. Any post-hoc comparison requires explicit Owner authorization after the result set is frozen and must not alter discoveries.

**Prohibited drift:** no portal-first/aggregator-first strategy; no agency inventory as a substitute for owner research; no current-listing-only result contract; no former Surface A/Surface B split; no former five-fact CHF/month/3.5–5.5 room gate; no automatic exclusion for unknown owner/contact; no automated outreach.

**Research period:** default 20 years; for Tschiertschen use 2006–2026 unless changed by the Owner. Older evidence may support identity/address continuity but must be labelled pre-period.

**Safety:** lawful public sources only; respect robots, authentication, paywalls, CAPTCHA, technical access controls, privacy, and retention rules. No sensitive-data inference or automated contact.

This is a product and methodology decision, not proof of implementation. Existing crawler, endpoint, database, UI, and tests must be independently assessed against the mission; gaps must be reported as NOT_IMPLEMENTED or PARTIAL.

## D-IMMOGR-050 — Owner clarifications that prevent assistant drift (2026-12-01)

**Owner directive. Binding together with D-IMMOGR-049.**

1. **Purpose in plain words.** Ordinary rental apartments on any property portal or aggregator are not the problem and not the goal. The goal is homes that are not openly offered for long-term rent but plausibly could be, above all holiday and tourist homes with a rental history, together with their owners and direct public contacts, so the Owner can personally propose a long-term lease. The unit of work is one physical home, never a listing, URL, page, agency or portal.
2. **Success measure.** The number of verified homes with owner and contact evidence. URLs, pages, cards, sources and catalogue counts are never results and are never added together.
3. **Calibration locality.** Tschiertschen is only the test locality. Algorithms, code, configuration, tests and documents must work for any locality; locality knowledge lives in a locality profile, not in code. A method is accepted only after it also works on a second locality without code changes.
4. **Crawl discipline.** A link enters the fetch queue only after a locality or property signal is found in its address, text or parent context; generic words such as holiday home, apartment, rent are never enough. External sites reached through search engines or aggregators are read once and never crawled onward. Sources, candidates and verified properties are separate queues. Work proceeds one property at a time until its record is complete. Details: `docs/IMMOGR_MISSION_AND_METHOD.md` section 13.
5. **Scope.** Every residential home that has ever been rented, short-term or long-term, historical or existing, and is theoretically rentable now; homes advertised today are included with their marketing status. A home with no rental evidence is outside the scope and is only noted as LOW_REVIEW.
6. **Deliverable.** A numbered list of property cards in the Owner's sample layout (`data/archive/tschiertschen_rentals.md`, layout only), the card count first, never an essay or overview report.
7. **Algorithm.** Sources, then pages and entries, then objects, then verified cards; the source base grows only through separate validation of a new source.
8. **Reference lists.** A reference list is never a search input. When the Owner asks for a comparison after results are frozen, the report states per reference property whether it was found, by which independent path, and why it was missed. A miss justifies a general mechanism fix only, never a rule, seed or URL specific to one property.
9. **Session end.** An assistant must deliver its work before the final message: commit to `main` when write access works, otherwise a ZIP containing only the changed files at their repository paths. Work left only in chat is a failed session.
10. **Withdrawn decisions.** D-IMMOGR-002, 008, 009, 015, 017, 018, 022, 023, 025, 026, 027, 028, 030, 031, 032, 033, 034, 035, 036, 037, 038, 039, 040, 041, 042, 043, 044, 045, 046, 047, 048 were withdrawn and deleted from this file.


## D-IMMOGR-051 — GitHub locality historical archive and local-only button (2026-12-01)

**Latest Owner directive; supersedes conflicting external-search and foreground-crawler behavior.**

The ImmoGR button must search only the selected locality's checked-in archive under `data/immogr/archive/<locality-id>/`. Disable all external search-engine/provider calls from the ImmoGR button, including the shared Serper/Gemini carousel and DuckDuckGo. No external-search fallback is permitted when the archive is empty. Source discovery/collection is separate and maintains durable source/document/page/entry coverage plus property/evidence records. GitHub `main` is the repository source of truth; large originals may be represented by URLs and SHA-256 checksums. Do not automatically import legacy saved cards, failed runs, benchmark targets or source seeds. Simple Direct, Expert and Project Mode remain unchanged. This decision does not waive access-control, copyright, privacy, retention or security requirements.


## D-IMMOGR-052 — Non-destructive canonical property identity (2026-12-05)

**Latest Owner instruction.** This decision supersedes every earlier ImmoGR merge, deduplication, aggregate exclusion, building-level exclusion, validation-filter and canonicalization rule wherever it would merge, delete, suppress, hide or omit a saved card or plausible residential lead.

1. The canonical card identity is `propertyId`. Every pre-existing ID must remain represented after every successful registry write, migration, canonicalization, export and UI projection.
2. Distinct IDs remain distinct cards even when address, URL, EWID, room count, area, title, building or other attributes are similar. Similarity may be recorded as a possible-duplicate annotation or review task only.
3. Additive evidence/field/contact enrichment is allowed only for the exact same `propertyId`; preserve old values, conflicts and provenance.
4. Existing incomplete, ambiguous, aggregate-looking, building-level or validation-flagged records remain in the canonical registry and rendered inventory with review status. The exclusion ledger is audit-only and cannot suppress a card.
5. A newly extracted item may be classified as non-residential before it is admitted as a plausible residential lead. No such classification may remove an existing saved ID.
6. Every write must fail closed if any pre-write ID is missing from the post-write set. Regression tests cover ambiguous, incomplete, aggregate-looking, building-level, flagged and same-address/different-ID records.

The former exact-address/rooms/area merge rule, listing-URL/EWID deduplication, and aggregate-to-exclusion behavior remain historical research heuristics only; they are not canonical identity rules.


## D-IMMOGR-053 — Branch/PR default for ImmoGR changes (2026-12-05; SUPERSEDED)

This temporary branch/PR rule is superseded by D-IMMOGR-054. Retained as historical context.

## D-IMMOGR-054 — Direct-to-main ImmoGR delivery and version discipline (2026-12-05)

**Latest explicit Owner instruction.** ImmoGR development changes are committed directly to GitHub `main`; do not create branches, forks, pull requests or draft PRs. Ordinary Render Auto-Deploy caused by these commits is accepted. Every ImmoGR product-code change increments `package.json` `patch` by one 0.1 step, synchronizes `package-lock.json`, and adds a CHANGELOG entry in the same commit. Existing archive collector/processor workflows retain their separately authorized data-write contracts. Destructive data operations and infrastructure/security changes still require explicit authorization.


## D-IMMOGR-055 — Provisional valuation enrichment with explicit uncertainty (2026-12-06)

**Latest Owner instruction.** Maximize useful information in the canonical property cards by promoting highly probable, source-supported candidate facts even when attribution is not certain. Do not require 100% certainty where the combined evidence is strong; mark every provisional value `requires_confirmation` and preserve field-level provenance. Never replace an existing populated value with weaker evidence; retain conflicting proposals for review.

1. Apply official GWR building facts only to the exact matched building entrance. Building footprint is not dwelling living area and parcel area is separate.
2. Provisionally attach a dwelling EWID only when exactly one candidate at the exact matched entrance matches both the canonical room count and living area. Store the EWID, rooms, area, floor code and dwelling year with high confidence plus `requires_confirmation`; do not promote ambiguous candidates.
3. Preserve all other GWR dwelling candidates, including EWID, rooms, area and floor code, in review metadata without assigning them to the apartment.
4. Surface quoted amenity leads as possible characteristics with their original source links/quotes and `requires_confirmation`, not as confirmed features.
5. Preserve every original `propertyId` and canonical ordering. Distinct IDs remain distinct cards.

## D-IMMOGR-056 — Open view, manual page capture and candidate grouping (2026-12-25)

- Guest and signed-in ImmoGR show the same information, contacts included. Phone numbers and e-mail addresses are no longer masked in stored listing text (the mask also destroyed prices such as "CHF 1800 / 93 m²"). Consequence: anyone who knows the address of the application can read the same information.
- Manual page capture is required (red banner, helper, paste fallback). It may be used without sign-in, is rate limited, only fills empty fields or replaces guesses made from a search snippet, and keeps every saved page.
- Candidates are shown as one card per listing number with all its links; a matching address and rent is only marked "possible duplicate". Sales, result pages, non-housing and removed listings are hidden until ticked. Nothing is deleted. This display grouping applies to discovery candidates only; canonical registry identity (D-IMMOGR-052) is unchanged.

## D-IMMOGR-057 — Owner-directed removal of empty cards and view filters (2026-12-25)

- The Owner may have a card removed. The record moves to `excluded-properties.jsonl` with `exclusion.removedByOwner`; registry rebuilds do not bring it back. Automation still never removes or hides a card by itself.
- A card that links only to the building register, a contact page, a directory, a document or a homepage shows no red banner; a page saved from such an address fills nothing and does not mark the card as loaded.
- The filter settings of the registry and of Candidates add “Show cards added” (all, year, month, week, 24 hours) and “Only cards that need updating” (those with a red banner).

## D-IMMOGR-058 — One data token; an old registry copy is visible (2026-12-25)

- The Worker reads the private registry with `ECOOORG_DATA_TOKEN`, copied to `MOSAIC_DATA_GITHUB_TOKEN` at deployment. From 2026-12-20 to 2026-12-25 the separate Worker token was rejected (HTTP 401) and the site silently served the old copy.
- When the served copy was last read more than a day ago, ImmoGR shows a red warning with that date.

## D-IMMOGR-059 — “Next 20” loads the next red banners of the open view

- Owner decision: the button replaces “Run full diagnostics”; it sits in the top row with the other four, has no
  Stop, and is grey while the pages load: until all answered, or 10 seconds after the last saved page (60 seconds if
  none is saved). A page titled “404” marks its listing as gone.
- It takes the next 20 red banners of the view that is open (registry or candidates, with its filters) and loads them
  through the installed helper, all at once (Owner decision); a page the helper cannot tell apart from one already
  taken waits for a later press.
- A banner already tried in this browser session is skipped until every banner of the view has been tried.
- The diagnostics API stays; only its panel is gone from this page.

## D-IMMOGR-060 — Twenty pages at once must all be saved (2026-12-25)

- Guest saves of listing pages have their own rate limit (60 a minute); the chat limit of 8 a minute refused 9 of 20.
- The list is read again once after a group of saves, not after each one, in smaller pages, and a refused read is
  repeated: repeated full reads exceeded the Worker's processor time and left the page empty.

## D-IMMOGR-061 — Gone, sale and weekly pages are read as such (2026-12-25)

- A page that says at its top that the advertisement is not available, or that the address leads nowhere, marks the
  listing as gone.
- A sale page sets no rent; its card is labelled “For sale” and leaves the registry and the default candidate list.
  The stored record stays.
- A price per week is recorded as per week, never as per month. An address outside post codes 7xxx is not the object's.


## D-IMMOGR-062 — A banner that cannot fill anything is removed (2026-12-25)

- The Owner asked to delete such cards or remove their banners.
- A link checked by hand to be withdrawn is recorded as a saved “listing no longer exists” result; the card keeps
  its data.
- A copied brochure (expydoc.com), the 2022 Landquart list on immoyou.ch and accommodation result pages
  (`/ukv/result…`) ask for no capture. Result pages count as “Not a single listing”. Nothing stored is deleted.

## D-IMMOGR-063 — A candidate that meets the rule moves to the registry by itself (2026-12-25)

Owner decision. A candidate becomes a registry card when all of these hold:

1. it is a housing rental (not a sale, a list, a garage or an office); holiday accommodation counts;
2. its listing page was read (not only a search snippet);
3. its address names a street and house number in one of the ImmoGR localities;
4. its number of rooms is known;
5. its rent is known, with the period when the page states one.

A contact is not required: the listing link is the way to get in touch. A listing that has already been removed moves
too when its address and rooms are known; the card is marked as removed and kept as history.

Duplicates: the same advertisement never makes a second card; its new links and missing data are added to the card it
already has. A match by address, rooms and area only keeps the candidate in Candidates, marked as a possible duplicate,
until the Owner decides, because one building can hold several equal flats. The same postcode, street, house
number and rooms counts as such a match even when two village names are written (7430 Rongellen and 7430 Thusis). A card the Owner had removed stays removed.

The scheduled processing run does this (`scripts/immogr-promote-candidates.mjs`, rule in `src/immogr/promotion.ts`).
A promoted candidate is no longer listed in Candidates and stays in the registry when its listing disappears.

## D-IMMOGR-064 — A reload stays where the Owner was (2026-12-25)

Owner decision. After a page reload ImmoGR shows the same view (registry or Candidates), the same localities and filters, and the same card at the same place on screen. It is kept for the browser tab only (`src/immogr/keepPlace.ts`).

## D-IMMOGR-065 — A request stays within the Worker's processor time (2026-12-25)

The Worker runs on the free plan and is stopped when one request takes too much processor time; the browser then shows
only "NetworkError". The catalogue has outgrown two requests, so:
- every listing address is parsed once, and saved pages are looked up by index instead of compared card by card;
- the screen and the promotion run read candidates as pages of stored rows (`/api/immogr/candidates?view=rows`) and
  build the cards themselves with the Worker's own functions (`src/immogr/candidates.ts`).
The request without `view=rows` still answers with built cards, but may be stopped on a large catalogue.

## D-IMMOGR-066 — The registry opens with the last week (2026-12-25)

Owner decision, to save Cloudflare resources. The registry loads and shows only cards found in the last week until the
Owner chooses another period under Settings. The Worker filters by date before parsing (`search-all?days=N`), in larger
pages, so a week takes fewer requests. “Next 20” works on the cards shown. Candidates still load the whole registry,
because a candidate is compared with every card.

## D-IMMOGR-067 — Candidates list only what can be let; a way back (2026-12-25)

Owner direction. Sales, result pages, non-housing and removed listings are not what is searched for: Candidates no
longer offers to show them. The records stay stored, so that the search does not collect the same addresses again.
In Candidates the fourth button of the top row is “← Registry”.

## D-IMMOGR-068 — Guest mode: no helper notice, no “Next 20” (2026-12-25)

Owner decision. In guest mode the screen shows neither the helper installation notice nor “Next 20”: both belong to
the Owner's own device with the helper. Cards and red banners stay as they are for everyone.

## D-IMMOGR-069 — Duplicates the Owner confirms are joined to one card (2026-12-25)

The Owner decides possible duplicates. A confirmed advertisement is added to the registry card as evidence, empty card
fields are filled from it, and its listing key is kept in the card's `mergedListings`, so it is never listed as a
candidate again even when another card shares the same link.

## D-IMMOGR-070 — Database reads stay far below the free daily limit (2026-12-25)

On 2026-12-25 the lists stopped loading: the database allows 5 million rows read a day on the free plan, and about two
thirds were spent reading every saved page again for every page of a list.

- A request never reads a whole growing table again when it already has its content. Saved pages are only added, so a
  Worker instance reads each once and afterwards asks for newer rows only. A feature that edits or deletes saved pages
  must replace this rule first.
- Scheduled work asks for many items in one query, never one query per item on a column without an index.
- A new screen or job that reads the database states how many rows one use reads.
- When the limit is used up, the Owner is told so and when it ends.

## D-IMMOGR-071 — A filter that was typed is applied and stays visible (2026-12-26)

Owner report: a minimum of three rooms was set and the registry still showed everything.

- Apply, the keyboard's Enter and the × button all apply what was typed. Only “Reset filters” clears it.
- While a rooms, price, area or red-banner filter is on, a line above the cards names it, shows how many cards
  match and offers “Show all”.
- Each From/To field names its unit (rooms, CHF, m²): a room count typed into the price field changes nothing.

## D-IMMOGR-072 — Amounts in francs are written one way (2026-12-26)

Owner decision. Every card shows an amount in francs with the Swiss thousands separator (CHF 2'350), however the
source wrote it. Only the display changes; the stored source text is kept.

Amended 2026-12-26 (Owner approved): the price line is also shown in English with the currency first
(CHF 2'370 / month (requires confirmation)). Titles and descriptions keep the words of their source.

## D-IMMOGR-073 — Candidate pages are served from a ready copy (2026-12-26)

Owner decision: build it now. The Worker keeps each page of the candidate list in private storage and serves it from
there. A saved page, a saved list and a finished search run change a stamp, so the next read builds the page again and
a saved page shows at once. A copy older than one hour is rebuilt, which covers writes made outside the Worker. A read
from a ready copy costs no database rows; building a page costs what reading it cost before. The copies are never
public.

## D-IMMOGR-074 — The list is read once after a queue of saves (2026-12-26)

Owner decision: no update after every page. The app reads the list once, when no pressed page is still loading, or ten
seconds after the last saved page, because some tabs never answer. A saved banner still goes at once; the card's own
fields follow with that one read.

## D-IMMOGR-075 — What a listing does not say is looked for in other sources (2026-12-26)

Owner decision: a card is not limited to its own listing; search wider and fill as many fields as possible, in the
registry and among the candidates. The Worker searches a few incomplete cards every ten minutes, each card once. A
found page counts only when it names the same street, house number and place, or the same full name and place.
Telephone directories, registers, social sites, list pages and sale offers are not sources. Rooms, rent and size are
taken only from the same object. Found values fill empty fields only, are marked "to be confirmed" with a link to the
source, and never count as the listing page having been saved.

By address alone, a telephone or e-mail is taken only from a page that offers a home there (rooms or rent): a shop
or office at the same number is not the landlord. A postcode with a town is not a name. Business directories such as
Yelp are not sources.

Owner decision (2026-12-26): where the Worker cannot find a missing value quickly, the Assistant looks for it in
periodic sessions, over all incomplete cards at once, and writes what passes the same rules to the database. The Owner
allows the Assistant to open any site connected with these listings; robots rules, CAPTCHA, sign-in and other access
controls still apply.

## D-IMMOGR-076 — The page is readable on every browser (2026-12-26)

Owner decision: the text of the registry and the candidates is about 13–14 px and can be made larger. No text of the
cards is below 13 px. When a touch browser lays the page out wider than its screen ("desktop site"), the page is
enlarged by the same ratio, at most 150 %. Filter settings has "Text size": Automatic, 100, 115, 130 or 150 %, kept on
the device. Every card names its locality in its own line, above the address.

## D-IMMOGR-077 — A weekly session fills the new cards (2026-12-26)

Owner decision: once a week the Assistant takes the cards added in the last 8 days that still miss values, searches
wider sources and writes what passes D-IMMOGR-075. How: search by identityOf/searchQuery, read the found object pages,
drop unavailable pages, "similar objects" blocks and contacts printed on four or more pages of one site, take values
with readFound, look at them, insert a found capture only where the card has none with values, then change the R2
object immogr/ready/stamp.

## D-IMMOGR-078 — No house number and holiday lets move too; the Owner's removals stay removed (2026-12-26)

Owner decision, changing D-IMMOGR-063 points 3 to 5 for running advertisements: a rental whose page was read moves to
the registry when its locality, rooms and rent are known, even without a house number (the card then shows no
address). A holiday let (chalet.myswitzerland, churtourismus and like shops) moves once its page was read: its owner is
a possible landlord. A withdrawn listing still needs its house and rooms.

A candidate the Owner removes gets the source status `owner_removed`: its row stays, so the search does not bring it
back, and it is shown nowhere and never moved.

## D-IMMOGR-079 — The building register fills the cards (2026-12-26)

Owner decision. The monthly download of the Federal Register of Buildings and Dwellings (public level A) is now used:
every processing run adds to a registry card with a house address the building year, and, when exactly one flat at
that address fits the card's rooms or area, the empty rooms, area and floor, marked as requiring confirmation. Where
several flats fit, the card only states their number and the range of rooms and area. The register has no rents and no
owners; advertised half rooms are compared with the whole rooms on file.

## D-IMMOGR-080 — Bare finds are only links; unread finds get a second source at once (2026-12-26)

Owner decision. A candidate that names no street and not both rooms and rent is not shown as a card: it is listed under
“To open by hand” with its red banner, and becomes a card once its page is saved. comparis.ch is no longer taken from
web search. A find of the last three days whose page the portal refused is searched in other sources before the walk
through the older cards; up to two providers are asked per card and the first one rotates over all eight.

## D-IMMOGR-081 — Manager sites and AI extraction checked; a named floor is read (2026-12-26)

Deflorin, Berger, Pensionskasse Graubünden (newhome partner page) and wohnungenheute.ch do not forbid reading. On that
day the first three showed no flat the search does not already see (Deflorin embeds Flatfox; the other two listed only
commercial space and parking), so none is connected. wohnungenheute.ch gives street, rooms, area and rent free of charge
but sells the full address and the link; it waits for the Owner's decision.

AI field extraction was not built. On 50 saved pages with empty fields, most matches the rules passed over belonged to
other listings on the same page, weekly prices or deposits; only a handful of values were the page's own. A floor named
by a label is now read by rule.

## D-IMMOGR-082 — The Owner's tools only on the Owner's screen (2026-12-26)

Owner decision. The helper notice and “Next 20” are hidden from anyone who is not the Owner, also when ImmoGR is opened
by a direct link. They show with a session in the tab, after an earlier sign-in on the device, or where the helper is
installed; signing out removes the device note. They stay hidden after the guest button. The data stays the same for
everyone.

## D-IMMOGR-083 — The HTML copy of the registry has the app's filters

Owner request (2026-12-27). The exported page (registry and candidates) filters by rooms, price, area, date added and locality with the same rules as the application. "Needs updating" is not offered: a saved file cannot capture a page. The filters run inside the file and work offline.

## D-IMMOGR-084 — A card is dated by its advertisement

Owner approval (2026-12-27). The date a card was added is the day the agent first found the advertisement. A page that only supplied a contact does not date the card. A postcode and town alone never match an archived contact: it put a commune's phone on a flat.

## D-IMMOGR-085 — Only the agent's find date filters and sorts

Owner instruction (2026-12-27). Many sites give no publication date, so cards are filtered and sorted only by the date the agent found the advertisement, newest first within a locality. Each card shows it and the registry keeps it. A publication date from a source may stay in the card but takes no part.

## D-IMMOGR-086 — Empty localities are not listed

Owner request (2026-12-27). The registry and candidates screens list, in the index and below, only localities with cards under the current filters.

## D-IMMOGR-087 — Period buttons; the registry opens with the last 24 hours

Owner request (2026-12-27), replacing the week of D-IMMOGR-066. Four buttons under the locality index (All, Month, Week, 24 hours) filter the registry and its HTML copy. The HTML copy still opens with all cards.

## D-IMMOGR-088 — Registry cleanup rules and per-card corrections

Owner approval (2026-12-27). Phone-book entries of residents, pages listing many offers and unrelated businesses do not supply a flat's contact; a property manager's or agency's number stays even when it is not for that flat. Repeated contacts and page debris are removed. Per-card corrections live in the private `data/immogr/registry/corrections.jsonl` and are applied on every rebuild; a merged duplicate is kept in the excluded file with the card it went into. A tariff per night or week does not take part in the monthly price filter. Removed adverts stay in the registry.

## D-IMMOGR-089 — Localities are chosen in Settings; no “Show cards” button

Owner approval (2026-12-27). The screen follows the saved HTML: the locality choice sits in Settings, lists localities that have cards in the open view, and nothing ticked means all. “Local search” is removed (the registry loads by itself). “External search” stays in Settings with its own locality field.

## D-IMMOGR-090 — Unconfirmed values are marked “(?)”

Owner instruction (2026-12-27). The yellow “Provisional characteristics” block is shown only inside “Additional details”. In the main card an unconfirmed value stands in its normal line with “(?)”, including rooms and price. Replaces the price wording of D-IMMOGR-072 on the card.

## D-IMMOGR-091 — The guest screen is the registry only

Owner instruction (2026-12-27). On a device where the Owner is not signed in (guest), ImmoGR shows no top menu (agent switcher, New, History, More) and no Candidates button. The registry and its information are unchanged. Its six controls (Settings, Save, All, Month, Week, 24 hours) stand in one sticky row.

## D-IMMOGR-092 — Saved list pages fill empty card fields

Owner request (2026-12-27). Every processing run searches the locality archives for offers at a card's exact street and house number and fills empty rooms, area and rent, marked “requires confirmation” with the source page. An offer that could belong to more than one card is not used; values a check has cleared stay cleared. This runs for all cards, not only the pages opened by “Next 20”: the browser has no access to the private archives.

## D-IMMOGR-093 — Candidates are only what the Owner still has to load (2026-12-30)

Owner instruction, changing D-IMMOGR-063 and D-IMMOGR-078. After the Owner has loaded every red banner, Candidates is
empty: a listing is a registry card, or it is left out as not a rental or an empty record, or it is a duplicate.

1. A loaded page of a rental moves as it is; missing rooms or rent stay empty and keep their red banner in the registry.
2. A Flatfox listing that Flatfox's own interface confirms as active, with rooms and rent, moves without a click.
3. A withdrawn advertisement is kept as history when it names a house, or rooms and a rent. One with neither is an empty
   record: it is shown nowhere and nothing about it is deleted.
4. Candidates shows only listings with a red banner.
5. What the rule cannot settle (a possible duplicate, an unclear kind, a place outside the list) is not shown to the
   Owner. A scheduled session decides it every 12 hours: merge into a card, add as a new card, or leave out. It lists the
   waiting records with `scripts/immogr-waiting.mjs` and appends one line each to
   `data/immogr/registry/candidate-decisions.jsonl` (private); the processing run applies them. Merging keeps every link
   and contact and fills only empty fields. Nothing is deleted.
