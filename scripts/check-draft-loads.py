#!/usr/bin/env python3
"""
A draft is loaded through the check that it came up: refuses a new page load in draft-reading code that skips it.

THE RULE
--------
A Claude Design draft fetches its runtime from the internet. When that fails the page still fires `load`, draws nothing, and
every read of it says "not shown": a wrong record that looks like a right one. So every load of a draft goes through
`scripts/computed-route/lib/draft-boot.mjs::loadDraft` (or, inside a page's own reader, waits for its own proof of a boot):

    await loadDraft( page, () => page.goto( url ), { what: 'read 1024px' } );
    const load = () => page.goto( url );
    await ( 'draft' === side ? loadDraft( page, load, { what } ) : load() );

WHAT IS COUNTED
---------------
A line calling `.goto(` or `gotoRetrying(` in a file that mentions "draft", unless the same line calls loadDraft (or
loadDraftPage), or the line defines a closure that a loadDraft call just below is given. Each such line is either a new
unguarded draft load or a load of something else, and REVIEWED says how many of the second kind each file holds and why.

SCOPE: tracked and untracked-but-not-ignored .py .mjs .cjs .js files, outside node_modules, vendor, build output, archives,
reports, test folders and test files, client folders (sites/, reference/) and this file.

MODES
-----
  --survey      every counted line, by file, against its reviewed count
  --check       exit 1 when a file holds more or fewer counted lines than its reviewed count
  --self-test   the detector counts each planted unguarded shape and ignores the guarded ones
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Tuple

REPO = Path(__file__).resolve().parent.parent

EXTENSIONS = (".py", ".mjs", ".cjs", ".js")
SKIP_PARTS = ("node_modules/", "/vendor/", "/build/", "/archive/", "/reports/", "/tests/", "/test/", "/fixtures/", "/backups/", "/sites/", "/reference/")
SKIP_NAMES = re.compile(r"(^|/)(test_[^/]*|[^/]*\.test\.[a-z]+)$")

LOAD = re.compile(r"\.goto\(|\bgotoRetrying\(")
NOT_A_CALL = re.compile(r"^\s*(//|\*|#|/\*|import\b)|function gotoRetrying")
GUARD = re.compile(r"\bloadDraft(Page)?\(")
CLOSURE = re.compile(r"\bconst\s+(\w+)\s*=")
# How many lines below a `const load = ...` its loadDraft call may sit.
CLOSURE_REACH = 10

S = "scripts/computed-route/"
P = "plugins/sgs-blocks/scripts/"

# path -> (counted lines, why none of them is an unguarded draft load).
REVIEWED: Dict[str, Tuple[int, str]] = {
    # The draft, loaded with a proof of its own.
    S + "lib/intake-harness.mjs": (1, "gotoDraft waits for the runtime's stamped template and throws without it"),
    S + "lib/intake-sandbox.mjs": (1, "visit waits for the runtime's stamped template and throws without it"),
    S + "lib/runtime-probe.mjs": (1, "the probe checks the runtime's stamps and throws without them"),
    S + "lib/part-look-run.mjs": (1, "openOnce, whose caller proves the boot with draftUp"),
    S + "lib/ledger-page.mjs": (1, "the timeout's second try inside the load that loadDraft is given"),
    S + "tools/act-check.mjs": (1, "inside load(), which the draft side runs through loadDraft"),
    S + "lib/after-clone-read.mjs": (1, "openSide's own load, through h.goto, which it wraps in guardDraft on a draft page"),
    S + "lib/after-clone-act.mjs": (2, "the draft's h.goto, which openSide guards, and the clone's"),
    S + "lib/after-clone-site.mjs": (2, "the draft's h.goto, which openSide guards, and the clone's product page"),
    S + "lib/after-clone-surface.mjs": (1, "h.goto of a side from openSide, which guards the draft's"),
    S + "lib/apply-space-states.mjs": (1, "the local clone copy"),
    # The loaders themselves.
    S + "lib/draft-boot.mjs": (1, "the blank page between two tries"),
    S + "lib/goto-retry.mjs": (2, "the retry helper; its callers are counted"),
    "scripts/parity/draft-live-walk.mjs": (2, "both sides load through h.goto, which lib/draft-guard.mjs wraps in loadDraft on a draft page"),
    "scripts/parity/lib/helpers.mjs": (2, "h.goto's own loads; fill-read and fill-entrance give it to loadDraft"),
    # Drafts with no runtime, and pages that are not a draft.
    P + "nav-qa/palette-contrast-sweep.mjs": (1, "a plain HTML panel file, with no runtime to fail"),
    S + "tools/draft-viewer.mjs": (2, "opens both pages for a person to look at; reads nothing"),
    S + "tools/vision-capture.mjs": (1, "the live page"),
    S + "lib/pairs-page.mjs": (1, "the live page"),
    S + "lib/trial-run.mjs": (1, "the live page"),
    S + "lib/winning-rule.mjs": (1, "the live page"),
    S + "lib/gate-probes.mjs": (1, "the live origin"),
    S + "lib/leftovers-paint.mjs": (1, "a built page"),
    S + "lib/small-targets.mjs": (1, "a built page"),
    S + "lib/solve-drawing.mjs": (1, "the local clone's own page, refused without its x-sgs-drawing header"),
    S + "lib/site-check-nav.mjs": (1, "a built page"),
    S + "site-check.mjs": (9, "built pages"),
    S + "apply-options.mjs": (1, "the site being written"),
    S + "lib/part-derive-live.mjs": (2, "the calibration site"),
    S + "lib/part-look-verify.mjs": (4, "the site being checked"),
    S + "lib/part-look-signed-in.mjs": (5, "the live shop pages and its sign-in"),
    "scripts/parity/lib/prime.mjs": (1, "the live page that fills a basket"),
    "scripts/wp-build-page.js": (1, "the block editor, through the one openEditor retry load"),
    P + "check-device-toggle.js": (3, "the WordPress admin"),
    P + "motion-qa/probe-marquee.mjs": (1, "a live page"),
    P + "motion-qa/probe-sheen.mjs": (2, "a harness page and a live page"),
    P + "qa/social-icon-draft-compare.mjs": (2, "the live page or a saved copy of it; its draft opens in qa/lib/social-icon-targets.mjs"),
    P + "nav-qa/gate3c/parity-indus.mjs": (2, "a walker config: draft-live-walk loads them"),
    P + "nav-qa/gate3c/parity-lamalama.mjs": (2, "a walker config of two public sites"),
}


def scoped_out(rel: str) -> bool:
    slashed = "/" + rel
    return rel == "scripts/check-draft-loads.py" or any(p in slashed for p in SKIP_PARTS) or bool(SKIP_NAMES.search(rel))


def scan_text(text: str) -> List[Tuple[int, str]]:
    """(line number, line) for each load in `text` that no loadDraft covers; nothing for a file that never mentions a draft."""
    if "draft" not in text.lower():
        return []
    lines = text.splitlines()
    hits = []
    for i, line in enumerate(lines):
        if not LOAD.search(line) or NOT_A_CALL.search(line) or GUARD.search(line):
            continue
        closure = CLOSURE.search(line)
        if closure:
            given = re.compile(r"\bloadDraft(Page)?\(\s*\w+\s*,\s*" + closure.group(1) + r"\b")
            if any(given.search(later) for later in lines[i + 1:i + 1 + CLOSURE_REACH]):
                continue
        hits.append((i + 1, line.strip()))
    return hits


def survey() -> Dict[str, List[Tuple[int, str]]]:
    out = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--", *[f"*{e}" for e in EXTENSIONS]],
        cwd=REPO, capture_output=True, text=True, check=True,
    ).stdout.split("\n")
    found = {}
    for rel in sorted(f for f in out if f and not scoped_out(f)):
        try:
            text = (REPO / rel).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        hits = scan_text(text)
        if hits:
            found[rel] = hits
    return found


def run_survey() -> int:
    for rel, hits in survey().items():
        count, why = REVIEWED.get(rel, (0, "not reviewed"))
        print(f"{rel}: {len(hits)} counted, {count} reviewed ({why})")
        for number, line in hits:
            print(f"    {number}: {line[:170]}")
    return 0


def run_check() -> int:
    found = survey()
    failed = False
    for rel in sorted(set(found) | set(REVIEWED)):
        hits, count = found.get(rel, []), REVIEWED.get(rel, (0, ""))[0]
        if len(hits) == count:
            continue
        failed = True
        print(f"{rel}: {len(hits)} page loads outside loadDraft, {count} reviewed")
        for number, line in hits:
            print(f"    {number}: {line[:170]}")
    if failed:
        print("A draft is loaded through scripts/computed-route/lib/draft-boot.mjs::loadDraft, or a failed load reads as an empty surface. A load of something else is counted in REVIEWED in scripts/check-draft-loads.py, with why.")
        return 1
    print("check-draft-loads: no new page load skips the draft's boot check")
    return 0


# Planted shapes: (text, counted lines).
FIXTURES = [
    ("// draft\nawait page.goto( url );", 1),
    ("// draft\nawait gotoRetrying( page, draft, { waitUntil: 'load' } );", 1),
    ("# draft\npage.goto(url)", 1),
    ("// draft\nconst load = () => page.goto( url );\nawait load();", 1),
    ("// draft\nawait loadDraft( page, () => page.goto( a ), {} );\nawait page.goto( b );", 1),
    ("// draft\nawait loadDraft( page, () => page.goto( url ), { what } );", 0),
    ("// draft\nawait loadDraftPage( page, () => page.goto( url ), { what } );", 0),
    ("// draft\nconst load = () => page.goto( url );\nawait ( 'draft' === side ? loadDraft( page, load, { what } ) : load() );", 0),
    ("// draft\nconst goto = ( url ) => loadDraft( p, () => p.goto( url ), { what } );", 0),
    ("// draft: page.goto( url ) is a comment\nimport { gotoRetrying } from './goto-retry.mjs';", 0),
    ("await page.goto( url );", 0),
]


def run_self_test() -> int:
    failures = [f"{text!r}: expected {expected}, got {len(scan_text(text))}" for text, expected in FIXTURES if len(scan_text(text)) != expected]
    for rel in ("node_modules/x/a.js", "scripts/computed-route/tests/a.mjs", "sites/a/build/qa/probe.mjs", "scripts/a.test.mjs"):
        if not scoped_out(rel):
            failures.append(f"{rel} should be out of scope")
    for rel in REVIEWED:
        if not (REPO / rel).exists():
            failures.append(f"REVIEWED names a missing file: {rel}")
    for failure in failures:
        print("FAIL", failure)
    print(f"check-draft-loads self-test: {'FAILED' if failures else 'ok'} ({len(FIXTURES)} shapes)")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--survey", action="store_true")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return run_self_test()
    if args.check:
        return run_check()
    return run_survey()


if __name__ == "__main__":
    sys.exit(main())
