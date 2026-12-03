CREATE TABLE IF NOT EXISTS market_price_history (
    catalog_key text NOT NULL,
    country text NOT NULL,
    grade text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('purchase', 'buyback')),
    currency char(3) NOT NULL,
    seller text NOT NULL,
    source_url text NOT NULL,
    observed_day date NOT NULL,
    amount_minor bigint NOT NULL CHECK (amount_minor > 0),
    PRIMARY KEY (catalog_key, country, grade, kind, currency, seller, source_url, observed_day)
);
