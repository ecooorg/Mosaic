-- Corrective cleanup using LIKE patterns so URL dots are not interpreted as regex metacharacters.
UPDATE immogr_listings
SET qualification_state = 'rejected',
    updated_at = now()
WHERE
  canonical_url ILIKE 'https://realadvisor.ch/de/mieten/7000-chur/wohnung'
  OR canonical_url ILIKE 'https://realadvisor.ch/de/mieten/kanton-graubunden%'
  OR canonical_url ILIKE 'https://www.homegate.ch/mieten/wohnung/ort-%'
  OR canonical_url ILIKE 'https://homegate.ch/mieten/wohnung/ort-%'
  OR canonical_url ILIKE 'https://www.immoscout24.ch/de/wohnung/mieten/ort-%'
  OR canonical_url ILIKE 'https://www.immoscout24.ch/de/immobilien/mieten/ort-%'
  OR canonical_url ILIKE 'https://www.immoscout24.ch/de/wohnung/mieten/land-%'
  OR canonical_url ILIKE 'https://immoscout24.ch/de/wohnung/mieten/ort-%'
  OR canonical_url ILIKE 'https://flatli.ch/en/rent/%'
  OR canonical_url ILIKE 'https://www.lookmove.ch/en/properties/rent/%'
  OR canonical_url ILIKE 'https://www.chur.graubuenden.ch/de/buchen/unterkuenfte/langzeitvermieter';
