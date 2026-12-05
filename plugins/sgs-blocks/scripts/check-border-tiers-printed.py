#!/usr/bin/env python3
"""check-border-tiers-printed.py -- every border caller prints the per-device widths.

THE RULE: a border width may be stored per device ({desktop, tablet, mobile} boxes). includes/helpers-border-style.php::
sgs_border_element_decls() returns the tablet and mobile width declarations in its `tablet` and `mobile` lists; a PHP
file that calls it and never reads those two lists drops the per-device width silently (it paints the desktop width on
every device).

WHAT IT FLAGS
  no-tablet-list  a PHP file calling sgs_border_element_decls() that never reads a 'tablet' key
  no-mobile-list  the same for a 'mobile' key

WHAT COUNTS AS PRINTING. The file reads the key itself, or it hands the assembler's result to a PRINTER: a function defined
anywhere in the plugin whose body reads both keys (sgs_buybox_border_tail, sgs_cart_border_rules and the like). The result is
followed into the printer: a variable assigned from the assembler (or a producer) must be passed WHOLE as an argument of the
printer's call (or the call itself nested inside it); a printer called with anything else (sgs_resolve_tier( $attributes ), or only
`$b['base']`) clears nothing. A PRODUCER is a function
that returns sgs_border_element_decls()'s result unchanged (file_zone_native_border_decls): the wrapper's own call is not
checked, and a file calling the wrapper is held to the same rule as a file calling the assembler.

THE TRIAD
  --survey     list every caller and what it reads
  --check      exit 1 on any caller missing a list (the gate)
  --self-test  a red fixture and a green one, proving it can still fail

Run from plugins/sgs-blocks:  python scripts/check-border-tiers-printed.py --check
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

PLUGIN = Path(__file__).resolve().parents[1]
ROOTS = (PLUGIN / "src", PLUGIN / "includes")
DEFINER = "helpers-border-style.php"

CALL = re.compile(r"(?<![\w>:$])sgs_border_element_decls\s*\(")
TABLET = re.compile(r"""['"]tablet['"]""")
MOBILE = re.compile(r"""['"]mobile['"]""")


def _code_lines(text: str):
    for line in text.splitlines():
        s = line.strip()
        if s.startswith(("*", "//", "#", "/*")):
            continue
        yield line


FUNC = re.compile(r"\bfunction\s+(\w+)\s*\(")
RETURNS_DECLS = re.compile(r"\breturn\s+sgs_border_element_decls\s*\(")


def _code(text: str) -> str:
    return "\n".join(_code_lines(text))


def _chunks(code: str) -> list[tuple[str, str]]:
    """(function name, its text up to the next named function) for each named function in the code."""
    marks = [(m.start(), m.group(1)) for m in FUNC.finditer(code)]
    return [(name, code[at:(marks[i + 1][0] if i + 1 < len(marks) else len(code))]) for i, (at, name) in enumerate(marks)]


def roles(codes: list[str]) -> tuple[frozenset, frozenset]:
    """(producers, printers) over a set of PHP sources (comments already dropped)."""
    producers, printers = set(), set()
    for code in codes:
        for name, body in _chunks(code):
            if name == "sgs_border_element_decls":
                continue
            if RETURNS_DECLS.search(body):
                producers.add(name)
            if TABLET.search(body) and MOBILE.search(body):
                printers.add(name)
    return frozenset(producers), frozenset(printers)


def _calls(name: str, code: str) -> bool:
    return re.search(r"(?<![\w>:$])" + re.escape(name) + r"\s*\(", code) is not None


def _call_args(code: str, name: str) -> list[str]:
    """The argument text of every call to `name` in the code (up to the matching close parenthesis)."""
    out = []
    for m in re.finditer(r"(?<![\w>:$])" + re.escape(name) + r"\s*\(", code):
        depth, i = 1, m.end()
        while i < len(code) and depth:
            depth += {"(": 1, ")": -1}.get(code[i], 0)
            i += 1
        out.append(code[m.end():i - 1])
    return out


