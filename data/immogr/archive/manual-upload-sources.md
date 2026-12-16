# Owner manual-upload sources — ImmoGR

This is a retrieval list, not a claim that public brochures cover every year from 2006–2026. Save only residential accommodation catalogues or pages that the owner is entitled to keep under `data/immogr/archive/manual_uploads/`. Prefer searchable PDFs with a text layer. Keep the locality name in every filename. For a regional guide, the entry itself must also name the target locality or show its postal code; entries for neighbouring villages are not assigned. Extracted apartment entries become `needs_review` candidates, not verified properties.

## Tschiertschen

- Historical accommodation brochure (2015/16), with a dedicated `Ferienwohnungen` section and named apartments, addresses and room/area details: https://expydoc.com/doc/5573966/unterkunftsbrosch%C3%BCre
- Current official accommodation directory: https://shop.churtourismus.ch/Tschiertschen/ukv
- Brochure landing page (currently a newsletter sign-up, not an archive of past accommodation editions); use it only to request missing seasonal/yearly lists for 2006–2026: https://www.tschiertschen.ch/de/service/information/broschueren
- Winter Guide 2023/24, regional accommodation index; upload only entries explicitly located in the target locality: https://www.chur.graubuenden.ch/sites/chur/files/2023-10/Winter%20Guide%202324_final.pdf
- Example filename: `Tschiertschen_Unterkunftsbroschuere_2015-16.pdf`

## Praden

- Historical accommodation brochure (2015/16): https://expydoc.com/doc/5573966/unterkunftsbrosch%C3%BCre — the captured text currently has no Praden/7063 entry signal. Do not assign Tschiertschen apartments to Praden; upload a distinct Praden edition or a page with an explicit Praden address/postcode.
- Current official regional accommodation directory; inspect only entries whose address or postal code identifies Praden: https://shop.churtourismus.ch/Tschiertschen/ukv
- Brochure landing page (currently a newsletter sign-up, not an archive of past accommodation editions); contact the tourism office for private Ferienwohnung/Ferienhaus lists for 2006–2026: https://www.tschiertschen.ch/de/service/information/broschueren
- Kurhaus Praden profile (26-person group accommodation; background only, not an independent dwelling candidate): https://www.tschiertschen.ch/de/uebersicht-unterkuenfte/kurhaus-praden
- Tourism-office contact for archived editions: https://www.tschiertschen.ch/de/service/ueber-uns/kontakt
- Example filename: `Praden_Ferienwohnungen_2015-16.pdf`

## Passugg

- No verified public 2006–2026 catalogue of independent residential Ferienwohnungen/Ferienhäuser in Passugg was found in this research pass.
- Do not upload EHL school-hotel, student-room, dormitory or campus-accommodation brochures as residential-property evidence; those rooms are outside the archive scope.
- Ask Chur Tourismus whether any private Passugg/Araschgen Ferienwohnung/Ferienhaus directories or rental lists existed during 2006–2026, and whether historical editions survive: https://www.chur.graubuenden.ch/de/service/ueber-uns/kontakt
- Optional historical context only: the 2011 `Auf Reisen` guide lists Pension/Seminare Fontana Passugg, which is a pension/group-accommodation reference, not an independent dwelling catalogue: https://www.aufreisen.ch/documents/magazine/pdf/auf_reisen_2011.pdf
- Example filename, only if a private residential directory is supplied: `Passugg_Unterkunftsverzeichnis_2015.pdf`

## Chur

- Chur Summer Guide 2023, pages 48–51: named Ferienwohnungen/Appartements and long-stay accommodation. Keep only Chur/7000 entries; exclude hotels, hostels and rooms: https://www.chur.graubuenden.ch/sites/chur/files/2023-03/prospekt_sommer-guide-chur_2023.pdf
- Chur Winter Guide 2023/24, accommodation index and apartment listings: https://www.chur.graubuenden.ch/sites/chur/files/2023-10/Winter%20Guide%202324_final.pdf
- Chur begeistert 2024, page 9 has accommodation entries: exclude Guest House Chur (guesthouse, not a self-contained dwelling); retain Ferienwohnung Caluori as a unit candidate; treat Solution-Grischun Apartments as a provider/complex requiring unit-level review: https://www.chur.graubuenden.ch/sites/chur/files/2024-05/chur-begeistert-web.pdf
- Current Chur guest-card accommodation partners: https://www.chur.graubuenden.ch/de/angebot/gaestekarte-chur
- Current Chur accommodation directory: https://www.chur.graubuenden.ch/de/unterkuenfte
- Example filename: `Chur_Sommer_Guide_2023.pdf`

## Text extraction limitation

- The collector's local text ceiling is 100,000 characters; the former 2,000-character local cap is no longer present.
- Some E-Periodica HTML article pages return only a short navigation/search shell (about 2,000 characters). Their IIIF manifests expose scanned page canvases, not searchable article text. Full article extraction therefore requires a text-layer PDF or OCR; those pages must not be reported as fully captured text.
- In the Passugg sample reviewed, the E-Periodica items concern Fontana/SSTH institutional history, hotel-industry job listings or unrelated periodicals; no independent residential rental catalogue was identified.

## Upload and scope rules

- The parser routes PDFs by whole-token locality aliases/postcodes from the locality profile. A museum annual-report issue number does not establish a locality.
- For multi-locality brochures, keep the locality name or postal code in each property entry; otherwise the entry is left unassigned for review.
- Do not bulk-download Wikipedia pages, Commons images, museum image records, restricted images, hotel rooms, hostel beds, student accommodation or group dormitories as residential-property evidence.
- The five PDFs already in `manual_uploads` are not accommodation catalogues: the two village-history PDFs are background, the two Rätisches Museum annual reports are unassigned by locality, and the Hotel Pension Jäger dossier is pre-2006 hotel material.
- Publicly available sources do not yet establish complete annual coverage for 2006–2026. Request missing seasonal/yearly `Unterkunftsverzeichnis` / `Gastgeberverzeichnis` editions from the tourism offices or municipal archive; upload each locality-specific file with its locality and year in the filename.
