#!/usr/bin/env python3
"""check-box-shape-labels.py: every box setting's label in the framework database is the one its block's render proves.

`block_attributes.tier_shape` tells the cloning route whether a setting takes one value or one per device. This compares each
label with the setting record (lib/proven_shape.py): `box_only` on a setting that prints a value per device loses the draft's
phone and tablet values, and `tier_object` on one that does not writes values nothing reads.

  python check-box-shape-labels.py --check       exit 1 on any disagreement (refresh the database, or fix the record)
  python check-box-shape-labels.py --self-test   plants one fault each way and proves both are caught
"""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, str(Path(__file__).resolve().parent / 'lib'))
from framework_db import framework_db_path  # noqa: E402
from proven_shape import RECORDS, proven_shapes  # noqa: E402

WANT = {'device': 'tier_object', 'one': 'box_only'}


def faults(rows: list, shapes) -> list:
    """rows: (block, setting, tier_shape). shapes(block) -> {setting: 'device' | 'one'}."""
    out = []
    for block, attr, label in rows:
        proven = shapes(block).get(attr)
        if proven and label in WANT.values() and label != WANT[proven]:
            out.append(f"{block} {attr}: labelled {label}, its render proves {WANT[proven]}")
    return out


def self_test() -> int:
    shapes = lambda block: {'a': 'device', 'b': 'one'}  # noqa: E731
    right = faults([('x', 'a', 'tier_object'), ('x', 'b', 'box_only'), ('x', 'c', 'box_only')], shapes)
    wrong = faults([('x', 'a', 'box_only'), ('x', 'b', 'tier_object')], shapes)
    ok = not right and len(wrong) == 2
    print('self-test: ' + ('both planted faults caught, no false one' if ok else f'FAILED {right} {wrong}'))
    return 0 if ok else 1


def main() -> int:
    if '--self-test' in sys.argv:
        return self_test()
    db = sqlite3.connect(f'file:{framework_db_path()}?mode=ro', uri=True)
    rows = db.execute("SELECT block_slug, attr_name, tier_shape FROM block_attributes WHERE source = 'sgs' AND tier_shape IS NOT NULL").fetchall()
    found = faults(rows, proven_shapes)
    for f in found[:40]:
        print(f)
    judged = sum(1 for b, a, _ in rows if a in proven_shapes(b))
    print(f'{len(found)} wrong label(s) of {judged} a render can judge ({len(list(Path(RECORDS).glob("*.json")))} records)')
    return 1 if found and '--check' in sys.argv else 0


if __name__ == '__main__':
    sys.exit(main())
