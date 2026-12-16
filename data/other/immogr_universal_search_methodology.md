# ImmoGR — Universal Search Methodology (any locality)

Operational summary of `docs/IMMOGR_MISSION_AND_METHOD.md`, which wins on any conflict. It contains no locality-specific content.

## 1. Purpose
Find every residential home in one locality that has ever been rented, short-term or long-term, so a person can contact the owner directly and propose a long-term lease before any agency or queue exists. Portals and agencies are not the target; they only give hints.

## 2. Scope
Self-contained homes (apartments, houses, chalets) that were rented in the research period, historical or still existing, including those advertised today (flagged). Not hotel rooms, beds or hostels as a whole. No price, room-count, availability or live-page filter. Unknown stays unknown.

## 3. Algorithm: sources, pages and entries, objects, verified cards
1. **Source base.** Build a locality profile (exact boundary, postal code, historic names, address changes, languages, research period). Collect sources proven to mention the locality: every available issue of local and regional accommodation brochures and directories, tourist-office and municipal pages and PDFs, local newspapers and classifieds, archive snapshots, owner websites, current tourism directories. Record the proof of locality relevance for each source. Historic brochures are normally the strongest list of rentable homes.
2. **Pages and entries.** Search only inside the base. Enumerate every page and every entry that mentions the locality. Do not follow links onto outside sites; a qualifying link may enter a bounded in-memory worklist for the current search only. The worklist is discarded when that search ends; no URL queue is saved or resumed across searches. Each new search starts again from the registered source seeds.
3. **Cards.** One card per home, built from entries and pages: name, address (current and historic), type, characteristics, price if stated, owner and contacts as published, sources with page references.
4. **Verify and clean.** Check locality, that it is a self-contained residential unit, rental evidence and period, duplicates and address changes. Reject errors; send doubtful cards to a review list.
5. **Grow the base.** A new site is validated separately before it joins the base. A good home found on an unregistered source proposes that source.

Each stage uses only the output of the previous one. Work one home at a time until its card is complete.

## 4. Owner and contact
Separate owner, landlord, host, manager, agency, platform and tourism office. A contact is direct only when evidence shows it reaches the owner or their own letting business. Never infer ownership from a surname or address.

## 5. Deliverable
A numbered list of cards with the card count in the first line. No essay or overview. Layout sample: `data/archive/tschiertschen_rentals.md` (layout only, never its contents). After the cards, one short coverage line: cards, entries processed, duplicates merged, sources or pages not processed.

## 6. Do not
- search portals or aggregators for ordinary listings;
- count URLs, pages or sources as results;
- rank a historic brochure below a portal;
- treat a brochure as one result instead of one card per entry;
- use any property list in `data/` as an input;
- build anything specific to one locality;
- contact anyone automatically.

## 7. Experiments
Start from the locality only. Show the card list in chat first when the Owner asks. Compare with a reference list only on explicit Owner request after results are frozen, and fix only general mechanisms.

## Run storage rules

The current persistence contract is defined by `data/immogr/README.md` and enforced by `server/immogr/run-diagnostics.ts`. Keep only the newest 10 per-run result/log folders under `data/immogr/runs/` on the repository's `main` branch. The writer must preserve the existing main tree and commit ancestry, must never create or update a separate data branch, and must never force-push. Never persist fetched page text, HTML, raw bodies, PDF bytes, pending queues, visited URL lists, or accumulated results from earlier runs. Each search is independent. The in-run URL worklist is temporary and bounded; it is not a durable queue.
