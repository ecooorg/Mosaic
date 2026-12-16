# ImmoGR — Print-source intelligence

Status: four discovery/extraction tools implemented and connected to the scheduled archive collector. Common Crawl WARC retrieval and registered Swiss catalogue search participate in locality fan-out; the six-stage runner now orchestrates the scheduled cycle. OCR supports text/scanned PDFs and PNG/JPEG/TIFF/BMP images. End-to-end backfill and live OCR accuracy remain pending verification.

## Four tools
1. Historical Web Mining: discoverHistoricalSnapshots queries Wayback CDX and preserves original URL, timestamp and digest.
2. Common Crawl Mining: discoverCommonCrawlCaptures queries public Common Crawl indexes; results are metadata leads, not property cards.
3. Swiss Archive Intelligence: discoverSwissArchiveRecords uses only registered URL templates, including existing E-Periodica, SwissCollections, newspaper, Porta Cultura, Memobase, e-manuscripta and e-rara source families.
4. Local Web Graph Discovery: discoverLocalWebGraph admits links only when locality and accommodation/property signals both match. It does not recursively crawl arbitrary external links.

## Printed-source recognition
extractPrintedDocument uses unpdf for born-digital PDF text, then Poppler (pdftoppm) and Tesseract for scanned pages. Default OCR languages are German, French, Italian and English. Add Romansh only when trained data is installed. Every result includes checksum, page count, method and a review flag. Missing OCR binaries are a partial result, never proof of an empty document.

Current scope: text PDFs and scanned PDF pages. Universal handwriting, Fraktur, complex layouts and all world scripts are not yet verified.

## Six levels
1. Source Discovery.
2. Document Capture with URL, MIME, timestamp and checksum.
3. Document Intelligence: HTML/PDF parsing, OCR, page provenance and extraction gaps.
4. Property Extraction: one candidate per dwelling, never one per URL/page.
5. Evidence and Identity Review: locality, unit and rental evidence; preserve all propertyIds.
6. Archive Persistence and Feedback: provenance, structured evidence, parser/OCR diagnostics and source yield.

## Production integration gates
The six-stage runner is now invoked by the scheduled GitHub Actions collector under its existing writer lock, never Render KeepAlive or New Search. The runner records stage timing, status and partial failures. Poppler, Tesseract and language packs are installed conditionally in the runner; OCR output flows through existing archive schemas and property processing. Original binaries remain subject to existing rights and 500 MB budget gates.

The scheduled collector now invokes PDF OCR for newly captured PDF documents. A completed collector run confirmed that the OCR runtime installation step succeeded, but that run probed five localities and found zero new leads; it did not demonstrate OCR on a scanned PDF. Historical manual-review PDFs have not yet been backfilled. The Common Crawl and generic Swiss-catalogue adapters are available as reusable primitives but are not yet wired into the scheduled discovery fan-out. The six-stage runner is also not yet the collector's top-level orchestrator.


## Integration update — 2026-12-05
The scheduled collector now includes Common Crawl CDX discovery and fetches each capture with an HTTP byte-range request to `data.commoncrawl.org`, then decompresses the gzip WARC member and any HTTP content encoding, strips WARC/HTTP framing, and passes the archived entity into the existing HTML/PDF/image capture path. The generic Swiss catalogue adapter is scheduled against registered public catalogue search templates; candidate links must carry explicit locality evidence. Existing E-Periodica, SwissCollections, Internet Archive, Wayback and newspaper providers remain independent paths.

Per-family and per-provider discovery yield is emitted in each discovery report (`leadYieldByFamily`, `newLeadsByFamily`, `leadYieldByProvider`); provider errors are counted separately from zero-yield responses. This is operational telemetry, not proof of source completeness. The scheduled collector now runs the six-stage pipeline: source discovery, document capture, document intelligence, property extraction, evidence/identity review and archive persistence/feedback. OCR backfill is queued by the collector but must be verified on an actual scanned PDF before the OCR path is marked end-to-end proven. TSV line geometry is retained for eligible records, but complex newspaper column/table reconstruction remains a documented gap.


OCR fallback now retries sparse scan pages with Tesseract page-segmentation mode 6 after the normal mode-3 pass, keeps the longer result, and records which pages required the alternate layout pass. This improves sparse/table-like page extraction but does not yet reconstruct complex multi-column newspaper layouts into reliable structured rows. Actual scanned-PDF fixture and production backfill verification remain required.
\n\n## Verification boundary — 2026-12-05\nA raster OCR fixture is included in the core regression suite and runs when Tesseract is installed; environments without Tesseract skip it explicitly. A successful build or provider probe is not evidence that a particular scanned archive item was OCRed successfully. The legacy Tschiertschen scanned PDF remains pending until a subsequent scheduled collector run records an OCR result and its review status.\n