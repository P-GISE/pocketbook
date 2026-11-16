import argparse
import collections
import hashlib
import json
import pathlib
import sqlite3


CARD_BACK_SHA256 = "fd7c3800f9b8ebadf4b31a735f569a180e66201741b00fafa17879967884ad2c"
SEARCH_FEATURES = (1152, 64, 2880, "rgb16-dhash-v1", "opencv-canny-128x180-v1")


def key(row):
    return row["provider"], row["language"], row["external_id"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=pathlib.Path)
    parser.add_argument("shards", nargs="+", type=pathlib.Path)
    parser.add_argument("--require-complete", action="store_true")
    args = parser.parse_args()
    with args.manifest.open(encoding="utf-8") as manifest:
        rows = [json.loads(line) for line in manifest]
    expected = {key(row): (row["image_url"], row["image_sha256"]) for row in rows}
    if len(expected) != len(rows):
        raise ValueError("Duplicate manifest identity")

    verified = set()
    invalid = collections.Counter()
    for shard in args.shards:
        columns = "provider,language,external_id,name,image_url,source_sha256"
        if args.require_complete:
            columns += (",thumbnail_sha256,thumbnail,length(rgb),length(hash),length(edge_bits)"
                        ",fingerprint_version,edge_version")
        with sqlite3.connect(shard.resolve().as_uri() + "?mode=ro", uri=True, timeout=10) as db:
            if args.require_complete and db.execute("PRAGMA quick_check").fetchone() != ("ok",):
                raise ValueError(f"Invalid database {shard}")
            for row in db.execute(f"SELECT {columns} FROM verified_photo"):
                identity = row[:3]
                if expected.get(identity) != row[4:6]:
                    invalid["manifest_mismatch"] += 1
                elif row[5] == CARD_BACK_SHA256:
                    invalid["reference_is_card_back"] += 1
                elif identity in verified:
                    invalid["duplicate_identity"] += 1
                elif not row[3]:
                    invalid["missing_name"] += 1
                elif args.require_complete and (row[8:] != SEARCH_FEATURES
                                                or hashlib.sha256(row[7]).hexdigest() != row[6]):
                    invalid["invalid_features_or_thumbnail"] += 1
                else:
                    verified.add(identity)
    print(json.dumps({"expected": len(expected), "verified": len(verified),
                      "missing": len(expected.keys() - verified), "invalid": invalid}))
    if args.require_complete and (invalid or verified != expected.keys()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
