"""Gate: a setting the block has been measured to paint with MUST carry its CSS property and state.

The cloning route finds a setting by `block_attributes.css_property` (and `css_state`), so a setting whose paint is
proved in `setting_placements` but whose row lacks them is never written: the clone silently keeps the block's default.

Three rules, all read from the DB:

  property  the placements of a value setting, proved here or accepted as proved on a sibling block, name one CSS
            property between them, at least one is proved here, and `css_property` is NULL.
  state     the proved placements are all in a state (hover, checked, open ...) and `css_state` is NULL.
  chosen    the name says Selected, Chosen or Checked, `css_property` is set and `css_state` is NULL.

A value setting is one that is not boolean and whose role is not behaviour, content, text-content or identifier.

`data/placed-setting-css-baseline.json` lists the cases that existed when the gate was added. A case not on the list
fails. A listed case that is no longer a gap fails too, until `--shrink` removes it: the list only gets shorter. A new
setting that paints nothing a draft can state is added to it by hand, with a `reason`.

Fix a finding by declaring the setting on its element in `block.json` (`attrMap["css:<property>"]`, `states` or
`"state"` on the element), or in `extension-roster.json` / `attr-classification-overrides.json`, then reseed.

Usage:
    python scripts/check-placed-setting-css.py             # report
    python scripts/check-placed-setting-css.py --check     # gate: exit 1 on a new or stale case
    python scripts/check-placed-setting-css.py --shrink    # drop listed cases that are fixed; never adds
    python scripts/check-placed-setting-css.py --init      # write the list from the database; only when the file is absent
    python scripts/check-placed-setting-css.py --self-test
"""

from __future__ import annotations

import argparse
import collections
import json
import re
import sqlite3
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
BASELINE = SCRIPTS / "data" / "placed-setting-css-baseline.json"
sys.path.insert(0, str(SCRIPTS / "lib"))
from framework_db import framework_db_path  # noqa: E402

NOT_VALUE_ROLES = ("behaviour", "content", "text-content", "identifier")
CHOSEN_NAME = re.compile(r"(Selected|Chosen|Checked)(?![a-z])")


def find_gaps(attrs: dict, placements: dict, accepted: dict | None = None) -> set[tuple[str, str, str]]:
    """{(rule, block, setting)}. attrs: {(block, setting): (css_property, css_state, attr_type, role)}.
    placements: {(block, setting): [(props, state), ...]}, proved rows only.
    accepted: {(block, setting): {props}} of the rows accepted as proved on a sibling block: with more than one property
    between them and the proved rows, the setting has no one property to name."""
    gaps = set()
    for key, (prop, state, attr_type, role) in attrs.items():
        if attr_type == "boolean" or role in NOT_VALUE_ROLES:
            continue
        rows = placements.get(key) or []
        props = {p for row_props, _ in rows for p in row_props}
        states = {row_state or None for _, row_state in rows}
        if not prop and len(props | (accepted or {}).get(key, set())) == 1 and props and not next(iter(props)).startswith("--"):
            gaps.add(("property", *key))
        if not state and rows and None not in states:
            gaps.add(("state", *key))
        if not state and prop and CHOSEN_NAME.search(key[1]):
            gaps.add(("chosen", *key))
    return gaps


def read_db(path: str) -> tuple[dict, dict, dict]:
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        attrs = {
            (b, a): (prop, state, attr_type, role)
            for b, a, prop, state, attr_type, role in con.execute(
                "SELECT block_slug, attr_name, css_property, css_state, attr_type, role FROM block_attributes"
            )
        }
        placements = collections.defaultdict(list)
        for b, a, props, state in con.execute(
            "SELECT block_slug, setting, props, state FROM setting_placements WHERE unproved IS NULL"
        ):
            placements[(b, a)].append((json.loads(props), state))
        accepted = collections.defaultdict(set)
        for b, a, props in con.execute("SELECT block_slug, setting, props FROM setting_placements WHERE accepted IS NOT NULL"):
            accepted[(b, a)].update(json.loads(props))
    finally:
        con.close()
    return attrs, placements, accepted


def load_baseline(path: Path = BASELINE) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["cases"] if path.exists() else []


def key_of(case: dict) -> tuple[str, str, str]:
    return (case["rule"], case["block"], case["setting"])


def compare(gaps: set, baseline: list[dict], attrs: dict) -> tuple[list, list]:
    """(new, stale). A listed setting this database does not hold at all is neither: nothing was checked."""
    listed = {key_of(c) for c in baseline}
    return sorted(gaps - listed), sorted(k for k in listed - gaps if (k[1], k[2]) in attrs)


