#!/usr/bin/env python3
"""check-reserved-attribute-names.py - a block setting never takes a WordPress-reserved attribute name with another type.

WordPress reads these attributes on EVERY block, whatever the block's `supports` say. The editor prints `anchor` as text in
List View, reads `metadata.name`, `lock` and `style.position` as objects, and adds `className` to the wrapper. A block that
stores its own value of another type under one of these names breaks the editor: an object `anchor` crashes the whole editor
as soon as List View opens (React error 31). Name the setting by what it does instead.

  python scripts/check-reserved-attribute-names.py --survey      every declared use of a reserved name
  python scripts/check-reserved-attribute-names.py --check       exit 1 on a use with another type that ACCEPTED does not hold
  python scripts/check-reserved-attribute-names.py --self-test   the check on planted blocks
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

BLOCKS = Path(__file__).resolve().parent.parent / "src" / "blocks"

# Name -> the one type WordPress reads it as (wp-includes/js/dist/block-editor.js: useBlockDisplayInformation, List View).
RESERVED = {"anchor": "string", "className": "string", "metadata": "object", "lock": "object", "style": "object"}

# A use with another type that was opened in the editor and does no harm: (block, attribute) -> the reason.
ACCEPTED = {
    ("sgs/mega-panel", "style"): "a text value: WordPress reads only style.position.type for every block, which a string "
    "does not have; opened with List View on and the block selected, no crash",
}


def uses(block: dict) -> list[dict]:
    """Every reserved name the block declares, with the declared type and whether it is WordPress's own."""
    out = []
    for name, want in RESERVED.items():
        spec = (block.get("attributes") or {}).get(name)
        if spec is None:
            continue
        got = spec.get("type") if isinstance(spec, dict) else None
        out.append({"block": block.get("name", "?"), "attribute": name, "type": got, "expected": want, "ok": got == want or (block.get("name"), name) in ACCEPTED})
    return out


def scan(root: Path) -> tuple[int, list[dict]]:
    files = sorted(root.rglob("block.json"))
    return len(files), [u for f in files for u in uses(json.loads(f.read_text(encoding="utf-8")))]


def self_test() -> int:
    cases = [
        ("an object anchor is refused", {"name": "t/a", "attributes": {"anchor": {"type": "object"}}}, [False]),
        ("a text anchor passes", {"name": "t/b", "attributes": {"anchor": {"type": "string"}}}, [True]),
        ("a text-or-object anchor is refused", {"name": "t/c", "attributes": {"anchor": {"type": ["string", "object"]}}}, [False]),
        ("a text style is refused", {"name": "t/d", "attributes": {"style": {"type": "string"}}}, [False]),
        ("an anchor with no type is refused", {"name": "t/e", "attributes": {"anchor": {"default": ""}}}, [False]),
        ("an accepted use passes", {"name": "sgs/mega-panel", "attributes": {"style": {"type": "string"}}}, [True]),
        ("another name is not read", {"name": "t/f", "attributes": {"anchorOffset": {"type": "object"}}}, []),
    ]
    bad = [label for label, block, want in cases if [u["ok"] for u in uses(block)] != want]
    for label in bad:
        print(f"FAIL {label}")
    print(f"[reserved-attribute-names] self-test: {len(cases) - len(bad)}/{len(cases)}")
    return 1 if bad else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    for flag in ("--survey", "--check", "--self-test"):
        mode.add_argument(flag, action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    count, found = scan(BLOCKS)
    if not count:
        print(f"[reserved-attribute-names] FAIL: no block.json under {BLOCKS}")
        return 1
    bad = [u for u in found if not u["ok"]]
    declared = {(u["block"], u["attribute"]) for u in found if u["type"] != u["expected"]}
    stale = [key for key in ACCEPTED if key not in declared]
    for block, name in stale:
        print(f"FAIL {block}.{name} is accepted here but no longer clashes: remove the entry")
    for u in found if args.survey else bad:
        print(f"{'ok  ' if u['ok'] else 'FAIL'} {u['block']}.{u['attribute']}: {u['type']} (WordPress reads {u['expected']})")
    if bad and args.check:
        print("Rename each setting above: WordPress reads that name on every block.")
    print(f"[reserved-attribute-names] {count} blocks, {len(found)} reserved names declared, {len(bad)} with another type")
    return 1 if args.check and (bad or stale) else 0


if __name__ == "__main__":
    sys.exit(main())
