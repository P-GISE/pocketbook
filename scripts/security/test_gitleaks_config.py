"""Exercise the pinned scanner against public evidence and generated fake credentials."""
import json
import base64
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import tomllib
import unittest


CONFIG = Path(__file__).with_name('gitleaks.toml').resolve()
BINARY = os.environ.get('GITLEAKS_TEST_BINARY')


def static_assignment(newline):
    return 'const api=' + 'this.api,' + 'id=this.conversation.id' + newline


def evidence_hash(label='public-catalog-evidence'):
    return hashlib.sha256(label.encode('ascii')).hexdigest()


def synthetic_value():
    return base64.urlsafe_b64encode(hashlib.sha256(b'fake-scanner-test-only').digest()).decode('ascii')


@unittest.skipUnless(BINARY, 'Set GITLEAKS_TEST_BINARY to the verified Gitleaks 8.30.1 executable')
class GitleaksConfigTests(unittest.TestCase):
    def scan(self, files, *, defaults=False):
        with tempfile.TemporaryDirectory(prefix='gitleaks-config-') as temporary:
            root = Path(temporary)
            tree = root / 'tree'
            tree.mkdir()
            for relative, contents in files.items():
                target = tree / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(contents, encoding='utf-8')
            config = CONFIG
            if defaults:
                config = root / 'default.toml'
                config.write_text('[extend]\nuseDefault = true\n', encoding='utf-8')
            ignored = root / 'ignore'
            ignored.write_text('', encoding='utf-8')
            report = root / 'report.json'
            environment = {'TEMP': temporary, 'TMP': temporary, 'HOME': temporary}
            if os.name == 'nt':
                environment['SYSTEMROOT'] = os.environ['SYSTEMROOT']
            result = subprocess.run([
                str(Path(BINARY).resolve()), 'dir', str(tree), '--config', str(config),
                '--gitleaks-ignore-path', str(ignored), '--ignore-gitleaks-allow', '--redact=100',
                '--no-banner', '--no-color', '--log-level', 'error',
                '--report-format', 'json', '--report-path', str(report),
            ], env=environment, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
            self.assertIn(result.returncode, (0, 1), 'Scanner must complete rather than fail open')
            self.assertTrue(report.is_file(), 'Scanner must produce its report')
            findings = json.loads(report.read_text(encoding='utf-8')) or []
            self.assertEqual(result.returncode, int(bool(findings)))
            return findings

    def test_default_rules_remain_enabled_and_allowlists_require_both_criteria(self):
        config = tomllib.loads(CONFIG.read_text(encoding='utf-8'))
        self.assertEqual(config['extend'], {'useDefault': True})
        self.assertEqual([rule['id'] for rule in config['rules']], ['generic-api-key'])
        entries = config['rules'][0]['allowlists']
        self.assertEqual(len(entries), 2)
        for index, entry in enumerate(entries):
            self.assertEqual(entry['condition'], 'AND')
            self.assertEqual(entry['regexTarget'], 'match')
            self.assertEqual(len(entry['paths']), 1)
            self.assertEqual(len(entry['regexes']), 2 if index == 0 else 1)

    def test_public_evidence_and_static_vue_assignment_are_default_scanner_positives(self):
        files = {
            'backend/lib/fullcomp-expanded-map.json': json.dumps({'canonicalApiSha256': evidence_hash()}),
            'front/src/views/ConversationsView.vue': static_assignment('\r\n'),
        }
        before = self.scan(files, defaults=True)
        self.assertEqual(len(before), 2)
        self.assertEqual(self.scan(files), [])

    def test_both_exact_public_hash_fields_pass(self):
        self.assertEqual(self.scan({'backend/lib/fullcomp-expanded-map.json': json.dumps({
            'canonicalApiSha256': evidence_hash(), 'printedApiSha256': evidence_hash('printed-catalog-evidence'),
        }, separators=(',', ':'))}), [])

    def test_same_hash_field_and_static_expression_in_other_files_still_fail(self):
        findings = self.scan({
            'backend/lib/unrelated.json': json.dumps({'canonicalApiSha256': evidence_hash()}),
            'front/src/views/OtherView.vue': static_assignment('\n'),
        })
        self.assertEqual(len(findings), 2)

    def test_credential_in_each_allowed_file_is_still_detected(self):
        files = {
            'backend/lib/fullcomp-expanded-map.json': json.dumps({'api_key': synthetic_value()}),
            'front/src/views/ConversationsView.vue': 'const api_key="' + synthetic_value() + '";\n',
        }
        findings = self.scan(files)
        self.assertEqual(len(findings), 2)
        self.assertTrue(all(item['RuleID'] == 'generic-api-key' for item in findings))

    def test_non_sha_value_and_longer_identifier_do_not_match_the_exception(self):
        findings = self.scan({'backend/lib/fullcomp-expanded-map.json': json.dumps({
            'canonicalApiSha256': synthetic_value(),
            'printedApiSha256': evidence_hash() + 'ab',
        }, separators=(',', ':'))})
        self.assertEqual(len(findings), 2)

    def test_only_the_reviewed_public_fragment_prefix_is_exempted(self):
        public = 'a8a5ec373fa866ecc8e15902a3e29c2242f85903a33b49ee9b31e186b0128938'
        fragment = '{"canonicalApiSha256":"' + public[:47]
        self.assertEqual(self.scan({'backend/lib/fullcomp-expanded-map.json': fragment}), [])
        self.assertEqual(len(self.scan({'backend/lib/other.json': fragment})), 1)
        other = '{"canonicalApiSha256":"' + evidence_hash()[:47]
        self.assertEqual(len(self.scan({'backend/lib/fullcomp-expanded-map.json': other})), 1)


if __name__ == '__main__':
    unittest.main()
