"""What a framework database lacks, or holds beyond, one checkout's blocks and setting records (lib/run-versions.mjs).

The settings a checkout declares are each block.json's attributes plus the editor-extension attributes the seeder derives
for it (sgs-update-v2.py, from extension-roster.json); the records are scripts/data/setting-records. Prints one JSON object:
{seeded, missing: ["block::setting"], extra: [...], records: ["block"], blocks, settings}.

    python run-versions-db.py --db <database> --plugin <checkout>/plugins/sgs-blocks
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import sqlite3
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[3] / "plugins" / "sgs-blocks" / "scripts"
# A record's own bookkeeping: re-stamping it changes no row the route reads.
BOOKKEEPING = ("stamp", "proofKeys", "proofCache")


def seeder():
    sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location("sgs_update_v2", SCRIPTS / "sgs-update-v2.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["sgs_update_v2"] = module
    spec.loader.exec_module(module)
    return module


def declared(plugin: Path) -> set:
    roster_file = plugin / "src" / "blocks" / "extensions" / "extension-roster.json"
    update = seeder() if roster_file.is_file() else None
    roster = update._load_extension_roster(roster_file) if update else []
    out = set()
    for f in plugin.glob("src/blocks/*/block.json"):
        block = json.loads(f.read_text(encoding="utf-8"))
        out.update((block["name"], a) for a in block.get("attributes", {}) if not a.startswith("_"))
        if roster:
            out.update((block["name"], a) for a in update._extension_rows_for_block(roster, block))
    return out


def meaning(record: dict) -> dict:
    return {k: v for k, v in record.items() if k not in BOOKKEEPING}


def report(database: Path, plugin: Path) -> dict:
    want = declared(plugin)
    db = sqlite3.connect(f"file:{database.as_posix()}?mode=ro", uri=True)
    try:
        rows = db.execute("SELECT block_slug, attr_name, source FROM block_attributes").fetchall()
        have = {(b, a) for b, a, _ in rows}
        own = {(b, a) for b, a, source in rows if source in ("sgs", "sgs-ext") and b.startswith("sgs/")}
        try:
            held = dict(db.execute("SELECT block_slug, record_json FROM setting_record_blocks"))
        except sqlite3.OperationalError:
            held = {}
        try:
            seeded = dict(db.execute("SELECT key, value FROM schema_metadata")).get("last_seeded_commit", "")
        except sqlite3.OperationalError:
            seeded = ""
    finally:
        db.close()
    stale = []
    for f in sorted((plugin / "scripts" / "data" / "setting-records").glob("*.json")):
        record = json.loads(f.read_text(encoding="utf-8"))
        if meaning(json.loads(held.get(record["block"]) or "{}")) != meaning(record):
            stale.append(record["block"])
    return {
        "seeded": seeded[:9],
        "missing": sorted(f"{b}::{a}" for b, a in want - have),
        "extra": sorted(f"{b}::{a}" for b, a in own - want),
        "records": stale,
        "blocks": len({b for b, _ in want}),
        "settings": len(want),
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--db", type=Path, required=True)
    ap.add_argument("--plugin", type=Path, required=True)
    a = ap.parse_args(argv)
    if not a.db.is_file():
        print(f"no database at {a.db}", file=sys.stderr)
        return 1
    print(json.dumps(report(a.db, a.plugin)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
