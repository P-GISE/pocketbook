BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(183562708,2);
CREATE TABLE IF NOT EXISTS market_fullcomp_purchase_offers (
 source text NOT NULL CHECK(source='fullcomp-expanded'),
 market_key text NOT NULL CHECK(market_key ~ '^tcgdex:ja:[a-zA-Z0-9_.+-]+$'),
 product_id bigint NOT NULL CHECK(product_id>0),
 variant_id bigint NOT NULL CHECK(variant_id>0),
 product_url text NOT NULL CHECK(product_url ~ '^https://shopping[.]fullcomp[.]jp/products/[a-z0-9-]+[?]variant=[0-9]+$'),
 country text NOT NULL CHECK(country='JP'),
 grade text NOT NULL CHECK(grade='raw'),
 condition_label text NOT NULL CHECK(condition_label IN ('中古A','中古B')),
 seller text NOT NULL CHECK(seller='Fullcomp · '||condition_label),
 currency text NOT NULL CHECK(currency='JPY'),
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 1 AND 99999999),
 shipping_minor bigint NOT NULL CHECK(shipping_minor=CASE WHEN price_minor>=5000 THEN 0 ELSE 250 END),
 available boolean NOT NULL DEFAULT true CHECK(available IS TRUE),
 observed_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>observed_at AND expires_at<=observed_at+INTERVAL '48 hours'),
 policy_sha256 text NOT NULL CHECK(policy_sha256 ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(source,variant_id),
 UNIQUE(source,product_url)
);
CREATE INDEX IF NOT EXISTS market_fullcomp_purchase_offers_key_idx ON market_fullcomp_purchase_offers(market_key,observed_at);
CREATE TABLE IF NOT EXISTS market_fullcomp_refresh_state (
 source text PRIMARY KEY CHECK(source='fullcomp-expanded'),
 observed_at timestamptz NOT NULL
);
GRANT SELECT,INSERT,DELETE ON market_fullcomp_purchase_offers TO pocketbook_app;
GRANT SELECT,INSERT,UPDATE ON market_fullcomp_refresh_state TO pocketbook_app;
COMMIT;
