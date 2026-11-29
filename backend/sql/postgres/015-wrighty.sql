BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO market_price_history(catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor) VALUES
('pokemon-korea:ko:BS2025015244','GB','raw','purchase','GBP','WrightyTCG · NM · UK Tracked 48','https://wrightytcg.com/product/fezandipiti-ex-244-193-special-art-rare-pokemon-korean/','2026-11-29',2848),
('pokemon-korea:ko:BS2025015236','GB','raw','purchase','GBP','WrightyTCG · NM · UK Tracked 48','https://wrightytcg.com/product/ionos-bellibolt-ex-236-193-special-art-rare-pokemon-korean/','2026-11-29',3548),
('pokemon-korea:ko:BS2025015232','GB','raw','purchase','GBP','WrightyTCG · NM · UK Tracked 48','https://wrightytcg.com/product/mega-dragonite-ex-232-193-mega-attack-rare-pokemon-korean/','2026-11-29',3748)
ON CONFLICT DO NOTHING;
COMMIT;
