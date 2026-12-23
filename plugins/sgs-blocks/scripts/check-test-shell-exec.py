#!/usr/bin/env python3
"""
check-test-shell-exec.py: every test and test trait runs commands through sgs_shell_exec(), so a block render costs a
request to the warm PHP process (scripts/qa/lib/php-service/) instead of a PHP start and a fresh compile.

A raw `shell_exec(` call in tests/php/*Test.php or *Trait.php fails. sgs_shell_exec() runs anything that is not a harness
render through shell_exec() unchanged, so the one exempt call is one that must run the old way (a test comparing the two):
its line says `// raw on purpose`. The stand-alone `run-*.php` runners load no bootstrap
and are not read.

    python scripts/check-test-shell-exec.py --survey      # list every raw call
    python scripts/check-test-shell-exec.py --fix         # rewrite them
    python scripts/check-test-shell-exec.py --check       # exit 1 while any is left
    python scripts/check-test-shell-exec.py --self-test
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

_TESTS = Path(__file__).resolve().parent.parent / "tests" / "php"
# A comment or a string literal is skipped whole, so a test that looks for the words in a source file is left alone.
_TOKENS = re.compile(
    r"""(?P<skip>//[^\n]*|\#(?!\[)[^\n]*|/\*.*?\*/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|<<<\s*['"]?(\w+)['"]?.*?^\s*\2\b)"""
    r"""|(?P<call>(?<![\w$>:\\])\\?shell_exec(?=\s*\())""",
    re.S | re.M,
)


def calls(text: str) -> list[tuple[int, int]]:
    """(start, end) of every raw shell_exec name that is a call in PHP code."""
    return [m.span("call") for m in _TOKENS.finditer(text)
            if m.group("call") and not _declares(text, m.start("call")) and not _on_purpose(text, m.end("call"))]


def _on_purpose(text: str, at: int) -> bool:
    end = text.find("\n", at)
    return "// raw on purpose" in text[at:end if end >= 0 else len(text)]


def _declares(text: str, at: int) -> bool:
    return text[:at].rstrip().endswith("function")


def rewrite(text: str) -> str:
    for start, end in reversed(calls(text)):
        text = text[:start] + "sgs_shell_exec" + text[end:]
    return text


def files(folder: Path) -> list[Path]:
    return sorted(p for p in folder.rglob("*.php") if p.name.endswith(("Test.php", "Trait.php")))


def self_test() -> int:
    failures: list[str] = []

    def check(name: str, cond: bool) -> None:
        print(f"  [{'ok' if cond else 'FAIL'}] {name}")
        if not cond:
            failures.append(name)

    planted = "<?php\n$a = shell_exec( $cmd );\n$b = (string) \\shell_exec($c);\n"
    check("a raw call is found, with or without the leading backslash", len(calls(planted)) == 2)
    check("the fix leaves none", calls(rewrite(planted)) == [] and rewrite(planted).count("sgs_shell_exec") == 2)
    quiet = "<?php\n// shell_exec( x )\n/* shell_exec( y ) */\n$s = 'shell_exec(';\n$t = \"shell_exec( $z )\";\nsgs_shell_exec( $c );\n$o->shell_exec( 1 );\nfunction shell_exec( $x ) {}\n"
    check("comments, strings, the helper, methods and declarations are left alone", calls(quiet) == [] and rewrite(quiet) == quiet)
    check("a call marked raw on purpose is left alone, and only on its own line",
          len(calls("<?php\nshell_exec( $a ); // raw on purpose\nshell_exec( $b );\n")) == 1)
    check("a call after a string holding a quote is still found", len(calls("<?php $a = 'it\\'s'; shell_exec( $c );")) == 1)
    check("the tests folder holds test files to read", len(files(_TESTS)) > 100)
    print(f"[test-shell-exec] self-test: {'PASS' if not failures else 'FAIL ' + ', '.join(failures)}")
    return 1 if failures else 0


def main(argv: list[str]) -> int:
    mode = argv[0] if argv else "--check"
    if mode == "--self-test":
        return self_test()
    if mode not in ("--survey", "--fix", "--check"):
        print(__doc__)
        return 2
    found = 0
    read = files(_TESTS)
    if not read:
        print(f"[test-shell-exec] FATAL: no test file under {_TESTS}")
        return 2
    for path in read:
        text = path.read_bytes().decode("utf-8", "surrogateescape")
        spans = calls(text)
        if not spans:
            continue
        found += len(spans)
        rel = path.relative_to(_TESTS.parent.parent).as_posix()
        if mode == "--fix":
            path.write_bytes(rewrite(text).encode("utf-8", "surrogateescape"))
            print(f"rewrote {len(spans)} in {rel}")
        else:
            for start, _ in spans:
                print(f"{rel}:{text.count(chr(10), 0, start) + 1}: raw shell_exec(); call sgs_shell_exec() (scripts/check-test-shell-exec.py --fix)")
    print(f"[test-shell-exec] {found} raw call(s) in {len(read)} test files" + (" rewritten" if mode == "--fix" else ""))
    return 1 if mode == "--check" and found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
