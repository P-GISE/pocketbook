import argparse
import pathlib
import sqlite3
import struct


def pack(source, output):
    temporary = output.with_suffix(".next")
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db, temporary.open("wb") as stream:
        rows = db.execute(
            "SELECT rowid, hash, rgb FROM verified_photo "
            "WHERE fingerprint_version=? AND edge_version=? ORDER BY rowid",
            ("rgb16-dhash-v1", "opencv-canny-128x180-v1"),
        )
        for rowid, bits, rgb in rows:
            if len(bits) != 64 or len(rgb) != 1152 or not 0 < rowid < 2**32:
                raise ValueError(f"Invalid photo features in {source} at row {rowid}")
            stream.write(struct.pack("<I", rowid) + bits + rgb)
    temporary.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    args = parser.parse_args()
    pack(args.source, args.output)
