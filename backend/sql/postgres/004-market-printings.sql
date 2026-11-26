BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS market_printings (
    catalog_key text PRIMARY KEY,
    provider text NOT NULL,
    language text NOT NULL CHECK (language IN ('en', 'ja', 'ko')),
    external_id text NOT NULL,
    name text,
    set_code text,
    listing_number text,
    printed_number text,
    printed_total text,
    UNIQUE (provider, language, external_id)
);
INSERT INTO market_printings
    (catalog_key, provider, language, external_id, name, set_code, listing_number, printed_number, printed_total)
SELECT provider || ':' || language || ':' || external_id,
       provider, language, external_id, name, set_code, listing_number, printed_number, printed_total
FROM pocketbook_ocr.reference_text
WHERE language IN ('en', 'ja', 'ko')
ON CONFLICT (catalog_key) DO UPDATE SET
    name = EXCLUDED.name,
    set_code = EXCLUDED.set_code,
    listing_number = EXCLUDED.listing_number,
    printed_number = EXCLUDED.printed_number,
    printed_total = EXCLUDED.printed_total
WHERE (market_printings.name, market_printings.set_code, market_printings.listing_number,
       market_printings.printed_number, market_printings.printed_total)
      IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.set_code, EXCLUDED.listing_number,
       EXCLUDED.printed_number, EXCLUDED.printed_total);

CREATE TABLE IF NOT EXISTS market_verified_auctions (
    source_url text PRIMARY KEY,
    catalog_key text NOT NULL REFERENCES market_printings(catalog_key),
    printing text NOT NULL,
    grade text NOT NULL,
    venue text NOT NULL,
    sold_on date NOT NULL,
    currency char(3) NOT NULL,
    amount_minor bigint NOT NULL CHECK (amount_minor > 0)
);
CREATE INDEX IF NOT EXISTS market_verified_auctions_catalog_idx
    ON market_verified_auctions (catalog_key, sold_on DESC);

CREATE OR REPLACE VIEW market_printing_sources AS
SELECT DISTINCT p.catalog_key, h.kind, h.seller AS source, h.source_url
FROM market_printings p JOIN market_price_history h USING (catalog_key)
UNION ALL
SELECT catalog_key, 'auction', venue, source_url FROM market_verified_auctions;

