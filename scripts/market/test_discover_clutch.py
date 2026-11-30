import importlib.util
from pathlib import Path
import unittest
import datetime
import json
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('discovery', Path(__file__).with_name('discover-clutch.py'))
discovery = importlib.util.module_from_spec(spec)
spec.loader.exec_module(discovery)


class DiscoveryTest(unittest.TestCase):
    def test_partial_pagination_resumes_and_rejects_duplicate_page(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first = json.dumps({'products': [{'id': i} for i in range(250)]}).encode()
            calls = iter([first, TimeoutError('offline')])

            def fetch(_):
                value = next(calls)
                if isinstance(value, Exception):
                    raise value
                return value

            with self.assertRaises(TimeoutError):
                discovery.collect_collection(root, 'pokemon-singles', fetch)
            self.assertFalse(json.loads((root / 'ledger.json').read_text())['complete'])
            with self.assertRaisesRegex(ValueError, 'Duplicate'):
                discovery.collect_collection(root, 'pokemon-singles', lambda _: first)
            rows, ledger = discovery.collect_collection(root, 'pokemon-singles', lambda _: b'{"products":[]}')
            self.assertEqual(len(rows), 250)
            self.assertTrue(ledger['complete'])

    def test_new_utc_day_uses_fresh_cache(self):
        a = discovery.cycle_dir('/tmp/work', datetime.datetime(2026, 11, 30, tzinfo=datetime.timezone.utc))
        b = discovery.cycle_dir('/tmp/work', datetime.datetime(2026, 12, 1, tzinfo=datetime.timezone.utc))
        self.assertNotEqual(a, b)
        self.assertEqual(a.name, '2026-11-30')

    def test_partial_failure_preserves_prior_complete_report(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'coverage.csv').write_text('catalog_key,language,name,printed_total,stored_evidence_rows\ntcgdex:en:xy3-1,en,Heracross EX,111,0\n')
            report = root / 'report.json'
            report.write_text('{"status":"complete","old":true}')
            args = SimpleNamespace(output=str(root / 'work'), coverage=str(root / 'coverage.csv'),
                report=str(report), pocket_exclusion=None, primary_index=None, max_seconds=30)
            with patch.object(discovery.urllib.request, 'urlopen') as network:
                with self.assertRaisesRegex(PermissionError, 'Live Clutch discovery held'):
                    discovery.run(args)
                network.assert_not_called()
            self.assertEqual(json.loads(report.read_text()), {'status': 'complete', 'old': True})

    def test_exact_printing_only_and_never_approves(self):
        missing = [{'catalog_key': 'tcgdex:en:xy3-1', 'name': 'Heracross EX', 'printed_total': '111'}]
        product = {'id': 1, 'title': 'Heracross EX - 001/111 - Rare', 'handle': 'heracross-xy3-001',
                   'variants': [{'id': 2, 'title': 'Near Mint', 'available': True, 'price': '2.00'}]}
        rows = discovery.candidates([product], missing)
        self.assertEqual(len(rows), 1)
        self.assertFalse(rows[0]['approved'])
        for patch in [{'title': 'Heracross EX - 001/112 - Rare'},
                      {'title': 'Heracross-EX - 001/111 - Rare'}, {'handle': 'heracross-xy30-001'},
                      {'variants': [{'id': 2, 'title': 'Lightly Played'}]}]:
            self.assertEqual(discovery.candidates([{**product, **patch}], missing), [])


if __name__ == '__main__':
    unittest.main()