def write_baseline(cases: list[dict], path: Path = BASELINE) -> None:
    lines = ",\n".join("\t\t" + json.dumps(c) for c in sorted(cases, key=key_of))
    note = "Settings that lacked a CSS property or state when check-placed-setting-css.py was added. Only ever shorter; a hand-added case carries a reason."
    path.write_text('{\n\t"_note": %s,\n\t"cases": [\n%s\n\t]\n}\n' % (json.dumps(note), lines), encoding="utf-8", newline="\n")


def self_test() -> int:
    attrs = {
        ("x/a", "boxMargin"): (None, None, "object", "layout"),
        ("x/a", "hoverShadow"): ("box-shadow", None, "string", "visual"),
        ("x/a", "tileSelectedText"): ("color", None, "string", "color"),
        ("x/a", "showIt"): (None, None, "boolean", "layout"),
        ("x/a", "speed"): (None, None, "string", "behaviour"),
        ("x/a", "pair"): (None, None, "string", "layout"),
        ("x/a", "fine"): ("color", "hover", "string", "color"),
        ("x/a", "separator"): (None, None, "string", "text-content"),
    }
    placements = {
        ("x/a", "boxMargin"): [(["margin"], None)],
        ("x/a", "hoverShadow"): [(["box-shadow"], "hover")],
        ("x/a", "showIt"): [(["display"], None)],
        ("x/a", "speed"): [(["transition"], None)],
        ("x/a", "pair"): [(["width", "height"], None)],
        ("x/a", "fine"): [(["color"], "hover")],
        ("x/a", "separator"): [(["gap"], None)],
    }
    want = {("property", "x/a", "boxMargin"), ("state", "x/a", "hoverShadow"), ("chosen", "x/a", "tileSelectedText")}
    got = find_gaps(attrs, placements)
    assert got == want, got
    with_line = find_gaps(attrs, placements, {("x/a", "boxMargin"): {"border-color", "border-width"}, ("x/a", "fine"): {"margin"}})
    assert with_line == want - {("property", "x/a", "boxMargin")}, with_line
    base = [{"rule": "property", "block": "x/a", "setting": "boxMargin"}, {"rule": "property", "block": "x/a", "setting": "fine"},
            {"rule": "property", "block": "x/gone", "setting": "old"}]
    new, stale = compare(got, base, attrs)
    assert new == sorted(want - {("property", "x/a", "boxMargin")}), new
    assert stale == [("property", "x/a", "fine")], stale
    print("self-test ok")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="exit 1 on a new or stale case (gate mode)")
    parser.add_argument("--shrink", action="store_true", help="drop listed cases that are no longer gaps")
    parser.add_argument("--init", action="store_true", help="write the list of today's cases when no list exists")
    parser.add_argument("--self-test", action="store_true", help="run the detector's own assertions")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    attrs, placements, accepted = read_db(str(framework_db_path()))
    if not placements:
        print("check-placed-setting-css: NOT CHECKED, setting_placements is empty (reseed the database)")
        return 1 if args.check else 0
    gaps = find_gaps(attrs, placements, accepted)
    if args.init:
        if BASELINE.exists():
            print(f"check-placed-setting-css: {BASELINE.name} exists; delete it first to take the list again")
            return 1
        write_baseline([{"rule": r, "block": b, "setting": a} for r, b, a in gaps])
    baseline = load_baseline()
    new, stale = compare(gaps, baseline, attrs)
    if args.shrink:
        write_baseline([c for c in baseline if key_of(c) not in set(stale)])
        print(f"check-placed-setting-css: removed {len(stale)} fixed case(s)")
        stale = []
    for rule, block, setting in new:
        props = sorted({p for row_props, _ in placements.get((block, setting), []) for p in row_props})
        states = sorted({s for _, s in placements.get((block, setting), []) if s})
        print(f"  NEW {rule}: {block}.{setting} paints {props or 'not measured'}{' in ' + str(states) if states else ''}")
    for rule, block, setting in stale:
        print(f"  FIXED but still listed ({rule}): {block}.{setting} (run --shrink)")
    print(f"check-placed-setting-css: {len(gaps)} gap(s), {len(new)} new, {len(stale)} stale")
    return 1 if (args.check and (new or stale)) else 0


if __name__ == "__main__":
    raise SystemExit(main())
