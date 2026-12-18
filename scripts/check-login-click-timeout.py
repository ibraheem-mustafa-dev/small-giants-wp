#!/usr/bin/env python3
"""
Every click on WordPress's Log In button names its own timeout: refuses a `click( '#wp-submit' )` that leaves Playwright's 30 s default.

WHY
---
Playwright's click waits for the navigation it starts. Under a full run's load a local copy posts wp-login.php in over
30 s, so a click with the default timeout throws even when the paired wait for the admin page allows 90 s. The 18
December consolidated rebuild died at its build stage on exactly that (scripts/lib/wp-session.js::ensureLoggedIn, the
shared login of every page build), after Fill had read every surface. The click takes the same bound as the wait it pairs
with, or a named one (`{ timeout: ADMIN_LOAD_MS }`).

WHAT IS REPORTED
----------------
A call `click( '#wp-submit' ... )` (any quote, any receiver) whose argument list holds no `timeout`.

SCOPE: tracked and untracked-but-not-ignored .js .mjs .cjs files, outside node_modules, vendor, build output and the
dated reports under .claude/reports (frozen evidence).

MODES
-----
  --survey   every hit, by file and line
  --check    exit 1 on any hit
  --self-test  the detector flags each planted shape and ignores the clean ones
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
EXTS = (".js", ".mjs", ".cjs")
SKIP = re.compile(r"(^|/)(node_modules|vendor|build|dist)/|^\.claude/reports/")
CLICK = re.compile(r"""\.click\(\s*(['"])#wp-submit\1""")


def call_args(text: str, start: int) -> str:
    """The argument text of the call whose open parenthesis is at `start`, to its matching close (strings respected)."""
    depth, i, quote = 0, start, None
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\":
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in "'\"`":
            quote = c
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return text[start + 1:i]
        i += 1
    return text[start + 1:]


def hits_in(text: str) -> list[int]:
    """1-based line numbers of each Log In click with no timeout in its arguments."""
    out = []
    for m in CLICK.finditer(text):
        args = call_args(text, text.index("(", m.start()))
        if "timeout" not in args:
            out.append(text.count("\n", 0, m.start()) + 1)
    return out


def files() -> list[str]:
    listed = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=REPO, capture_output=True, text=True, check=True).stdout
    return [f for f in listed.splitlines() if f.endswith(EXTS) and not SKIP.search(f)]


def survey() -> list[tuple[str, int]]:
    found = []
    for f in files():
        p = REPO / f
        if not p.is_file():
            continue
        text = p.read_text(encoding="utf-8", errors="replace")
        if "#wp-submit" in text:
            found += [(f, n) for n in hits_in(text)]
    return found


def self_test() -> int:
    bad = [
        "await page.click( '#wp-submit' );",
        'await Promise.all( [ page.waitForURL( /wp-admin/, { timeout: 90000 } ), page.click( "#wp-submit" ) ] );',
        "adm.click('#wp-submit', { force: true })",
    ]
    good = [
        "await page.click( '#wp-submit', { timeout: 90000 } );",
        "page.click( '#wp-submit', { timeout: ADMIN_LOAD_MS } )",
        "page.click( '#submit' );",
        "page.fill( '#wp-submit', 'x' );",
    ]
    failed = [s for s in bad if not hits_in(s)] + [s for s in good if hits_in(s)]
    for s in failed:
        print(f"self-test: wrong verdict for: {s}")
    print("self-test: " + ("FAIL" if failed else f"ok ({len(bad)} planted shapes flagged, {len(good)} clean ones passed)"))
    return 1 if failed else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.strip().splitlines()[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--survey", action="store_true")
    g.add_argument("--check", action="store_true")
    g.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    found = survey()
    for f, n in found:
        print(f"{f}:{n}: click('#wp-submit') with no timeout (Playwright's 30 s default)")
    if a.check:
        print(f"check-login-click-timeout: {'FAIL' if found else 'OK'} ({len(found)} hit(s))")
        return 1 if found else 0
    print(f"{len(found)} hit(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