INSERT INTO market_verified_auctions (source_url, catalog_key, printing, grade, venue, sold_on, currency, amount_minor)
VALUES
    ('https://www.fanaticscollect.com/weekly/b40f5a24-ad27-11f1-87d6-06d19b0b9c59/2004-pokemon-ex-team-rocket-returns-holo-mudkip-gold-star-107-psa-10-gem-mint', 'tcgdex:en:ex7-107', '영어판 · EX Team Rocket Returns · 107/109 · Gold Star Holo', 'PSA 10', 'Fanatics Collect', '2026-09-21', 'USD', 102000000),
    ('https://www.fanaticscollect.com/premier/2e2a0268-92b2-11f1-b9c1-0a58a9feac02', 'tcgdex:en:ex8-107', '영어판 · EX Deoxys · 107/107 · Gold Star Holo', 'CGC Pristine 10', 'Fanatics Collect', '2026-08-28', 'USD', 102000000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-mewtwo-103-ex-holon-phantoms-psa-trading-card-game-gem-mint-10-the-pokemon-company-2006-ultra-rare-holo/a/7459-36060.s', 'tcgdex:en:ex13-103', '영어판 · EX Holon Phantoms · 103/110 · Gold Star Holo', 'PSA 10', 'Heritage Auctions', '2026-09-18', 'USD', 26250000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-charizard-100-ex-dragon-frontiers-psa-trading-card-game-gem-mint-10-the-pokemon-company-2006-ultra-rare-/a/7459-36061.s', 'tcgdex:en:ex15-100', '영어판 · EX Dragon Frontiers · 100/101 · Gold Star Holo', 'PSA 10', 'Heritage Auctions', '2026-09-18', 'USD', 47500000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-treecko-109-ex-team-rocket-returns-psa-trading-card-game-gem-mint-10-the-pokemon-company-2004-holo-ultra/a/7373-36030.s', 'tcgdex:en:ex7-109', '영어판 · EX Team Rocket Returns · 109/109 · Gold Star Holo', 'PSA 10', 'Heritage Auctions', '2024-08-16', 'USD', 425000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-torchic-108-ex-team-rocket-returns-psa-trading-card-game-gem-mint-10-the-pokemon-company-2004-ultra-rare-/a/7386-36180.s', 'tcgdex:en:ex7-108', '영어판 · EX Team Rocket Returns · 108/109 · Gold Star Holo', 'PSA 10', 'Heritage Auctions', '2024-12-06', 'USD', 3500000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-torchic-108-ex-team-rocket-returns-cgc-trading-card-game-pristine-10-the-pokemon-company-2004-ultra-rare-/a/7386-36181.s', 'tcgdex:en:ex7-108', '영어판 · EX Team Rocket Returns · 108/109 · Gold Star Holo', 'CGC Pristine 10', 'Heritage Auctions', '2024-12-06', 'USD', 2187500),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-gold-star-pikachu-104-ex-holon-phantoms-psa-trading-card-game-gem-mint-10-the-pokemon-company-2006-ultra-rare-holo/a/7386-36182.s', 'tcgdex:en:ex13-104', '영어판 · EX Holon Phantoms · 104/110 · Gold Star Holo', 'PSA 10', 'Heritage Auctions', '2024-12-06', 'USD', 750000),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-charizard-vstar-174-brilliant-stars-psa-trading-card-game-gem-mint-10-the-pokemon-company-2022-full-art-secret/a/332607-58140.s', 'tcgdex:en:swsh9-174', '영어판 · Brilliant Stars · 174/172 · Rainbow Rare', 'PSA 10', 'Heritage Auctions', '2026-02-18', 'USD', 18900),
    ('https://comics.ha.com/itm/memorabilia/trading-cards/pokemon-umbreon-ex-161-prismatic-evolutions-psa-trading-card-game-gem-mint-10-the-pokemon-company-2025-mba-gold-diamond/a/7457-36091.s', 'tcgdex:en:sv08.5-161', '영어판 · Prismatic Evolutions · 161/131 · Special Illustration Rare', 'PSA 10', 'Heritage Auctions', '2026-03-27', 'USD', 937500),
    ('https://goldin.co/item/2021-pokemon-sword-shield-evolving-skies-secret-full-art-215-umbreon-vb550f', 'tcgdex:en:swsh7-215', '영어판 · Evolving Skies · 215/203 · Alternate Art Secret Rare', 'BGS Pristine 10', 'Goldin', '2026-08-10', 'USD', 366000),
    ('https://www.fanaticscollect.com/weekly/36f53834-b2b2-11f1-ba60-0affdeff6541', 'tcgdex:en:swsh11-186', '영어판 · Lost Origin · 186/196 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-10-05', 'USD', 348000),
    ('https://www.fanaticscollect.com/weekly/19b0454c-a9a3-11f1-95dc-0686fa1bd715', 'tcgdex:en:swsh11-186', '영어판 · Lost Origin · 186/196 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-09-14', 'USD', 372000),
    ('https://www.fanaticscollect.com/weekly/f08e81d4-48a3-11f1-b7b9-0a58a9feac02', 'tcgdex:en:swsh8-271', '영어판 · Fusion Strike · 271/264 · Alternate Art Secret Rare', 'PSA 10', 'Fanatics Collect', '2026-05-18', 'USD', 276000)
ON CONFLICT (source_url) DO NOTHING;
GRANT SELECT ON market_printings, market_verified_auctions, market_printing_sources TO pocketbook_app;
COMMIT;
