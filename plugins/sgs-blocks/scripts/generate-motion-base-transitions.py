#!/usr/bin/env python3
"""generate-motion-base-transitions.py - the stylesheet transition entries a hover state would otherwise replace.

A hover state makes the motion emitter write one scoped `transition` list on the part's element; it replaces the list
the block's own style.css holds on that part, so `transform`, `translate` and `opacity` stop easing (a button's lift
snapped). `Sgs_Motion_Base_Transitions` appends the entries this script records: for every block with
`supports.sgs.motion`, each motion target (the root, and each part that is not an `isWrapper` or `"motion": false`) whose
unconditional style.css rule declares a `transition` naming `transform`, `translate` or `opacity` contributes those
entries, word for word (whitespace collapsed), to `includes/motion/data/base-transitions.json`.

    python plugins/sgs-blocks/scripts/generate-motion-base-transitions.py --write      regenerate the data file
    python plugins/sgs-blocks/scripts/generate-motion-base-transitions.py --check      gate: exit 1 while the file differs
    python plugins/sgs-blocks/scripts/generate-motion-base-transitions.py --self-test   assertions + negative control

It also writes `includes/motion/data/hover-paint-parts.json`: the inner elements whose own settings paint them on hover, so a
hover state whose timing sits on the root eases their paint too (`Sgs_Motion_Base_Transitions::inner_paint`).

And `includes/motion/data/part-painters.json`: for the root and each motion part, the elements inside it that the setting
records (`scripts/data/setting-records/`) show painting that part's hover settings (a nav item's link, its label and its
pseudo-element ground), so a timing set on the part reaches the element that paints
(`Sgs_Motion_Base_Transitions::painters`).

Only a rule whose selector list names the part's own selector exactly counts; a rule inside an at-rule, a state
(`:hover`, `.is-open`) or a descendant chain is conditional and left out.
"""
import json
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path

PLUGIN = Path(__file__).resolve().parents[1]
BLOCKS = PLUGIN / "src" / "blocks"
OUT = PLUGIN / "includes" / "motion" / "data" / "base-transitions.json"
HOVER_OUT = PLUGIN / "includes" / "motion" / "data" / "hover-paint-parts.json"
PAINTERS_OUT = PLUGIN / "includes" / "motion" / "data" / "part-painters.json"
RECORDS = PLUGIN / "scripts" / "data" / "setting-records"
HOVER_PAINT = ("color", "background-color", "border-color", "box-shadow")
HOVER_MOVEMENT = ("transform", "translate", "scale", "rotate")
PROPERTIES = ("transform", "translate", "opacity", "gap")


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def top_level_rules(css):
    """(selector, body) for every unconditional top-level rule; at-rules are skipped whole."""
    css = strip_comments(css)
    rules, buf, j = [], "", 0
    while j < len(css):
        if css[j] == ";" and buf.strip().startswith("@"):
            buf, j = "", j + 1  # a statement at-rule (@import, @layer a;, @charset) has no block
            continue
        if css[j] == "{":
            selector, depth, k = buf.strip(), 1, j + 1
            while k < len(css) and depth:
                depth += {"{": 1, "}": -1}.get(css[k], 0)
                k += 1
            if not selector.startswith("@"):
                rules.append((selector, css[j + 1 : k - 1]))
            buf, j = "", k
            continue
        buf += css[j]
        j += 1
    return rules


def own_declarations(body):
    """The rule's own declarations: nested rules (`&:hover{...}`) removed, so they are never read as its resting look."""
    out, depth = "", 0
    for ch in body:
        if ch == "{":
            depth += 1
            out = out.rsplit(";", 1)[0] + ";" if ";" in out else ""  # drop the nested selector text
        elif ch == "}":
            depth = max(0, depth - 1)
        elif depth == 0:
            out += ch
    return out


def split_top_level(text):
    """Split on commas outside parentheses."""
    parts, depth, cur = [], 0, ""
    for ch in text:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [re.sub(r"\s+", " ", p).strip() for p in parts if p.strip()]


