#!/usr/bin/env python3
"""Gate: every font setting a block offers is painted by the shared typography helper, so a weight is never settable where a family is not.

THE RULE (Bean, 2026-12-16, board card R258). Every font setting runs through `sgs_typography_css_rule()` (render) and
`TypographyControls` (editor), which offer the family, weight, size, line height, letter spacing, style, case and decoration
as one group. There is then no block where a font weight can be set but a font family cannot. Two ways a block breaks it:

CHECK 1, family not placed. A typography group is a prefix P whose block.json declares attributes `P<Member>` for the members
FontFamily, FontWeight, FontSize, LineHeight, LetterSpacing, FontStyle, TextTransform, TextDecoration (the root group has no
prefix: `fontSize`, `fontFamily`). A group whose weight or size is PLACED (the block's setting record
`scripts/data/setting-records/<block>.json` holds an entry for it, so the cloning route can pair a draft element with it) while
its declared family has no entry is a finding: a draft's family can never reach the setting. The record files are read, never
the framework DB, so the check is right before the DB is reseeded. A group with a weight or size and NO family attribute at all
is the same gap one step earlier; `--survey` counts those (the backlog of blocks that never offered a family) and `--check` does
not fail on them, because clearing them is a block-by-block job, not a regression.

CHECK 2, font painted outside the helper. A PHP file other than `includes/helpers-typography.php` that passes a group's own
`<prefix>FontFamily` or `<prefix>FontWeight` attribute to `sgs_font_family_sanitise()` / `sgs_font_weight_value()` paints that
group by hand, so it skips the helper's one shape (units, tiers, the inherit rules) and the group's other members. A state's weight
(`...FontWeightHover`, `...FontWeightCompleted`: the name continues past `FontWeight`) is not a group of its own and is not read.
A call that reads the attribute through a computed key counts too (it paints a group whose name the scan cannot read). Each fault still on main is listed in `scripts/data/typography-helper-accepted.json` with its reason; the list only shrinks: an
entry the scan no longer finds fails the gate, so a fixed block leaves the list in the same commit.

CHECK 3, group not whole (Bean, 2026-12-22). A group whose block.json declares `P` + `FontSize` also declares every member of
`SET_MEMBERS` (family, weight, line height, letter spacing, case), so a draft that states one of them has a setting to hold it.
It reads block.json only. A group that is not a text look of its own (a state's size, such as a floated label) is listed in
the accepted file's `incomplete` list with its reason; an entry whose group became whole or went fails the gate.

Run from plugins/sgs-blocks:
  python scripts/check-typography-helper-owns-font.py --survey [--json]
  python scripts/check-typography-helper-owns-font.py --check      # exit 1 on a finding or a stale accepted entry
  python scripts/check-typography-helper-owns-font.py --self-test
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent
BLOCKS_DIR = PLUGIN / "src" / "blocks"
INCLUDES_DIR = PLUGIN / "includes"
RECORDS_DIR = HERE / "data" / "setting-records"
ACCEPTED = HERE / "data" / "typography-helper-accepted.json"
HELPER_FILE = INCLUDES_DIR / "helpers-typography.php"
# The two definitions of the sanitisers themselves: they are the helper's own parts, not callers.
DEFINITION_FILES = {HELPER_FILE, INCLUDES_DIR / "helpers-css-safety.php"}

MEMBERS = (
    "FontFamily", "FontWeight", "FontSize", "LineHeight", "LetterSpacing",
    "FontStyle", "TextTransform", "TextDecoration",
)
# The members CHECK 3 requires of every group that offers a size.
SET_MEMBERS = ("FontFamily", "FontWeight", "LineHeight", "LetterSpacing", "TextTransform")
SANITISER_CALL = re.compile(r"\bsgs_(font_family_sanitise|font_weight_value)\s*\(")
ATTR_LITERAL = re.compile(r"""['"]([A-Za-z][A-Za-z0-9_]*)['"]""")
COMPUTED_KEY = re.compile(r"\$\w+\s*\[\s*\$")
FONT_ATTR = re.compile(r"^(?P<prefix>[A-Za-z0-9_]*?)[Ff]ont(?P<member>Family|Weight)(?P<tail>[A-Za-z0-9_]*)$")


def group_key(prefix: str, member: str) -> str:
    """The attribute name of a group's member: `P` + `FontWeight`, or `fontWeight` for the root group."""
    return prefix + member if prefix else member[0].lower() + member[1:]


