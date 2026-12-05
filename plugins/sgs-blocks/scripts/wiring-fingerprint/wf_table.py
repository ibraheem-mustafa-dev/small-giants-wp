"""The names the Cart and Checkout look table builds (`includes/woocommerce/commerce-look/selectors.json`).

The table names each setting as a row prefix plus a column suffix, so no editor file or PHP emitter holds the name as a
literal. The one reader of that JSON is `scripts/generate-commerce-look-table.js` (`--names`), the same code that writes
the roster rows, so this gate and the generator cannot disagree about which settings the table defines. A setting whose
column is dropped from its row is absent from this set and is reported like any other unwired attribute.

The shop-settings table (`includes/woocommerce/shop-settings/settings.json`, one row per attribute) is wired the same way,
through the table instead of by literal, and `shop_setting_rows` is its one reader. Its three wiring facts are read from the
files that carry them: the control types `src/blocks/extensions/shop-settings/panels.js` draws (`shop_panel_controls`), and the
Customizer ids the front end reads through `sgs_shop_setting` (`shop_read_ids`: the plugin's emitters plus the theme's `inc/`).
"""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from wf_paths import SCRIPTS
from wf_php import brace_body, loop_literals, mask_strings, read, split_arg_spans, strip_php_comments

GENERATOR = SCRIPTS / "generate-commerce-look-table.js"
TABLE_REL = Path("includes") / "woocommerce" / "commerce-look" / "selectors.json"


def table_attribute_names(plugin: Path, node: str = "node") -> frozenset[str]:
    """Every setting name the table in `plugin` defines; empty when the plugin has no table."""
    table = plugin / TABLE_REL
    if not table.exists():
        return frozenset()
    proc = subprocess.run([node, str(GENERATOR), "--names", str(table)], capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"generate-commerce-look-table.js --names failed (exit {proc.returncode}): {proc.stderr[:800]}")
    return frozenset(json.loads(proc.stdout))


SHOP_TABLE_REL = Path("includes") / "woocommerce" / "shop-settings" / "settings.json"
SHOP_READER = "sgs_shop_setting"
_CASE_RE = re.compile(r"""\bcase\s+(['"])([\w-]+)\1\s*:""")
_FUNC_RE = re.compile(r"\bfunction\s+(\w+)\s*\(([^)]*)\)[^{;]*\{")
_REQUIRE_RE = re.compile(r"""\brequire(?:_once)?\s*\(?\s*__DIR__\s*\.\s*['"]/([^'"]+\.php)['"]""")
_LITERAL_ARG_RE = re.compile(r"""\s*(['"])([^'"$]+)\1\s*""")
_VAR_ARG_RE = re.compile(r"\s*\$(\w+)(?:\s*\[[^\]]*\])?\s*")


def shop_setting_rows(plugin: Path) -> tuple[dict, ...]:
    """Every row of the shop-settings table in `plugin`; empty when the plugin has none."""
    table = plugin / SHOP_TABLE_REL
    if not table.exists():
        return ()
    return tuple(json.loads(table.read_text(encoding="utf-8")).get("settings", ()))


def shop_panel_controls(panels_src: str) -> frozenset[str]:
    """The `control` types the panels file draws, or empty when it does not draw its rows from the table: it must import the
    table and switch on each row's `control`, and a control type with no `case` is drawn by nothing."""
    imported = re.search(r"""import\s+(\w+)\s+from\s+['"][^'"]*shop-settings/settings\.json['"]""", panels_src)
    if not imported or not re.search(r"\b" + imported.group(1) + r"\.settings\b", panels_src):
        return frozenset()
    if not re.search(r"switch\s*\(\s*row\.control\s*\)", panels_src):
        return frozenset()
    return frozenset(m.group(2) for m in _CASE_RE.finditer(panels_src))


def theme_inc_sources(theme: Path) -> dict[str, str]:
    """The comment-stripped PHP of every theme file `functions.php` loads, directly or through another loaded file
    (`require_once __DIR__ . '/inc/x.php'`), keyed by theme-relative path."""
    out: dict[str, str] = {}
    root = theme.resolve()
    queue = [root / "functions.php"]
    while queue:
        path = queue.pop()
        key = path.relative_to(root).as_posix() if path.is_relative_to(root) else path.as_posix()
        if key in out or not path.exists():
            continue
        out[key] = strip_php_comments(read(path))
        queue += [(path.parent / m.group(1)).resolve() for m in _REQUIRE_RE.finditer(out[key])]
    return out


def shop_read_ids(sources: list[str], row_ids: frozenset[str]) -> frozenset[str]:
    """The Customizer ids (of `row_ids`) the PHP in `sources` reads through `sgs_shop_setting`.

    A reader is `sgs_shop_setting` itself and every function that hands its first parameter on to a reader (the theme's
    `shop_block_setting( $id )`, then `shop_controls_look_value( $id )` over it). A call to a reader counts for the id it names:
    a quoted id, or a variable the call takes from an enclosing `foreach` over an array literal. A variable it cannot resolve
    credits nothing."""
    masks = [mask_strings(src) for src in sources]
    funcs: list[tuple[str, str, str]] = []   # (name, first parameter, body)
    for src, mask in zip(sources, masks, strict=True):
        for m in _FUNC_RE.finditer(mask):
            first = re.match(r"[^$]*\$(\w+)", src[m.start(2):m.end(2)])
            if first:
                funcs.append((m.group(1), first.group(1), brace_body(src, m.end() - 1, mask)))
    readers = {SHOP_READER}
    grown = True
    while grown:
        grown = False
        for name, param, body in funcs:
            if name in readers:
                continue
            body_mask = mask_strings(body)
            for _pos, arg in _calls(body, body_mask, readers):
                var = _VAR_ARG_RE.fullmatch(arg)
                if var and var.group(1) == param and not arg.strip().endswith("]"):
                    readers.add(name)
                    grown = True
                    break
    ids: set[str] = set()
    for src, mask in zip(sources, masks, strict=True):
        for pos, arg in _calls(src, mask, readers):
            lit = _LITERAL_ARG_RE.fullmatch(arg)
            var = _VAR_ARG_RE.fullmatch(arg)
            if lit:
                ids.add(lit.group(2))
            elif var:
                ids.update(loop_literals(src, mask, pos, var.group(1), keyed_tuples=True))
    return frozenset(ids) & row_ids


def _calls(src: str, mask: str, names: set[str]) -> list[tuple[int, str]]:
    """(offset, first argument text) of every call of a function in `names` (a definition is not a call)."""
    namespace = r"(?:\\?\w+\\)*"
    pattern = re.compile(r"(?<![\w$>:])" + namespace + "(" + "|".join(sorted(map(re.escape, names))) + r")\s*\(")
    out = []
    for m in pattern.finditer(mask):
        if re.search(r"\bfunction\s+(?:&\s*)?$", mask[:m.start(1)]):
            continue
        spans = split_arg_spans(src, m.end() - 1)
        if spans:
            out.append((m.start(), src[spans[0][0]:spans[0][1]]))
    return out
