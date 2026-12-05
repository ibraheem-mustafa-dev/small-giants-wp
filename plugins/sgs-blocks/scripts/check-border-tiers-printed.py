#!/usr/bin/env python3
"""check-border-tiers-printed.py -- every border caller prints the per-device widths.

THE RULE: a border width may be stored per device ({desktop, tablet, mobile} boxes). includes/helpers-border-style.php::
sgs_border_element_decls() returns the tablet and mobile width declarations in its `tablet` and `mobile` lists; a PHP
file that calls it and never reads those two lists drops the per-device width silently (it paints the desktop width on
every device).

WHAT IT FLAGS
  no-tablet-list  a PHP file calling sgs_border_element_decls() that never reads a 'tablet' key
  no-mobile-list  the same for a 'mobile' key

WHAT COUNTS AS PRINTING. The file reads the key itself, or it hands the result to a PRINTER: a function defined anywhere in
the plugin whose body reads both keys (sgs_buybox_border_tail, sgs_cart_border_rules and the like). A PRODUCER is a function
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
    if any(_calls(name, code) for name in printers):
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
    producers, printers = roles([_code(printer_src), _code(wrapper_src)])
    cases = (
        ("red fixture flagged", analyse(red) == ["no-tablet-list", "no-mobile-list"]),
        ("green fixture clean", analyse(green) == []),
        ("comment-only mention ignored", analyse(comment_only) == []),
        ("a printer is found by its body", printers == frozenset({"tail"})),
        ("a producer is found by its return", producers == frozenset({"wrap"})),
        ("handing the result to a printer is clean", analyse(via_printer, producers, printers) == []),
        ("the same call with no printer is flagged", analyse(via_printer) == ["no-tablet-list", "no-mobile-list"]),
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
