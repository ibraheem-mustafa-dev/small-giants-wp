#!/usr/bin/env python3
"""Colour-row hover survey: every textRow / fillRow call that gives only a resting colour for an element that has a hover or focus state.

The shared colour rows (src/components/colour-variants/textRow.js, fillRow.js) take `hover` and `gradient` attributes, but a
block's colour-rows file may pass only `base`. A client then cannot colour the element's hover, and the block's own fixed hover
(a dark fill, an underline colour) stays. This script finds those rows.

How it reads, with no file read by hand:
  1. Every `textRow(` / `fillRow(` call under src/blocks/<block>/ is cut out (brackets matched outside quotes, comments blanked)
     and its `attrs: { ... }` literal read: `base`, `hover`, `gradient`, `hoverGradient`, `current`, `currentGradient`. A call
     bound with `get` / `set` (a non-top-level value) or whose attrs are not string literals is counted as unresolved, never guessed.
  2. A row with a literal `base` and no `hover` names an element. The element is the part `setting_placements` (the framework DB,
     read-only) records for the base setting at rest: its part name and selector. A setting with no placement is counted as
     "no element found".
  3. The element has a hover or focus state when ANY of these holds, each named in the finding:
       placement  the DB records a hover or focus placement on the same part that paints a property the base row paints (the
                  block's fixed hover behaviours included; the universal focus-ring setting is ignored);
       css        a stylesheet or PHP file of the block (or src/shared, or the block's includes files) holds a rule for the
                  part's class followed by :hover, :focus, :focus-visible or :focus-within;
       markup     the part's class sits on an <a> or <button> tag in the block's render source.
     Anything else is `no-state-evidence` (counted, not listed as a finding).

Modes:
  --survey        print the findings grouped by block, with the counts (default), then the part pass.
  --check-parts   the part pass alone; exit 1 on a finding or a stale entry. It scans block source (about a minute), so it is
                  registered in the pre-deploy tier.
  --check         exit 1 when there is a finding. Registered in the fast gate tier: a row either takes a hover attribute or
                  is exempt (below), so the list stays empty.
  --json          the survey as JSON.
  --self-test     prove the parser and the classifier on synthetic input (exit 0 when every check passes).

Exemptions: an element that reacts to nothing a client would colour (a decorative stripe, a placeholder, a sibling-dim colour that
is itself the hover effect) is recorded in its block.json as `supports.sgs.colourExemptions.<row key>` with `"rule": "states"` and a
real reason. This is the same record the inspector-scan rule 31 and colour-codemod/survey.js read, with the same reading: the
reason must be real (12 characters or more, not a seed template), and the exemption is void when the block already declares the
base attribute's `...Hover` sibling (the attribute proves the element can carry a hover). An exempt row is counted, never listed.

A second pass reads the parts, not the rows, so rows a block builds in a loop are judged too: a part that is a control
(the block source scanner reads it as `a`, `button` or `summary`, or the block's own CSS gives it a `:hover`, a focus state
or `cursor: pointer`) with a resting colour or ground setting (role `color` in the framework DB) needs a partner: a
`<setting>Hover` attribute, or a hover or focus placement on the part painting the same property. A text field (`input`,
`textarea`, `select`) is not a control here. Parts that are not controls, or whose colour belongs to another part, are listed
in data/hover-partner-accepted.json with their reason; an entry the pass no longer finds fails the gate.

There is no --fix: giving a row its hover attribute is a design (a new setting, its render rule, its default) per block, proved
by that block's own test.
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "lib"))
import framework_db  # noqa: E402

PLUGIN = HERE.parent
BLOCKS = PLUGIN / "src" / "blocks"
ROW_CALL = re.compile(r"\b(textRow|fillRow)\s*\(")
STATE_KEYS = ("base", "hover", "gradient", "hoverGradient", "current", "currentGradient")
HOVER_STATES = ("hover", "focus", "focus-visible", "active")


def blank_comments(src: str) -> str:
    """The source with comments replaced by spaces (offsets kept); string and template literals are left alone."""
    out = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c in "\"'`":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            out.append(src[i : j + 1])
            i = j + 1
        elif src.startswith("//", i):
            j = src.find("\n", i)
            j = n if j < 0 else j
            out.append(" " * (j - i))
            i = j
        elif src.startswith("/*", i):
            j = src.find("*/", i)
            j = n if j < 0 else j + 2
            out.append(re.sub(r"[^\n]", " ", src[i:j]))
            i = j
        else:
            out.append(c)
            i += 1
    return "".join(out)


def match_close(src: str, open_at: int) -> int:
    """The index of the bracket closing the one at open_at, or -1."""
    pairs = {"(": ")", "{": "}", "[": "]"}
    stack = [pairs[src[open_at]]]
    i, n = open_at + 1, len(src)
    while i < n and stack:
        c = src[i]
        if c in "\"'`":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            i = j + 1
            continue
        if c in pairs:
            stack.append(pairs[c])
        elif c == stack[-1]:
            stack.pop()
        i += 1
    return i - 1 if not stack else -1


def top_level_entries(body: str) -> list[str]:
    """The comma-separated entries of an object literal body, brackets and strings respected."""
    parts, depth, start, i, n = [], 0, 0, 0, len(body)
    while i < n:
        c = body[i]
        if c in "\"'`":
            j = i + 1
            while j < n and body[j] != c:
                j += 2 if body[j] == "\\" else 1
            i = j + 1
            continue
        if c in "({[":
            depth += 1
        elif c in ")}]":
            depth -= 1
        elif c == "," and depth == 0:
            parts.append(body[start:i])
            start = i + 1
        i += 1
    parts.append(body[start:])
    return [p.strip() for p in parts if p.strip()]


def read_calls(src: str) -> list[dict]:
    """Every textRow / fillRow call in the source: { fn, key, attrs: {name: literal | None}, bound, line }."""
    clean = blank_comments(src)
    calls = []
    for m in ROW_CALL.finditer(clean):
        open_at = m.end() - 1
        close = match_close(clean, open_at)
        if close < 0:
            continue
        arg = clean[open_at + 1 : close].strip()
        if not arg.startswith("{"):
            calls.append({"fn": m.group(1), "key": None, "attrs": {}, "bound": False, "dynamic": True, "line": clean.count("\n", 0, m.start()) + 1})
            continue
        entries = top_level_entries(arg[1 : match_close(arg, 0)])
        key, attrs, bound, dynamic = None, {}, False, False
        for e in entries:
            em = re.match(r"(\w+)\s*(?::\s*(.*))?$", e, re.DOTALL)
            if not em:
                continue
            name, value = em.group(1), (em.group(2) or "").strip()
            if name == "key":
                km = re.match(r"""^['"]([^'"]+)['"]$""", value)
                key = km.group(1) if km else None
            elif name in ("get", "set"):
                bound = True
            elif name == "attrs":
                if not value.startswith("{"):
                    dynamic = True
                    continue
                for a in top_level_entries(value[1 : match_close(value, 0)]):
                    am = re.match(r"(\w+)\s*(?::\s*(.*))?$", a, re.DOTALL)
                    if not am or am.group(1) not in STATE_KEYS:
                        continue
                    lit = re.match(r"""^['"]([^'"]+)['"]$""", (am.group(2) or "").strip())
                    attrs[am.group(1)] = lit.group(1) if lit else None
        calls.append({"fn": m.group(1), "key": key, "attrs": attrs, "bound": bound, "dynamic": dynamic, "line": clean.count("\n", 0, m.start()) + 1})
    return calls


def classify(call: dict) -> str:
    """'bound', 'unresolved', 'has-hover' or 'base-only' for one call."""
    if call["bound"]:
        return "bound"
    attrs = call["attrs"]
    if call.get("dynamic") or ("base" in attrs and attrs["base"] is None) or "base" not in attrs:
        return "unresolved"
    if "hover" in attrs or "hoverGradient" in attrs:
        return "has-hover"
    return "base-only"


def class_of(selector: str) -> str | None:
    """The last class token of a selector (`.a .b:hover` gives `b`), or None. A class named inside `:not()` is one the
    part does not have, so it is not read."""
    found = re.findall(r"\.([A-Za-z_][\w-]*)", re.sub(r":not\([^()]*\)", "", selector or ""))
    return found[-1] if found else None


def state_evidence(cls: str, texts: dict[str, str], markup: str) -> list[str]:
    """The reasons class `cls` has a hover or focus state in these texts (path -> source) and render markup."""
    why = []
    rule = re.compile(r"\." + re.escape(cls) + r"(?![\w-])[^{},;\s]*:(?:hover|focus-visible|focus-within|focus|active)\b")
    for path, text in texts.items():
        if rule.search(text):
            why.append(f"css:{path}")
    tag = re.compile(r"<(?:a|button)\b[^>]*\bclass\s*=\s*[\"'][^\"']*(?<![\w-])" + re.escape(cls) + r"(?![\w-])")
    if tag.search(markup):
        why.append("markup:a-or-button")
    return why


def has_state_placement(con: sqlite3.Connection, slug: str, part: str, props: set[str]) -> bool:
    """Whether the DB records a hover or focus placement on the part that paints one of the base row's own properties
    (the universal focus ring and text-stroke settings paint other properties, so they do not count)."""
    for setting, raw in con.execute(
        "select setting, props from setting_placements where block_slug=? and part=? and state in ('hover','focus') and setting != 'sgsFocusRests'",
        (slug, part),
    ):
        if props & set(json.loads(raw or "[]")):
            return True
    return False


def block_texts(block_dir: Path) -> tuple[dict[str, str], str]:
    """The block's stylesheets, PHP and JS (path -> text) and its render source."""
    texts: dict[str, str] = {}
    roots = [block_dir, PLUGIN / "src" / "shared"]
    for root in roots:
        for f in root.rglob("*"):
            if f.suffix in (".css", ".php", ".js") and f.is_file() and "node_modules" not in f.parts:
                texts[str(f.relative_to(PLUGIN)).replace("\\", "/")] = f.read_text(encoding="utf-8", errors="replace")
    stem = block_dir.name
    for f in (PLUGIN / "includes").glob(f"{stem}*.php"):
        texts[str(f.relative_to(PLUGIN)).replace("\\", "/")] = f.read_text(encoding="utf-8", errors="replace")
    markup = "\n".join(t for p, t in texts.items() if p.endswith(".php"))
    return texts, markup


