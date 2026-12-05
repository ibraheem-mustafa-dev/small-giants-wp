"""Extension attributes from the roster (`src/blocks/extensions/extension-roster.json`,
the source `includes/extension-attributes.generated.php` is generated from),
scanned once per extension (identity `ext/<file>::<attr>::<link>`). They enter the
paint population like block attributes: the roster's role and `css_property`
decide paint first, then the channel signals. The front end is the `includes/`
hook emitters, the canvas is the extension's `editor.BlockListBlock` filter, and
the control may live in any extension file.

Prefix families: an extension that builds attribute names from a prefix (`<CardControls prefix="sgsItem">`,
`prefix + 'Background'`, the shared typography controls) is credited the way a block is (wf_editor.py): every
prefix its reached files pass, joined to every suffix those files build. On the front end the same holds for the
helpers that take a prefix (`FrontEnd.hook_derived`): a hook emitter and the PHP files it requires name
`prefix + suffix` through those helpers. An extension whose roster entry sets `"canvasSource": "rest"` draws
its canvas from a server route its editor component fetches: its attributes count as canvas reads when a file of
the extension names a `sgs/v1/...` route.
"""
from __future__ import annotations

import re

from wf_css import CssIndex, data_consumed, own_modifier, own_utility
from wf_editor import PREFIX_FN_RE, EditorModel
from wf_frontend import FrontEnd
from wf_inputs import Inputs
from wf_links import ADVISORY, runtime_only
from wf_paint import PaintClassifier, is_motion, is_state
from wf_php import lower_first, read
from wf_table import shop_panel_controls, shop_read_ids


