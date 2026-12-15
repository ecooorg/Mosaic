-- Retire previously persisted catalogue and informational pages that were misclassified as listings.
UPDATE immogr_listings
SET qualification_state = 'rejected',
    updated_at = now()
WHERE
  canonical_url ~* '^https?://(www\\.)?realadvisor\\.ch/de/mieten/(kanton-graubunden|[0-9]{4}-[^/]+)(/wohnung|/haus|/zimmer)?/?$'
  OR canonical_url ~* '^https?://(www\\.)?homegate\\.ch/mieten/wohnung/ort-[^/]+(/trefferliste)?/?$'
  OR canonical_url ~* '^https?://(www\\.)?immoscout24\\.ch/de/(wohnung/mieten/ort-[^/]+|immobilien/mieten/ort-[^/]+|wohnung/mieten/land-[^/]+)/?$'
  OR canonical_url ~* '^https?://(www\\.)?flatli\\.ch/en/rent/[^/]+/?$'
  OR canonical_url ~* '^https?://(www\\.)?lookmove\\.ch/en/properties/rent/[^/]+(/[^/]+)?/?$'
  OR canonical_url ~* '^https?://(www\\.)?chur\\.graubuenden\\.ch/de/buchen/unterkuenfte/langzeitvermieter/?$';
