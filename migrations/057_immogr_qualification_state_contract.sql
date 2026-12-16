-- The runtime and result API use qualified_candidate as the sole published state.
-- The original core schema's inline CHECK omitted this state and would reject valid inserts.
ALTER TABLE immogr_listings
  DROP CONSTRAINT IF EXISTS immogr_listings_qualification_state_check;

ALTER TABLE immogr_listings
  ADD CONSTRAINT immogr_listings_qualification_state_check
  CHECK (qualification_state IN ('candidate','qualified','qualified_candidate','rejected','needs_review'));
