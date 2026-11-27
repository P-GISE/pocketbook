BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO market_price_history(catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor)
VALUES ('pokemon-korea:ko:BS2025008174','GB','raw','purchase','GBP','Japan2UK · Mint · 영국 본토','https://www.japan2uk.com/products/pokemon-reshiram-ex-bwr-white-flare-sv11w-174-086-korean-single-card?variant=63875541860729','2026-11-27',22999)
ON CONFLICT DO NOTHING;
COMMIT;
