"""Build a standalone, indexed candidate lookup from the staging catalog."""
import argparse
import json
from pathlib import Path
import sqlite3
import time
import unicodedata
from urllib.request import urlopen


def key(text):
    return "".join(char for char in unicodedata.normalize("NFKC", text).casefold()
                   if char.isalnum())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", type=Path)
    parser.add_argument("index", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists() or args.output.suffix != ".sqlite3":
        parser.error("output must be a new SQLite file")
    with sqlite3.connect(f"file:{args.inventory}?mode=ro", uri=True) as inventory,          sqlite3.connect(f"file:{args.index}?mode=ro", uri=True) as images,          sqlite3.connect(args.output) as output:
        output.executescript("""
          CREATE TABLE cards (
             provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
             set_code TEXT, listing_number TEXT, name TEXT, name_key TEXT,
             printed_number TEXT, printed_total INTEGER, category TEXT, rarity TEXT,
             PRIMARY KEY(provider,language,external_id)
          );
          CREATE INDEX by_print ON cards(language,set_code,printed_number,printed_total);
          CREATE INDEX by_listing ON cards(language,set_code,listing_number);
          CREATE INDEX by_name ON cards(language,name_key);
          CREATE INDEX by_rarity ON cards(language,rarity,name_key);
          CREATE TABLE card_types (
             provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
             type TEXT NOT NULL, PRIMARY KEY(provider,language,external_id,type)
          );
          CREATE INDEX by_type ON card_types(language,type,external_id);
        """)
        names = inventory.execute("""SELECT provider,language,external_id,set_code,listing_number,name
                                    FROM listings""")
        output.executemany("INSERT INTO cards VALUES (?,?,?,?,?,?,?,NULL,NULL,NULL,NULL)",
                           ((*row, key(row[5]) if row[5] else None) for row in names))
        for table in ("official_source_links", "official_image_overrides"):
            for provider, language, card_id, number, total in inventory.execute(
                    f"SELECT provider,language,external_id,printed_number,printed_total FROM {table}"):
                output.execute("""UPDATE cards SET printed_number=?,printed_total=?
                      WHERE provider=? AND language=? AND external_id=?""",
                               (number, total, provider, language, card_id))
        for provider, language, card_id, name, set_code, number, total in images.execute(
                """SELECT provider,language,external_id,name,set_code,printed_number,printed_total
                   FROM verified_printings"""):
            output.execute("""UPDATE cards SET name=?,name_key=?,set_code=?,printed_number=?,printed_total=?
                      WHERE provider=? AND language=? AND external_id=?""",
                           (name, key(name), set_code, number, total, provider, language, card_id))
        # Check facet data against the exact external ID and language for representative printings.
        for language, card_id in (("ja", "M6a-160"), ("en", "30th-c-008"), ("en", "sm9-33")):
            with urlopen(f"https://api.tcgdex.net/v2/{language}/cards/{card_id}", timeout=20) as response:
                card = json.load(response)
            assert card["id"] == card_id
            rarity = card.get("rarity")
            if rarity in ("None", ""):
                rarity = None
            output.execute("""UPDATE cards SET category=?,rarity=?
                         WHERE provider='tcgdex' AND language=? AND external_id=?""",
                           (card.get("category"), rarity, language, card_id))
            output.executemany("INSERT INTO card_types VALUES ('tcgdex',?,?,?)",
                               ((language, card_id, value) for value in card.get("types", [])))
        output.commit()
        assert output.execute("PRAGMA quick_check").fetchone() == ("ok",)
        counts = output.execute("""SELECT language,COUNT(*),COUNT(name_key),COUNT(printed_number),
                                  COUNT(rarity) FROM cards GROUP BY language""").fetchall()
        statement = """SELECT c.external_id,c.listing_number,c.printed_number,c.printed_total
           FROM cards c JOIN card_types t USING(provider,language,external_id)
           WHERE c.language=? AND c.name_key=? AND t.type=? AND c.rarity=?"""
        inputs = ("ja", key("ピカチュウ&ゼクロムGX"), "Lightning", "Classic Collection")
        expected = [("M6a-160", "160", "160", 103)]
        assert output.execute(statement, inputs).fetchall() == expected
        plan = output.execute("EXPLAIN QUERY PLAN " + statement, inputs).fetchall()
        start = time.perf_counter()
        for _ in range(1000):
            output.execute(statement, inputs).fetchall()
        print(json.dumps({"counts": counts, "columns": ["language", "total", "normalized_name",
              "verified_print", "known_rarity"], "exact_candidate": expected, "query_plan": plan,
              "mean_lookup_ms": (time.perf_counter() - start) * 1000 / 1000}, ensure_ascii=False))


if __name__ == "__main__":
    main()
