# Mosaic ImmoGR transfer bundle

Exactly five flat category folders. Each contains files directly, with no nested directories.

- `archive-documents/` — 43 locality `documents.jsonl` files. Full captured text is retained in each record's `extractedText` field.
- `archive-metadata/` — 88 locality manifests and source registries.
- `archive-operations/` — 3 collector state files.
- `official-enrichment/` — 2 official enrichment snapshot and manifest.
- `central-registry/` — 1 central registry manifest.

## Why there are no standalone text files

The 1,135 individual `.txt` files in `extracted/text/` duplicate the text already embedded in their corresponding `documents.jsonl` records as `extractedText`. The archive collector writes both from the same captured text, and the runtime reader uses `extractedText` first. Therefore these standalone copies are omitted from this transfer bundle; no extracted text content is intentionally discarded.

The original `.txt` files remain untouched in the source repository. For restore, use `FLAT_TRANSFER_MANIFEST.json` and each record's `originalPath` to place files under `Mosaic/data/immogr/`. Do not copy the category folders as runtime paths.
