#!/usr/bin/env python3
"""sync-block-composition.py - every sgs/* block has a row in scripts/data/block-composition.json.

WHY: db-consistency-run (check_composition.py, G-A) fails a block that has no `block_composition` row, and the row is
seeded from scripts/data/block-composition.json. Nothing used to write that row, so every new block failed the gate until
someone added it by hand, which a builder met only after the reseed. The default row is the one nearly every block has
(`content-block`, wrapping nothing, no container kind), so it is derived: `--write` appends it, and `npm run build` runs
`--write` first (package.json `prebuild`), so a new block gets its row on its first build.

A block that is a section root, a wrapper shell, a leaf, or that wraps another block needs a deliberate role: edit its row
in the file (this script never changes an existing row).

Usage (from plugins/sgs-blocks):
    python scripts/sync-block-composition.py --write       append the default row for every block that has none
    python scripts/sync-block-composition.py --check       exit 1 and name each block that has none (the fast tier)
    python scripts/sync-block-composition.py --self-test   plant a block with no row; --check must fail, --write must fix it

UK English throughout.
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

_SCRIPTS = Path(__file__).resolve().parent
_PLUGIN = _SCRIPTS.parent
BLOCKS_DIR = _PLUGIN / "src" / "blocks"
COMPOSITION_FILE = _SCRIPTS / "data" / "block-composition.json"
DEFAULT_ROW_TAIL = [None, "content-block", None]  # wraps_block, composition_role, container_kind


def block_slugs(blocks_dir: Path) -> list[str]:
    """Every sgs/* block's name, read from its block.json, in folder order."""
    slugs = []
    for folder in sorted(blocks_dir.iterdir()):
        manifest = folder / "block.json"
        if not manifest.is_file():
            continue
        name = json.loads(manifest.read_text(encoding="utf-8")).get("name", "")
        if name.startswith("sgs/"):
            slugs.append(name)
    return slugs


def missing_rows(blocks_dir: Path, composition_file: Path) -> list[str]:
    document = json.loads(composition_file.read_text(encoding="utf-8"))
    listed = {row[0] for row in document["rows"]}
    return [slug for slug in block_slugs(blocks_dir) if slug not in listed]


def write_missing(blocks_dir: Path, composition_file: Path) -> list[str]:
    """Appends the default row for each block with none; returns the slugs added. Existing rows are never changed."""
    missing = missing_rows(blocks_dir, composition_file)
    if not missing:
        return []
    document = json.loads(composition_file.read_text(encoding="utf-8"))
    document["rows"].extend([slug, *DEFAULT_ROW_TAIL] for slug in missing)
    composition_file.write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return missing


def run_check(blocks_dir: Path = BLOCKS_DIR, composition_file: Path = COMPOSITION_FILE) -> int:
    missing = missing_rows(blocks_dir, composition_file)
    if not missing:
        print("[sync-block-composition] OK: every sgs/* block has a row in block-composition.json.")
        return 0
    print(f"[sync-block-composition] FAIL: {len(missing)} block(s) have no row in {composition_file.name}: {', '.join(missing)}")
    print("  Fix: python plugins/sgs-blocks/scripts/sync-block-composition.py --write (npm run build does this), then reseed the framework DB.")
    print("  If a block is a section root, wrapper shell, leaf or wraps another block, set its role in that file.")
    return 1


def run_write(blocks_dir: Path = BLOCKS_DIR, composition_file: Path = COMPOSITION_FILE) -> int:
    added = write_missing(blocks_dir, composition_file)
    if added:
        print(f"[sync-block-composition] added the default content-block row for: {', '.join(added)} (commit {composition_file.name}).")
    else:
        print("[sync-block-composition] nothing to add.")
    return 0


def run_self_test() -> int:
    failures: list[str] = []

    def check(name: str, condition: bool) -> None:
        print(f"  {'ok  ' if condition else 'FAIL'} {name}")
        if not condition:
            failures.append(name)

    with tempfile.TemporaryDirectory(prefix="sync-composition-selftest-") as tmp:
        root = Path(tmp)
        for folder, name in (("alpha", "sgs/alpha"), ("beta", "sgs/beta"), ("core-like", "core/other")):
            (root / "blocks" / folder).mkdir(parents=True)
            (root / "blocks" / folder / "block.json").write_text(json.dumps({"name": name}), encoding="utf-8")
        (root / "blocks" / "no-manifest").mkdir()
        composition = root / "block-composition.json"
        original = {"__columns": ["block_slug", "wraps_block", "composition_role", "container_kind"],
                    "rows": [["sgs/alpha", None, "leaf", None]]}
        composition.write_text(json.dumps(original, indent=2) + "\n", encoding="utf-8")

        check("a block with no row is reported", missing_rows(root / "blocks", composition) == ["sgs/beta"])
        check("--check fails on it", run_check(root / "blocks", composition) == 1)
        added = write_missing(root / "blocks", composition)
        after = json.loads(composition.read_text(encoding="utf-8"))
        check("--write adds only the missing block", added == ["sgs/beta"])
        check("the added row is the default content-block row", after["rows"][-1] == ["sgs/beta", None, "content-block", None])
        check("an existing row is left alone", after["rows"][0] == ["sgs/alpha", None, "leaf", None])
        check("a block that is not sgs/* gets no row", all(row[0] != "core/other" for row in after["rows"]))
        check("--check passes after --write", run_check(root / "blocks", composition) == 0)
        check("a second --write changes nothing", write_missing(root / "blocks", composition) == [])
    check("the real tree is readable", isinstance(block_slugs(BLOCKS_DIR), list) and bool(block_slugs(BLOCKS_DIR)))
    print("self-test:", "FAIL" if failures else "ok")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return run_self_test()
    return run_check() if args.check else run_write()


if __name__ == "__main__":
    sys.exit(main())
