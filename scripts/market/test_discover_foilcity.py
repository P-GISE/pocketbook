import importlib.util
import os
from pathlib import Path
import unittest
import datetime
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('foil', Path(__file__).with_name('discover-foilcity.py'))
foil = importlib.util.module_from_spec(spec)
spec.loader.exec_module(foil)


class CatalogueTest(unittest.TestCase):
    def test_changed_robots_stops_before_catalogue_request(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'cache' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
            output.mkdir(parents=True)
            raw = b'User-agent: *\nDisallow: /products/\nCrawl-delay: 5\n'
            (output / 'robots.txt').write_bytes(raw)
            foil.atomic(output / 'robots-observation.json', {'sha256': foil.digest(raw), 'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()})
            with patch.object(foil.urllib.request, 'urlopen') as network:
                with self.assertRaises(PermissionError):
                    foil.collect_locked(SimpleNamespace(), Path(directory))
                network.assert_not_called()

    def test_real_canonical_page_and_missing_product_fail_closed(self):
        default_fixture = Path(__file__).parents[2] / 'backend/tests/fixtures/foilcity-catalogue-page1-20261130.html'
        source = Path(os.environ.get('FOILCITY_CATALOGUE_FIXTURE', default_fixture)).read_text()
        total, pages, rows = foil.parse_page(source, 1)
        self.assertEqual((total, pages, len(rows)), (796, 34, 24))
        self.assertTrue(all(r['listingOnly'] for r in rows))
        marker = '<li class="grid-item fcc-product-card">'
        with self.assertRaisesRegex(ValueError, 'Incomplete'):
            foil.parse_page(source.replace(marker, '<li>', 1), 1)
        with self.assertRaisesRegex(ValueError, 'image identity'):
            foil.parse_page(source.replace('alt="Mew EX - 232/091 (Paldean Fates)"', 'alt="Other card"'), 1)

    def test_exact_number_set_finish_and_no_automatic_approval(self):
        fact = {'nativeLiteralNameEn': 'Banette ex', 'localId': '088', 'set': {'nameEn': 'Scarlet & Violet', 'officialCountLiteral': '198'},
                'variantEntries': [{'type': 'holo', 'size': None, 'propertyKeys': ['type']}]}
        card = {'catalog_key': 'tcgdex:en:sv01-088'}
        product = {'sourceURL': foil.ORIGIN + '/products/banette/', 'sourceTitle': 'Banette EX - 088/198 (Scarlet & Violet)'}
        def match(p=product, f=fact):
            return foil.match_candidates([p], [card], {'sv01-088': f})
        rows = match()
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]['typedPhysicalFinishEligible'])
        self.assertFalse(rows[0]['approved'])
        card.update({'stored_evidence_rows': '1', 'stored_evidence_sources': 'cardmarket_mixed_reference'})
        priced = match()[0]
        self.assertFalse(priced['missingAnyEvidence'])
        self.assertFalse(priced['sourceSnapshotExists'])
        card['stored_evidence_sources'] += '|foilcity_recent_stock_snapshot'
        self.assertTrue(match()[0]['sourceSnapshotExists'])
        for title in ['Banette EX - 088/199 (Scarlet & Violet)', 'Banette EX - 088/198 (Other Set)', 'Banette-GX - 088/198 (Scarlet & Violet)']:
            self.assertEqual(match({**product, 'sourceTitle': title}), [])
        for variants in [[], [{'type': 'holo', 'size': 'jumbo', 'propertyKeys': ['type', 'size']}],
                         [{'type': 'holo', 'stampLiteral': 'prerelease', 'propertyKeys': ['type', 'stamp']}],
                         [{'type': 'holo', 'propertyKeys': ['type']}, {'type': 'reverse', 'propertyKeys': ['type']}]]:
            self.assertFalse(match(f={**fact, 'variantEntries': variants})[0]['typedPhysicalFinishEligible'])


if __name__ == '__main__':
    unittest.main()