def _result_vars(code: str, makers: frozenset) -> set[str]:
    """Variables that hold the assembler's result: assigned from a call to it or a producer (`$b = sgs_border_element_decls(...)`),
    assigned an `array( ... )` that contains such a call, or the variables a `foreach` pulls out of one of those."""
    names = "|".join(re.escape(n) for n in sorted(makers | {"sgs_border_element_decls"}))
    maker_call = re.compile(r"(?<![\w>:$])(?:" + names + r")\s*\(")
    held = {
        m.group(1)
        for m in re.finditer(r"(\$\w+)(?:\s*\[[^\]]*\])*\s*=\s*@?\s*" + maker_call.pattern, code)
    }
    for m in re.finditer(r"(\$\w+)\s*=\s*array\s*\(", code):
        depth, i = 1, m.end()
        while i < len(code) and depth:
            depth += {"(": 1, ")": -1}.get(code[i], 0)
            i += 1
        if maker_call.search(code[m.end():i - 1]):
            held.add(m.group(1))
    for m in re.finditer(r"\bforeach\s*\(", code):
        depth, i = 1, m.end()
        while i < len(code) and depth:
            depth += {"(": 1, ")": -1}.get(code[i], 0)
            i += 1
        source, _, targets = code[m.end():i - 1].partition(" as ")
        if re.sub(r"\s+", "", source) in {re.sub(r"\s+", "", v) for v in held}:
            held.update(re.findall(r"\$\w+", targets))
    return held


def _hands_result_to_printer(code: str, producers: frozenset, printers: frozenset) -> bool:
    """True when some printer's call receives the assembler's result whole: its variable, or the producing call itself."""
    makers = producers | {"sgs_border_element_decls"}
    result_vars = _result_vars(code, producers)
    for printer in printers:
        for args in _call_args(code, printer):
            if any(_calls(maker, args) for maker in makers):
                return True
            if any(re.search(re.escape(v) + r"(?!\s*\[)", args) for v in result_vars):
                return True
    return False


def analyse(text: str, producers: frozenset = frozenset(), printers: frozenset = frozenset()) -> list[str]:
    """Rule ids a PHP source breaks; empty when it makes no call or prints both lists."""
    code = _code(text)
    if re.search(r"function\s+sgs_border_element_decls\b", code):
        return []
    # A producer's own body is the wrapper, not a caller that prints.
    for name, body in _chunks(code):
        if name in producers:
            code = code.replace(body, "")
    if not (CALL.search(code) or any(_calls(name, code) for name in producers)):
        return []
    if _hands_result_to_printer(code, producers, printers):
        return []
    out = []
    if not TABLET.search(code):
        out.append("no-tablet-list")
    if not MOBILE.search(code):
        out.append("no-mobile-list")
    return out


def scan() -> list[tuple[str, list[str]]]:
    files = [p for root in ROOTS for p in sorted(root.rglob("*.php")) if p.name != DEFINER]
    texts = {p: p.read_text(encoding="utf-8", errors="replace") for p in files}
    producers, printers = roles([_code(x) for x in texts.values()])
    hits = []
    for path, text in texts.items():
        rules = analyse(text, producers, printers)
        if rules:
            hits.append((path.relative_to(PLUGIN).as_posix(), rules))
    return hits


def cmd_survey() -> int:
    for rel, rules in scan():
        print(f"{rel}: {', '.join(rules)}")
    print(f"[border-tiers] {len(scan())} caller(s) missing a list.")
    return 0


def cmd_check() -> int:
    hits = scan()
    for rel, rules in hits:
        print(f"{rel}: {', '.join(rules)}")
    if hits:
        print(
            f"[border-tiers] FAIL: {len(hits)} file(s) call sgs_border_element_decls() without printing its "
            "tablet and mobile lists (emit them in @media(max-width:1023px) / (max-width:767px))."
        )
        return 1
    print("[border-tiers] OK: every border caller reads the tablet and mobile lists.")
    return 0


