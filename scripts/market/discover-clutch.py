"""Read-only Shopify discovery. Candidates require separate physical-printing approval."""
import argparse
import csv
import datetime
import fcntl
import hashlib
import json
from pathlib import Path
import re
import time
import unicodedata
import urllib.request

COLLECTIONS = ('pokemon-singles', 'pokemon-singles-in-stock',
               'pokemon-singles-higher-end-copy', 'pokemon-singles-lower-end-copy')


def atomic(path, value):
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2))
    temporary.replace(path)


def norm(value):
    return ' '.join(unicodedata.normalize('NFKC', value).lower().split())


def cycle_dir(work_dir, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    return Path(work_dir) / 'cache' / now.strftime('%Y-%m-%d')


def candidates(products, missing, primary=None):
    result = []
    by_name = {}
    for card in missing:
        by_name.setdefault(norm(card['name']), []).append(card)
    for product in products:
        handle = product.get('handle', '')
        match = re.fullmatch(r'(.+) - ([A-Za-z0-9]+)/([A-Za-z0-9]+) - (.+)', product.get('title', ''))
        if not match:
            continue
        name, printed, total, rarity = match.groups()
        for card in by_name.get(norm(name), []):
            native = card['catalog_key'].split(':', 2)[2]
            set_id, number = native.rsplit('-', 1)
            facts = (primary or {}).get(native, {})
            set_name = facts.get('set', {}).get('nameEn')
            source_sets = [tag[4:] for tag in product.get('tags', []) if tag.startswith('Set_')]
            # Slug set code and printed fraction must both be explicit. No aliases.
            if not (set_name and source_sets == [set_name]) and not re.search(r'(?:^|-)' + re.escape(set_id.replace('.', '-')) + r'(?:-|$)', handle):
                continue
            if norm(name) != norm(card['name']) or printed.lstrip('0') != number.lstrip('0'):
                continue
            if total.lstrip('0') != card['printed_total'].lstrip('0'):
                continue
            variants = [v for v in product.get('variants', []) if v.get('title') in ('Near Mint', 'NM')]
            for variant in variants:
                result.append({'catalogKey': card['catalog_key'], 'sourceProductId': product['id'],
                    'sourceVariantId': variant['id'], 'sourceTitle': product['title'],
                    'sourceURL': 'https://clutchgames.ca/products/' + handle,
                    'sourceVariant': variant, 'rarity': rarity,
                    'sourceTags': product.get('tags', []),
                    'status': 'held_pending_language_finish_edition_primary_review',
                    'approved': False})
    return result


def run(args):
    if not getattr(args, 'offline', False):
        raise PermissionError('Live Clutch discovery held: current merchant terms prohibit scraping and agent policy requires Web Bot Auth. No authorized authenticated transport is configured.')
    work = Path(args.output)
    work.mkdir(parents=True, exist_ok=True)
    with (work / 'discovery.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        collect(args, work)


def collect(args, work):
    output = cycle_dir(work)
    output.mkdir(parents=True, exist_ok=True)
    coverage_bytes = Path(args.coverage).read_bytes()
    missing = [r for r in csv.DictReader(coverage_bytes.decode().splitlines())
               if r['language'] == 'en' and r['stored_evidence_rows'] == '0'
               and r['catalog_key'].startswith('tcgdex:en:')]
    excluded = json.loads(Path(args.pocket_exclusion).read_text()) if args.pocket_exclusion else {}
    if not isinstance(excluded, dict):
        raise ValueError('Pocket exclusion must be a key-indexed object')
    missing = [r for r in missing if r['catalog_key'] not in excluded]
    start = time.monotonic()
    last_request = [0.0]

    def fetch(url):
        if args.offline:
            raise PermissionError('Offline replay needs complete saved collection evidence; no source request sent')
        if time.monotonic() - start > args.max_seconds:
            raise TimeoutError('Discovery time budget exhausted; resume same work directory')
        time.sleep(max(0, 5.1 - (time.monotonic() - last_request[0])))
        last_request[0] = time.monotonic()
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Pocketbook/1.0 read-only public catalogue discovery'}), timeout=30) as response:
            raw = response.read(16 * 1024 * 1024 + 1)
        if len(raw) > 16 * 1024 * 1024:
            raise ValueError('Oversized source page')
        return raw

    metadata = output / 'collections.json'
    metadata_ledger = output / 'collections-ledger.json'
    if not metadata.exists():
        url = 'https://clutchgames.ca/collections.json?limit=250'
        raw = fetch(url)
        metadata.write_bytes(raw)
        atomic(metadata_ledger, {'url': url, 'sha256': hashlib.sha256(raw).hexdigest(),
            'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()})
    raw = metadata.read_bytes()
    if hashlib.sha256(raw).hexdigest() != json.loads(metadata_ledger.read_text())['sha256']:
        raise ValueError('Changed collection catalogue')
    scopes = {r['handle']: r for r in json.loads(raw)['collections']}
    products, ledgers = {}, {}
    for handle in COLLECTIONS:
        if handle not in scopes or not isinstance(scopes[handle].get('products_count'), int):
            raise ValueError('Missing published Pokémon singles collection')
        directory = output / handle
        directory.mkdir(exist_ok=True)
        rows, ledger = collect_collection(directory, handle, fetch)
        if len(rows) != scopes[handle]['products_count']:
            raise ValueError('Collection count changed or incomplete: ' + handle)
        products.update((r['id'], r) for r in rows)
        ledgers[handle] = ledger
    primary = json.loads(Path(args.primary_index).read_text()) if args.primary_index else None
    proposed = candidates(list(products.values()), missing, primary)
    atomic(output / 'candidates.json', proposed)
    pages = [entry for ledger in ledgers.values() for entry in ledger['pages']]
    report = {'source': 'clutch', 'status': 'complete', 'observedAt': max(r['observedAt'] for r in pages), 'candidateCount': len(proposed), 'coverageSha256': hashlib.sha256(coverage_bytes).hexdigest(),
        'sourceProducts': len(products), 'sourcePages': len(pages), 'missingEnglishKeys': len(missing),
        'sourceScope': 'four publicly listed Pokémon singles collections; not all-shop inventory',
        'collections': {h: {'expected': scopes[h]['products_count'], 'observed': sum(e['count'] for e in ledgers[h]['pages'])} for h in COLLECTIONS},
        'candidateOffers': len(proposed), 'candidateMissingKeys': len({r['catalogKey'] for r in proposed}),
        'availableCandidateOffers': sum(r['sourceVariant'].get('available') is True for r in proposed),
        'evidenceDirectory': str(output.resolve()),
        'approvedNewKeys': 0, 'remainingUnmatchedKeys': len(missing) - len({r['catalogKey'] for r in proposed}),
        'note': 'Discovery candidates are not validated offers. No approved map or database mutation.'}
    atomic(Path(args.report), report)
    print(json.dumps(report))


def collect_collection(output, handle, fetch):
    ledger_path = output / 'ledger.json'
    ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() else {'pages': [], 'complete': False}
    if ledger['pages'] and time.time() - datetime.datetime.fromisoformat(ledger['pages'][0]['observedAt']).timestamp() > 86400:
        raise ValueError('Source cache expired after 24h; use a new work directory')
    products = []
    seen = set()
    for entry in ledger['pages']:
        raw = (output / entry['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest() != entry['sha256']:
            raise ValueError('Changed saved source page')
        for product in json.loads(raw)['products']:
            if product['id'] in seen:
                raise ValueError('Duplicate source ID across pages')
            seen.add(product['id'])
            products.append(product)
    while not ledger['complete']:
        page = len(ledger['pages']) + 1
        if page > 100:
            raise ValueError('Catalogue page limit exceeded')
        url = f'https://clutchgames.ca/collections/{handle}/products.json?limit=250&page={page}'
        raw = fetch(url)
        rows = json.loads(raw)['products']
        if not isinstance(rows, list) or len(rows) > 250:
            raise ValueError('Malformed Shopify page')
        ids = [r['id'] for r in rows]
        if len(set(ids)) != len(ids) or seen.intersection(ids):
            raise ValueError('Duplicate or shifted source catalogue')
        observed = datetime.datetime.now(datetime.timezone.utc).isoformat()
        file = f'page-{page:04d}.json'
        (output / file).write_bytes(raw)
        ledger['pages'].append({'page': page, 'file': file, 'url': url, 'sha256': hashlib.sha256(raw).hexdigest(), 'observedAt': observed, 'count': len(rows)})
        ledger['complete'] = len(rows) < 250
        atomic(ledger_path, ledger)
        products.extend(rows)
        seen.update(ids)
    return products, ledger


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--coverage', required=True)
    parser.add_argument('--work-dir', '--output', dest='output', required=True)
    parser.add_argument('--report', required=True)
    parser.add_argument('--pocket-exclusion', help='Key-indexed Pocket exclusion JSON object')
    parser.add_argument('--primary-index', help='Pinned primary index; enables exact Set_ tag match')
    parser.add_argument('--max-seconds', type=int, default=1800)
    parser.add_argument('--offline', action='store_true', help='Replay complete saved evidence only; live discovery is held by source access policy')
    arguments = parser.parse_args()
    try:
        run(arguments)
    except Exception as error:
        destination = Path(arguments.output)
        destination.mkdir(parents=True, exist_ok=True)
        atomic(destination / 'failure.json', {'status': 'failed', 'errorType': type(error).__name__, 'message': str(error), 'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()})
        raise
