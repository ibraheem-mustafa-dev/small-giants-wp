#!/usr/bin/env python3
"""check-text-boxes.py — a multi-line text box grows downwards only.

A browser lets every `<textarea>` be dragged both ways unless a style says otherwise, so a dragged box breaks out of its
column, drawer or checkout step. One zero-specificity rule in the theme's base stylesheet covers every box on the front end
(SGS blocks, WooCommerce, WordPress comments, blocks not written yet):

    :where(textarea) { box-sizing: border-box; max-width: 100%; resize: vertical; }

THE RULES
  1. theme/sgs-theme/assets/css/utilities.css holds that rule: selector `:where(textarea)`, `resize` of vertical, block or
     none, `max-width: 100%` and `box-sizing: border-box`.
  2. No front-end CSS opens a box sideways again: `resize: both`, `horizontal` or `inline` in the theme's or the plugin's
     stylesheets, or in CSS the plugin prints from PHP. Editor-only sheets (editor*.css) and admin assets are not scanned.

  --check       exit 1 on a finding
  --self-test   planted positive and negative fixtures

Run from plugins/sgs-blocks:  python scripts/check-text-boxes.py --check
"""
from __future__ import annotations

import argparse
import re
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

REPO = Path(__file__).resolve().parents[3]
BASE_SHEET = "theme/sgs-theme/assets/css/utilities.css"
SCAN = (
    ("theme/sgs-theme", ("*.css", "*.php")),
    ("plugins/sgs-blocks/src", ("*.css", "*.scss", "*.php")),
    ("plugins/sgs-blocks/assets", ("*.css",)),
    ("plugins/sgs-blocks/includes", ("*.css", "*.php")),
)
SKIP_PARTS = {"node_modules", "vendor", "build", "tests", "admin"}
SIDEWAYS = re.compile(r"(?<![-\w])resize\s*:\s*(both|horizontal|inline)\b", re.I)
COMMENT = re.compile(r"/\*.*?\*/", re.S)


def _strip(text: str) -> str:
    """Comments blanked, line numbers kept."""
    return COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), text)


def base_findings(root: Path) -> list[str]:
    sheet = root / BASE_SHEET
    if not sheet.is_file():
        return [f"{BASE_SHEET}: missing"]
    css = _strip(sheet.read_text(encoding="utf-8"))
    for match in re.finditer(r"(?:^|\})\s*:where\(\s*textarea\s*\)\s*\{([^}]*)\}", css):
        decls = {
            name.strip().lower(): value.strip().lower()
            for name, _, value in (d.partition(":") for d in match.group(1).split(";"))
            if value
        }
        missing = []
        if decls.get("resize") not in ("vertical", "block", "none"):
            missing.append("resize: vertical")
        if decls.get("max-width") != "100%":
            missing.append("max-width: 100%")
        if decls.get("box-sizing") != "border-box":
            missing.append("box-sizing: border-box")
        return [f"{BASE_SHEET}: the :where(textarea) rule lacks {', '.join(missing)}"] if missing else []
    return [f"{BASE_SHEET}: no :where(textarea) base rule, so every text box can be dragged sideways"]


def sideways_findings(root: Path) -> list[str]:
    found = []
    for folder, patterns in SCAN:
        base = root / folder
        for pattern in patterns:
            for path in sorted(base.rglob(pattern)):
                rel = path.relative_to(root)
                if SKIP_PARTS.intersection(rel.parts) or path.name.startswith("editor"):
                    continue
                text = _strip(path.read_text(encoding="utf-8", errors="replace"))
                for match in SIDEWAYS.finditer(text):
                    line = text.count("\n", 0, match.start()) + 1
                    found.append(f"{rel.as_posix()}:{line}: resize: {match.group(1)} lets a box be dragged sideways")
    return found


def findings(root: Path) -> list[str]:
    return base_findings(root) + sideways_findings(root)


def self_test() -> int:
    good = ":where(textarea) {\n\tbox-sizing: border-box;\n\tmax-width: 100%;\n\tresize: vertical;\n}\n"
    cases = (
        ("the base rule alone passes", good, ".a{resize:vertical}", 0),
        ("no base rule", ":where(input){color:red}", ".a{resize:none}", 1),
        ("a base rule that still opens sideways", good.replace("resize: vertical", "resize: both"), "", 2),
        ("max-width alone does not stop a drag", ":where(textarea){box-sizing:border-box;max-width:100%}", "", 1),
        ("a block opening its box sideways", good, ".x textarea { resize: horizontal; }", 1),
        ("a commented-out rule is ignored", good, "/* resize: both; */ .x{resize:none}", 0),
        ("a property that only ends in resize is ignored", good, ".x{--sgs-resize: both}", 0),
    )
    failed = 0
    for name, base, block, expected in cases:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for rel, body in ((BASE_SHEET, base), ("plugins/sgs-blocks/src/blocks/x/style.css", block)):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(body, encoding="utf-8")
            got = len(findings(root))
        ok = got == expected
        failed += 0 if ok else 1
        print(f"{'ok ' if ok else 'BAD'} {name}: {got} finding(s), expected {expected}")
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--root", default=str(REPO), help="repository root to scan")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    found = findings(Path(args.root))
    for line in found:
        print(line)
    print(f"check-text-boxes: {len(found)} finding(s)")
    return 1 if found and args.check else 0


if __name__ == "__main__":
    sys.exit(main())
