"""Copy a read-only MySQL snapshot to an isolated, empty Pocketbook PostgreSQL database."""

import argparse
from datetime import UTC, datetime
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import re
import sys


TABLES = {
    "data_sources": ("id",),
    "catalog_cards": ("id",),
    "card_source_links": ("id",),
    "card_images": ("id",),
    "price_quotes": ("id",),
    "sync_runs": ("id",),
    "card_recognition_features": ("card_id",),
    "card_price_status": ("card_id",),
    "catalog_import_sets": ("language_code", "set_code"),
    "catalog_import_worker": ("id",),
    "app_users": ("id",),
    "app_sessions": ("token_hash",),
    "user_collections": ("user_id",),
}


class MigrationError(Exception):
    pass


def canonical_number(value):
    sign, digits, exponent = value.as_tuple()
    digits = list(digits)
    while len(digits) > 1 and digits[-1] == 0:
        digits.pop()
        exponent += 1
    return (sign, digits, exponent) if value else (0, [0], 0)


def canonical_json(value):
    if isinstance(value, Decimal):
        return ("number", canonical_number(value))
    if isinstance(value, list):
        return ("array", [canonical_json(item) for item in value])
    if isinstance(value, dict):
        return ("object", [(key, canonical_json(item)) for key, item in sorted(value.items())])
    return value


def hash_row(digest, row, json_columns):
    for index, value in enumerate(row):
        if value is None:
            tag, payload = b"N", b""
        elif index in json_columns:
            obj = json.loads(value, parse_int=Decimal, parse_float=Decimal)
            tag, payload = b"J", json.dumps(canonical_json(obj), ensure_ascii=True).encode("ascii")
        elif isinstance(value, (bytes, bytearray, memoryview)):
            tag, payload = b"B", value
        elif isinstance(value, datetime):
            timestamp = value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
            tag, payload = b"T", timestamp.isoformat().encode("ascii")
        elif isinstance(value, Decimal):
            tag, payload = b"D", str(canonical_number(value)).encode("ascii")
        elif isinstance(value, int):
            tag, payload = b"I", str(value).encode("ascii")
        elif isinstance(value, str):
            tag, payload = b"S", value.encode("utf-8")
        else:
            raise MigrationError(f"Unsupported source or target type: {type(value).__name__}")
        digest.update(tag)
        digest.update(len(payload).to_bytes(8, "big"))
        digest.update(payload)


def mysql_config(path):
    if os.name == "posix" and path.stat().st_mode & 0o077:
        raise MigrationError("MySQL config must be private (chmod 600)")
    config = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(config, dict) or set(config) != {"host", "port", "user", "password", "database"}:
        raise MigrationError("MySQL config requires host, port, user, password, database")
    return config


