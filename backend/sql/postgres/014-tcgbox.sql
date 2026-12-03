BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO market_price_history(catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor)
VALUES ('pokemon-korea:ko:BS2019001031','KR','raw','purchase','KRW','TCGBox · LP · 국내 일반배송','https://tcgbox.co.kr/product/detail.html?product_no=7742','2026-11-27',32000),
       ('pokemon-korea:ko:BS2019017128','KR','raw','purchase','KRW','TCGBox · LP · 국내 일반배송','https://tcgbox.co.kr/product/detail.html?product_no=10501','2026-11-27',3500)
ON CONFLICT DO NOTHING;
COMMIT;
