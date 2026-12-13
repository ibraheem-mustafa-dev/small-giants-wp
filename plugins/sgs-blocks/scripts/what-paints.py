#!/usr/bin/env python3
"""what-paints.py - which settings can paint a CSS property on a part of a block, from the framework database.

One answer from the three tables that each hold part of it, so a "this setting is missing" claim is checked in one place:
  setting_placements  where each setting paints: part, CSS properties, state (the block source scan's result)
  block_attributes    every setting of the block, with its recorded property and part where one is recorded
  motion_targets      the parts a motion or hover effect can be set on (sgsMotion)
It then lists the other blocks that paint the same property, because a look one block lacks is usually built on a sibling.
The database does not hold shared PHP helpers or scripts: see .claude/catalogues/helpers.md and tooling.md.
With --site <mirror> it also reports which of those settings a hand-finished local mirror actually saves: the value each
saved setting holds, how many blocks carry it and on which posts (read from the mirror's block comments, never written).

  python plugins/sgs-blocks/scripts/what-paints.py timeline --prop background --part connector
  python plugins/sgs-blocks/scripts/what-paints.py sgs/timeline --prop color --state hover
  python plugins/sgs-blocks/scripts/what-paints.py timeline                      # every part, setting and motion target
  python plugins/sgs-blocks/scripts/what-paints.py --prop overflow               # every block that paints it
  python plugins/sgs-blocks/scripts/what-paints.py mega-panel --prop box-shadow --site local-<mirror>   # what that mirror saves
  python plugins/sgs-blocks/scripts/what-paints.py business-info --site local-<mirror> --site-all       # every saved setting
  python plugins/sgs-blocks/scripts/what-paints.py --self-test

--prop and --part match as substrings (background finds background-color and background-image). --state takes a state
name (hover, focus, open, active, current, disabled) or `rest`. --all lifts the 15-block limit on the sibling list.

--site takes a local mirror (a folder under /var/www in WSL, listed in scripts/local-wp/README.md; the `local-` prefix may be left off). It needs
a block. The saved settings of the settings the lookup matched are listed; a setting matched only by a word of its name
(drawerCardShadow for box-shadow) is marked "by name". --site-all adds every other saved setting of the block. The mirror's
posts are exported read-only through the census's export-posts.php (WP-CLI in WSL) into E:/sgs-tmp/what-paints-cache/<site>/ and
reused while a one-second check (post count, newest edit, content length) says the posts are unchanged; --refresh forces a new export.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import sqlite3
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from lib.framework_db import framework_db_path  # noqa: E402

SIBLING_LIMIT = 15
CENSUS_DIR = HERE.parents[2] / "scripts" / "render-check" / "census"
CACHE_ROOT = "E:/sgs-tmp/what-paints-cache"
SHOWN_PAGES = 8
SHOWN_VALUES = 4
VALUE_WIDTH = 70
# Words of a CSS property that do not say which look it is: box-shadow is found by "shadow", border-top-color by "border".
GENERIC_WORDS = {"color", "colour", "width", "style", "image", "size", "top", "bottom", "left", "right", "inline", "block", "start", "end"}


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


# ---------------------------------------------------------------------------------------------------------------------
# --site: the settings a local mirror saves, read from its exported posts (the census's export-posts.php, read-only)
# ---------------------------------------------------------------------------------------------------------------------

def census_module(name: str, file: str):
    """Load a census script by file name (they are hyphenated, so not importable by name)."""
    if str(CENSUS_DIR) not in sys.path:
        sys.path.insert(0, str(CENSUS_DIR))
    spec = importlib.util.spec_from_file_location(name, CENSUS_DIR / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def mirror_name(site: str) -> str:
    return site if site.startswith("local-") else f"local-{site}"


def php_fingerprint(site: str) -> str:
    """The freshness line from posts-fingerprint.php (count|newest edit|content length); raises when the mirror cannot be read."""
    common = census_module("census_common", "census_common.py")
    code, out, err = common.run_php(site, str(CENSUS_DIR / "posts-fingerprint.php"))
    line = out.strip().splitlines()[-1] if out.strip() else ""
    if code or "|" not in line:
        raise RuntimeError(f"could not read {site}: {err.strip() or out.strip() or 'no output'}")
    return line


def php_export(site: str, path: Path) -> None:
    """Write every post of the mirror to `path` through export-posts.php (a SELECT, nothing is written to the site)."""
    common = census_module("census_common", "census_common.py")
    code, out, err = common.run_php(site, str(CENSUS_DIR / "export-posts.php"), [common.to_wsl(path)])
    if code or not path.exists():
        raise RuntimeError(f"export of {site} failed: {err.strip() or out.strip() or 'no output'}")


def load_site_posts(site: str, refresh: bool = False, cache_root: str = CACHE_ROOT, fingerprint=php_fingerprint, export=php_export):
    """(posts, how) for a mirror. The cached export is reused while its fingerprint matches the mirror's now."""
    if not re.fullmatch(r"local-[A-Za-z0-9._-]+", site):
        raise RuntimeError("--site must be a local mirror (local-<name>)")
    folder = Path(cache_root) / site
    raw, stamp = folder / "posts-raw.json", folder / "fingerprint.txt"
    now = fingerprint(site)
    if not refresh and raw.exists() and stamp.exists() and stamp.read_text(encoding="utf-8").strip() == now:
        return json.loads(raw.read_text(encoding="utf-8")), "cached export"
    folder.mkdir(parents=True, exist_ok=True)
    fresh = folder / "posts-raw.new.json"
    export(site, fresh)
    os.replace(fresh, raw)
    stamp.write_text(now + "\n", encoding="utf-8")
    return json.loads(raw.read_text(encoding="utf-8")), "fresh export"