def copy_table(source, target, table):
    from psycopg import sql
    from pymysql.cursors import SSCursor

    with source.cursor() as cur:
        cur.execute(
            "SELECT ENGINE,AUTO_INCREMENT FROM information_schema.TABLES "
            "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s", (table,)
        )
        metadata = cur.fetchone()
        if not metadata and table in {"catalog_import_sets", "catalog_import_worker"}:
            return None
        if not metadata or metadata[0] != "InnoDB":
            raise MigrationError(f"{table}: expected an InnoDB source table")
        cur.execute(
            "SELECT COLUMN_NAME,DATA_TYPE FROM information_schema.COLUMNS "
            "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s ORDER BY ORDINAL_POSITION", (table,)
        )
        source_columns = dict(cur.fetchall())

    target_table = sql.Identifier("public", table)
    columns = target.execute(
        "SELECT column_name,data_type,is_identity FROM information_schema.columns "
        "WHERE table_schema='public' AND table_name=%s ORDER BY ordinal_position", (table,)
    ).fetchall()
    names = [name for name, _, _ in columns]
    if not names or names != list(source_columns) or not all(re.fullmatch(r"[a-z_][a-z_0-9]*", name) for name in names):
        raise MigrationError(f"{table}: source and target columns differ")
    json_columns = {index for index, name in enumerate(names) if source_columns[name] == "json"}
    if json_columns != {index for index, (_, kind, _) in enumerate(columns) if kind == "jsonb"}:
        raise MigrationError(f"{table}: source JSON and target JSONB columns differ")
    mysql_columns = ", ".join(
        f"RTRIM(`{name}`)" if source_columns[name] == "char" else f"`{name}`" for name in names
    )
    pg_columns = sql.SQL(", ").join(map(sql.Identifier, names))
    def row_digest(row):
        digest = hashlib.sha256()
        hash_row(digest, row, json_columns)
        return digest.digest()

    expected = []
    with source.cursor(SSCursor) as src, target.cursor() as dst:
        src.execute(f"SELECT {mysql_columns} FROM `{table}`")
        with dst.copy(sql.SQL("COPY {} ({}) FROM STDIN").format(target_table, pg_columns)) as copy:
            for row in src:
                expected.append(row_digest(row))
                copy.write_row(row)

    pg_verification = sql.SQL(", ").join(
        sql.SQL("{}::text").format(sql.Identifier(name))
        if index in json_columns or source_columns[name] == "char" else sql.Identifier(name)
        for index, name in enumerate(names)
    )
    actual = []
    with target.cursor(name="verify_" + table) as cur:
        cur.itersize = 16
        cur.execute(sql.SQL("SELECT {} FROM {}").format(pg_verification, target_table))
        for row in cur:
            actual.append(row_digest(row))
    if sorted(expected) != sorted(actual):
        raise MigrationError(f"{table}: row count or content verification failed")

    for name, _, identity in columns:
        if identity == "YES":
            highest = target.execute(sql.SQL("SELECT max({}) FROM {}").format(sql.Identifier(name), target_table)).fetchone()[0]
            restart = max((highest or 0) + 1, int(metadata[1] or 1))
            if not 1 <= restart <= 2**63 - 1:
                raise MigrationError(f"{table}: identity sequence exceeds PostgreSQL bigint")
            sequence = target.execute(
                "SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                "WHERE c.oid=pg_get_serial_sequence(%s,%s)::regclass AND c.relkind='S'",
                ("public." + table, name)
            ).fetchone()
            if not sequence:
                raise MigrationError(f"{table}: identity sequence missing")
            target.execute(sql.SQL("ALTER SEQUENCE {} RESTART WITH {}").format(
                sql.Identifier(*sequence), sql.Literal(restart)
            ))
    return len(expected)


def migrate(config, service):
    import psycopg
    from psycopg import sql
    import pymysql

    with pymysql.connect(**config, charset="utf8mb4", autocommit=True, connect_timeout=10,
                         read_timeout=120, write_timeout=15) as source:
        with source.cursor() as cur:
            cur.execute("SET SESSION time_zone = '+00:00'")
            cur.execute("SET SESSION information_schema_stats_expiry = 0")
            cur.execute("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            cur.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY")
        with psycopg.connect(service=service, connect_timeout=10) as target:
            database, encoding = target.execute(
                "SELECT current_database(),current_setting('server_encoding')"
            ).fetchone()
            if not re.fullmatch(r"pocketbook_migration_[a-z0-9_]+", database) or encoding != "UTF8":
                raise MigrationError("Target must be a dedicated UTF8 pocketbook_migration_* database")
            target.execute("SET LOCAL TIME ZONE 'UTC'")
            names = [sql.Identifier("public", table) for table in TABLES]
            target.execute(sql.SQL("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE NOWAIT").format(
                sql.SQL(", ").join(names)
            ))
            for table, name in zip(TABLES, names):
                if target.execute(sql.SQL("SELECT 1 FROM {} LIMIT 1").format(name)).fetchone():
                    raise MigrationError(f"{table}: target is not empty")
            result = {}
            for table in TABLES:
                try:
                    result[table] = copy_table(source, target, table)
                except MigrationError:
                    raise
                except Exception as error:
                    state = getattr(error, "sqlstate", None) or type(error).__name__
                    raise MigrationError(f"{table}: copy failed ({state}); target rolled back") from None
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mysql-config", type=Path, required=True)
    parser.add_argument("--postgres-service", required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", args.postgres_service):
        parser.error("invalid PostgreSQL service name")
    try:
        counts = migrate(mysql_config(args.mysql_config), args.postgres_service)
    except MigrationError as error:
        sys.exit(str(error))
    except Exception as error:
        sys.exit(f"Migration failed ({getattr(error, 'sqlstate', None) or type(error).__name__})")
    print(json.dumps({
        "verified_table_counts": {table: count for table, count in counts.items() if count is not None},
        "optional_source_tables_absent": [table for table, count in counts.items() if count is None],
        "committed": True,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