def entries_for(rules, part_selector):
    """The transform, translate and opacity entries of the last unconditional rule naming the selector."""
    found = []
    for selector, body in rules:
        names = [s.strip() for s in selector.split(",")]
        if part_selector not in names and f":where({part_selector})" not in names:
            continue
        declared = re.findall(r"(?<![-\w])transition\s*:\s*([^;]+)(?:;|$)", own_declarations(body))
        if declared:  # the last declaration wins, as in the browser
            found = [e for e in split_top_level(declared[-1]) if e.split(" ", 1)[0] in PROPERTIES]
    return found


def targets(block_json):
    sgs = block_json.get("supports", {}).get("sgs", {})
    if not sgs.get("motion"):
        return {}
    slug = block_json["name"].split("/", 1)[1]
    out = {"root": f".sgs-{slug}"}
    for key, spec in (sgs.get("elements") or {}).items():
        if isinstance(spec, dict) and (spec.get("motion") is False or spec.get("isWrapper")):
            continue
        selector = spec.get("selector") if isinstance(spec, dict) else None
        out[key] = f".sgs-{slug}__{key}" if not selector else f".sgs-{slug} ." + selector.strip().lstrip(".").replace(" .", " .")
    return out


def hover_parts(block_json, rules):
    """Each inner element whose own settings paint it on hover: its selector, those settings and the transition it already has.

    The paint settings are `elements.<part>.states.hover.attrMap`; the root is left out (the hover state's own list covers it).
    `entries` is the whole `transition` list of the part's last unconditional rule, so a rule written over it loses nothing.
    """
    slug = block_json["name"].split("/", 1)[1]
    out = {}
    for key, spec in (block_json.get("supports", {}).get("sgs", {}).get("elements") or {}).items():
        if not isinstance(spec, dict) or not spec.get("selector") or spec.get("isWrapper"):
            continue
        selector = spec["selector"].strip()
        if re.search(r"[,:\[>+~]", selector) or selector in (f".sgs-{slug}", f".wp-block-sgs-{slug}"):
            continue
        attrs = {}
        for slot, attr in ((spec.get("states") or {}).get("hover", {}).get("attrMap") or {}).items():
            prop = slot.removeprefix("css:")
            if prop in HOVER_PAINT:
                default = (block_json.get("attributes") or {}).get(attr, {}).get("default")
                attrs[attr] = {"property": prop, "always": default not in (None, "", {}, [])}
        if not attrs:
            continue
        entries = []
        for names, body in rules:
            listed = [n.strip() for n in names.split(",")]
            if selector not in listed and f":where({selector})" not in listed:
                continue
            declared = re.findall(r"(?<![-\w])transition\s*:\s*([^;]+)(?:;|$)", own_declarations(body))
            if declared:
                entries = split_top_level(declared[-1])
        out[key] = {"selector": selector, "attrs": attrs, "entries": entries}
    return out


def build_hover():
    table = {}
    for block_json_path in sorted(BLOCKS.glob("*/block.json")):
        block_json = json.loads(block_json_path.read_text(encoding="utf-8"))
        if not block_json.get("supports", {}).get("sgs", {}).get("motion"):
            continue
        css_path = block_json_path.parent / "style.css"
        rules = top_level_rules(css_path.read_text(encoding="utf-8")) if css_path.exists() else []
        parts = hover_parts(block_json, rules)
        if parts:
            table[block_json["name"]] = parts
    return table


def stylesheet_list(rules, selector):
    """The whole `transition` list of the selector's last unconditional rule, so a rule written over it loses nothing."""
    entries = []
    for names, body in rules:
        listed = [n.strip() for n in names.split(",")]
        if selector not in listed and f":where({selector})" not in listed:
            continue
        declared = re.findall(r"(?<![-\w])transition\s*:\s*([^;]+)(?:;|$)", own_declarations(body))
        if declared:
            entries = split_top_level(declared[-1])
    return entries


