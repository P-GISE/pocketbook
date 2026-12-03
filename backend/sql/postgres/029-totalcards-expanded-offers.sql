BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(183562708,3);
CREATE TABLE IF NOT EXISTS market_totalcards_purchase_offers (
 source text NOT NULL CHECK(source='totalcards-expanded'),
 market_key text NOT NULL CHECK(market_key ~ '^tcgdex:en:[a-zA-Z0-9_.-]+$'),
 product_id bigint NOT NULL CHECK(product_id>0),
 variant_id bigint NOT NULL CHECK(variant_id>0),
 product_url text NOT NULL CHECK(product_url ~ '^https://totalcards[.]net/products/[a-z0-9-]+[?]variant=[0-9]+$'),
 country text NOT NULL CHECK(country='GB'),
 grade text NOT NULL CHECK(grade='raw'),
 condition_label text NOT NULL CHECK(condition_label='NM'),
 seller text NOT NULL CHECK(seller='Total Cards · NM · 쿠폰 미적용'),
 currency text NOT NULL CHECK(currency='GBP'),
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 1 AND 999999999),
 shipping_minor bigint CHECK(shipping_minor IS NULL),
 available boolean NOT NULL DEFAULT true CHECK(available IS TRUE),
 observed_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>observed_at AND expires_at<=observed_at+INTERVAL '48 hours'),
 html_sha256 text NOT NULL CHECK(html_sha256 ~ '^[a-f0-9]{64}$'),
 product_sha256 text NOT NULL CHECK(product_sha256 ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(source,variant_id),
 UNIQUE(source,product_url)
);
CREATE INDEX IF NOT EXISTS market_totalcards_purchase_offers_key_idx ON market_totalcards_purchase_offers(market_key,observed_at);
CREATE TABLE IF NOT EXISTS market_totalcards_refresh_state (
 source text PRIMARY KEY CHECK(source='totalcards-expanded'),
 observed_at timestamptz NOT NULL
);
GRANT SELECT,INSERT,DELETE ON market_totalcards_purchase_offers TO pocketbook_app;
GRANT SELECT,INSERT,UPDATE ON market_totalcards_refresh_state TO pocketbook_app;
COMMIT;
