# Pricing identity migration — 2026-11-29 KST

Production application: 51170cb140e86914febd08c1d395c24425faee34.
Applied 017 and 018 atomically on 2026-11-29T08:06:36Z, after PostgreSQL QA (repeat application and original-value preservation).
017 fills 17,683 English denominators, requiring all original identity fields to match.
018 reviews 1,145 official Korean records and updates 1,144: names 1,010; set codes 186; printed numbers 707; denominators 525. Existing nonempty values are preserved.
Total market printing count remains 57,627. Korean missing names/sets: zero. Remaining Korean absent numbers: 304; source did not provide a safely usable number. No invented identifiers.
Private production before snapshots and migration receipt: /var/tmp/pocketbook-price-identity.H8Eblu49/.
Application image and mounts unchanged; health passed; POCKETBOOK_MARKET_PRICE_REFRESH remains enabled.
AWS QA browser checked production Cardmarket reference panels for English Lugia V and Japanese M6a-160; links, EUR value and mixed-language disclaimer passed; temporary account cleanup HTTP 204.
Cardmarket reference coverage: 20,348 cards (11,027 English, 9,321 Japanese), 26,100 price rows; separate from exact-language purchase offers and graded sales.
Union of any observed price/offer/sale: 20,576 cards. Remaining 37,051 have no verified numeric source. This does not claim universal market price coverage.
Production search index was not changed. No local application or SSH forwarding used.