def painted_elements(record, slug):
    """Setting name => {(element class chain, property)} the setting record shows it painting on hover."""
    out = {}
    for entry in record.get("entries", []):
        part = entry.get("part") or ""
        if entry.get("state") != "hover" or not part.startswith(f"sgs-{slug}__"):
            continue
        for prop in entry.get("props", []):
            if prop in HOVER_PAINT or prop in HOVER_MOVEMENT:
                out.setdefault(entry["setting"], set()).add((part, prop))
    return out


def part_painters(block_json, record, rules):
    """Motion target => the elements inside it that paint its hover settings, each with those settings and its transition."""
    slug = block_json["name"].split("/", 1)[1]
    elements = block_json.get("supports", {}).get("sgs", {}).get("elements") or {}
    painted = painted_elements(record, slug)
    out = {}
    for target, declared in targets(block_json).items():
        # The target's own element, by its last class: a declared part selector is written under the block's class.
        own = "." + declared.rsplit(".", 1)[-1]
        found = {}
        specs = elements.values() if target == "root" else [elements.get(target)]
        for spec in specs:
            if not isinstance(spec, dict):
                continue
            for attr in ((spec.get("states") or {}).get("hover", {}).get("attrMap") or {}).values():
                default = (block_json.get("attributes") or {}).get(attr, {}).get("default")
                for part, prop in painted.get(attr, ()):
                    selector = "." + part
                    if selector == own:  # the target's own list already times it
                        continue
                    row = found.setdefault(selector, {}).setdefault(attr, {"properties": set(), "always": default not in (None, "", {}, [])})
                    row["properties"].add(prop)
        if found:
            out[target] = [
                {
                    # `&` is the target's own element: its pseudo-element is painted on it, never on a descendant of it.
                    "selector": "&" + selector[len(own) :] if selector.startswith(own + "::") else selector,
                    "attrs": {a: {"properties": sorted(r["properties"]), "always": r["always"]} for a, r in sorted(attrs.items())},
                    "entries": stylesheet_list(rules, selector),
                }
                for selector, attrs in sorted(found.items())
            ]
    return out


def build_painters():
    table = {}
    for block_json_path in sorted(BLOCKS.glob("*/block.json")):
        block_json = json.loads(block_json_path.read_text(encoding="utf-8"))
        record_path = RECORDS / f"{block_json_path.parent.name}.json"
        if not block_json.get("supports", {}).get("sgs", {}).get("motion") or not record_path.exists():
            continue
        css_path = block_json_path.parent / "style.css"
        rules = top_level_rules(css_path.read_text(encoding="utf-8")) if css_path.exists() else []
        parts = part_painters(block_json, json.loads(record_path.read_text(encoding="utf-8")), rules)
        if parts:
            table[block_json["name"]] = parts
    return table


def build():
    table = {}
    for block_json_path in sorted(BLOCKS.glob("*/block.json")):
        block_json = json.loads(block_json_path.read_text(encoding="utf-8"))
        css_path = block_json_path.parent / "style.css"
        if not css_path.exists():
            continue
        rules = top_level_rules(css_path.read_text(encoding="utf-8"))
        for part, selector in targets(block_json).items():
            entries = entries_for(rules, selector)
            if entries:
                table.setdefault(block_json["name"], {})[part] = entries
    return table


def render(table):
    return json.dumps(table, indent="\t", ensure_ascii=False) + "\n"