def groups_of(attrs: set[str]) -> dict[str, set[str]]:
    """Prefix -> the members that block declares. The root group's prefix is ''."""
    groups: dict[str, set[str]] = {}
    for name in attrs:
        for member in MEMBERS:
            if name == member[0].lower() + member[1:]:
                groups.setdefault("", set()).add(member)
            elif name.endswith(member) and len(name) > len(member):
                groups.setdefault(name[: -len(member)], set()).add(member)
    return groups


def family_findings(attrs: set[str], placed: set[str]) -> tuple[list[dict], list[dict]]:
    """(gaps, undeclared). A gap: weight or size placed, family declared, family not placed.
    An undeclared: weight or size placed and the block declares no family for the group at all."""
    gaps: list[dict] = []
    undeclared: list[dict] = []
    for prefix, members in sorted(groups_of(attrs).items()):
        painted = [m for m in ("FontWeight", "FontSize") if m in members and group_key(prefix, m) in placed]
        if not painted:
            continue
        family = group_key(prefix, "FontFamily")
        if "FontFamily" not in members:
            undeclared.append({"prefix": prefix, "placed": painted})
        elif family not in placed:
            gaps.append({"prefix": prefix, "placed": painted, "family": family})
    return gaps, undeclared


def incomplete_groups(attrs: set[str]) -> list[dict]:
    """The groups that declare a size and not every member of SET_MEMBERS."""
    out = []
    for prefix, members in sorted(groups_of(attrs).items()):
        if "FontSize" not in members:
            continue
        missing = [m for m in SET_MEMBERS if m not in members]
        if missing:
            out.append({"prefix": prefix, "missing": missing})
    return out


def incomplete_verdict(found: list[dict], accepted: list[dict]) -> tuple[list[dict], list[dict]]:
    """(unaccepted incomplete groups, stale accepted entries). An entry is keyed by block and prefix."""
    keys = {(e["block"], e["prefix"]) for e in accepted}
    seen = {(f["block"], f["prefix"]) for f in found}
    return (
        [f for f in found if (f["block"], f["prefix"]) not in keys],
        [e for e in accepted if (e["block"], e["prefix"]) not in seen],
    )


def scan_incomplete() -> list[dict]:
    out = []
    for block_json in sorted(BLOCKS_DIR.glob("*/block.json")):
        attrs = set(json.loads(block_json.read_text(encoding="utf-8")).get("attributes", {}))
        out += [{"block": block_json.parent.name, **g} for g in incomplete_groups(attrs)]
    return out


def load_incomplete(path: Path = ACCEPTED) -> list[dict]:
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8")).get("incomplete", [])


def call_argument(text: str, open_paren: int) -> str:
    """The text between a call's parentheses (balanced), or '' when the call never closes."""
    depth = 0
    for i in range(open_paren, len(text)):
        if text[i] == "(":
            depth += 1
        elif text[i] == ")":
            depth -= 1
            if 0 == depth:
                return text[open_paren + 1 : i]
    return ""


def outside_helper_attrs(php: str) -> list[str]:
    """The `<prefix>FontFamily` / `<prefix>FontWeight` attributes a PHP text hands to a sanitiser, each once.
    A literal that continues past the member (a state's weight) is skipped; an attribute read through a computed key
    (`$attributes[ $part['family'] ]`) is reported as `<computed key>`, because the attribute it paints cannot be named;
    any other argument with no literal (a plain variable) is not resolved."""
    found: list[str] = []
    for m in SANITISER_CALL.finditer(php):
        arg = call_argument(php, m.end() - 1)
        literals = [(lit, FONT_ATTR.match(lit)) for lit in ATTR_LITERAL.findall(arg)]
        if COMPUTED_KEY.search(arg) and not any(fm for _, fm in literals) and "<computed key>" not in found:
            found.append("<computed key>")
        for lit, fm in literals:
            if fm and not fm.group("tail") and lit not in found:
                found.append(lit)
    return found


def php_files() -> list[Path]:
    files = list(INCLUDES_DIR.rglob("*.php")) + list(BLOCKS_DIR.rglob("*.php"))
    return sorted(f for f in files if f not in DEFINITION_FILES)


def rel(path: Path) -> str:
    return path.relative_to(PLUGIN).as_posix()


def scan_outside_helper() -> list[dict]:
    out = []
    for f in php_files():
        for attr in outside_helper_attrs(f.read_text(encoding="utf-8", errors="ignore")):
            out.append({"file": rel(f), "attribute": attr})
    return out


