#!/usr/bin/env python3
"""Gate: every block.json element map names a real attribute, and the settings that paint a part have one.

WHY THIS EXISTS (R092, 2026-12-12). The cloning route pairs a draft element with a block setting through the
setting's part (`block_attributes.css_element`), which the seeder takes from `supports.sgs.elements.*.attrMap`
in block.json. Two faults left settings with no part: sgs/buybox's main-photo-frame map named seven attributes that
do not exist (the media-atoms generator had renamed the real ones), so the real settings had no part and Fill could not
pair them (the picked option text stayed pale, the photo frame stayed bare); and settings with a placement (a CSS
property they paint) but no element map at all.

WHAT IT CHECKS
  1. Map values. Every value of every `attrMap` (base and state maps, at any depth of `supports.sgs.elements`) that is
     not a `native:` reference is an attribute the block declares in `attributes`, or a kit-fed attribute listed in
     data/element-map-attribute-baseline.json `kitFed` (attributes a shared kit gives the block at registration), or a
     known defect in its `undeclared` list. A NEW undeclared value fails; a baseline entry that no longer applies
     (the map no longer names it, or the block now declares it) fails too, so the lists only shrink.
  2. Placed settings without a part (needs the framework DB). A setting that a `setting_placements` row paints has a
     `css_element` in `block_attributes`. The count per block may not rise above the baseline's `placedWithoutPart`;
     when it falls, the check says so and asks for the baseline to be lowered (--write-baseline does it). The DB
     is read only; with no DB the pass is skipped and said so.

Run:
  python check-element-map-attributes.py --survey [--json]     # findings, with the placed-without-part counts
  python check-element-map-attributes.py --check               # exit 1 on a new fault or a stale baseline entry
  python check-element-map-attributes.py --write-baseline      # record today's counts (lower them only)
  python check-element-map-attributes.py --self-test
Options: --db <path> (default: the framework DB).
"""
from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "lib"))
from framework_db import framework_db_path  # noqa: E402

PLUGIN = HERE.parent
BLOCKS_DIR = PLUGIN / "src" / "blocks"
BASELINE = HERE / "data" / "element-map-attribute-baseline.json"


def map_values(node, trail=""):
    """Every attrMap value under `node`: [(path, css key, attribute)]."""
    out = []
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "attrMap" and isinstance(value, dict):
                out += [(trail, k, a) for k, a in value.items() if isinstance(a, str)]
            else:
                out += map_values(value, f"{trail}/{key}")
    return out


def undeclared(block_json):
    """[(path, css key, attribute)] of map values the block does not declare (native: references excepted)."""
    declared = block_json.get("attributes") or {}
    elements = (((block_json.get("supports") or {}).get("sgs") or {}).get("elements")) or {}
    return [r for r in map_values(elements) if not r[2].startswith("native:") and r[2] not in declared]


def load_blocks(blocks_dir=BLOCKS_DIR):
    return {
        json.loads(p.read_text(encoding="utf8"))["name"]: json.loads(p.read_text(encoding="utf8"))
        for p in sorted(blocks_dir.glob("*/block.json"))
    }


def map_problems(blocks, baseline):
    """The map-value pass: (new faults, stale baseline entries), as sorted lists of 'block attr' strings."""
    excused = {(e["block"], e["attr"]) for e in baseline.get("kitFed", []) + baseline.get("undeclared", [])}
    seen = set()
    new = []
    for name, data in blocks.items():
        for path, key, attr in undeclared(data):
            seen.add((name, attr))
            if (name, attr) not in excused:
                new.append(f"{name} {path} {key} -> {attr}")
    stale = sorted(f"{b} {a}" for b, a in excused if (b, a) not in seen)
    return sorted(new), stale


def placed_without_part(db_path):
    """{block: count} of distinct settings a placement paints that have no css_element, or None with no DB."""
    if not db_path or not Path(db_path).exists():
        return None
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    rows = con.execute(
        """select p.block_slug, count(distinct p.setting) from setting_placements p
           left join block_attributes a on a.block_slug = p.block_slug and a.attr_name = p.setting
           where a.css_element is null or a.css_element = '' group by p.block_slug"""
    ).fetchall()
    return {b: n for b, n in rows}


