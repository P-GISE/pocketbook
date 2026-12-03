BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO market_verified_auctions(source_url,catalog_key,printing,grade,venue,sold_on,currency,amount_minor) VALUES
('https://www.fanaticscollect.com/weekly/5e639008-7015-11f1-92ff-0a58a9feac02','tcgdex:en:swsh7-205','영어판 · Evolving Skies · 205/203 · Alternate Art Secret Rare','PSA 10','Fanatics Collect','2026-07-06','USD',55200),
('https://www.fanaticscollect.com/weekly/92f1e226-7573-11f1-847c-02e9ddb6547f','tcgdex:en:swsh7-205','영어판 · Evolving Skies · 205/203 · Alternate Art Secret Rare','PSA 10','Fanatics Collect','2026-07-13','USD',58800),
('https://www.fanaticscollect.com/weekly/d2f30a32-7094-11f1-9e50-0a58a9feac02','tcgdex:en:swsh8-270','영어판 · Fusion Strike · 270/264 · Alternate Art Secret Rare','PSA 10','Fanatics Collect','2026-07-06','USD',66000),
('https://www.fanaticscollect.com/weekly/be32ca3e-fef1-11f0-93ef-0a58a9feac02','tcgdex:en:swsh8-271','영어판 · Fusion Strike · 271/264 · Alternate Art Secret Rare','PSA 10','Fanatics Collect','2026-02-22','USD',168000)
ON CONFLICT DO NOTHING;
INSERT INTO market_price_history(catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor) VALUES
('tcgdex:en:swsh12-186','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Lugia%20V%20186','2026-11-27',36000),
('tcgdex:en:swsh7-192','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Dragonite%20V%20192','2026-11-27',38000),
('tcgdex:en:swsh11-186','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Giratina%20V%20186','2026-11-27',69000),
('tcgdex:en:swsh10-172','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Machamp%20V%20172','2026-11-27',15000),
('tcgdex:en:swsh7-215','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Umbreon%20VMAX%20215','2026-11-27',192000),
('tcgdex:en:swsh8-271','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Gengar%20VMAX%20271','2026-11-27',88000),
('tcgdex:en:swsh8-270','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Espeon%20VMAX%20270','2026-11-27',27000)
ON CONFLICT DO NOTHING;
COMMIT;
