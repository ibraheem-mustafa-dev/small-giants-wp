#!/usr/bin/env python3
"""A setting the record tested as painting nothing, that the route cannot place from the database either, and that could paint.

The route places a setting from the setting record (`data/setting-records/<block>.json`, one entry per part and property) or,
for a setting the record lists under `accounted.testedNoPaint`, from its `block_attributes` row when that row names a
`css_property` (scripts/computed-route/lib/setting-record.mjs, the `dead` pass). A tested-no-paint setting whose row names no
property is placed nowhere, so Fill never writes it: the circle button's diameter (`sgs/button` `iconShapeSize`) stayed
there until the fixture held its partner setting (`iconBackground`) and the record gained its entries (fix R010).

The pairs this gate lists, a (block, setting) in a record's `testedNoPaint` with no `css_property` on its row, pass two more tests:
  - it is not a content or behaviour setting: its role is not in CONTENT_ROLES and its name is not in SKIP_NAMES (className,
    anchor, sgsCustomCss*, lock, metadata, align);
  - it can paint: its role is in PAINT_ROLES, or it has no role and its name carries a paint word (PAINT_WORD).

`data/setting-record-dead-accepted.json` holds every pair accepted for now, each with its reason. The gate fails on
  - a pair that is dead and paint-capable and not accepted (a new setting nobody has looked at: give its fixture the partner
    that draws it, or accept it with the reason);
  - an accepted pair that is no longer dead or paint-capable (delete its entry, so the list only shrinks).

    python check_dead_paint.py --check        exit 1 on a finding above (gate `setting-record-dead-paint`, full tier)
    python check_dead_paint.py --survey       print every pair, its role and whether it is accepted
    python check_dead_paint.py --self-test    plant each fault in a scratch copy and show --check finds it

Reads the framework database read-only (scripts/lib/framework_db.py) and the record files; writes nothing.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent
sys.path.insert(0, str(SCRIPTS / 'lib'))

from framework_db import framework_db_path  # noqa: E402

RECORDS = SCRIPTS / 'data' / 'setting-records'
ACCEPTED = SCRIPTS / 'data' / 'setting-record-dead-accepted.json'

PAINT_ROLES = {'color', 'layout', 'visual', 'number-css-px', 'styling', 'select-from-enum', 'enum-mode', 'motion', 'button-preset'}
PAINT_WORD = re.compile(
    r'(Colou?r|Size|Width|Height|Radius|Padding|Margin|Gap|Shadow|Border|Weight|Font|Background|Opacity|Blur|Inset|Shape|Ratio'
    r'|Gradient|Filter|Zoom|Peek|Bleed|Spacing|Offset|Thickness|Transform|Rotate|Scale|Overlay|Indent|Pin)', re.I)
CONTENT_ROLES = {
    'behaviour', 'boolean-visibility', 'technical', 'enum-class-probe', 'tag-identity', 'image-alt', 'a11y-text', 'svg',
    'link-content', 'numeric-content', 'presence-boolean', 'rating', 'icon-lucide', 'glyph', 'icon-emoji', 'text-content',
    'link-href', 'link-target', 'link-rel', 'media-source', 'media-id', 'media-url', 'media-alt', 'identity', 'class-name',
    'html-attr', 'a11y-label', 'repeater', 'content',
}
SKIP_NAMES = re.compile(r'^(className|anchor|sgsCustomCss(Id|Note)?|lock|metadata|align)$')


def pairs(records: Path, conn: sqlite3.Connection) -> dict[str, str | None]:
    """{'block::setting': role} for every dead, paint-capable (block, setting) pair."""
    out: dict[str, str | None] = {}
    for f in sorted(records.glob('*.json')):
        data = json.loads(f.read_text(encoding='utf-8'))
        for setting in (data.get('accounted') or {}).get('testedNoPaint') or []:
            row = conn.execute(
                'SELECT css_property, role FROM block_attributes WHERE block_slug = ? AND attr_name = ?',
                (data['block'], setting)).fetchone()
            if row is None or row[0]:
                continue  # no row to judge, or the row names the property: placed from the row
            role = row[1]
            if SKIP_NAMES.match(setting) or role in CONTENT_ROLES:
                continue
            if role in PAINT_ROLES or (not role and PAINT_WORD.search(setting)):
                out[f"{data['block']}::{setting}"] = role
    return out


def findings(found: dict[str, str | None], accepted: dict[str, str]) -> list[str]:
    msgs = [
        f'{k} (role {found[k]}): dead and paint-capable and not accepted: give its fixture the partner setting that draws '
        f'it and rewrite the record, or accept it in {ACCEPTED.name} with the reason'
        for k in sorted(found) if k not in accepted
    ]
    msgs += [
        f'{k}: accepted but no longer dead and paint-capable: delete its entry from {ACCEPTED.name}'
        for k in sorted(accepted) if k not in found
    ]
    return msgs


def load_accepted(path: Path = ACCEPTED) -> dict[str, str]:
    data = json.loads(path.read_text(encoding='utf-8'))
    return {k: v for k, v in (data.get('accepted') or {}).items() if not k.startswith('_')}


def open_db() -> sqlite3.Connection:
    return sqlite3.connect(f'file:{Path(framework_db_path()).as_posix()}?mode=ro', uri=True)


def run_check() -> int:
    found = pairs(RECORDS, open_db())
    msgs = findings(found, load_accepted())
    for m in msgs:
        print(m)
    print(f'setting-record dead and paint-capable: {len(found)} pairs, {len(msgs)} finding(s)')
    return 1 if msgs else 0


def run_survey() -> int:
    found = pairs(RECORDS, open_db())
    accepted = load_accepted()
    for k in sorted(found):
        print(f"{'accepted' if k in accepted else 'NEW     '}  {k}  role={found[k]}")
    print(f'{len(found)} pairs, {sum(1 for k in found if k in accepted)} accepted')
    return 0


def self_test() -> int:
    """Plant each fault in a scratch record folder and an in-memory database; --check must name it, and a clean state passes."""
    conn = sqlite3.connect(':memory:')
    conn.execute('CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_property TEXT, role TEXT)')
    conn.executemany('INSERT INTO block_attributes VALUES (?, ?, ?, ?)', [
        ('sgs/x', 'ringSize', None, 'select-from-enum'),      # dead, paint-capable
        ('sgs/x', 'label', None, 'text-content'),             # dead, content: never listed
        ('sgs/x', 'className', None, 'select-from-enum'),     # dead, skipped by name
        ('sgs/x', 'placed', 'width', 'layout'),               # row names the property: placed from the row
        ('sgs/x', 'gapish', None, None),                      # no role, paint word in the name
        ('sgs/x', 'whatever', None, None),                    # no role, no paint word
    ])
    failures = []
    with tempfile.TemporaryDirectory(dir=None) as tmp:
        folder = Path(tmp)
        (folder / 'x.json').write_text(json.dumps({'block': 'sgs/x', 'accounted': {'testedNoPaint': [
            'ringSize', 'label', 'className', 'placed', 'gapish', 'whatever']}}), encoding='utf-8')
        found = pairs(folder, conn)
        if set(found) != {'sgs/x::ringSize', 'sgs/x::gapish'}:
            failures.append(f'pairs() listed {sorted(found)}')
        if findings(found, {'sgs/x::ringSize': 'r', 'sgs/x::gapish': 'r'}):
            failures.append('a fully accepted state reported a finding')
        if not any('ringSize' in m and 'not accepted' in m for m in findings(found, {'sgs/x::gapish': 'r'})):
            failures.append('an unaccepted dead paint-capable pair was not reported')
        stale = findings(found, {'sgs/x::ringSize': 'r', 'sgs/x::gapish': 'r', 'sgs/x::placed': 'r'})
        if not any('placed' in m and 'no longer dead' in m for m in stale):
            failures.append('a stale accepted entry was not reported')
        shutil.rmtree(folder, ignore_errors=True)
    for f in failures:
        print('SELF-TEST FAIL:', f)
    print('setting-record dead-paint self-test:', 'FAILED' if failures else 'ok (4 faults planted, each found)')
    return 1 if failures else 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--check', action='store_true')
    g.add_argument('--survey', action='store_true')
    g.add_argument('--self-test', action='store_true')
    a = p.parse_args()
    if a.self_test:
        return self_test()
    return run_survey() if a.survey else run_check()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    raise SystemExit(main())