def load_accepted(path: Path = ACCEPTED) -> list[dict]:
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8")).get("accepted", [])


def accepted_verdict(found: list[dict], accepted: list[dict]) -> tuple[list[dict], list[dict]]:
    """(unaccepted findings, stale accepted entries)."""
    keys = {(e["file"], e["attribute"]) for e in accepted}
    seen = {(f["file"], f["attribute"]) for f in found}
    new = [f for f in found if (f["file"], f["attribute"]) not in keys]
    stale = [e for e in accepted if (e["file"], e["attribute"]) not in seen]
    return new, stale


def survey() -> dict:
    gaps_by_block: dict[str, list[dict]] = {}
    undeclared_by_block: dict[str, list[dict]] = {}
    for rec_path in sorted(RECORDS_DIR.glob("*.json")):
        record = json.loads(rec_path.read_text(encoding="utf-8"))
        slug = record["block"].split("/", 1)[1]
        block_json = BLOCKS_DIR / slug / "block.json"
        if not block_json.is_file():
            continue
        attrs = set(json.loads(block_json.read_text(encoding="utf-8")).get("attributes", {}))
        placed = {e["setting"] for e in record["entries"]}
        gaps, undeclared = family_findings(attrs, placed)
        if gaps:
            gaps_by_block[slug] = gaps
        if undeclared:
            undeclared_by_block[slug] = undeclared
    found = scan_outside_helper()
    new, stale = accepted_verdict(found, load_accepted())
    incomplete, stale_incomplete = incomplete_verdict(scan_incomplete(), load_incomplete())
    return {
        "incomplete": incomplete,
        "stale_incomplete": stale_incomplete,
        "family_not_placed": gaps_by_block,
        "no_family_attribute": undeclared_by_block,
        "outside_helper": new,
        "stale_accepted": stale,
        "accepted_outside_helper": len(found) - len(new),
    }


def report(result: dict) -> None:
    for slug, gaps in result["family_not_placed"].items():
        for g in gaps:
            print(f"sgs/{slug}: group '{g['prefix']}' places {', '.join(g['placed'])} but not {g['family']}")
    for f in result["outside_helper"]:
        print(f"{f['file']}: paints {f['attribute']} by hand (use sgs_typography_css_rule)")
    for e in result["stale_accepted"]:
        print(f"{ACCEPTED.name}: {e['file']} {e['attribute']} is no longer found; remove the entry")
    for g in result["incomplete"]:
        print(f"sgs/{g['block']}: group '{g['prefix']}' offers a size but not {', '.join(g['missing'])}")
    for e in result["stale_incomplete"]:
        print(f"{ACCEPTED.name}: sgs/{e['block']} group '{e['prefix']}' is no longer incomplete; remove the entry")
    print(f"{len(result['incomplete'])} group(s) with a size and not the whole set; {len(result['stale_incomplete'])} stale accepted group(s).")
    groups = sum(len(v) for v in result["no_family_attribute"].values())
    print(
        f"{sum(len(v) for v in result['family_not_placed'].values())} group(s) with a weight or size placed and the family not; "
        f"{len(result['outside_helper'])} font attribute(s) painted outside the helper "
        f"({result['accepted_outside_helper']} more accepted with a reason); {len(result['stale_accepted'])} stale accepted entr(ies)."
    )
    print(f"note: {groups} group(s) in {len(result['no_family_attribute'])} block(s) place a weight or size and declare no family attribute (survey only).")


