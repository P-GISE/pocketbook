"""Build a read-only photo index snapshot from verified catalog artifacts."""
import argparse
import hashlib
from pathlib import Path
import sqlite3
import unicodedata


def key(name):
    return "".join(char for char in unicodedata.normalize("NFKC", name).lower() if char.isalnum())


def reader(path):
    return sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=15)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", type=Path)
    parser.add_argument("index_root", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--korean-reference", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("output must be a new file")
    with reader(args.inventory) as catalog, sqlite3.connect(args.output) as output:
        output.executescript("""
          CREATE TABLE photo_index (
            provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
            name TEXT NOT NULL, name_key TEXT NOT NULL, set_code TEXT NOT NULL,
            printed_number TEXT NOT NULL, printed_total INTEGER NOT NULL, image_url TEXT NOT NULL,
            fingerprint_version TEXT NOT NULL, edge_version TEXT NOT NULL,
            rgb BLOB NOT NULL, hash BLOB NOT NULL, edge_bits BLOB NOT NULL,
            image_sha256 TEXT NOT NULL, image_blob BLOB,
            PRIMARY KEY(provider,language,external_id)
          );
          CREATE INDEX photo_print ON photo_index(printed_number,printed_total,external_id);
          CREATE INDEX photo_name ON photo_index(name_key,external_id);
        """)

        def insert(identity, name, set_code, number, total, url, features, image_sha, image=None):
            if not str(number).isdecimal() or not str(total).isdecimal() or not name or not set_code:
                return
            output.execute("INSERT OR REPLACE INTO photo_index VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           (*identity, name, key(name), set_code, str(int(number)), int(total),
                            url, *features, image_sha, image))

        with reader(args.index_root / "index/index.sqlite3") as index:
            for row in index.execute("""SELECT d.provider,d.language,d.external_id,v.name,v.set_code,
                     v.printed_number,v.printed_total,v.official_image_url,
                     d.fingerprint_version,d.edge_version,d.rgb,d.hash,d.edge_bits,d.image_sha256
                     FROM descriptors d JOIN verified_printings v USING(provider,language,external_id)
                     WHERE d.language='ko'"""):
                insert(row[:3], *row[3:8], row[8:13], row[13])

        with reader(args.index_root / "jp-official-index/index.sqlite3") as index:
            for provider, language, external_id, url, image_sha, *features in index.execute("""
                    SELECT provider,language,external_id,image_url,image_sha256,
                           fingerprint_version,edge_version,rgb,hash,edge_bits FROM descriptors"""):
                identity = (provider, language, external_id)
                row = catalog.execute("""SELECT l.name,l.set_code,s.printed_number,s.printed_total,s.image_url
                    FROM listings l JOIN official_source_links s USING(provider,language,external_id)
                    WHERE l.provider=? AND l.language=? AND l.external_id=?""", identity).fetchone()
                if row and row[-1] == url:
                    insert(identity, *row, features, image_sha)

        for provider, language, external_id, number, total, path in catalog.execute("""
                SELECT provider,language,external_id,printed_number,printed_total,index_path
                FROM official_image_overrides WHERE language='en'"""):
            identity = (provider, language, external_id)
            source = Path(path).resolve()
            if args.index_root.resolve() not in source.parents:
                raise ValueError("official index outside the staging root")
            with reader(source) as index:
                row = index.execute("""SELECT official_page,image_sha256,fingerprint_version,
                      edge_version,rgb,hash,edge_bits FROM official_descriptors
                      WHERE language=? AND external_id=?""", (language, external_id)).fetchone()
            if not row:
                continue
            page, image_sha, *features = row
            image = (source.parent / "en.png").read_bytes()
            if len(image) > 2 * 1024 * 1024 or not image.startswith(b"\x89PNG\r\n\x1a\n") or hashlib.sha256(image).hexdigest() != image_sha:
                raise ValueError("official image does not match its indexed bytes")
            name, set_code = catalog.execute("""SELECT name,set_code FROM listings
                WHERE provider=? AND language=? AND external_id=?""", identity).fetchone()
            insert(identity, name, set_code, number, total, page, features, image_sha, image)
        if args.korean_reference:
            with reader(args.korean_reference) as index:
                row = index.execute("""SELECT image_url,image_sha256,fingerprint_version,
                    edge_version,rgb,hash,edge_bits FROM verified_korean_reference""").fetchone()
            if row:
                url, image_sha, *features = row
                insert(("official-printing", "ko", "M6a-160"), "피카츄&제크로무 GX",
                       "M6a", "160", 103, url, features, image_sha)
        output.commit()
        assert output.execute("PRAGMA quick_check").fetchone() == ("ok",)
        print(output.execute("SELECT language,COUNT(*) FROM photo_index GROUP BY language").fetchall())


if __name__ == "__main__":
    main()
