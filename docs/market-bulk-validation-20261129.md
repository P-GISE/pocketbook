# Free market feeds and complete catalog audit — 2026-11-29

This change expands verified free-source mappings. It does not claim a current price for every one of the 57,627 catalog references. The complete corpus includes 2,480 digital Pocket references and 55,147 physical references. An unavailable price remains empty; another language, finish, raw value or grader is never substituted.

## Face to Face Games

7,088 English catalog keys / 10,316 explicit NM normal, holo and reverse-holo public CAD cash references. Source fields match exact language, set, name, numerator, denominator and plain canonical finish. Promos with nonphysical denominators and edition ambiguity were held. Native localId corroboration for previously empty printed_number is retained as evidence; catalog fields are not rewritten.

These are published cash references before inspection. Wanted quantity, current acceptance and seller-country payout eligibility are unknown. Credit multipliers, estimates, actual purchase listings and grade-10 completed sales are not mixed in. CA is the display market context, not a payout guarantee. Links open public sell mode with the exact NM variant.

The new collector completed 366 real GETs (256 published pages plus 110 unfiltered exact-ID keyword requests), 86,134,302 bytes in 726.26 seconds. All 10,316 approved rows were corroborated with zero withdrawals/conflicts; 2,260 other-provider rows were unchanged. Separate network-none tests cover missing/partial pages, identities, explicit zero/unpublished withdrawals, rollback and permissions. Source-scoped durable refresh watermarks also protect an empty refresh against replay of an old SQL seed. The original seed observation time is preserved.

## MIR TCG

All 1,904 public Korean listings were audited; official name, set logo/code, numerator/denominator and rarity corroborated 1,621 listings / 740 unique high-rarity keys. 283 conflicting or ambiguous listings were held. Seller conditions S/A/B/C/D remain literal seller conditions, with no NM or PSA equivalence.

The adapter checks the complete public RSC catalog live, with a five-minute singleflight cache. Unknown, sold-out, zero, changed-condition or mismatched listings are not offered. The source-specific DB snapshot refresh is atomic; incomplete snapshots preserve the prior DB state. Reads still require current live confirmation rather than treating an old DB stock row as purchasable.

KR/raw offers use original KRW, not the seller's converted currency estimates. A published 3,500 KRW basic delivery charge was seen on twelve source pages, but remote-area/final delivery costs remain unverified. shippingMinor is therefore null and these offers never enter shipping-included lowest totals. Exact purchase links and card-only prices are shown separately. No source descriptions, original scans or customer fields are redistributed.

## Identifier and mapping corrections

Only the exact valid English IDs exu-! and literal exu-%3F bypass the older restrictive parser. The latter is encoded again for the upstream URL; it is not changed into a question mark. Indexed Korean special IDs return unsupported-source empty prices rather than a malformed-ID error. Unindexed malformed IDs remain rejected. No catalog/index keys are renamed. A verified ordinary Bronzor (동미러) adds one Trainers reference, taking that provider to 1,541; its name is not treated as a mirror-finish suffix.

## Verification boundary

The root independently ran 96 relevant tests in AWS Docker with network disabled: 96 passed, zero skipped/failed. Root AWS-browser QA covered six actual cards at 1440/768/390, native country-input changes, eighteen wrong-language/country/grade cases, actual F2F sell-mode and MIR purchase navigation, no mocked price responses and no HTTP 429/500. The browser account was deleted. High-volume QA was paced to respect the unchanged rate limiter. Earlier harness failures were an incorrect QA origin, synthetic change/blur duplication, a whitespace-sensitive text selector and rate-limit pacing; authentication and rate limits were not weakened.

The operating index, user data, frontend design and existing daily-history classifications remain intact. Local application execution and SSH forwarding were not used. Deployment receipt, exact runtime revision, public health and production browser results are separate release evidence, not established by this document alone.
