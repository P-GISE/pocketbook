"""Collect provider inventories into a standalone SQLite staging database."""
import argparse
import json
from pathlib import Path
import re
import sqlite3
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen

TCGDEX = "https://api.tcgdex.net/v2/"
KOREA = "https://pokemoncard.co.kr"
LANGUAGES = ("en", "ja")


def read_json(url, form=None):
    headers = {"User-Agent": "Pocketbook catalog inventory", "Accept": "application/json"}
    if form is not None:
        headers.update({"X-Requested-With": "XMLHttpRequest", "Origin": KOREA,
                        "Referer": KOREA + "/cards"})
    request = Request(url, data=urlencode(form).encode() if form is not None else None,
                      headers=headers)
    for attempt in range(4):
        try:
            with urlopen(request, timeout=40) as response:
                raw = response.read(24 * 1024 * 1024 + 1)
                if len(raw) > 24 * 1024 * 1024:
                    raise ValueError("provider response exceeds 24 MiB")
                return json.loads(raw)
        except (HTTPError, URLError, TimeoutError) as error:
            if attempt == 3 or isinstance(error, HTTPError) and error.code not in {408, 429, 500, 502, 503, 504}:
                raise
            time.sleep(2 ** attempt)


def save_cards(db, rows):
    db.executemany(
        """INSERT INTO listings(provider, language, external_id, set_code, listing_number, name, image_url)
           VALUES (?,?,?,?,?,?,?)
           ON CONFLICT(provider, language, external_id) DO UPDATE SET
             set_code=excluded.set_code, listing_number=excluded.listing_number,
             name=excluded.name, image_url=excluded.image_url""", rows)


def tcgdex(db, language):
    sets = read_json(f"{TCGDEX}{language}/sets")
    known = {row["id"] for row in sets if isinstance(row.get("id"), str)}
    cards = read_json(f"{TCGDEX}{language}/cards")
    rows = []
    for card in cards:
        external_id = card["id"]
        number = str(card["localId"])
        suffix = "-" + number
        if not external_id.endswith(suffix):
            continue
        set_code = external_id[:-len(suffix)]
        if set_code not in known or set_code.casefold().startswith("tcgp"):
            continue
        image = card.get("image")
        if image:
            parts = urlsplit(image)
            if parts.scheme != "https" or parts.netloc != "assets.tcgdex.net" or not parts.path.startswith(f"/{language}/"):
                image = None
        rows.append(("tcgdex", language, external_id, set_code, number, card["name"],
                     image.rstrip("/") + "/high.webp" if image else None))
    if not rows:
        raise ValueError(f"empty TCGdex inventory for {language}")
    with db:
        db.execute("DELETE FROM listings WHERE provider='tcgdex' AND language=?", (language,))
        save_cards(db, rows)
        db.execute("INSERT OR REPLACE INTO checkpoints VALUES (?,?,?)",
                   ("tcgdex-" + language, len(cards), "fetched"))
    print(json.dumps({"language": language, "source_rows": len(cards), "sets": len(known),
                      "listings": len(rows), "image_urls": sum(bool(row[-1]) for row in rows),
                      "excluded_or_unmapped": len(cards) - len(rows)}), flush=True)


def pokemon_korea(db):
    record = db.execute("SELECT position, state FROM checkpoints WHERE source='pokemon-korea'").fetchone()
    if record and record[1] == "end":
        return
    page = record[0] if record else 0
    while True:
        data = read_json(KOREA + "/v2/ajax2_dev2", {
            "action": "search_text_cards", "search_params": "all", "search_text": "", "limit": page,
        })
        result = data["result"]
        items = list(result.values()) if isinstance(result, dict) else result
        if data["status"] is not True or data["limit"] != page + 1 or len(items) != data["count"] or len(items) > 30:
            raise ValueError(f"unexpected Korean response at page {page}")
        rows = []
        for item in items:
            external_id = item["CardNum"].strip()
            if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_ -]{0,119}", external_id):
                raise ValueError(f"invalid Korean card ID at page {page}")
            raw_image = item.get("feature_image")
            if raw_image and raw_image.startswith("wmimages/"):
                raw_image = "/public-assets/home/data/cards.image_www/data/" + raw_image
            image = urljoin(KOREA, raw_image) if raw_image else None
            if image and (urlsplit(image).netloc != "pokemoncard.co.kr" or urlsplit(image).scheme != "https"):
                image = None
            match = re.search(r"/([^/]+)/[^/]*?_(\d+)(?:_[^/]*)?\.(?:webp|png|jpe?g)$",
                              urlsplit(image).path, re.I) if image else None
            # Image filenames are discovery hints. They do not verify the printed number.
            rows.append(("pokemon-korea", "ko", external_id, match[1] if match else None,
                         None, None, image))
        with db:
            before = db.total_changes
            new_ids = sum(not db.execute(
                "SELECT 1 FROM listings WHERE provider='pokemon-korea' AND language='ko' AND external_id=?",
                (row[2],)).fetchone() for row in rows)
            if rows and not new_ids:
                raise ValueError(f"Korean pagination repeated at page {page}")
            save_cards(db, rows)
            db.execute("INSERT OR REPLACE INTO checkpoints VALUES (?,?,?)",
                       ("pokemon-korea", page + 1, "scanning" if rows else "end"))
        if page % 25 == 0 or not rows:
            print(json.dumps({"language": "ko", "page": page, "page_rows": len(rows),
                              "state": "scanning" if rows else "end"}), flush=True)
        if not rows:
            return
        page += 1
        time.sleep(0.5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.suffix != ".sqlite3":
        parser.error("output must be a standalone .sqlite3 database")
    with sqlite3.connect(args.output) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS listings (
                provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
                set_code TEXT, listing_number TEXT, name TEXT, image_url TEXT,
                printed_number TEXT, printed_total INTEGER,
                PRIMARY KEY (provider, language, external_id)
            );
            CREATE TABLE IF NOT EXISTS checkpoints (
                source TEXT PRIMARY KEY, position INTEGER NOT NULL, state TEXT NOT NULL
            );
        """)
        for language in LANGUAGES:
            if not db.execute("SELECT 1 FROM checkpoints WHERE source=? AND state='fetched'",
                              ("tcgdex-" + language,)).fetchone():
                tcgdex(db, language)
        pokemon_korea(db)
        rows = db.execute("""SELECT language, COUNT(*), COUNT(image_url), COUNT(printed_number)
                             FROM listings GROUP BY language ORDER BY language""").fetchall()
        print(json.dumps({"inventory": rows, "columns": ["language", "listings", "image_urls",
                                                        "verified_printed_numbers"]}), flush=True)


if __name__ == "__main__":
    main()
