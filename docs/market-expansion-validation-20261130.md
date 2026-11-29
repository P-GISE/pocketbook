# Exact-printing price expansion — 2026-11-30

Base production revision: `a7ca26711b05250d619c3eab9cbce6fd6fbf3638`. The catalog has 57,627 keys; the prior approved price-evidence union covers 27,452, leaving 30,175. This union includes mixed-language reference prices and conditional cash references; it is not a count of available shipping-inclusive purchases or grade-10 sales.

## Japanese purchases

Fullcomp adds 305 exact physical printings / 314 initially stocked used-A/B variants. Fifty-one printings use five explicitly reviewed SM1p–SM5p versus SM1+–SM5+ set-code pairs backed by primary card/manufacturer evidence. Another 254 printings use three fixed M1L/M2a/M5 collection IDs with complete coverage of every approved product and variant. The meaning of the vendor's inconsistent declared collection counts remains unresolved; the original 75 strict-count collections keep their original checks.

The three additional collections use bounded public pagination, exact product/variant IDs, names, set/number/rarity and undecorated standard-size finish evidence. Missing approved products require concordant public JSON and HTML JPY/stock evidence, or two explicit 404s for withdrawal. Partial responses, identity/currency disagreement and ambiguous stock preserve the previous database snapshot. Their interactive lookup has a nine-second soft budget while the singleflight request may populate a warm cache. Existing collection behavior is unchanged.

Fullcomp mapping becomes 4,541 keys across 78 collections, with 4,581 initial active offers. Japan-domestic shipping remains JPY250, or free for a single card priced at least JPY5,000, conditional on current published policy. Seller used-A/B is not NM or grader 10. Seventy keys gain their first stored price evidence against the previous operating export.

## English cash references

F2F adds 430 conditional NM cash-reference offers / 245 printings: 426 reviewed HGSS offers and four exact Ancient Technical Machine Ice/Steel offers. Four explicit manufacturer set-name pairs and two per-card printed bracket/parenthesis pairs are allowed; there is no generic prefix removal or punctuation relaxation. Primary literal variants, numbers, denominator, rarity and product/variant IDs remain pinned. Basic Energy, stamped and ambiguous parallel finishes stay unmatched.

The approved F2F total becomes 10,751 offers / 7,337 keys, preserving the previous 10,321 offers. Three keys gain first price evidence. Migration 028 retains original conservative observation times and uses the existing one-shot seed ledger, so replay cannot resurrect later withdrawals. A full operating refresh remains a separate deployment verification.

These are published pre-inspection cash references in CAD, not firm bids or guaranteed international acceptance/net payouts. Wanted quantities and seller-country eligibility are unknown; credit bonuses are excluded. They remain separate from purchase totals and completed graded sales.

## Held English purchase source

The Total Cards public Pokémon singles feed has 4,995 products over 21 pages including terminal exhaustion. Of 186 strict metadata candidates, 63 products/printings pass individual product-scoped English Print, NM condition, selected-variant stock and GBP base-price checks. The other 123 lack an explicit English Print badge and are held. Multiple native finishes, graded cards, conflicting numbers/denominators and ambiguous editions are excluded before this stage. Two printings would gain their first stored price evidence if the source were approved.

The proposed provider passed 17 parser/transaction tests and actual 63-product evidence replay, but combined AWS browser verification exposed a destination-context error: Node fetched AU/GBP prices (Rayquaza GBP38.29) while the browser's GB/GBP response priced the same variant at GBP45.95. Currency alone did not prove the destination market. An independent Aside check also returned KR/GBP. No supported country-selection flow was found in the seller's desktop/mobile HTML or public scripts. General Shopify documentation was not accepted as evidence of this merchant's enabled flow; no invented cookies, localization parameters or VAT multiplication were used.

All 63 proposed connections and their two first-price keys are therefore held. The provider, SQL029 and integration were removed from this release; production receives no Total Cards table, job or prices. Investigation artifacts remain on AWS for future work. The merchant's general personal-use terms are not represented as a commercial redistribution licence.

## Other sources and verification scope

Public source investigation does not authorize substitution of another language, printing, finish or grade. Sources with explicit extraction restrictions and Korean stock lacking condition/shipping evidence are not expanded. Existing source configuration is retained. No payment, outreach, local application execution or SSH forwarding is used.

The approved first-price gain is 73 keys (Japanese70, English3), not 75. Final release QA/deployment evidence is pending for this revision. The initial approved nine-card browser matrix passes 27 negative country/grade/language checks, 1440/768/390px layouts and real source links, without HTTP500/429; the disposable account was removed with HTTP204. This is a price-display test, not a claim of cold photo-recognition timing across the catalog. All runtime tests and real-browser checks run on pocketbook-qa. Production catalog/search-index mounts, frontend and existing daily-refresh settings must remain unchanged.
