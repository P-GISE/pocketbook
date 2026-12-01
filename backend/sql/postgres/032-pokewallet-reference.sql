BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE IF NOT EXISTS pokewallet_printing_links (
 catalog_key text NOT NULL REFERENCES market_printings(catalog_key),
 source_product_id text NOT NULL CHECK(length(source_product_id) BETWEEN 1 AND 128),
 provider text NOT NULL CHECK(provider IN ('TCGplayer','Cardmarket')),
 provider_product_id text NOT NULL CHECK(provider_product_id ~ '^[1-9][0-9]*$'),
 finish text NOT NULL CHECK(finish IN ('n','h','r')),
 language text NOT NULL CHECK(language IN ('en','ja')),
 identity_proof jsonb NOT NULL,
 PRIMARY KEY(catalog_key,source_product_id,provider,provider_product_id,finish),
 UNIQUE(provider,provider_product_id,finish),
 UNIQUE(source_product_id,provider,finish),
 CHECK(catalog_key LIKE 'tcgdex:' || language || ':%')
);
CREATE TABLE IF NOT EXISTS pokewallet_reference_quotes (
 catalog_key text NOT NULL,
 source_product_id text NOT NULL,
 provider text NOT NULL,
 provider_product_id text NOT NULL,
 finish text NOT NULL,
 currency text NOT NULL,
 field text NOT NULL,
 amount_minor bigint NOT NULL CHECK(amount_minor BETWEEN 1 AND 9007199254740991),
 source_updated_at timestamptz NOT NULL,
 fetched_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(catalog_key,source_product_id,provider,provider_product_id,finish),
 FOREIGN KEY(catalog_key,source_product_id,provider,provider_product_id,finish) REFERENCES pokewallet_printing_links(catalog_key,source_product_id,provider,provider_product_id,finish),
 CHECK((provider='TCGplayer' AND currency='USD' AND field='market') OR (provider='Cardmarket' AND currency='EUR' AND field='trend'))
);
CREATE TABLE IF NOT EXISTS pokewallet_sync_state (
 id text PRIMARY KEY CHECK(id='free'),
 cursor jsonb NOT NULL DEFAULT '{}',
 reservations jsonb NOT NULL DEFAULT '[]',
 blocked_until timestamptz,
 last_status text,
 updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO pokewallet_sync_state(id) VALUES('free') ON CONFLICT DO NOTHING;
REVOKE ALL ON pokewallet_printing_links,pokewallet_reference_quotes,pokewallet_sync_state FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON pokewallet_printing_links,pokewallet_reference_quotes,pokewallet_sync_state TO pocketbook_app;
COMMIT;
