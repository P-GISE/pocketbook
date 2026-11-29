CREATE TABLE IF NOT EXISTS market_public_purchase_offers (
 source text NOT NULL CHECK (source = 'mir-tcg'),
 product_url text NOT NULL CHECK (product_url ~ '^https://mirtcg[.]com/ko/products/single-mir-[0-9]{4}-[0-9]+$'),
 market_key text NOT NULL CHECK (market_key LIKE 'pokemon-korea:ko:%'),
 country text NOT NULL CHECK (country = 'KR'),
 grade text NOT NULL CHECK (grade = 'raw'),
 seller text NOT NULL CHECK (seller IN ('MIR TCG · S','MIR TCG · A','MIR TCG · B','MIR TCG · C','MIR TCG · D')),
 currency text NOT NULL CHECK (currency = 'KRW'),
 price_minor bigint NOT NULL CHECK (price_minor > 0),
 shipping_minor bigint CHECK (shipping_minor IS NULL),
 observed_at timestamptz NOT NULL,
 PRIMARY KEY (source, product_url)
);
GRANT SELECT, INSERT, DELETE ON market_public_purchase_offers TO pocketbook_app;
