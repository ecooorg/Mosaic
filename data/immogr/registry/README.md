# ImmoGR canonical registry

`properties.jsonl` is the **only source of property cards**. The application screen, saved-card API and compact HTML view must read this registry and must not construct cards from locality staging, legacy JSON, Markdown exports or other snapshots.

The per-locality archives under `../archive/<locality>/` are ingestion staging and source-document provenance only. They are not a card read path. `excluded-properties.jsonl` is an audit ledger for records withheld from the canonical residential register; it is not a second card source.

After every extraction/enrichment cycle, rebuild and persist `properties.jsonl`, `excluded-properties.jsonl` and `manifest.json`. The only derived card file committed to the repository is `data/immogr-properties-compact.html`, generated from `properties.jsonl`. The application screen is rendered from the same registry. Do not generate Markdown card archives, legacy saved-card JSON, or a second full HTML export.

Do not hand-edit generated files in routine work. Correct source evidence or canonicalization rules, run the registry builder, inspect the manifest and audit exclusions, regenerate the compact HTML, and commit the resulting canonical registry plus its one derived view.

All canonical rows share the field set declared in `manifest.json`. Missing arrays are `[]`; missing scalar/object values are `null`. GWR building area and price per square metre per year must never be represented as dwelling area. Contacts from phonebooks, business directories, parking facilities, municipal footers or locality-wide catalogue pages are not property contacts without a property-specific relationship.


## Additional exclusion rules

The runtime registry excludes 63 multi-unit building-level candidates without a specific rental unit and 164 title-only candidates missing all of postal address, room count, rent/price and dwelling area. These 227 records are preserved in `excluded-properties.jsonl`. The Russian review metadata is normalized to `требует подтверждения`; the single canonical field name is `reviewStatusRaw`. GWR year 1900 on Tircal 1 is not treated as a verified construction year.