def self_test() -> int:
    ok = True

    def expect(name: str, cond: bool) -> None:
        nonlocal ok
        print(("PASS " if cond else "FAIL ") + name)
        ok = ok and cond

    attrs = {"priceFontWeight", "priceFontFamily", "priceFontSize", "badgeFontWeight", "badgeFontFamily"}
    # Check 1: the planted failure, a placed weight with an unplaced family.
    gaps, undeclared = family_findings(attrs, {"priceFontWeight", "priceFontSize"})
    expect("a placed weight with an unplaced family is found", [g["prefix"] for g in gaps] == ["price"] and not undeclared)
    gaps, _ = family_findings(attrs, {"priceFontSize", "priceFontFamily"})
    expect("a placed size with a placed family is clean", gaps == [])
    gaps, _ = family_findings(attrs, {"priceFontFamily"})
    expect("a placed family alone is clean", gaps == [])
    gaps, _ = family_findings(attrs, {"badgeFontWeight"})
    expect("a second group is judged on its own placements", [g["prefix"] for g in gaps] == ["badge"])
    gaps, _ = family_findings(attrs, set())
    expect("nothing placed is clean", gaps == [])
    gaps, undeclared = family_findings({"labelFontWeight", "labelFontSize"}, {"labelFontWeight"})
    expect("a group with no family attribute is counted, not a gap", gaps == [] and [u["prefix"] for u in undeclared] == ["label"])
    gaps, _ = family_findings({"fontWeight", "fontFamily"}, {"fontWeight"})
    expect("the root group is read by its lower-case names", [g["prefix"] for g in gaps] == [""])
    expect("a prefix containing a member name does not split a group", "FontSize" not in groups_of({"titleFontSizeUnit"}).get("title", set()))
    # Check 2: the planted hand-rolled family and weight, and the exemptions.
    php = "$d .= 'font-family:' . sgs_font_family_sanitise( $attributes['drawerCardTagFontFamily'] ?? '' );"
    expect("a hand-painted family attribute is found", outside_helper_attrs(php) == ["drawerCardTagFontFamily"])
    php = "$w = sgs_font_weight_value( $attributes['itemQtyFontWeight'] ?? '' );"
    expect("a hand-painted weight attribute is found", outside_helper_attrs(php) == ["itemQtyFontWeight"])
    php = "$w = sgs_font_weight_value( $attributes[ $prefix . 'FontWeightHover' ] ?? '' );"
    expect("a state's weight is not a group", outside_helper_attrs(php) == [])
    php = "$w = sgs_font_weight_value( $attributes['stepLabelFontWeightCompleted'] ?? '' );"
    expect("a named state's weight is not a group", outside_helper_attrs(php) == [])
    php = "$w = sgs_font_weight_value( $font_weight ); $x = sgs_typography_css_rule( $attributes, 'title', '.a' );"
    expect("an argument with no literal is not resolved, and the helper call is not a sanitiser call", outside_helper_attrs(php) == [])
    php = "$d = sgs_font_family_sanitise( $attributes[ $part['family'] ] ?? '' );"
    expect("a computed attribute key is found", outside_helper_attrs(php) == ["<computed key>"])
    php = "$f = sgs_font_family_sanitise( $a['fontFamily'] );"
    expect("the root group's family is found", outside_helper_attrs(php) == ["fontFamily"])
    # The accepted list shrinks only.
    found = [{"file": "includes/a.php", "attribute": "xFontFamily"}]
    new, stale = accepted_verdict(found, [])
    expect("an unaccepted finding fails", len(new) == 1 and not stale)
    new, stale = accepted_verdict(found, [{"file": "includes/a.php", "attribute": "xFontFamily", "reason": "r"}])
    expect("an accepted finding passes", not new and not stale)
    new, stale = accepted_verdict([], [{"file": "includes/a.php", "attribute": "xFontFamily", "reason": "r"}])
    expect("an accepted entry the scan no longer finds is stale", not new and len(stale) == 1)
    # Check 3: a size without the rest is found, a whole group is not, and the accepted list shrinks only.
    whole = {"aFontSize"} | {"a" + m for m in SET_MEMBERS}
    expect("a whole group is clean", incomplete_groups(whole) == [])
    got = incomplete_groups(whole - {"aLineHeight"} | {"bFontSize", "bFontWeight"})
    expect("a missing member is named per group", [(g["prefix"], g["missing"]) for g in got] == [("a", ["LineHeight"]), ("b", ["FontFamily", "LineHeight", "LetterSpacing", "TextTransform"])])
    expect("a group with no size is not judged", incomplete_groups({"cFontWeight"}) == [])
    expect("the root group is read", [g["prefix"] for g in incomplete_groups({"fontSize"})] == [""])
    found = [{"block": "x", "prefix": "a", "missing": ["LineHeight"]}]
    expect("an unaccepted group fails", len(incomplete_verdict(found, [])[0]) == 1)
    expect("an accepted group passes", incomplete_verdict(found, [{"block": "x", "prefix": "a"}]) == ([], []))
    expect("an accepted group that became whole is stale", len(incomplete_verdict([], [{"block": "x", "prefix": "a"}])[1]) == 1)
    return 0 if ok else 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--survey", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if not (args.survey or args.check):
        ap.print_help()
        return 2
    result = survey()
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        report(result)
    if args.check and (result["family_not_placed"] or result["outside_helper"] or result["stale_accepted"]
                       or result["incomplete"] or result["stale_incomplete"]):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