MIN_REASON_LENGTH = 12
SEED_REASON = re.compile(r"^seeded on \d{4}-\d{2}-\d{2}\.?$", re.IGNORECASE)


def states_exempt(block_json: dict, row_key: str | None, base: str) -> bool:
    """Whether block.json records a real `states` exemption for this row (rule 31's reading): a reason of at least 12
    characters that is not the seed template, and no `<base>Hover` attribute (that attribute proves a hover can be carried)."""
    entry = ((block_json.get("supports") or {}).get("sgs") or {}).get("colourExemptions", {}).get(row_key or "")
    if not isinstance(entry, dict) or entry.get("rule") != "states":
        return False
    reason = str(entry.get("reason") or "").strip()
    if len(reason) < MIN_REASON_LENGTH or SEED_REASON.match(reason):
        return False
    return (base + "Hover") not in (block_json.get("attributes") or {})


def survey(db_path: str | None = None) -> dict:
    """{ findings: [...], counts: {...} } for the whole tree."""
    con = sqlite3.connect(f"file:{db_path or framework_db.framework_db_path()}?mode=ro", uri=True)
    findings, counts = [], {"calls": 0, "bound": 0, "unresolved": 0, "has-hover": 0, "base-only": 0, "no-element": 0, "no-state-evidence": 0, "exempt": 0}
    for js in sorted(BLOCKS.glob("*/**/*.js")):
        block_dir = BLOCKS / js.relative_to(BLOCKS).parts[0]
        if not (block_dir / "block.json").is_file() or "node_modules" in js.parts:
            continue
        block_json = json.loads((block_dir / "block.json").read_text(encoding="utf-8"))
        slug = block_json.get("name", "")
        calls = read_calls(js.read_text(encoding="utf-8", errors="replace"))
        if not calls:
            continue
        texts, markup = block_texts(block_dir)
        for call in calls:
            counts["calls"] += 1
            kind = classify(call)
            counts[kind] = counts.get(kind, 0) + 1
            if kind != "base-only":
                continue
            base = call["attrs"]["base"]
            if states_exempt(block_json, call["key"], base):
                counts["exempt"] += 1
                continue
            rows = con.execute("select part, selector, state, props from setting_placements where block_slug=? and setting=?", (slug, base)).fetchall()
            rest = [r for r in rows if r[2] in (None, "", "rest")]
            if not rest:
                counts["no-element"] += 1
                continue
            part, selector = rest[0][0], rest[0][1]
            cls = class_of(selector) or part
            why = []
            if has_state_placement(con, slug, part, set(json.loads(rest[0][3] or "[]"))):
                why.append("placement:hover-or-focus-paint")
            why += state_evidence(cls, texts, markup)
            if not why:
                counts["no-state-evidence"] += 1
                continue
            findings.append({
                "block": slug, "file": str(js.relative_to(PLUGIN)).replace("\\", "/"), "line": call["line"], "fn": call["fn"],
                "row": call["key"], "base": base, "part": part, "has": sorted(call["attrs"]), "evidence": why,
            })
    return {"findings": findings, "counts": counts}


