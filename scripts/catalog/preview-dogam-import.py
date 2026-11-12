"""Preview partner card metadata against a read-only Pocketbook catalog."""
import argparse
import csv
import json
from pathlib import Path
import re
import sqlite3
import unicodedata

LANGUAGES = {"kr": "ko", "ko": "ko", "jp": "ja", "ja": "ja", "en": "en"}


def normalized(value):
    return "".join(char for char in unicodedata.normalize("NFKC", value).casefold()
                   if char.isalnum())


def read_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        if path.suffix.lower() == ".csv":
            return list(csv.DictReader(stream))
        return json.load(stream)


def clean_row(row):
    if not isinstance(row, dict):
        raise ValueError("row must be an object")
    required = ("id", "language", "set_code", "printed_number", "name", "variant")
    if any(not isinstance(row.get(field), str) or not row[field].strip() for field in required):
        raise ValueError("missing identity field")
    language = LANGUAGES.get(row["language"].strip().lower())
    number = row["printed_number"].strip()
    total = str(row.get("printed_total", "")).strip()
    if not language or not re.fullmatch(r"[0-9]{1,4}", number) or not re.fullmatch(r"[1-9][0-9]{0,3}", total):
        raise ValueError("invalid language or printed number")
    return {
        "id": row["id"].strip(), "language": language, "set_code": row["set_code"].strip(),
        "number": int(number), "total": int(total), "name": row["name"].strip(),
        "variant": row["variant"].strip(),
    }


def preview(db, rows):
    seen = set()
    for position, raw in enumerate(rows, 1):
        try:
            row = clean_row(raw)
            if row["id"] in seen:
                raise ValueError("duplicate partner ID")
            seen.add(row["id"])
        except ValueError as error:
            yield {"row": position, "status": "invalid", "reason": str(error)}
            continue
        matches = db.execute("""SELECT provider,external_id,name FROM cards
            WHERE language=? AND set_code=? COLLATE NOCASE AND printed_total=?
              AND (printed_number=? OR printed_number=? OR printed_number=?)""",
            (row["language"], row["set_code"], row["total"], str(row["number"]),
             f'{row["number"]:03}', f'{row["number"]:02}')).fetchall()
        ids = [provider + ":" + row["language"] + ":" + card_id
               for provider, card_id, name in matches
               if name and normalized(name) == normalized(row["name"])]
        yield {"row": position, "partner_id": row["id"], "variant": row["variant"],
               "status": "review_variant" if len(ids) == 1 else "ambiguous" if ids else "unmatched",
               "candidates": ids}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("normalized_export", type=Path)
    args = parser.parse_args()
    rows = read_rows(args.normalized_export)
    if not isinstance(rows, list):
        parser.error("expected an array of normalized partner rows")
    with sqlite3.connect(args.catalog.resolve().as_uri() + "?mode=ro", uri=True) as db:
        for result in preview(db, rows):
            print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
