-- PATCH 5: public contact points and evidence-backed roles, separate from property ownership.
CREATE TABLE IF NOT EXISTS immogr_public_contact_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES immogr_properties(id) ON DELETE CASCADE,
  contact_type text NOT NULL CHECK (contact_type IN ('email','phone','website')),
  contact_value text NOT NULL,
  public_status text NOT NULL DEFAULT 'public_observed' CHECK (public_status IN ('public_observed','owner_confirmed','unverified','withdrawn')),
  role_class text NOT NULL DEFAULT 'unknown' CHECK (role_class IN ('owner_landlord','host','property_manager','agency','platform','tourism_office','source_publisher','unknown')),
  directness text NOT NULL DEFAULT 'public_contact_unclassified' CHECK (directness IN ('direct_owner_contact','direct_host_contact','intermediary_contact','public_contact_unclassified')),
  role_confidence text NOT NULL DEFAULT 'unknown' CHECK (role_confidence IN ('explicit_text','source_context','unknown')),
  source_id text NOT NULL,
  source_url text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  evidence_quote text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(property_id,contact_type,contact_value,source_url)
);
CREATE INDEX IF NOT EXISTS immogr_public_contacts_property_idx ON immogr_public_contact_points(property_id,role_class);
CREATE INDEX IF NOT EXISTS immogr_public_contacts_directness_idx ON immogr_public_contact_points(directness,public_status);
CREATE INDEX IF NOT EXISTS immogr_public_contacts_value_idx ON immogr_public_contact_points(contact_type,contact_value);
