"""Read-only canonical Foil City catalogue discovery; never approves price mappings."""
import argparse
import csv
import datetime
import fcntl
import hashlib
import html
import json
import math
from pathlib import Path
import re
import time
import unicodedata
import urllib.request
import urllib.robotparser

ORIGIN = 'https://foilcitycards.com'
BROWSE = ORIGIN + '/products/pokemon/singles/ungraded/'


def atomic(path, value):
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2))
    temporary.replace(path)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def norm(value):
    return ' '.join(unicodedata.normalize('NFKC', value).lower().split())


def number(value):
    match = re.fullmatch(r'([a-z]*)([0-9]+)([a-z]*)', norm(value))
    return match[1] + str(int(match[2])) + match[3] if match else None


def parse_page(text, page):
    count = re.findall(r'class="fcc-mini-count">\s*([0-9,]+) products\s*</div>', text)
    if len(count) != 1:
        raise ValueError('Missing or ambiguous published catalogue count')
    total = int(count[0].replace(',', ''))
    pages = math.ceil(total / 24)
    if not 1 <= page <= pages <= 500:
        raise ValueError('Invalid catalogue pagination bounds')
    cards = re.findall(r'<li class="grid-item fcc-product-card">(.*?)</li>', text, re.S)
    expected = 24 if page < pages else total - 24 * (pages - 1)
    if len(cards) != expected:
        raise ValueError('Incomplete catalogue page')
    rows = []
    for card in cards:
        links = set(re.findall(r'href="(/products/[-a-z0-9.]+/)"', card))
        images = re.findall(r'<img\b[^>]*src="([^"]+)"[^>]*alt="([^"]+)"', card)
        titles = re.findall(r'<a\b[^>]*class="text-dark-gray fs-17 alt-font fw-600 d-block"[^>]*>\s*(.*?)\s*</a>', card, re.S)
        if len(links) != 1 or len(images) != 1 or len(titles) != 1:
            raise ValueError('Ambiguous catalogue product identity')
        image, alt = images[0]
        title = html.unescape(titles[0]).strip()
        if html.unescape(alt) != title or not re.fullmatch(r'/site/assets/files/[0-9]+/[-\w.]+', image):
            raise ValueError('Catalogue title/image identity changed')
        rows.append({'sourceURL': ORIGIN + next(iter(links)), 'sourceTitle': title,
                     'imageURL': ORIGIN + image, 'listingOnly': True})
    if len({r['sourceURL'] for r in rows}) != len(rows):
        raise ValueError('Duplicate products within catalogue page')
    next_pages = [int(n) for n in re.findall(r'/products/pokemon/singles/ungraded/\?p=([0-9]+)', text)]
    if (page < pages and page + 1 not in next_pages) or any(n > pages for n in next_pages):
        raise ValueError('Missing next or conflicting terminal page')
    return total, pages, rows


def match_candidates(products, missing, primary):
    index = {}
    for card in missing:
        native = card['catalog_key'].split(':', 2)[2]
        fact = primary.get(native)
        if fact:
            index.setdefault((norm(fact['nativeLiteralNameEn']), number(fact['localId']),
                              number(fact['set']['officialCountLiteral']), norm(fact['set']['nameEn'])), []).append((card, fact))
    output = []
    for product in products:
        parsed = re.fullmatch(r'(.+) - ([A-Za-z0-9]+)/([A-Za-z0-9]+) \((.+)\)', product['sourceTitle'])
        if not parsed:
            continue
        name, numerator, denominator, set_name = parsed.groups()
        finish_hint = None
        for label, code in [('Reverse Holofoil', 'reverse'), ('Holofoil', 'holo')]:
            if name.endswith(' (' + label + ')'):
                name = name[:-len(label) - 3]
                finish_hint = code
        identities = index.get((norm(name), number(numerator), number(denominator), norm(set_name)), [])
        for card, fact in identities:
            sources = [s for s in card.get('stored_evidence_sources', '').split('|') if s]
            variants = fact['variantEntries']
            plain = [v for v in variants if v['type'] in ('normal', 'holo', 'reverse')
                     and v.get('size') in (None, 'standard')
                     and not any(v.get(k) for k in ('stampLiteral', 'foilLiteral', 'subtypeLiteral'))
                     and set(v['propertyKeys']) <= {'type', 'size', 'thirdParty'}]
            finish = plain[0]['type'] if len(variants) == len(plain) == 1 else finish_hint
            eligible = finish is not None and len([v for v in plain if v['type'] == finish]) == 1 and len(plain) == len(variants)
            output.append({**product, 'catalogKey': card['catalog_key'], 'primary': fact,
                           'runtimeCanonicalURLSupported': bool(re.fullmatch(re.escape(ORIGIN) + r'/products/[-a-z0-9]+/', product['sourceURL'])),
                           'storedEvidenceSources': sources,
                           'missingAnyEvidence': int(card.get('stored_evidence_rows', '0')) == 0,
                           'sourceSnapshotExists': 'foilcity_recent_stock_snapshot' in sources,
                           'finishCandidate': finish, 'typedPhysicalFinishEligible': eligible,
                           'status': 'held_detail_language_image_condition_review', 'approved': False})
    return output


