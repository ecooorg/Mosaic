# ImmoGR locality archives

Archive contents are locality-scoped. The button searches only committed archive data; research/collection is separate. Prefer metadata, cleaned text and structured evidence; keep originals selectively and only where permitted. See `docs/IMMOGR_ARCHIVE_STORAGE.md`.


## Collection throughput
The GitHub Actions collector runs every five minutes in sequential batches of five localities across all 45 entries in locality-index.json. Localities with zero saved property cards are prioritized first. Each selected locality is probed and receives up to one sequential source-capture attempt before the worker advances to the next locality; nine successful on-time cycles cover all 45 targets in approximately 45 minutes. It drains already admitted downloads before expanding the queue, requires whole-word locality evidence before admission, and rejects known navigation/foreign-title noise. Owner-supplied PDFs are extracted locally and fed into the same property-candidate processor; candidates remain review-required until independently verified. Original binaries remain subject to their recorded reuse rights. Collection is resumable and does not imply complete coverage for any configured locality research period. `queue-summary.json` records pending/captured/metadata-only/manual-review counts by locality and family, plus explicit publication-year and source-period coverage for each configured locality period.

## 45-locality collection

The original four pilot archives remain the calibration baseline. Forty-one additional locality workspaces have been created and enabled. Their source leads are locality-specific: 24 new localities have a direct official municipal portal, 17 have a parent-municipality candidate restricted to exact locality-name paths, and all 41 have Swiss newspaper archive query leads.

The scheduled source-discovery worker probes five locality profiles per five-minute cycle against Wayback CDX, E-Periodica, SwissCollections, Internet Archive and OpenAlex, prioritizing localities with no saved property cards. It then captures up to one pending source per selected locality within a 240-second work budget. Nine successful cycles cover the 45 configured localities in approximately 45 minutes; provider failures, GitHub rate limits and Actions scheduling delays can extend elapsed time. GitHub API rate-limit responses pause writes until the reset/retry window. The source inventory also retains the pilot's supporting providers (Porta Cultura, Memobase, Wikimedia, Google Books and related catalogues) for link-based expansion.

New folders start empty. Empty means evidence is not yet captured, not that a locality has no rental properties or historical accommodation sources. Only source-backed records that pass locality and residential-unit qualification are promoted into property cards.