def part_problems(counts, baseline):
    """(rises, falls): blocks whose count is above / below the baseline."""
    base = baseline.get("placedWithoutPart", {})
    rises = sorted(f"{b}: {n} placed settings without a part, baseline {base.get(b, 0)}" for b, n in counts.items() if n > base.get(b, 0))
    falls = sorted(f"{b}: {counts.get(b, 0)} (baseline {n})" for b, n in base.items() if counts.get(b, 0) < n)
    return rises, falls


def load_baseline():
    return json.loads(BASELINE.read_text(encoding="utf8")) if BASELINE.exists() else {"kitFed": [], "undeclared": [], "placedWithoutPart": {}}


def self_test():
    ran = 0
    fails = []

    def ck(name, cond):
        nonlocal ran
        ran += 1
        if not cond:
            fails.append(name)

    block = {
        "name": "sgs/t",
        "attributes": {"real": {}, "other": {}},
        "supports": {"sgs": {"elements": {
            "a": {"attrMap": {"css:color": "real", "css:gap": "ghost"}, "states": {"hover": {"attrMap": {"css:color": "ghostHover"}}}},
            "b": {"attrMap": {"css:color": "native:color"}},
        }}},
    }
    got = [r[2] for r in undeclared(block)]
    ck("a missing attribute in a base map is found", "ghost" in got)
    ck("a missing attribute in a state map is found", "ghostHover" in got)
    ck("a declared attribute and a native: reference are not", "real" not in got and "native:color" not in got)
    new, stale = map_problems({"sgs/t": block}, {"kitFed": [], "undeclared": []})
    ck("both ghosts are new faults", len(new) == 2 and not stale)
    kit = {"kitFed": [{"block": "sgs/t", "attr": "ghost"}], "undeclared": [{"block": "sgs/t", "attr": "ghostHover"}]}
    new, stale = map_problems({"sgs/t": block}, kit)
    ck("a listed kit-fed or known-defect value is excused", not new and not stale)
    fixed = json.loads(json.dumps(block))
    fixed["attributes"]["ghost"] = {}
    new, stale = map_problems({"sgs/t": fixed}, kit)
    ck("a listed value the block now declares is a stale entry", stale == ["sgs/t ghost"])
    # The four blocks whose maps name attributes a shared kit declares at registration stay excused; a real file is read.
    real = load_blocks()
    ck("the repository's blocks load", "sgs/buybox" in real)
    rises, falls = part_problems({"sgs/a": 3, "sgs/b": 1}, {"placedWithoutPart": {"sgs/a": 2, "sgs/b": 2, "sgs/c": 1}})
    ck("a rise above the baseline is a rise", len(rises) == 1 and rises[0].startswith("sgs/a"))
    ck("a fall below the baseline is a fall, including a block that dropped out", len(falls) == 2)
    print(f"check-element-map-attributes: {ran - len(fails)}/{ran} self-test checks passed" + ("" if not fails else f"; FAILED: {', '.join(fails)}"))
    return 1 if fails else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--survey", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--write-baseline", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--db")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    blocks = load_blocks()
    baseline = load_baseline()
    db = a.db or framework_db_path()
    counts = placed_without_part(db)
    new, stale = map_problems(blocks, baseline)
    rises, falls = part_problems(counts, baseline) if counts is not None else ([], [])
    if a.write_baseline:
        if counts is not None:
            baseline["placedWithoutPart"] = dict(sorted(counts.items()))
        BASELINE.write_text(json.dumps(baseline, indent=1) + "\n", encoding="utf8")
        print(f"wrote {BASELINE.name}")
        return 0
    if a.survey:
        if a.json:
            print(json.dumps({"newUndeclared": new, "staleBaseline": stale, "placedWithoutPart": counts}, indent=1))
        else:
            print(f"map values naming no declared attribute (not excused): {len(new)}")
            for line in new:
                print(f"  {line}")
            print(f"stale baseline entries: {len(stale)}")
            print("placed settings without a part: " + ("no DB" if counts is None else f"{sum(counts.values())} in {len(counts)} blocks"))
        return 0
    problems = [f"new: {x}" for x in new] + [f"stale baseline entry: {x}" for x in stale] + [f"rise: {x}" for x in rises]
    if problems:
        print("check-element-map-attributes: FAIL")
        for p in problems:
            print(f"  {p}")
        return 1
    note = "" if counts is None else f"; placed-without-part counts at or below the baseline{' (' + str(len(falls)) + ' blocks fell: run --write-baseline)' if falls else ''}"
    print(f"check-element-map-attributes: OK{note}{'' if counts is not None else '; no framework DB, part counts skipped'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