CONTROL_TAGS = {"a", "button", "summary"}
FIELD_TAGS = {"input", "textarea", "select"}
ACCEPTED_PARTS = HERE / "data" / "hover-partner-accepted.json"
COLOUR_PROPS = ("color", "background-color")


def control_evidence(part: str, tags: set[str], css: str) -> list[str]:
    """Why a part is a control: its tags, or a hover/focus rule or pointer cursor the block's code gives its class."""
    if tags & FIELD_TAGS and not tags & CONTROL_TAGS:
        return []
    why = ["tag:" + ",".join(sorted(tags & CONTROL_TAGS))] if tags & CONTROL_TAGS else []
    name = re.escape(part.split(" ")[-1])
    if re.search(r"\." + name + r"(?![\w-])[^{};,]*:(?:hover|focus-visible|focus)\b", css):
        why.append("css-state")
    if re.search(r"\." + name + r"(?![\w-])[^{}]*\{[^}]*cursor\s*:\s*pointer", css):
        why.append("cursor")
    return why


def part_findings(placements: list[tuple], roles: dict[str, str], attrs: set[str], tags: dict[str, set[str]], css: str) -> list[dict]:
    """The controls with a resting colour and no hover partner. placements: (setting, part, props list, state)."""
    rest: dict[str, set[tuple[str, str]]] = {}
    stated: dict[str, set[str]] = {}
    for setting, part, props, state in placements:
        if "::" in part or part.startswith(("sgs-pressed", "is-", "has-", "wp-")):
            continue
        for prop in props:
            if prop not in COLOUR_PROPS:
                continue
            if state in ("hover", "focus", "focus-visible"):
                stated.setdefault(part, set()).add(prop)
            elif state in (None, "", "rest") and roles.get(setting) == "color":
                rest.setdefault(part, set()).add((setting, prop))
    out = []
    for part, pairs in sorted(rest.items()):
        missing = sorted(s for s, p in pairs if s + "Hover" not in attrs and p not in stated.get(part, set()))
        why = control_evidence(part, tags.get(part, set()), css)
        if missing and why:
            out.append({"part": part, "settings": missing, "evidence": why})
    return out


