"""Link Japanese official card images to exact staged TCGdex printings."""
import argparse
from html import unescape
import json
from pathlib import Path
import re
import sqlite3
import time
import unicodedata
from urllib.parse import urljoin, urlencode
from urllib.request import urlopen

ROOT = "https://www.pokemon-card.com"
SET = "M6a"
PRODUCT = "961"


def get(path):
    with urlopen(urljoin(ROOT, path), timeout=12) as response:
        if not response.geturl().startswith(ROOT + "/"):
            raise ValueError("unexpected source redirect")
        return response.read(1024 * 1024 + 1).decode("utf-8")


def normalized(name):
    return "".join(c for c in unicodedata.normalize("NFKC", unescape(name)).casefold()
                   if c.isalnum())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", type=Path)
    args = parser.parse_args()
    if args.inventory.suffix != ".sqlite3":
        parser.error("standalone staging SQLite required")
    with sqlite3.connect(args.inventory, timeout=15) as db:
        assert db.execute("SELECT position FROM checkpoints WHERE source='tcgdex-ja'").fetchone()
        db.execute("""CREATE TABLE IF NOT EXISTS official_source_links (
            provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
            official_card_id TEXT NOT NULL, printed_number TEXT NOT NULL, printed_total INTEGER NOT NULL,
            page_url TEXT NOT NULL, image_url TEXT NOT NULL,
            PRIMARY KEY(provider,language,external_id))""")
        page = 1
        seen = set()
        linked = 0
        rejected = []
        while True:
            data = json.loads(get("/card-search/resultAPI.php?" + urlencode({"pg": PRODUCT, "page": page})))
            if data.get("result") != 1 or int(data["thisPage"]) != page:
                raise ValueError(f"unexpected official listing page {page}")
            for item in data["cardList"]:
                card_id = item["cardID"]
                if not re.fullmatch(r"\d{1,8}", card_id) or card_id in seen:
                    raise ValueError("invalid or duplicate official card ID")
                seen.add(card_id)
                path = "/card-search/details.php/card/" + card_id
                image = item["cardThumbFile"]
                try:
                    if not re.fullmatch(r"/assets/images/card_images/(?:large|legend)/M6a/[A-Za-z0-9_-]+\.jpg", image):
                        raise ValueError("official image path mismatch")
                    detail = get(path)
                    numbers = re.findall(r'alt="M6a"[^>]*>\s*(?:&nbsp;|\s)*(\d+)\s*(?:&nbsp;|\s)*/\s*(?:&nbsp;|\s)*(\d+)', detail)
                    if len(numbers) != 1 or image not in detail:
                        raise ValueError("official detail lacks matching number or image")
                    printed, denominator = numbers[0]
                    candidates = db.execute("""SELECT external_id,name FROM listings
                      WHERE provider='tcgdex' AND language='ja' AND set_code=?
                        AND CAST(listing_number AS INTEGER)=?""", (SET, int(printed))).fetchall()
                    matches = [external_id for external_id, name in candidates
                               if normalized(name) == normalized(item["cardNameAltText"])]
                    if len(matches) != 1:
                        raise ValueError("no unique listing with same printed number and name")
                    db.execute("INSERT OR REPLACE INTO official_source_links VALUES (?,?,?,?,?,?,?,?)",
                               ("tcgdex", "ja", matches[0], card_id, printed, int(denominator),
                                urljoin(ROOT, path), urljoin(ROOT, image)))
                    db.commit()
                    linked += 1
                except (ValueError, OSError) as error:
                    rejected.append({"id": card_id, "reason": str(error)})
                time.sleep(0.55)
            print(json.dumps({"page": page, "official_rows_seen": len(seen), "linked": linked,
                              "unlinked": len(rejected)}), flush=True)
            if page >= int(data["maxPage"]):
                if len(seen) != int(data["hitCnt"]):
                    raise ValueError("official listing row count mismatch")
                break
            page += 1
        print(json.dumps({"linked": linked, "unlinked": rejected}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