def post_label(post: dict) -> str:
    kind = post.get("post_type", "")
    if kind in ("page", "post"):
        return str(post["ID"])
    return f"{kind}:{post.get('post_name') or ''}#{post['ID']}"


def saved_settings(posts: list, block: str) -> dict:
    """{setting: {"values": Counter of shown values, "blocks": n, "posts": {id: label}}} for every block of this type in the posts."""
    parse_blocks = census_module("parse_custom_css", "parse-custom-css.py").parse_blocks
    found: dict = {}
    for post in posts:
        content = post.get("post_content") or ""
        if f"wp:{block}" not in content:
            continue
        for node in parse_blocks(content):
            if node["name"] != block:
                continue
            for setting, value in node["attrs"].items():
                if setting == "__parse_error__":
                    continue
                entry = found.setdefault(setting, {"values": Counter(), "blocks": 0, "posts": {}})
                entry["blocks"] += 1
                entry["values"][shown_value(value)] += 1
                entry["posts"][int(post["ID"])] = post_label(post)
    return found


def shown_value(value) -> str:
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    text = text if len(text) <= VALUE_WIDTH else text[: VALUE_WIDTH - 3] + "..."
    return f'"{text}"' if isinstance(value, str) else text


def name_hint(prop: str | None) -> str | None:
    """The word of a property that finds settings by name: shadow for box-shadow, radius for border-radius."""
    if not prop:
        return None
    words = [w for w in prop.lower().split("-") if w]
    pick = [w for w in words if w not in GENERIC_WORDS]
    return (pick or words or [None])[-1]


def matched_settings(con, block, prop, part, state) -> set:
    """Names of the block's settings the lookup matched: placements, recorded and unrecorded attribute rows."""
    names = {setting for _, setting, *_ in placements(con, block, prop, part, state)}
    recorded, unrecorded = attributes(con, block, prop, part, state)
    names.update(name for name, *_ in recorded)
    names.update(unrecorded)
    return names


