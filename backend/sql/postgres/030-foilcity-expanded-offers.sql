BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(183562708,30);
CREATE TABLE IF NOT EXISTS market_foilcity_purchase_offers (
 source text NOT NULL CHECK(source='foilcity-expanded'),
 market_key text NOT NULL CHECK(market_key ~ '^tcgdex:en:[a-zA-Z0-9_.-]+$'),
 product_id bigint NOT NULL CHECK(product_id>0),
 condition_id bigint NOT NULL CHECK(condition_id>0),
 product_url text NOT NULL CHECK(product_url ~ '^https://foilcitycards[.]com/products/[-a-z0-9]+/$'),
 country text NOT NULL CHECK(country='CA'),grade text NOT NULL CHECK(grade='raw'),
 condition_label text NOT NULL CHECK(condition_label='NM - Near Mint'),
 seller text NOT NULL CHECK(seller='Foil City Cards · NM'),
 currency text NOT NULL CHECK(currency='CAD'),
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 1 AND 99999999),
 base_price_minor bigint NOT NULL CHECK(base_price_minor BETWEEN 1 AND 99999999),
 sale_price_minor bigint CHECK(sale_price_minor>0 AND sale_price_minor<base_price_minor),
 shipping_minor bigint CHECK(shipping_minor=CASE WHEN price_minor>=30000 THEN 0 ELSE 1200 END),
 shipping_basis text NOT NULL CHECK(shipping_basis IN ('published_canada_shipping','sale_threshold_basis_unconfirmed')),
 CHECK((shipping_minor IS NULL)=(shipping_basis='sale_threshold_basis_unconfirmed')),
 CHECK((shipping_minor IS NULL)=(price_minor<30000 AND base_price_minor>=30000)),
 stock integer NOT NULL CHECK(stock>0),available boolean NOT NULL DEFAULT true CHECK(available IS TRUE),
 observed_at timestamptz NOT NULL,expires_at timestamptz NOT NULL CHECK(expires_at>observed_at AND expires_at<=observed_at+INTERVAL '48 hours'),
 html_sha256 text NOT NULL CHECK(html_sha256 ~ '^[a-f0-9]{64}$'),
 image_sha256 text NOT NULL CHECK(image_sha256 ~ '^[a-f0-9]{64}$'),
 policy_sha256 text NOT NULL CHECK(policy_sha256 ~ '^[a-f0-9]{64}$'),
 tax_inclusion text NOT NULL CHECK(tax_inclusion='unknown'),
 CHECK(price_minor=COALESCE(sale_price_minor,base_price_minor)),
 PRIMARY KEY(source,product_id,condition_id)
);
CREATE INDEX IF NOT EXISTS market_foilcity_offers_key_idx ON market_foilcity_purchase_offers(market_key,observed_at);
CREATE TABLE IF NOT EXISTS market_foilcity_refresh_state (
 source text PRIMARY KEY CHECK(source='foilcity-expanded'),observed_at timestamptz NOT NULL
);
GRANT SELECT,INSERT,DELETE ON market_foilcity_purchase_offers TO pocketbook_app;
GRANT SELECT,INSERT,UPDATE ON market_foilcity_refresh_state TO pocketbook_app;
COMMIT;
