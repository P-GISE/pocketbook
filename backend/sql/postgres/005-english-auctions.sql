INSERT INTO market_verified_auctions (source_url, catalog_key, printing, grade, venue, sold_on, currency, amount_minor)
VALUES
    ('https://www.fanaticscollect.com/weekly/1a01c866-905a-11f1-9171-0a2225b56657', 'tcgdex:en:swsh8-270', '영어판 · Fusion Strike · 270/264 · Alternate Art Secret Rare', 'CGC 10 Gem Mint', 'Fanatics Collect', '2026-08-31', 'USD', 28800),
    ('https://www.fanaticscollect.com/weekly/ffcf71ba-9d65-11f0-ae4b-0a58a9feac02', 'tcgdex:en:swsh8-270', '영어판 · Fusion Strike · 270/264 · Alternate Art Secret Rare', 'PSA 10', 'Fanatics Collect', '2025-10-06', 'USD', 69000),
    ('https://www.fanaticscollect.com/weekly/67d2db4a-a89a-11f1-b324-06d19b0b9c59', 'tcgdex:en:swsh12-186', '영어판 · Silver Tempest · 186/195 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-09-14', 'USD', 117000),
    ('https://www.fanaticscollect.com/weekly/442ff100-a3b3-11f1-90ed-065d41047819', 'tcgdex:en:swsh12-186', '영어판 · Silver Tempest · 186/195 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-09-07', 'USD', 123000)
ON CONFLICT (source_url) DO NOTHING;
