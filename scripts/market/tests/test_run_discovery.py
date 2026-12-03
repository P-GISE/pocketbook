import datetime
import fcntl
import importlib.util
import json
import pathlib
import tempfile
import unittest


MODULE = pathlib.Path(__file__).resolve().parents[1] / 'run-discovery.py'
spec = importlib.util.spec_from_file_location('discovery_runner', MODULE)
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)

CHILD = '''import argparse, datetime, json, pathlib, time
p=argparse.ArgumentParser()
for name in ['work-dir','coverage','pocket-exclusion','report']: p.add_argument('--'+name,required=True)
p.add_argument('--primary-index')
p.add_argument('--approved-map')
a=p.parse_args(); mode=pathlib.Path(a.coverage).read_text().strip()
if mode=='approved-map-required' and not a.approved_map: raise SystemExit(8)
if mode=='timeout': time.sleep(10)
if mode=='failed': raise SystemExit(7)
if mode=='no-report': raise SystemExit(0)
if mode=='loud': print('x'*2000000,flush=True); time.sleep(10)
now=datetime.datetime.now(datetime.timezone.utc)
r={'source':'foilcity','status':'complete','observedAt':now.isoformat(),'candidateCount':3}
if mode=='partial': r['status']='partial'
if mode=='wrong-source': r['source']='clutch'
if mode=='stale': r['observedAt']=(now-datetime.timedelta(days=3)).isoformat()
if mode=='future': r['observedAt']=(now+datetime.timedelta(hours=1)).isoformat()
if mode=='bad-count': r['candidateCount']=True
if mode=='bad-observation': r['observedAt']=None
pathlib.Path(a.report).write_text(json.dumps(r))
'''


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temp.name)
        self.scripts = self.root / 'scripts'
        self.scripts.mkdir()
        (self.scripts / 'discover-foilcity.py').write_text(CHILD)
        self.original = runner.SCRIPT_ROOT
        runner.SCRIPT_ROOT = self.scripts
        (self.root / 'input').mkdir()
        (self.root / 'input' / 'coverage.csv').write_text('ok')
        (self.root / 'input' / 'pocket.json').write_text('{}')
        (self.root / 'input' / 'english-primary-index.json').write_text('{}')

    def tearDown(self):
        runner.SCRIPT_ROOT = self.original
        self.temp.cleanup()

    def run_source(self, mode='ok', timeout=2):
        (self.root / 'input' / 'coverage.csv').write_text(mode)
        return runner.run_one('foilcity', self.root, self.root/'input/coverage.csv',
                              self.root/'input/pocket.json', timeout=timeout)

    def test_real_success_has_hash_and_preserves_report(self):
        result = self.run_source()
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['candidateCount'], 3)
        self.assertEqual(len(result['reportSha256']), 64)
        saved = json.loads((self.root/'foilcity/last-success.json').read_text())
        self.assertEqual(saved['source'], 'foilcity')

    def test_approved_map_is_forwarded_and_external_symlink_rejected(self):
        path = self.root/'input/foilcity-approved-map.json'
        path.write_text('[]')
        self.assertEqual(self.run_source('approved-map-required')['status'], 'complete')
        path.unlink()
        path.symlink_to(self.root/'input/coverage.csv')
        with self.assertRaises(ValueError):
            self.run_source()

    def test_failed_partial_stale_and_invalid_runs_preserve_last_success(self):
        self.run_source()
        path = self.root/'foilcity/last-success.json'
        previous = path.read_bytes()
        for mode in ['failed', 'partial', 'stale', 'future', 'wrong-source', 'bad-count', 'bad-observation', 'no-report']:
            with self.subTest(mode=mode):
                result = self.run_source(mode)
                self.assertNotEqual(result['status'], 'complete')
                self.assertEqual(path.read_bytes(), previous)

    def test_successful_exit_without_new_report_cannot_reuse_previous_success(self):
        self.run_source()
        previous = (self.root/'foilcity/last-success.json').read_bytes()
        self.assertNotEqual(self.run_source('no-report')['status'], 'complete')
        self.assertEqual((self.root/'foilcity/last-success.json').read_bytes(), previous)

    def test_timeout_and_log_limit_do_not_publish(self):
        self.assertEqual(self.run_source('timeout', timeout=0.25)['status'], 'timed_out')
        self.assertFalse((self.root/'foilcity/last-success.json').exists())
        self.assertEqual(self.run_source('loud')['status'], 'output_limit')

    def test_global_lock_prevents_second_collector(self):
        lock_path = self.root/'discovery.lock'
        with runner.acquire_lock(lock_path):
            with self.assertRaises(BlockingIOError):
                with runner.acquire_lock(lock_path):
                    self.fail('overlapping collector entered')

    def test_held_sources_do_not_start_a_collector(self):
        for source in ['fullcomp', 'clutch']:
            result = runner.run_one(source, self.root, self.root/'input/coverage.csv', self.root/'input/pocket.json')
            self.assertEqual(result['status'], 'held')
            self.assertIn('reason', result)
            self.assertFalse((self.root/source/'last-attempt.log').exists())

    def test_unreviewed_source_and_escaped_report_directory_are_rejected(self):
        with self.assertRaises(ValueError):
            runner.run_one('unreviewed', self.root, self.root/'input/coverage.csv', self.root/'input/pocket.json')
        outside = self.root/'outside'
        outside.mkdir()
        (self.root/'foilcity').symlink_to(outside, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.run_source()


if __name__ == '__main__':
    unittest.main()