def collect(args):
    work = Path(args.work_dir)
    work.mkdir(parents=True, exist_ok=True)
    with (work / 'discovery.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return collect_locked(args, work)


def collect_locked(args, work):
    output = work / 'cache' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
    output.mkdir(parents=True, exist_ok=True)
    robot_file, robot_observation = output / 'robots.txt', output / 'robots-observation.json'
    if not robot_observation.exists():
        url = ORIGIN + '/robots.txt'
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Pocketbook/1.0 source crawl-policy review'}), timeout=30) as response:
            raw = response.read(131073)
            if response.status != 200 or len(raw) > 131072:
                raise ValueError('Unverified source crawl policy')
        robot_file.write_bytes(raw)
        atomic(robot_observation, {'url': url, 'httpStatus': 200, 'sha256': digest(raw),
            'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()})
        time.sleep(5.1)
    robot_meta = json.loads(robot_observation.read_text())
    robots_raw = robot_file.read_bytes()
    age = time.time() - datetime.datetime.fromisoformat(robot_meta['observedAt']).timestamp()
    if digest(robots_raw) != robot_meta['sha256'] or not 0 <= age <= 86400 or 'user-agent:' not in robots_raw.decode().lower():
        raise ValueError('Invalid cached source crawl policy')
    robots = urllib.robotparser.RobotFileParser()
    robots.parse(robots_raw.decode().splitlines())
    if not robots.can_fetch('Pocketbook', BROWSE):
        raise PermissionError('Canonical catalogue crawl disallowed by current robots policy')
    delay = max(5.1, robots.crawl_delay('Pocketbook') or 0)
    coverage = Path(args.coverage).read_bytes()
    exclusion = Path(args.pocket_exclusion).read_bytes()
    primary_bytes = Path(args.primary_index).read_bytes()
    excluded = json.loads(exclusion)
    if not isinstance(excluded, dict):
        raise ValueError('Pocket exclusion must be a key-indexed object')
    physical = [r for r in csv.DictReader(coverage.decode().splitlines()) if r['language'] == 'en'
               and r['catalog_key'] not in excluded
               and r['catalog_key'].startswith('tcgdex:en:')]
    missing = [r for r in physical if r['stored_evidence_rows'] == '0']
    ledger_path = output / 'ledger.json'
    ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() else {'pages': [], 'complete': False}
    rows, seen, declared, max_page = [], set(), None, None
    for entry in ledger['pages']:
        age = time.time() - datetime.datetime.fromisoformat(entry['observedAt']).timestamp()
        if not 0 <= age <= 86400:
            raise ValueError('Saved source observation is future-dated or older than 24h')
        raw = (output / entry['file']).read_bytes()
        if digest(raw) != entry['sha256']:
            raise ValueError('Changed saved source page')
        count, pages, products = parse_page(raw.decode(), entry['page'])
        if declared is not None and count != declared:
            raise ValueError('Saved catalogue count changed')
        declared, max_page = count, pages
        if seen.intersection(r['sourceURL'] for r in products):
            raise ValueError('Duplicate products across saved pages')
        seen.update(r['sourceURL'] for r in products)
        rows.extend(products)
    start, last_request = time.monotonic(), 0.0
    while not ledger['complete']:
        if time.monotonic() - start > args.max_seconds:
            raise TimeoutError('Discovery time budget exhausted; resume same work directory')
        page = len(ledger['pages']) + 1
        url = BROWSE if page == 1 else BROWSE + '?p=' + str(page)
        if not robots.can_fetch('Pocketbook', url):
            raise PermissionError('Catalogue pagination disallowed by current robots policy')
        filename = f'page-{page:04d}.html'
        observation_path = output / (filename + '.json')
        if observation_path.exists():
            observation = json.loads(observation_path.read_text())
            raw = (output / filename).read_bytes()
            age = time.time() - datetime.datetime.fromisoformat(observation['observedAt']).timestamp()
            if observation['url'] != url or digest(raw) != observation['sha256'] or not 0 <= age <= 86400:
                raise ValueError('Invalid saved unparsed source observation')
        else:
            time.sleep(max(0, delay - (time.monotonic() - last_request)))
            last_request = time.monotonic()
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Pocketbook/1.0 canonical public catalogue discovery'}), timeout=30) as response:
                raw = response.read(2 * 1024 * 1024 + 1)
                if response.status != 200 or response.url != url or len(raw) > 2 * 1024 * 1024:
                    raise ValueError('Unexpected catalogue response or redirect')
            (output / filename).write_bytes(raw)
            observation = {'page': page, 'file': filename, 'url': url, 'httpStatus': 200,
                'sha256': digest(raw), 'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}
            atomic(observation_path, observation)
        count, pages, products = parse_page(raw.decode(), page)
        if declared is not None and count != declared:
            raise ValueError('Published catalogue count changed during crawl')
        declared, max_page = count, pages
        if seen.intersection(r['sourceURL'] for r in products):
            raise ValueError('Shifted or duplicate source products')
        ledger['pages'].append({**observation, 'count': len(products)})
        ledger['complete'] = page == max_page
        atomic(ledger_path, ledger)
        rows.extend(products)
        seen.update(r['sourceURL'] for r in products)
    if len(rows) != declared:
        raise ValueError('Incomplete source total')
    proposed = match_candidates(rows, physical, json.loads(primary_bytes))
    approved_path = getattr(args, 'approved_map', None)
    approved_bytes = Path(approved_path).read_bytes() if approved_path else None
    approved_refs = json.loads(approved_bytes)['references'] if approved_bytes is not None else None
    approved = {r['catalogKey'] for r in approved_refs} if approved_refs is not None else None
    for candidate in proposed:
        candidate['approvedReferenceExists'] = candidate['catalogKey'] in approved if approved is not None else None
    proposed.sort(key=lambda r: (not r['missingAnyEvidence'], r['sourceSnapshotExists'], r['catalogKey'], r['sourceURL']))
    atomic(output / 'products.json', rows)
    atomic(output / 'candidates.json', proposed)
    matched_urls = {r['sourceURL'] for r in proposed}
    approved_urls = {r['sourceURL']: r['catalogKey'] for r in approved_refs or []}
    unmatched = [{**r, 'status': 'existing_approved_reference' if r['sourceURL'] in approved_urls else 'unmatched_identity',
                  'existingApprovedCatalogKey': approved_urls.get(r['sourceURL']),
                  'languageProof': 'unverified_for_new_mapping', 'approved': False}
                 for r in rows if r['sourceURL'] not in matched_urls]
    atomic(output / 'unmatched-products.json', unmatched)
    report = {'source': 'foilcity', 'status': 'complete', 'observedAt': ledger['pages'][-1]['observedAt'],
        'candidateCount': len(proposed), 'typedFinishCandidateCount': sum(r['typedPhysicalFinishEligible'] for r in proposed),
        'candidateDistinctKeys': len({r['catalogKey'] for r in proposed}),
        'typedFinishDistinctKeys': len({r['catalogKey'] for r in proposed if r['typedPhysicalFinishEligible']}),
        'allEnglishPhysical': len(physical),
        'unmatchedIdentityProducts': sum(r['status']=='unmatched_identity' for r in unmatched),
        'missingAnyEvidenceCandidateCount': sum(r['missingAnyEvidence'] for r in proposed),
        'missingAnyEvidenceCandidateDistinctKeys': len({r['catalogKey'] for r in proposed if r['missingAnyEvidence']}),
        'missingSourceSnapshotCandidateDistinctKeys': len({r['catalogKey'] for r in proposed if not r['sourceSnapshotExists']}),
        'additionalTypedHoloCandidateDistinctKeys': len({r['catalogKey'] for r in proposed if r['typedPhysicalFinishEligible'] and r['finishCandidate']=='holo' and r['runtimeCanonicalURLSupported'] and not r['sourceSnapshotExists'] and r['approvedReferenceExists'] is False}),
        'sourceScope': 'all canonical Pokemon ungraded singles pages; mixed languages; sealed promos may be listed',
        'sourceProducts': len(rows), 'declaredProducts': declared, 'sourcePages': max_page,
        'missingEnglishPhysical': len(missing), 'approvedNewKeys': 0,
        'coverageSha256': digest(coverage), 'pocketExclusionSha256': digest(exclusion),
        'primaryIndexSha256': digest(primary_bytes), 'evidenceDirectory': str(output.resolve()),
        'approvedMapSha256': digest(approved_bytes) if approved_bytes is not None else None,
        'robotsPolicy': robot_meta, 'minimumRequestIntervalSeconds': delay,
        'note': 'Catalogue discovery only; no detail price/stock/image approval or map/database mutation.'}
    atomic(Path(args.report), report)
    print(json.dumps(report))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--work-dir', required=True)
    parser.add_argument('--coverage', required=True)
    parser.add_argument('--pocket-exclusion', required=True)
    parser.add_argument('--primary-index', required=True)
    parser.add_argument('--approved-map', help='Current approved Foil City manifest; labels existing references without approving candidates')
    parser.add_argument('--report', required=True)
    parser.add_argument('--max-seconds', type=int, default=1200)
    args = parser.parse_args()
    try:
        collect(args)
    except Exception as error:
        directory = Path(args.work_dir)
        directory.mkdir(parents=True, exist_ok=True)
        atomic(directory / 'failure.json', {'source': 'foilcity', 'status': 'partial',
            'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'errorType': type(error).__name__, 'error': str(error)})
        raise