def scan_extensions(inp: Inputs, fe: FrontEnd, css: CssIndex, js: str, editor: EditorModel,
                    paint: PaintClassifier) -> tuple[list[dict], list[dict]]:
    """(findings, records) for every roster attribute."""
    out: list[dict] = []
    records: list[dict] = []
    files = editor.files
    all_ext = list(inp.facts.get("extensions", []))
    # Control writes also count from the shared components an extension mounts (its imports, two steps deep).
    ctl_files = sorted(set(all_ext) | {f for v in inp.facts.get("extensionReach", {}).values() for f in v})
    suffixes: set[str] = set()
    prefixes: set[str] = set()
    for f in ctl_files:
        fx = files.get(f, {})
        suffixes |= set(fx.get("prefixSuffixes", []))
        prefixes |= {p["prefix"] for p in fx.get("prefixJsx", [])}
        prefixes |= {c["prefix"] for c in fx.get("canvasJsx", []) if c.get("prefix") is not None}
        prefixes |= {c["prefix"] for c in fx.get("prefixCalls", []) if PREFIX_FN_RE.search(c.get("fn") or "") and c["idx"] <= 1}
    family = {(p + s) if p else lower_first(s) for p in prefixes for s in suffixes}
    derived = fe.hook_derived()
    # Settings the commerce-look table builds from a row prefix and a column suffix: the panels file draws a control for
    # every column and table.php prints every column, so each name the table defines (wf_table.py) is credited when
    # that file is reached, and a name the table no longer defines is not.
    table = getattr(inp, "table_names", frozenset())
    table_control = any(f.endswith("commerce-look/table-panels.js") for f in ctl_files)
    table_emitter = any(t.path.replace("\\", "/").endswith("commerce-look/table.php") for t in fe.hook_reach())
    # Settings the shop-settings table (settings.json) defines, one row per attribute, wired through the table: the panels file
    # draws a control for each row whose `control` type it handles (L2), and the front end reads a row through the theme and
    # plugin PHP that call `sgs_shop_setting` with one of the row's Customizer ids (L4 and L5, the R rows; an S row is printed by
    # includes/woocommerce/shop-settings/css.php, which names it, so the literal flow credits it).
    shop_rows = {r["attr"]: r for r in getattr(inp, "shop_rows", ())}
    shop_panels = next((f for f in ctl_files if f.endswith("shop-settings/panels.js")), None)
    shop_controls = shop_panel_controls(read(editor.plugin / shop_panels.removeprefix("plugins/sgs-blocks/"))) if shop_panels and shop_rows else frozenset()
    shop_reads = shop_read_ids(list(getattr(inp, "theme_php", {}).values()) + [t.src for t in fe.hook_reach()],
                               frozenset(i for r in shop_rows.values() for i in r.get("ids", {}))) if shop_rows else frozenset()
    # ShadowControl keys: a shadow base names its colour, hover and hover-colour attributes too.
    for f in ctl_files:
        for sb in files.get(f, {}).get("shadowBases", []):
            family |= {sb["base"] + x for x in ("", "Colour", "Hover", "ColourHover")}
    for ext in inp.roster:
        fam = "src/blocks/extensions/" + ext.get("file", "")
        fam_dir = fam.rsplit("/", 1)[0] + "/"
        fam_files = [f for f in all_ext if f == fam or (fam_dir != "src/blocks/extensions/" and f.startswith(fam_dir))]
        blb = any(files.get(f, {}).get("blockListBlock") for f in fam_files)
        rest_canvas = "rest" == ext.get("canvasSource") and any(
            re.search(r"""['"`]/?sgs/v1/[\w/-]+""", read(editor.plugin / f.removeprefix("plugins/sgs-blocks/"))) for f in fam_files
        )
        ident = "ext/" + ext.get("file", "")
        for attr, spec in sorted((ext.get("attributes") or {}).items()):
            ch = fe.flow_texts(fe.hook_reach(), attr, lambda t, a=attr: list(t.literals.get(a, ())))
            for h in derived.get(attr, ()):
                ch.read = True
                ch.helpers.add(h)
                if fe.analyser.emits_css(h) or "css" in h:
                    ch.decl = True
            if attr in table and table_emitter:
                ch.read = True
                ch.helpers.add("sgs_commerce_look_table_attributes")
                ch.decl = True
            shop = shop_rows.get(attr)
            theme_read = bool(shop and "R" == shop.get("read") and shop_reads & set(shop.get("ids", {})))
            if theme_read:
                ch.read = True
                ch.helpers.add("sgs_shop_setting")
            row = {"attr_name": attr, "role": spec.get("role"), "css_property": spec.get("css_property")}
            signals = {
                "class_rule": any(css.has_class(c) for c in ch.classes if own_modifier(c)),
                "cp_reader": any(css.cp_read(c) for c in ch.cps),
                "decl_channel": ch.decl or ch.gate_decl,
                # State utility modifiers the framework styles (`sgs-on-dark`, `sgs-has-hover-overlay`).
                "utility_class_rule": any(css.has_class(c) for c in ch.classes if own_utility(c)),
                "query_only": ch.query and not ch.kinds() and not ch.forwards,
                "enum": list((spec.get("enum") or [])),
                "data_consumed": data_consumed(ch.data, css, js),
                "fx_data_consumed": data_consumed(ch.fx_data, css, js),
            }
            cat, basis = paint.classify(row, signals)
            rec = {"block": ident, "attr": attr, "role": spec.get("role"), "css_property": spec.get("css_property"),
                   "category": cat, "basis": basis, "classes": sorted(ch.classes)[:8], "data": sorted(ch.data)[:6]}
            if cat == "not":
                rec["class"] = "not-paint"
                records.append(rec)
                continue
            ctl = attr in family or (attr in table and table_control) or (shop and shop.get("control") in shop_controls) or any(attr in files.get(f, {}).get("setKeys", []) or (files.get(f, {}).get("callsSet") and attr in files.get(f, {}).get("literals", []))
                                       for f in ctl_files)
            canvas = rest_canvas or (blb and any(attr in files.get(f, {}).get("canvasReads", {}) for f in fam_files))
            missing, details = [], {}
            if not ctl:
                missing.append("L2")
                details["L2"] = "no extension file writes it with setAttributes"
            if not canvas:
                state = is_state(attr, spec.get("css_state")) or is_motion(attr, spec.get("css_property"))
                link = "L3-state" if state else "L3-runtime" if runtime_only(cat, ch) else "L3"
                missing.append(link)
                details[link] = "the extension's editor.BlockListBlock filter never reads it"
            if not ch.read:
                missing.append("L4")
                details["L4"] = "no includes/ hook emitter reads it"
            elif not ch.kinds() and not theme_read:   # a theme read is the delivery: the theme's own code turns the value into its output
                missing.append("L5")
                details["L5"] = "a hook emitter reads it but reaches no declaration, custom property, class or data attribute"
            blocking = [m for m in missing if m not in ADVISORY]
            rec.update({"control": "extension" if ctl else None, "canvas": ("rest" if rest_canvas else "blockListBlock") if canvas else None,
                        "channel": ch.kinds(), "cps": sorted(ch.cps), "missing": missing,
                        "class": "full" if not missing else ("advisory" if not blocking else "partial")})
            records.append(rec)
            out += [{"block": ident, "attr": attr, "link": m, "detail": details[m]} for m in missing]
    return out, records