def part_survey(db_path: str | None = None) -> dict:
    """{ findings, stale } for every SGS block with a placed resting colour. The blocks that need a source scan are
    scanned in parallel; findings keep block order."""
    sys.path.insert(0, str(HERE / "lib"))
    from concurrent.futures import ProcessPoolExecutor  # noqa: PLC0415
    from machine_cores import default_workers  # noqa: PLC0415
    from scan_parts import parts_of  # noqa: PLC0415
    from worker_pool import exit_with_parent  # noqa: PLC0415

    con = sqlite3.connect(f"file:{db_path or framework_db.framework_db_path()}?mode=ro", uri=True)
    accepted = json.loads(ACCEPTED_PARTS.read_text(encoding="utf-8"))["accepted"] if ACCEPTED_PARTS.exists() else []
    found, to_scan = [], []
    for block_json in sorted(BLOCKS.glob("*/block.json")):
        folder = block_json.parent.name
        bj = json.loads(block_json.read_text(encoding="utf-8"))
        slug = bj.get("name", "")
        placements = [(s, p, json.loads(props or "[]"), st) for s, p, props, st in con.execute(
            "select setting, part, props, state from setting_placements where block_slug=?", (slug,))]
        roles = dict(con.execute("select attr_name, role from block_attributes where block_slug=?", (slug,)))
        attrs = set(bj.get("attributes", {}))
        texts, _ = block_texts(block_json.parent)
        css = re.sub(r"/\*.*?\*/", " ", "\n".join(t for p, t in texts.items() if p.startswith(f"src/blocks/{folder}/")), flags=re.S)
        # Every candidate is judged with every tag first; only a block with one is scanned.
        everything = {p: CONTROL_TAGS for _, p, _, _ in placements}
        if not part_findings(placements, roles, attrs, everything, css):
            continue
        to_scan.append((folder, slug, placements, roles, attrs, css))
    with ProcessPoolExecutor(max(1, min(8, default_workers(), len(to_scan))), initializer=exit_with_parent) as pool:
        scanned = pool.map(parts_of, [entry[0] for entry in to_scan])
        for (_, slug, placements, roles, attrs, css), parts in zip(to_scan, scanned):
            tags = {name: set(v.get("tags") or []) for name, v in parts.items()}
            found += [{"block": slug, **f} for f in part_findings(placements, roles, attrs, tags, css)]
    keys = {(e["block"], e["part"]) for e in accepted}
    seen = {(f["block"], f["part"]) for f in found}
    return {
        "findings": [f for f in found if (f["block"], f["part"]) not in keys],
        "stale": [e for e in accepted if (e["block"], e["part"]) not in seen],
    }


