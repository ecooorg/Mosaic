-- Keep historical rows, but reject every record that does not meet the complete Owner search-result contract.
UPDATE immogr_listings l
SET qualification_state='rejected', updated_at=now()
WHERE l.category IS DISTINCT FROM 'direct_rental'
   OR l.qualification_state IS DISTINCT FROM 'qualified_candidate'
   OR l.property_type IS DISTINCT FROM 'apartment' AND l.property_type IS DISTINCT FROM 'house'
   OR l.rooms IS NULL OR l.rooms < 3.5 OR l.rooms > 5.5
   OR l.locality_id IS NULL
   OR NOT EXISTS (SELECT 1 FROM immogr_localities x WHERE x.locality_id=l.locality_id AND x.canton_code='GR')
   OR l.monthly_rent_chf IS NULL OR l.monthly_rent_chf > 2000
   OR l.price_period IS DISTINCT FROM 'month'
   OR l.canonical_url IS NULL
   OR NOT (l.canonical_url ~* '/(listing|detail|property|object|annonce|annunci|expose)/|(^|[-_/])[0-9]{5,}([/?#._-]|$)');
