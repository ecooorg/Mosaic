ALTER TABLE immogr_listings ADD COLUMN IF NOT EXISTS rooms numeric(4,1);

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'immogr_listings_rooms_range_check'
      AND conrelid = 'immogr_listings'::regclass
  ) THEN
    ALTER TABLE immogr_listings
      ADD CONSTRAINT immogr_listings_rooms_range_check
      CHECK (rooms IS NULL OR (rooms > 0 AND rooms <= 30));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS immogr_listings_rooms_idx
  ON immogr_listings (rooms) WHERE rooms IS NOT NULL;
