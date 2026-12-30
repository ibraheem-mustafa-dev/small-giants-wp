#!/usr/bin/env python3
"""Gate: a colour setting measured to paint a part under the pointer MUST be declared for that part.

The cloning route finds a hover colour by the setting's CSS property, part and state, which the seeder takes from the
declarations in the block's `block.json`. A setting that paints on hover and is declared nowhere is never written: the
clone keeps the resting colour under the pointer.

A setting is listed when all of these hold:

  - its role in `block_attributes` is a colour or a colour gradient;
  - `setting_placements` holds a proved hover placement for it (the browser pass saw it paint);
  - `block_attributes.css_property` is empty;
  - no `attrMap` in the block's `block.json` names it, at rest or in any state. A new declaration therefore clears the
    setting at once; the database follows at the next reseed.

`data/undeclared-hover-settings-baseline.json` holds the settings that were undeclared when the gate was added. A
setting not on it fails, and so does a listed one that is now declared, until `--shrink` removes it: the list only gets
shorter.

Fix a finding by declaring the setting under its part's `states.hover.attrMap` in `block.json`, then reseed.

Usage (from plugins/sgs-blocks):
    python scripts/check-undeclared-hover-settings.py             # list every undeclared setting
    python scripts/check-undeclared-hover-settings.py --check     # gate: exit 1 on a new or stale case
    python scripts/check-undeclared-hover-settings.py --shrink    # drop listed cases that are declared; never adds
    python scripts/check-undeclared-hover-settings.py --init      # write the list; only when the file is absent
    python scripts/check-undeclared-hover-settings.py --self-test
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
BLOCKS = SCRIPTS.parent / "src" / "blocks"
BASELINE = SCRIPTS / "data" / "undeclared-hover-settings-baseline.json"
sys.path.insert(0, str(SCRIPTS / "lib"))
from framework_db import framework_db_path  # noqa: E402

COLOUR_ROLES = ("color", "colour-gradient")

Key = tuple[str, str]


def declared_settings(node: object) -> set[str]:
    """Every setting an `attrMap` names, anywhere under `node`."""
    found: set[str] = set()
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "attrMap" and isinstance(value, dict):
                found.update(v for v in value.values() if isinstance(v, str))
            else:
                found |= declared_settings(value)
    elif isinstance(node, list):
        for value in node:
            found |= declared_settings(value)
    return found


def read_declared(blocks: Path = BLOCKS) -> dict[str, set[str]]:
    """{block name: settings its block.json declares for a part}."""
    out = {}
    for path in sorted(blocks.glob("*/block.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        elements = ((data.get("supports") or {}).get("sgs") or {}).get("elements")
        out[data["name"]] = declared_settings(elements)
    return out


def read_painted(con: sqlite3.Connection) -> dict[Key, set[tuple[str, str]]]:
    """{(block, setting): {(part, CSS property)}}: colour settings with a proved hover placement and no css_property."""
    painted: dict[Key, set[tuple[str, str]]] = {}
    rows = con.execute(
        "SELECT p.block_slug, p.setting, p.part, p.props FROM setting_placements p"
        " JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting"
        " WHERE p.state = 'hover' AND p.unproved IS NULL"
        f" AND a.role IN ({', '.join('?' * len(COLOUR_ROLES))}) AND COALESCE(a.css_property, '') = ''",
        COLOUR_ROLES,
    )
    for block, setting, part, props in rows:
        painted.setdefault((block, setting), set()).update((part, p) for p in json.loads(props))
    return painted


def undeclared(painted: dict, declared: dict[str, set[str]]) -> dict[Key, set[tuple[str, str]]]:
    return {k: v for k, v in painted.items() if k[1] not in declared.get(k[0], set())}


def compare(found: dict, listed: set[Key]) -> tuple[list[Key], list[Key]]:
    """(new, stale)."""
    return sorted(set(found) - listed), sorted(listed - set(found))


def load_baseline(path: Path = BASELINE) -> set[Key]:
    if not path.exists():
        return set()
    return {(c["block"], c["setting"]) for c in json.loads(path.read_text(encoding="utf-8"))["cases"]}


def write_baseline(cases: set[Key], path: Path = BASELINE) -> None:
    lines = ",\n".join("\t\t" + json.dumps({"block": b, "setting": s}) for b, s in sorted(cases))
    note = "Colour settings that painted on hover undeclared when check-undeclared-hover-settings.py was added. Only ever shorter."
    path.write_text('{\n\t"_note": %s,\n\t"cases": [\n%s\n\t]\n}\n' % (json.dumps(note), lines), encoding="utf-8", newline="\n")


def self_test() -> int:
    con = sqlite3.connect(":memory:")
    con.executescript(
        "CREATE TABLE block_attributes (block_slug, attr_name, css_property, role);"
        "CREATE TABLE setting_placements (block_slug, setting, part, props, state, unproved);"
    )
    con.executemany("INSERT INTO block_attributes VALUES ('x/a', ?, ?, ?)", [
        ("missed", None, "color"), ("missedGradient", "", "colour-gradient"), ("inTheDatabase", "color", "color"),
        ("inTheFile", None, "color"), ("atRest", None, "color"), ("unproved", None, "color"), ("notAColour", None, "layout"),
    ])
    con.executemany("INSERT INTO setting_placements VALUES ('x/a', ?, 'x__note', ?, ?, ?)", [
        ("missed", '["background-color"]', "hover", None), ("missedGradient", '["background-image"]', "hover", None),
        ("inTheDatabase", '["color"]', "hover", None), ("inTheFile", '["color"]', "hover", None),
        ("atRest", '["color"]', "", None), ("unproved", '["color"]', "hover", "never seen"), ("notAColour", '["width"]', "hover", None),
    ])
    note = {"note": {"attrMap": {}, "states": {"hover": {"attrMap": {"css:color": "inTheFile"}}}}}
    found = undeclared(read_painted(con), {"x/a": declared_settings(note)})
    assert set(found) == {("x/a", "missed"), ("x/a", "missedGradient")}, found
    assert found[("x/a", "missed")] == {("x__note", "background-color")}, found
    new, stale = compare(found, {("x/a", "missed"), ("x/a", "inTheFile")})
    assert new == [("x/a", "missedGradient")], new
    assert stale == [("x/a", "inTheFile")], stale
    print("self-test ok")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="exit 1 on a new or stale case (gate mode)")
    parser.add_argument("--shrink", action="store_true", help="drop listed cases that are declared")
    parser.add_argument("--init", action="store_true", help="write the list of today's cases when no list exists")
    parser.add_argument("--self-test", action="store_true", help="run the detector's own assertions")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    con = sqlite3.connect(f"file:{framework_db_path()}?mode=ro", uri=True)
    try:
        measured = con.execute("SELECT COUNT(*) FROM setting_placements WHERE state = 'hover'").fetchone()[0]
        painted = read_painted(con)
    finally:
        con.close()
    if not measured:
        print("check-undeclared-hover-settings: NOT CHECKED, no hover placements in the database (reseed it)")
        return 1 if args.check else 0
    found = undeclared(painted, read_declared())
    if args.init:
        if BASELINE.exists():
            print(f"check-undeclared-hover-settings: {BASELINE.name} exists; delete it first to take the list again")
            return 1
        write_baseline(set(found))
    listed = load_baseline()
    new, stale = compare(found, listed)
    if args.shrink:
        write_baseline(listed - set(stale))
        print(f"check-undeclared-hover-settings: removed {len(stale)} declared case(s)")
        stale = []
    for key in new if args.check else sorted(found):
        where = "; ".join(f"{part} {prop}" for part, prop in sorted(found[key]))
        print(f"  {'NEW' if key in new else 'known'} {key[0]}.{key[1]} paints on hover: {where}")
    for block, setting in stale:
        print(f"  DECLARED but still listed: {block}.{setting} (run --shrink)")
    print(f"check-undeclared-hover-settings: {len(found)} undeclared, {len(new)} new, {len(stale)} stale")
    return 1 if (args.check and (new or stale)) else 0


if __name__ == "__main__":
    raise SystemExit(main())
