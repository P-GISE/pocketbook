INSERT INTO market_verified_auctions (source_url, catalog_key, printing, grade, venue, sold_on, currency, amount_minor)
VALUES
    ('https://www.fanaticscollect.com/weekly/a64e5b40-7192-11f1-84ac-0690aa0dd45f', 'tcgdex:en:swsh7-192', '영어판 · Evolving Skies · 192/203 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-07-13', 'USD', 108000),
    ('https://www.fanaticscollect.com/weekly/abf2a3c4-0222-11f1-9e39-0a58a9feac02', 'tcgdex:en:swsh10-172', '영어판 · Astral Radiance · 172/189 · Alternate Art', 'PSA 10', 'Fanatics Collect', '2026-02-22', 'USD', 27600)
ON CONFLICT (source_url) DO NOTHING;
