-- PATCH 4: durable property identities, separate rental episodes, and source evidence.
CREATE TABLE IF NOT EXISTS immogr_properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  locality_name text NOT NULL,
  property_key text NOT NULL,
  display_name text NOT NULL,
  identity_confidence text NOT NULL DEFAULT 'title_locality_match'
    CHECK (identity_confidence IN ('title_locality_match','source_url_match','address_match','manual_verified','unknown')),
  canonical_address text,
  address_confidence text NOT NULL DEFAULT 'unknown'
    CHECK (address_confidence IN ('verified','probable','unknown')),
  property_type text NOT NULL DEFAULT 'unknown'
    CHECK (property_type IN ('apartment','house','chalet','maienasess','other','unknown')),
  residential_unit_status text NOT NULL DEFAULT 'unverified'
    CHECK (residential_unit_status IN ('verified_independent_unit','probable_independent_unit','room_or_bed','commercial_hotel','unverified','excluded')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(locality_name,property_key)
);
CREATE INDEX IF NOT EXISTS immogr_properties_locality_idx ON immogr_properties(locality_name);
CREATE INDEX IF NOT EXISTS immogr_properties_status_idx ON immogr_properties(residential_unit_status);

CREATE TABLE IF NOT EXISTS immogr_rental_episodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES immogr_properties(id) ON DELETE CASCADE,
  source_id text NOT NULL,
  source_url text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  period_label text,
  rental_format text NOT NULL DEFAULT 'unknown'
    CHECK (rental_format IN ('tourist','seasonal','long_term','unknown')),
  price_amount numeric(12,2),
  currency text,
  price_period text NOT NULL DEFAULT 'unknown'
    CHECK (price_period IN ('night','week','month','season','day','unknown')),
  availability_claim text,
  episode_confidence text NOT NULL DEFAULT 'source_observed'
    CHECK (episode_confidence IN ('source_observed','historical_confirmed','owner_confirmed','unknown')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(property_id,source_id,source_url,observed_at)
);
CREATE INDEX IF NOT EXISTS immogr_rental_episodes_property_idx ON immogr_rental_episodes(property_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS immogr_rental_episodes_period_idx ON immogr_rental_episodes(period_label);

CREATE TABLE IF NOT EXISTS immogr_property_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES immogr_properties(id) ON DELETE CASCADE,
  rental_episode_id uuid REFERENCES immogr_rental_episodes(id) ON DELETE SET NULL,
  source_id text NOT NULL,
  source_url text NOT NULL,
  evidence_type text NOT NULL
    CHECK (evidence_type IN ('property_name','locality','rental_offer','rental_period','price','property_type','address','other')),
  quote text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS immogr_property_evidence_property_idx ON immogr_property_evidence(property_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS immogr_property_evidence_episode_idx ON immogr_property_evidence(rental_episode_id);
