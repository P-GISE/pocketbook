BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE IF NOT EXISTS pokewallet_native_evidence (
 catalog_key text PRIMARY KEY REFERENCES market_printings(catalog_key),
 native_entries jsonb NOT NULL CHECK(jsonb_typeof(native_entries)='array'),
 source_set jsonb NOT NULL CHECK(source_set->>'language'='eng' AND source_set->>'set_id' ~ '^[1-9][0-9]*$'),
 CHECK(catalog_key LIKE 'tcgdex:en:%')
);
CREATE TABLE IF NOT EXISTS pokewallet_demand_jobs (
 catalog_key text PRIMARY KEY REFERENCES pokewallet_native_evidence(catalog_key),
 attempt_token uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('pending','ready','no_data','rate_limited','unavailable')),
 lease_until timestamptz,
 retry_at timestamptz,
 checked_at timestamptz,
 reason text
);
ALTER TABLE pokewallet_demand_jobs ADD COLUMN IF NOT EXISTS attempt_token uuid NOT NULL;
REVOKE ALL ON pokewallet_native_evidence,pokewallet_demand_jobs FROM PUBLIC;
GRANT SELECT ON pokewallet_native_evidence TO pocketbook_app;
GRANT SELECT,INSERT,UPDATE ON pokewallet_demand_jobs TO pocketbook_app;
COMMIT;
