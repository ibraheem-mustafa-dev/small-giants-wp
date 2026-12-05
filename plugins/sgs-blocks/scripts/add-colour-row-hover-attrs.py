#!/usr/bin/env python3
"""Colour-row hover attributes: give every row the survey lists its `<base>Hover` attribute and manifest entry, by text edit.

For each finding of survey-colour-row-hover.py (a textRow / fillRow with only a resting colour, for an element that reacts to the
pointer) this adds, to the block's block.json:
  1. `attributes.<base>Hover`: type string, default "" (the shape of every other hover attribute), described from the part it paints;
  2. `supports.sgs.elements.<el>.states.hover.attrMap[<css property>] = <base>Hover`, through border-settings/map_hover.py (the
     framework DB reads the hover attribute's element and property from it). A base that no element's attrMap holds is reported
     (`no-base`) for a hand edit: the hover attribute is still added.
The row's `hover` prop and the paint are per-block design and stay by hand (the survey keeps listing the row until its `hover` prop
is passed). Edits are text insertions, never a re-serialise, so the rest of each file is byte-identical; line endings are kept.

Usage (from plugins/sgs-blocks): python scripts/add-colour-row-hover-attrs.py [--write]
       python scripts/add-colour-row-hover-attrs.py --self-test
Without --write it only prints what it would do. Exit 1 when a base attribute is missing from block.json.
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


survey_mod = load("survey_colour_row_hover", HERE / "survey-colour-row-hover.py")
map_hover = load("map_hover", HERE / "border-settings" / "map_hover.py")


def hover_name(base):
    return base + "Hover"


def add_attribute(text, base, part):
    """(new_text, status): ok, already or no-base. Inserts the hover attribute right after the base attribute's entry."""
    data = json.loads(text)
    attrs = data.get("attributes", {})
    hover = hover_name(base)
    if hover in attrs:
        return text, "already"
    if base not in attrs:
        return text, "no-base"
    top = re.search(r'\n([ \t]+)"attributes": \{\n', text)
    start = top.end() - 2
    end = map_hover.match_brace(text, start)
    m = re.compile(r'\n([ \t]+)"%s": \{' % re.escape(base)).search(text, start, end)
    ind = m.group(1)
    ks = text.index("{", m.start() + 1 + len(ind))
    ke = map_hover.match_brace(text, ks)
    unit = ind[: len(ind) // 2] if ind.startswith("  ") else "\t"
    desc = "The colour of %s on hover and keyboard focus. Empty keeps the resting colour (%s)." % (part, base)
    entry = (',\n%s"%s": {\n%s%s"type": "string",\n%s%s"default": "",\n%s%s"description": %s\n%s}'
             % (ind, hover, ind, unit, ind, unit, ind, unit, json.dumps(desc), ind))
    new = text[: ke + 1] + entry + text[ke + 1:]
    json.loads(new)
    return new, "ok"


def plan():
    return [(f["block"].split("/")[1], f["base"], f["part"]) for f in survey_mod.survey()["findings"]]


def run(write):
    bad = 0
    by_block = {}
    for block, base, part in plan():
        by_block.setdefault(block, []).append((base, part))
    for block, rows in by_block.items():
        p = PLUGIN / "src" / "blocks" / block / "block.json"
        raw = p.read_bytes().decode("utf8")
        crlf = "\r\n" in raw
        text = raw.replace("\r\n", "\n")
        for base, part in rows:
            text, st = add_attribute(text, base, part)
            text, mst, detail = map_hover.map_one(text, hover_name(base))
            print("%s %s: attribute %s; manifest %s %s" % (block, hover_name(base), st, mst, detail))
            if st == "no-base":
                bad += 1
        if write:
            p.write_bytes((text.replace("\n", "\r\n") if crlf else text).encode("utf8"))
    return 1 if bad else 0


def self_test():
    src = ('{\n\t"name": "sgs/x",\n\t"supports": {\n\t\t"sgs": {\n\t\t\t"elements": {\n\t\t\t\t"card": {\n\t\t\t\t\t"attrMap": {\n'
           '\t\t\t\t\t\t"css:background-color": "cardBg"\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t},\n\t"attributes": {\n'
           '\t\t"cardBg": {\n\t\t\t"type": "string",\n\t\t\t"default": ""\n\t\t},\n\t\t"other": {\n\t\t\t"type": "string"\n\t\t}\n\t}\n}\n')
    out, st = add_attribute(src, "cardBg", "the card")
    data = json.loads(out)
    h = data["attributes"].get("cardBgHover", {})
    results = {
        "adds the attribute": st == "ok" and h.get("type") == "string" and h.get("default") == "",
        "describes the part": "the card" in h.get("description", ""),
        "keeps the order and the next attribute": list(data["attributes"]) == ["cardBg", "cardBgHover", "other"],
        "touches nothing else": out.replace(out[out.index(',\n\t\t"cardBgHover"'):out.index(',\n\t\t"other"')], "") == src.replace(',\n\t\t"other"', ',\n\t\t"other"'),
        "idempotent": add_attribute(out, "cardBg", "the card")[1] == "already",
        "reports a missing base": add_attribute(src, "ghost", "x")[1] == "no-base",
    }
    out2, mst, _ = map_hover.map_one(out, "cardBgHover")
    results["maps it into the element's hover attrMap"] = (
        mst == "ok" and json.loads(out2)["supports"]["sgs"]["elements"]["card"]["states"]["hover"]["attrMap"] == {"css:background-color": "cardBgHover"})
    for name, good in results.items():
        print(("ok   " if good else "FAIL ") + name)
    return 0 if all(results.values()) else 1


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(run("--write" in sys.argv))