def render_parts(result: dict) -> str:
    lines = [f"  {f['block']} part={f['part']} no hover partner for {', '.join(f['settings'])} ({', '.join(f['evidence'])})" for f in result["findings"]]
    lines += [f"  {ACCEPTED_PARTS.name}: {e['block']} {e['part']} is no longer found; remove the entry" for e in result["stale"]]
    lines.append(f"controls with a resting colour and no hover partner: {len(result['findings'])}; stale accepted: {len(result['stale'])}")
    return "\n".join(lines)


def render(result: dict) -> str:
    by_block: dict[str, list[dict]] = {}
    for f in result["findings"]:
        by_block.setdefault(f["block"], []).append(f)
    lines = []
    for block, rows in sorted(by_block.items()):
        lines.append(f"{block} ({len(rows)})")
        for r in rows:
            lines.append(f"  {r['fn']} '{r['row']}' base={r['base']} part={r['part']} [{r['file']}:{r['line']}] via {', '.join(r['evidence'])}")
    c = result["counts"]
    lines.append("")
    lines.append(f"findings {len(result['findings'])} in {len(by_block)} blocks; calls {c['calls']}: has-hover {c['has-hover']}, base-only {c['base-only']} "
                 f"(finding {len(result['findings'])}, exempt {c['exempt']}, no element found {c['no-element']}, no hover evidence {c['no-state-evidence']}), "
                 f"bound {c['bound']}, unresolved {c['unresolved']}")
    return "\n".join(lines)