def self_test():
    rules = top_level_rules(".a{transition:color 1s, transform .2s ease,\n opacity var( --d ) var(--e, ease);}.a:hover{transition:none}@media (x){.a{transition:translate 9s}}.b, .a{x:y}")
    assert entries_for(rules, ".a") == ["transform .2s ease", "opacity var( --d ) var(--e, ease)"], entries_for(rules, ".a")
    assert entries_for(rules, ".a:hover") == [], "a state rule is not a part's resting rule"
    assert entries_for(top_level_rules("@media (x){.a{transition:translate 9s}}"), ".a") == [], "an at-rule is conditional"
    assert split_top_level("a var(x, y), b") == ["a var(x, y)", "b"]
    assert entries_for(top_level_rules("@layer a;.a{transition:transform 1s}"), ".a") == ["transform 1s"], "a statement at-rule must not swallow the next rule"
    assert entries_for(top_level_rules('@import "x.css";.a{transition:transform 1s}'), ".a") == ["transform 1s"]
    assert entries_for(top_level_rules(".a{transition:transform 1s}"), ".a") == ["transform 1s"], "the last declaration needs no semicolon"
    assert entries_for(top_level_rules(".a{transition:color 1s;transition:transform 2s;}"), ".a") == ["transform 2s"], "the last declaration wins"
    assert entries_for(top_level_rules(".a{color:red;&:hover{transition:transform 1s;}}"), ".a") == [], "a nested rule is not the resting transition"
    part = {"selector": ".sgs-x__b", "states": {"hover": {"attrMap": {"css:box-shadow": "bShadowHover", "css:transform": "bLift"}}}}
    fake = {"name": "sgs/x", "attributes": {"bShadowHover": {"default": ""}}, "supports": {"sgs": {"elements": {"b": part, "r": dict(part, selector=".sgs-x")}}}}
    got = hover_parts(fake, top_level_rules(".sgs-x__b{transition:color 1s, transform 2s}"))
    assert got == {"b": {"selector": ".sgs-x__b", "attrs": {"bShadowHover": {"property": "box-shadow", "always": False}}, "entries": ["color 1s", "transform 2s"]}}, got
    assert "pill" in build_hover().get("sgs/cart", {}), "the cart's pill paints its own hover"
    painters = part_painters(
        {"name": "sgs/x", "attributes": {}, "supports": {"sgs": {"motion": True, "elements": {"item": {"states": {"hover": {"attrMap": {"css:color": "c"}}}}}}}},
        {"entries": [{"setting": "c", "state": "hover", "part": p, "props": ["color"]} for p in ("sgs-x__link", "sgs-x__link::after", "sgs-x__item", "sgs-pressed")]},
        top_level_rules(".sgs-x__link{transition:color 1s}"),
    )
    assert [r["selector"] for r in painters["item"]] == [".sgs-x__link", ".sgs-x__link::after"], painters
    own_pseudo = part_painters(
        {"name": "sgs/x", "attributes": {}, "supports": {"sgs": {"motion": True, "elements": {"pill": {"states": {"hover": {"attrMap": {"css:color": "c"}}}}}}}},
        {"entries": [{"setting": "c", "state": "hover", "part": "sgs-x__pill::after", "props": ["color"]}]},
        [],
    )
    assert own_pseudo["pill"][0]["selector"] == "&::after", own_pseudo
    assert painters["item"][0]["entries"] == ["color 1s"], "the element keeps its stylesheet list"
    assert any(r["selector"].endswith("__link") for r in build_painters()["sgs/nav-drawer-menu"]["item"]), "a nav item's link paints the item's hover"
    built = build()
    assert built.get("sgs/button", {}).get("root"), "sgs/button root must carry entries"
    print("generate-motion-base-transitions: self-test OK")
    return 0


def main(argv):
    mode = argv[1] if len(argv) > 1 else ""
    if mode == "--self-test":
        return self_test()
    outputs = [(OUT, render(build())), (HOVER_OUT, render(build_hover())), (PAINTERS_OUT, render(build_painters()))]
    if mode == "--write":
        for path, text in outputs:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8", newline="\n")
            print(f"wrote {path.relative_to(PLUGIN.parents[1])} ({sum(len(v) for v in json.loads(text).values())} parts)")
        return 0
    if mode == "--check":
        stale = [path.name for path, text in outputs if (path.read_text(encoding="utf-8") if path.exists() else "") != text]
        if stale:
            print(f"generate-motion-base-transitions: {', '.join(stale)} differs from the blocks; run --write")
            return 1
        print("generate-motion-base-transitions: OK")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