def cmd_self_test() -> int:
    red = "<?php\n$b = sgs_border_element_decls( $attributes, '', $sel );\n$css .= implode( ';', $b['base'] );\n"
    green = (
        "<?php\n$b = sgs_border_element_decls( $attributes, '', $sel );\n"
        "if ( $b['tablet'] ) { $css .= '@media(max-width:1023px){}'; }\n"
        "if ( $b['mobile'] ) { $css .= '@media(max-width:767px){}'; }\n"
    )
    comment_only = "<?php\n// sgs_border_element_decls( $a ) is described here\n"
    printer_src = "<?php\nfunction tail( $b ) { foreach ( array( 'tablet', 'mobile' ) as $t ) { $x[] = $b[ $t ]; } }\n"
    wrapper_src = "<?php\nfunction wrap( $a ) {\n\treturn sgs_border_element_decls( $a, 'x', '.y' );\n}\n"
    via_printer = "<?php\n$b = sgs_border_element_decls( $attributes, '', $sel );\n$css .= tail( $b );\n"
    via_wrapper = "<?php\n$b = wrap( $attributes );\n$css .= implode( ';', $b['base'] );\n"
    # The planted faults: the printer is called, but not with the assembler's result.
    resolve_src = "<?php\nfunction sgs_resolve_tier( $v ) { return array( 'tablet' => $v['tablet'], 'mobile' => $v['mobile'] ); }\n"
    unrelated_printer = (
        "<?php\n$b = sgs_border_element_decls( $attributes, '', $sel );\n$css .= implode( ';', $b['base'] );\n"
        "$other = sgs_resolve_tier( $attributes );\n"
    )
    base_only_to_printer = "<?php\n$b = sgs_border_element_decls( $attributes, '', $sel );\n$css .= sgs_resolve_tier( $b['base'] );\n"
    nested_call = "<?php\n$css .= tail( sgs_border_element_decls( $attributes, '', $sel ) );\n"
    via_producer_var = "<?php\n$b = wrap( $attributes );\n$css .= tail( $b );\n"
    via_list = (
        "<?php\n$parts = array( array( sgs_border_element_decls( $attributes, '', $sel ), $sel ) );\n"
        "foreach ( $parts as list( $border, $selector ) ) { $css .= tail( $border ); }\n"
    )
    list_unrelated = (
        "<?php\n$parts = array( array( sgs_border_element_decls( $attributes, '', $sel ), $sel ) );\n"
        "foreach ( $parts as list( $border, $selector ) ) { $css .= $border['base']; }\n$css .= tail( $attributes );\n"
    )
    producers, printers = roles([_code(printer_src), _code(wrapper_src), _code(resolve_src)])
    cases = (
        ("red fixture flagged", analyse(red) == ["no-tablet-list", "no-mobile-list"]),
        ("green fixture clean", analyse(green) == []),
        ("comment-only mention ignored", analyse(comment_only) == []),
        ("a printer is found by its body", printers == frozenset({"tail", "sgs_resolve_tier"})),
        ("a producer is found by its return", producers == frozenset({"wrap"})),
        ("handing the result to a printer is clean", analyse(via_printer, producers, printers) == []),
        ("the same call with no printer is flagged", analyse(via_printer) == ["no-tablet-list", "no-mobile-list"]),
        ("a printer called with something else does not clear the file (planted fault)", analyse(unrelated_printer, producers, printers) == ["no-tablet-list", "no-mobile-list"]),
        ("a printer given only the base list does not clear the file (planted fault)", analyse(base_only_to_printer, producers, printers) == ["no-tablet-list", "no-mobile-list"]),
        ("the assembler call nested in a printer's call is clean", analyse(nested_call, producers, printers) == []),
        ("a producer's result handed to a printer is clean", analyse(via_producer_var, producers, printers) == []),
        ("results gathered in a list and printed through the loop variable are clean", analyse(via_list, producers, printers) == []),
        ("a list of results whose printer gets something else is flagged (planted fault)", analyse(list_unrelated, producers, printers) == ["no-tablet-list", "no-mobile-list"]),
        ("a producer's own body is not a caller", analyse(wrapper_src, producers, printers) == []),
        ("a caller of a producer that prints nothing is flagged", analyse(via_wrapper, producers, printers) == ["no-tablet-list", "no-mobile-list"]),
    )
    failures = 0
    for name, ok in cases:
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")
        failures += 0 if ok else 1
    print(f"[border-tiers self-test] {len(cases) - failures}/{len(cases)} passed.")
    return 1 if failures else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--survey", action="store_true")
    g.add_argument("--check", action="store_true")
    g.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.survey:
        return cmd_survey()
    if a.check:
        return cmd_check()
    return cmd_self_test()


if __name__ == "__main__":
    sys.exit(main())