def saved_lines(con, site, posts, how, block, prop, part, state, site_all=False) -> list[str]:
    """The `saved on <site>` section: the matched settings the mirror saves, with values, block counts and posts."""
    saved = saved_settings(posts, block)
    unfiltered = not (prop or part or state)
    matched = set(saved) if unfiltered else matched_settings(con, block, prop, part, state)
    hint = name_hint(prop) if not (part or state) else None
    by_name = {s for s in saved if s not in matched and hint and hint in s.lower()}
    shown = sorted(s for s in saved if s in matched or s in by_name)
    known = {row[0] for row in con.execute("SELECT attr_name FROM block_attributes WHERE block_slug = ?", (block,))}
    out = [f"\n5. Saved on {site} ({how}; {len(posts)} posts read)"]

    def line(setting: str, tag: str = "") -> str:
        entry = saved[setting]
        ids = sorted(entry["posts"])
        pages = ", ".join(entry["posts"][i] for i in ids[:SHOWN_PAGES]) + (f" and {len(ids) - SHOWN_PAGES} more" if len(ids) > SHOWN_PAGES else "")
        common = entry["values"].most_common(SHOWN_VALUES)
        counted = any(n > 1 for _, n in common)
        values = ", ".join(f"{v} x{n}" if counted else v for v, n in common)
        if len(entry["values"]) > SHOWN_VALUES:
            values += f", and {len(entry['values']) - SHOWN_VALUES} more values"
        plural = "block" if entry["blocks"] == 1 else "blocks"
        return f"   saved on {site}: {setting} on {entry['blocks']} {plural} (pages {pages}), values {values}{tag}"

    for setting in shown:
        out.append(line(setting, "  (by name)" if setting in by_name else ""))
    if not shown:
        out.append(f"   none of the matched settings is saved on {site}" if saved else f"   no setting of a {block} block is saved on {site}")
    unsaved = sorted(matched - set(saved))
    if unsaved and not unfiltered:
        out.append(f"   matched but not saved on {site}: {', '.join(unsaved[:12])}{' ...' if len(unsaved) > 12 else ''}")
    rest = sorted(s for s in saved if s not in shown)
    if site_all and rest:
        out.append(f"   the block's other saved settings ({len(rest)}):")
        for setting in rest:
            out.append(line(setting, "" if setting in known else "  (not in the settings table)").replace("   saved on", "     saved on", 1))
    elif rest:
        out.append(f"   {len(rest)} other saved settings of this block not shown (--site-all)")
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
    cases = []

    def expect(label, text, *, has=(), lacks=()):
        cases.append(label)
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
    failures.extend(self_test_site(con, expect))
    for failure in failures:
        print("FAIL", failure)
    print(f"self-test: {len(cases) - len({f.split(':')[0] for f in failures})} of {len(cases)} cases pass")
    return 1 if failures else 0


