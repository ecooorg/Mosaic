# ImmoGR runtime data transfer

**Date:** 2026-12-15  
**Source:** `ecooorg/bf`  
**Target:** `ecooorg/Mosaic`  
**Source commit audited:** `fab8203c85f3be99bb57128ed6fd530c0cd0b4c1`  

## Outcome

Restored 137 runtime-required payload files (15,075,261 bytes) from the temporary flat transfer bundle into the original paths under `data/immogr/`. Every restored blob was checked against the bundle manifest's Git blob SHA before the tree was written.

The transfer contains:

| Data | Files | Runtime purpose |
|---|---:|---|
| Locality document indexes | 43 | ImmoGR archive search; include `extractedText` |
| Locality manifests and source registries | 88 | Archive completeness, provenance, source metadata |
| Collector state | 3 | Storage budget, queue summary, manual download queue |
| Official GWR enrichment | 2 | Official reference snapshot and its manifest |
| Canonical registry manifest | 1 | Canonical property registry metadata |
| **Total** | **137** | |

## Deliberately not copied

- 1,135 standalone `extracted/text/*.txt` files: text is stored in each corresponding `documents.jsonl` record as `extractedText`. The runtime reader returns `extractedText` first and only uses `textPath` as a fallback.
- Raw manual uploads (PDF, CSV, SQLite, GeoJSON), original images, old backups, recovery snapshots, diagnostic runs, and unapproved review candidates: these are retained in the source repository and were not shown to be required by the current locality-search runtime path. They can be reconsidered if a separately audited import/recovery workflow needs them.
- The canonical `registry/properties.jsonl`, locality index, source inventory, and batch-processing progress file were already SHA-identical in Mosaic and were not duplicated.

## Integrity and safety

- The flat staging bundle was validated against all 137 manifest entries before restoration.
- Files were restored by `originalPath`, not left under the transfer-category names.
- Existing empty/stale target placeholders at those runtime paths were replaced with the source payload versions.
- The temporary `data/immogr/archive-mosaic/` staging tree was removed from the target working tree after restoration. The source repository remains the preserved control copy; no source file was changed by this operation.
- The complete transfer manifest is preserved alongside this report as `IMMOGR_TRANSFER_MANIFEST.json`.

## Runtime caveat

This transfer restores the audited ImmoGR runtime dataset; it does not itself prove that the application builds, that all ImmoGR workflows pass, or that Render/PostgreSQL dependencies have been removed. Those are separate acceptance gates in `docs/MIGRATION_PLAN.md`.
