BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO market_verified_auctions(source_url,catalog_key,printing,grade,venue,sold_on,currency,amount_minor) VALUES
('https://www.fanaticscollect.com/weekly/b26a6d9c-5559-11f1-84eb-0259a6df3a4f','tcgdex:en:sv08-238','영어판 · Surging Sparks · 238/191 · Special Illustration Rare','PSA 10','Fanatics Collect','2026-06-01','USD',108000),
('https://www.fanaticscollect.com/weekly/c0ea3490-da13-11f0-bbcf-067ef90bfdc5','tcgdex:en:sv03.5-199','영어판 · 151 · 199/165 · Special Illustration Rare','PSA 10','Fanatics Collect','2025-12-29','USD',93000)
ON CONFLICT DO NOTHING;
INSERT INTO market_price_history (catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor) VALUES
('tcgdex:en:sv08.5-162','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/roaring-moon-ex-162-131-holofoil-sv-prismatic-evolutions-special-illustration-rare?variant=47188097073396','2026-11-27',20195),
('tcgdex:en:me01-177','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/mega-venusaur-ex-177-132-holofoil-me01-mega-evolution-special-illustration-rare?variant=47332192944372','2026-11-27',14995),
('tcgdex:en:sv04-199','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/groudon-199-182-holofoil-sv04-paradox-rift-illustration-rare?variant=46875597144308','2026-11-27',13095),
('tcgdex:en:sv03-223','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/charizard-ex-223-197-holofoil-sv03-obsidian-flames-special-illustration-rare?variant=46651519664372','2026-11-27',12995),
('tcgdex:en:sv07-169','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/dachsbun-ex-169-142-holofoil-sv07-stellar-crown-special-illustration-rare?variant=47647386140916','2026-11-27',11895),
('tcgdex:en:sv06-188','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/eevee-188-167-holofoil-sv06-twilight-masquerade-illustration-rare?variant=47441416454388','2026-11-27',11795),
('tcgdex:en:sv08.5-165','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/dragapult-ex-165-131-holofoil-sv-prismatic-evolutions-special-illustration-rare?variant=46613854552308','2026-11-27',11495),
('tcgdex:en:sv08.5-166','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/raging-bolt-ex-166-131-holofoil-sv-prismatic-evolutions-special-illustration-rare?variant=47555490611444','2026-11-27',9595),
('tcgdex:en:me02.5-274','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/mega-feraligatr-ex-274-217-holofoil-me-ascended-heroes-special-illustration-rare?variant=47557345935604','2026-11-27',9395),
('tcgdex:en:sv10.5w-143','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/zoroark-143-086-holofoil-sv-white-flare-illustration-rare?variant=47888575693044','2026-11-27',8895),
('tcgdex:en:me01-182','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/mega-kangaskhan-ex-182-132-holofoil-me01-mega-evolution-special-illustration-rare?variant=47214770454772','2026-11-27',8795),
('tcgdex:en:sv03.5-173','CA','raw','purchase','CAD','Clutch Games · NM · Tracked','https://clutchgames.ca/products/pikachu-173-165-holofoil-sv-scarlet-violet-151-illustration-rare?variant=46819836657908','2026-11-27',8795),
('tcgdex:en:sv06-214','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Greninja%20ex%20214','2026-11-27',20000),
('tcgdex:en:sv08-238','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Pikachu%20ex%20238','2026-11-27',19000),
('tcgdex:en:sv06-188','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Eevee%20188','2026-11-27',6500),
('tcgdex:en:sv02-203','','raw','buyback','CAD','401 Games · NM','https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q=Magikarp%20203','2026-11-27',25000)
ON CONFLICT DO NOTHING;
COMMIT;