def self_test_site(con, expect) -> list[str]:
    """--site with a stubbed export: no WSL, no mirror. Fails when the join of saved attributes to the lookup breaks."""
    import tempfile

    failures: list[str] = []
    con.executescript(
        """
        INSERT INTO setting_placements VALUES ('sgs/row', 'lineShadow', 'line', '["box-shadow"]', '', '[]', 'value', NULL, NULL, '', '[]', NULL);
        INSERT INTO block_attributes VALUES ('sgs/row', 'lineShadow', 'box-shadow', 'line', '', '');
        INSERT INTO block_attributes VALUES ('sgs/row', 'cardShadow', NULL, NULL, NULL, '');
        INSERT INTO block_attributes VALUES ('sgs/row', 'gap', NULL, NULL, NULL, '');
        """
    )

    def block(name, attrs):
        return f"<!-- wp:{name} {json.dumps(attrs)} -->\n<div></div>\n<!-- /wp:{name} -->"

    posts = [
        {"ID": 812, "post_type": "page", "post_name": "a", "post_content": block("sgs/row", {"lineShadow": "0 1px 2px", "cardShadow": "md", "gap": "20px"})},
        {"ID": 815, "post_type": "page", "post_name": "b", "post_content": block("sgs/row", {"lineShadow": "0 1px 2px"}) + block("sgs/row", {"lineShadow": "none", "legacyThing": True})},
        {"ID": 900, "post_type": "wp_template_part", "post_name": "footer", "post_content": block("sgs/other", {"lineShadow": "elsewhere"}) + block("sgs/row", {"gap": "8px"})},
    ]

    def report_site(prop, part=None, state=None, site_all=False):
        return "\n".join(saved_lines(con, "local-test", posts, "stub", "sgs/row", prop, part, state, site_all))

    out = report_site("box-shadow")
    expect("site: a matched setting is joined to its saved values, blocks and pages", out,
           has=('saved on local-test: lineShadow on 3 blocks (pages 812, 815), values "0 1px 2px" x2, "none" x1',), lacks=("elsewhere", "legacyThing", '"none" x1  (by name)'))
    expect("site: a setting found only by a word of its name is marked", out, has=("cardShadow on 1 block (pages 812), values \"md\"  (by name)",))
    expect("site: a saved setting the property does not match stays out unless --site-all", out, lacks=("gap on",))
    expect("site: the hidden count points at --site-all", out, has=("2 other saved settings of this block not shown (--site-all)",))
    every = report_site("box-shadow", site_all=True)
    expect("site: --site-all adds the others, template parts by type and name, unknown settings flagged", every,
           has=("gap on 2 blocks (pages 812, wp_template_part:footer#900)", "legacyThing on 1 block (pages 815)", "(not in the settings table)"))
    nothing = report_site("letter-spacing")
    expect("site: a property no saved setting matches says so and lists nothing", nothing, has=("none of the matched settings is saved on local-test",), lacks=("lineShadow on",))
    hover = report_site("box-shadow", state="hover")
    expect("site: the state filter narrows the saved list too", hover, lacks=("lineShadow on",))
    all_none = report_site(None)
    expect("site: with no property every saved setting of the block is listed", all_none, has=("lineShadow on 3 blocks", "gap on 2 blocks", "legacyThing on 1 block"))
    posts_of_other = "\n".join(saved_lines(con, "local-test", posts, "stub", "sgs/nope", "box-shadow", None, None))
    expect("site: a block the mirror does not save says so", posts_of_other, has=("no setting of a sgs/nope block is saved",))

    with tempfile.TemporaryDirectory() as tmp:
        calls = []

        def export(site, path):
            calls.append(site)
            Path(path).write_text(json.dumps(posts), encoding="utf-8")

        first, how1 = load_site_posts("local-test", cache_root=tmp, fingerprint=lambda s: "3|2026-01-01|100", export=export)
        again, how2 = load_site_posts("local-test", cache_root=tmp, fingerprint=lambda s: "3|2026-01-01|100", export=export)
        changed, how3 = load_site_posts("local-test", cache_root=tmp, fingerprint=lambda s: "3|2026-02-02|140", export=export)
        forced, how4 = load_site_posts("local-test", refresh=True, cache_root=tmp, fingerprint=lambda s: "3|2026-02-02|140", export=export)
        expect("site: the first call exports, an unchanged mirror reuses the cache, a changed fingerprint or --refresh exports again",
               f"{how1}|{how2}|{how3}|{how4}|{len(calls)}|{len(first)}", has=("fresh export|cached export|fresh export|fresh export|3|3",))
    return failures


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Which settings can paint a CSS property on a part of a block.")
    parser.add_argument("block", nargs="?", help="block slug, with or without the sgs/ prefix")
    parser.add_argument("--prop", help="CSS property, matched as a substring")
    parser.add_argument("--part", help="part of the block, matched as a substring")
    parser.add_argument("--state", help="rest, hover, focus, open, active, current or disabled")
    parser.add_argument("--all", action="store_true", help="list every sibling block")
    parser.add_argument("--site", help="a local mirror (local-<name>, see scripts/local-wp/README.md): add what its posts save for this block")
    parser.add_argument("--site-all", action="store_true", help="with --site, list every saved setting of the block, not only the matched ones")
    parser.add_argument("--refresh", action="store_true", help="with --site, export the mirror again instead of reusing the cache")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    if not args.block and not args.prop:
        parser.error("give a block, --prop, or both")
    if (args.site or args.site_all or args.refresh) and not (args.site and args.block):
        parser.error("--site-all and --refresh need --site, and --site needs a block")
    db = framework_db_path()
    con = sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True)
    block = slug_of(args.block)
    lines = report(con, block, args.prop, args.part, args.state, args.all)
    if args.site and any("no block named" in line for line in lines):
        print("\n".join(lines))
        return 0
    if args.site:
        site = mirror_name(args.site)
        try:
            posts, how = load_site_posts(site, args.refresh)
        except RuntimeError as error:
            print("\n".join(lines))
            print(f"\n5. Saved on {site}: not available. {error}")
            return 1
        footer = lines.pop()
        lines += saved_lines(con, site, posts, how, block, args.prop, args.part, args.state, args.site_all) + [footer]
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
