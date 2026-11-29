-- Prepared only; not executed. Original observed time preserved; no existing rows overwritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(706278019);
INSERT INTO market_cash_references(catalog_key,source,source_card_id,currency,amount_minor,source_url,observed_at,metadata)
SELECT 'pokemon-korea:ko:BS2024004074','trainers','sv5k-74','KRW',500,'https://buy.trainers.kr/series/sv5K','2026-11-29T11:07:10.490955+00:00'::timestamptz,'{"condition":"inspection_pending","language":"ko","setCode":"sv5K","number":"74","total":71,"name":"동미러","rarity":"AR","finish":"standard","capacity":"not_confirmed","priceBasis":"base_cash_before_inspection","cashOrPoints":"cash","boostedPriceExcluded":true}'::jsonb
WHERE '2026-11-29T11:07:10.490955+00:00'::timestamptz BETWEEN CURRENT_TIMESTAMP-INTERVAL '48 hours' AND CURRENT_TIMESTAMP
ON CONFLICT DO NOTHING;
COMMIT;