def self_test() -> int:
    failed = []

    def check(name: str, ok: bool) -> None:
        if not ok:
            failed.append(name)

    src = """
    // textRow( { key: 'commented', attrs: { base: 'x' } } )
    export default () => [
        textRow( { key: 'a', label: __( 'A, b', 'x' ), attrs: { base: 'aColour' }, attributes, setAttributes } ),
        fillRow( { key: 'b', attrs: { base: 'bBg', gradient: 'bBgGradient', hover: 'bBgHover' }, attributes, setAttributes } ),
        textRow( { key: 'c', get: () => 1, set: () => 2 } ),
        textRow( { key: 'd', attrs: { base: `${ p }Colour` }, attributes } ),
        textRow( { key: 'e', attrs: dynamicAttrs } ),
        fillRow( { key: 'f', attrs: { base: 'fBg', hoverGradient: 'fBgHoverGradient' } } ),
    ];
    """
    calls = read_calls(src)
    check("parses six calls and skips the commented one", [c["key"] for c in calls] == ["a", "b", "c", "d", "e", "f"])
    kinds = [classify(c) for c in calls]
    check("base only", kinds[0] == "base-only")
    check("hover given", kinds[1] == "has-hover")
    check("bound", kinds[2] == "bound")
    check("template literal base is unresolved", kinds[3] == "unresolved")
    check("non-literal attrs unresolved", kinds[4] == "unresolved")
    check("a hover gradient counts as a hover", kinds[5] == "has-hover")
    check("a comma inside a string does not split the call", calls[0]["attrs"] == {"base": "aColour"})
    check("last class of a selector", class_of(".sgs-a .sgs-a__b:hover") == "sgs-a__b" and class_of("") is None)
    css = {"x/style.css": ".sgs-t__btn:hover { color: red }", "x/other.css": ".sgs-t__plain { color: red } .sgs-t__plain-x:hover {}"}
    check("css hover rule is evidence", state_evidence("sgs-t__btn", css, "") == ["css:x/style.css"])
    check("a longer class name is not the same class", state_evidence("sgs-t__plain", css, "") == [])
    check("focus-visible counts", state_evidence("c", {"p.css": ".c:focus-visible{}"}, "") == ["css:p.css"])
    check("an anchor with the class is evidence", state_evidence("sgs-t__link", {}, '<a class="sgs-t__link x" href="#">') == ["markup:a-or-button"])
    check("a span with the class is not", state_evidence("sgs-t__link", {}, '<span class="sgs-t__link">') == [])
    real = "A decorative stripe that never reacts to the pointer."
    bj = {"supports": {"sgs": {"colourExemptions": {"a": {"rule": "states", "reason": real}, "g": {"rule": "gradient", "reason": real},
          "s": {"rule": "states", "reason": "short"}, "t": {"rule": "states", "reason": "seeded on 2026-12-05."}}}},
          "attributes": {"aColour": {}, "gColour": {}}}
    check("a class inside :not() is not the part", "b" == class_of(".a .b li:not(.is-muted)"))
    check("a real states reason exempts the row", states_exempt(bj, "a", "aColour"))
    check("a gradient exemption does not exempt a hover", not states_exempt(bj, "g", "gColour"))
    check("a short reason does not exempt", not states_exempt(bj, "s", "sColour"))
    check("the seed template does not exempt", not states_exempt(bj, "t", "tColour"))
    check("an unlisted row is not exempt", not states_exempt(bj, "zz", "zzColour") and not states_exempt(bj, None, "x"))
    bj["attributes"]["aColourHover"] = {}
    check("a declared Hover attribute voids the exemption", not states_exempt(bj, "a", "aColour"))
    check("a block with no supports is not exempt", not states_exempt({}, "a", "aColour"))
    rows = [("aColour", "p__b", ["color"], ""), ("aBg", "p__b", ["background-color"], "")]
    roles = {"aColour": "color", "aBg": "color", "v": "enum"}
    got = part_findings(rows, roles, set(), {"p__b": {"button"}}, "")
    check("a button with resting colours and no hover is found", [f["settings"] for f in got] == [["aBg", "aColour"]])
    check("a span with no state evidence is not", part_findings(rows, roles, set(), {"p__b": {"span"}}, "") == [])
    check("a hover attribute is a partner", [f["settings"] for f in part_findings(rows, roles, {"aColourHover"}, {"p__b": {"a"}}, "")] == [["aBg"]])
    hovered = rows + [("z", "p__b", ["color", "background-color"], "hover")]
    check("a hover placement on the part is a partner", part_findings(hovered, roles, set(), {"p__b": {"a"}}, "") == [])
    check("a variant setting is not a colour", part_findings([("v", "p__b", ["color"], "")], roles, set(), {"p__b": {"a"}}, "") == [])
    check("a text field is not a control", part_findings(rows, roles, set(), {"p__b": {"input"}}, ".p__b:focus{}") == [])
    check("a hover rule makes a control", len(part_findings(rows, roles, set(), {}, ".p__b:hover{}")) == 1)
    if failed:
        print("self-test FAILED: " + "; ".join(failed))
        return 1
    print("self-test ok")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--survey", action="store_true")
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--json", action="store_true")
    mode.add_argument("--self-test", action="store_true")
    mode.add_argument("--check-parts", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.check_parts:
        parts = part_survey()
        print(render_parts(parts))
        return 1 if parts["findings"] or parts["stale"] else 0
    result = survey()
    if args.check:
        print(render(result))
        return 1 if result["findings"] else 0
    parts = part_survey()
    if args.json:
        print(json.dumps({**result, "parts": parts}, indent=1))
        return 0
    print(render(result))
    print(render_parts(parts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
