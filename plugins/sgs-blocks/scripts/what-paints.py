#!/usr/bin/env python3
"""what-paints.py - which settings can paint a CSS property on a part of a block, from the framework database.

One answer from the three tables that each hold part of it, so a "this setting is missing" claim is checked in one place:
  setting_placements  where each setting paints: part, CSS properties, state (the block source scan's result)
  block_attributes    every setting of the block, with its recorded property and part where one is recorded
  motion_targets      the parts a motion or hover effect can be set on (sgsMotion)
It then lists the other blocks that paint the same property, because a look one block lacks is usually built on a sibling.
The database does not hold shared PHP helpers or scripts: see .claude/catalogues/helpers.md and tooling.md.

  python plugins/sgs-blocks/scripts/what-paints.py timeline --prop background --part connector
  python plugins/sgs-blocks/scripts/what-paints.py sgs/timeline --prop color --state hover
  python plugins/sgs-blocks/scripts/what-paints.py timeline                      # every part, setting and motion target
  python plugins/sgs-blocks/scripts/what-paints.py --prop overflow               # every block that paints it
  python plugins/sgs-blocks/scripts/what-paints.py --self-test

--prop and --part match as substrings (background finds background-color and background-image). --state takes a state
name (hover, focus, open, active, current, disabled) or `rest`. --all lifts the 15-block limit on the sibling list.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib.framework_db import framework_db_path  # noqa: E402

SIBLING_LIMIT = 15


def slug_of(block: str | None) -> str | None:
    if not block:
        return None
    return block if "/" in block else f"sgs/{block}"


def props_of(raw: str) -> list[str]:
    try:
        value = json.loads(raw or "[]")
    except json.JSONDecodeError:
        return [raw]
    return [str(p) for p in value] if isinstance(value, list) else [str(value)]


def state_hit(row_state: str, want: str | None) -> bool:
    if want is None:
        return True
    return (row_state or "") == ("" if want == "rest" else want)


def placements(con, block, prop, part, state):
    """[(block, setting, part, [props], state, kind)] of every placement that matches."""
    sql = "SELECT block_slug, setting, part, props, state, kind FROM setting_placements"
    args = []
    if block:
        sql += " WHERE block_slug = ?"
        args.append(block)
    out = []
    for b, setting, p, raw, st, kind in con.execute(sql, args):
        props = [x for x in props_of(raw) if not prop or prop in x]
        if not props or (part and part.lower() not in (p or "").lower()) or not state_hit(st, state):
            continue
        out.append((b, setting, p or "", props, st or "", kind or ""))
    return out


def attributes(con, block, prop, part, state):
    """Settings of the block from block_attributes: (recorded, unrecorded). Unrecorded rows have no property on file."""
    rows = con.execute(
        "SELECT attr_name, css_property, css_element, css_state, default_value FROM block_attributes WHERE block_slug = ? ORDER BY attr_name",
        (block,),
    ).fetchall()
    recorded, unrecorded = [], []
    for name, css_prop, element, css_state, default in rows:
        if css_prop:
            if (prop and prop not in css_prop) or (part and part.lower() not in (element or "").lower()) or not state_hit(css_state or "", state):
                continue
            recorded.append((name, css_prop, element or "", css_state or "", default))
        elif part and part.lower() in name.lower():
            unrecorded.append(name)
        elif prop and not part and prop.replace("-", "").lower() in name.lower():
            unrecorded.append(name)
    return recorded, unrecorded


def motion_targets(con, block, part):
    rows = con.execute("SELECT target, css_element, kind, label FROM motion_targets WHERE block_slug = ? ORDER BY target", (block,)).fetchall()
    return [r for r in rows if not part or part.lower() in (r[0] or "").lower() or part.lower() in (r[1] or "").lower()]


def report(con, block, prop, part, state, show_all=False) -> list[str]:
    out = []
    asked = " ".join(x for x in [block or "every block", f"property~{prop}" if prop else "", f"part~{part}" if part else "", f"state={state}" if state else ""] if x)
    out.append(f"what paints: {asked}")
    if block:
        known = con.execute("SELECT 1 FROM block_attributes WHERE block_slug = ? LIMIT 1", (block,)).fetchone()
        if not known:
            out.append(f"  no block named {block} in the database")
            return out
        placed = placements(con, block, prop, part, state)
        out.append(f"\n1. Where this block's settings paint ({len(placed)} placements)")
        grouped = {}
        for _, setting, p, props, st, kind in placed:
            grouped.setdefault((setting, p, st, kind), []).extend(props)
        for (setting, p, st, kind), props in sorted(grouped.items()):
            mark = "" if kind == "value" else "  (switched on by the setting, not its value)"
            out.append(f"   {setting:<38} part {p or 'ROOT':<22} state {st or 'rest':<8} {', '.join(sorted(set(props)))}{mark}")
        if not placed:
            out.append("   nothing recorded")
        recorded, unrecorded = attributes(con, block, prop, part, state)
        out.append(f"\n2. The block's settings table ({len(recorded)} with a matching property on file)")
        for name, css_prop, element, css_state, default in recorded:
            out.append(f"   {name:<38} part {element or '-':<22} state {css_state or 'rest':<8} {css_prop}   default {default!r}")
        if unrecorded:
            out.append(f"   named like the question but with no property on file: {', '.join(unrecorded)}")
        targets = motion_targets(con, block, part)
        out.append(f"\n3. Motion targets: hover and entrance values can be set on these through sgsMotion ({len(targets)})")
        for target, element, kind, label in targets:
            out.append(f"   {target:<22} {label or ''}  ({kind}, {element})")
        if not targets:
            out.append("   none" + (" for this part: a pseudo-element or an unlisted part cannot take motion" if part else ""))
    if prop:
        everywhere = placements(con, None, prop, part, state)
        by_block = {}
        for b, setting, p, props, st, kind in everywhere:
            if b != block and kind == "value":
                by_block.setdefault(b, set()).add(f"{setting}@{p or 'ROOT'}")
        for b, name, css_prop, element, css_state in con.execute("SELECT block_slug, attr_name, css_property, css_element, css_state FROM block_attributes WHERE css_property LIKE ?", (f"%{prop}%",)):
            if b != block and state_hit(css_state or "", state) and (not part or part.lower() in (element or "").lower()):
                by_block.setdefault(b, set()).add(f"{name}@{element or 'ROOT'}")
        out.append(f"\n4. Other blocks whose setting value paints it ({len(by_block)} blocks)")
        for b in sorted(by_block)[: None if show_all else SIBLING_LIMIT]:
            names = sorted(by_block[b])
            out.append(f"   {b:<28} {', '.join(names[:4])}{' ...' if len(names) > 4 else ''}")
        if len(by_block) > SIBLING_LIMIT and not show_all:
            out.append(f"   ... and {len(by_block) - SIBLING_LIMIT} more (--all)")
    out.append("\nNot in the database: shared PHP helpers and scripts (.claude/catalogues/helpers.md, tooling.md) and theme tokens (the client's theme-snapshot.json).")
    return out


def self_test() -> int:
    con = sqlite3.connect(":memory:")
    con.executescript(
        """
        CREATE TABLE setting_placements (block_slug, setting, part, props, state, tiers, kind, unproved, accepted, selector, setting_values, symbolic);
        CREATE TABLE block_attributes (block_slug, attr_name, css_property, css_element, css_state, default_value);
        CREATE TABLE motion_targets (block_slug, target, css_element, kind, label);
        INSERT INTO setting_placements VALUES ('sgs/row', 'lineTint', 'line', '["background-color"]', '', '[]', 'value', NULL, NULL, '', '[]', NULL);
        INSERT INTO setting_placements VALUES ('sgs/row', 'lineTintOver', 'line', '["background-color"]', 'hover', '[]', 'value', NULL, NULL, '', '[]', NULL);
        INSERT INTO setting_placements VALUES ('sgs/row', 'lineTint', 'ROOT', '["isolation"]', '', '[]', 'switched-on', NULL, NULL, '', '[]', NULL);
        INSERT INTO setting_placements VALUES ('sgs/steps', 'ruleShade', 'rule', '["background-color"]', '', '[]', 'value', NULL, NULL, '', '[]', NULL);
        INSERT INTO block_attributes VALUES ('sgs/row', 'lineTint', 'background-color', 'line', '', '');
        INSERT INTO block_attributes VALUES ('sgs/row', 'lineHidden', NULL, NULL, NULL, 'false');
        INSERT INTO block_attributes VALUES ('sgs/steps', 'ruleShade', 'background-color', 'rule', '', '');
        INSERT INTO block_attributes VALUES ('sgs/list', 'sideLineTint', 'background-color', 'side-line', '', '');
        INSERT INTO motion_targets VALUES ('sgs/row', 'dot', 'dot', 'part', 'Each dot');
        """
    )
    failures = []

    def expect(label, text, *, has=(), lacks=()):
        for needle in has:
            if needle not in text:
                failures.append(f"{label}: expected {needle!r}")
        for needle in lacks:
            if needle in text:
                failures.append(f"{label}: did not expect {needle!r}")

    by_prop = "\n".join(report(con, "sgs/row", "background", "line", None))
    expect("a setting is found by what it paints, not by its name", by_prop, has=("lineTint", "lineTintOver", "sgs/list", "sideLineTint@side-line"), lacks=("isolation", "sgs/steps"))
    no_part = "\n".join(report(con, "sgs/row", "background", None, None))
    expect("without a part every sibling that paints the property is listed", no_part, has=("sgs/steps", "ruleShade@rule", "sgs/list"))
    expect("a setting with no property on file is listed by its part word", by_prop, has=("no property on file: lineHidden",))
    expect("a part with no motion target says so", by_prop, has=("cannot take motion",))
    hover = "\n".join(report(con, "sgs/row", "background", "line", "hover"))
    expect("the state filter keeps only that state", hover, has=("lineTintOver",), lacks=("lineTint  ", "ruleShade"))
    rest = "\n".join(report(con, "sgs/row", "background", "line", "rest"))
    expect("rest leaves the hover placement out", rest, lacks=("lineTintOver",))
    none = "\n".join(report(con, "sgs/row", "letter-spacing", None, None))
    expect("a property nothing paints says so", none, has=("nothing recorded", "(0 blocks)"))
    unknown = "\n".join(report(con, "sgs/nope", "color", None, None))
    expect("an unknown block is named", unknown, has=("no block named sgs/nope",))
    whole = "\n".join(report(con, "sgs/row", None, None, None))
    expect("with no property every placement and target is listed", whole, has=("isolation", "switched on by the setting", "Each dot"))
    for failure in failures:
        print("FAIL", failure)
    print(f"self-test: {9 - len({f.split(':')[0] for f in failures})} of 9 cases pass")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Which settings can paint a CSS property on a part of a block.")
    parser.add_argument("block", nargs="?", help="block slug, with or without the sgs/ prefix")
    parser.add_argument("--prop", help="CSS property, matched as a substring")
    parser.add_argument("--part", help="part of the block, matched as a substring")
    parser.add_argument("--state", help="rest, hover, focus, open, active, current or disabled")
    parser.add_argument("--all", action="store_true", help="list every sibling block")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    if not args.block and not args.prop:
        parser.error("give a block, --prop, or both")
    db = framework_db_path()
    con = sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True)
    print("\n".join(report(con, slug_of(args.block), args.prop, args.part, args.state, args.all)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
