"""proven_shape.py: whether a setting holds one value per device, from what its block renders.

`object_attr_shape.py` reads the block's PHP text and the setting's name, so it can miss a call it has no pattern for. The
setting records (`scripts/data/setting-records/<block>.json`) hold what `scripts/setting-record/check.py` saw when the block
really rendered each box in both forms, one box and one box per device: that answer wins over the text's.

  'device'  a per-device value printed a rule in a width media query, where the same setting's single value printed none
  'one'     the setting painted boxes, and no per-device value printed such a rule
  absent    the record has no box, colour or style of this setting to judge by; the text's answer stands
"""
from __future__ import annotations

import functools
import json
import re
from pathlib import Path

RECORDS = Path(__file__).resolve().parents[1] / 'data' / 'setting-records'
TIERS = {'desktop', 'tablet', 'mobile'}
BOX = ({'top', 'right', 'bottom', 'left'}, {'topLeft', 'topRight', 'bottomRight', 'bottomLeft'})
WIDTH_MEDIA = re.compile(r'^@media.*\b(?:min|max)-width\b')


def is_device(value) -> bool:
    return isinstance(value, dict) and bool(value) and set(value) <= TIERS


def is_box(value) -> bool:
    return isinstance(value, dict) and any(set(value) == b for b in BOX)


def shapes_of(record: dict) -> dict:
    """{setting: 'device' | 'one'} for the settings one record can judge."""
    by_setting: dict = {}
    for e in record.get('entries') or []:
        by_setting.setdefault(e['setting'], []).append(e)
    out = {}
    for setting, entries in by_setting.items():
        values = [v for e in entries for v in e.get('values') or []]
        tiered = [e for e in entries if any(WIDTH_MEDIA.match(str(t)) for t in e.get('tiers') or [])]
        if any(e.get('values') and all(is_device(v) for v in e['values']) for e in tiered):
            out[setting] = 'device'
        elif any(is_box(v) for v in values):
            out[setting] = 'one'
    return out


@functools.lru_cache(maxsize=None)
def proven_shapes(slug: str, records: Path = RECORDS) -> dict:
    """shapes_of the block's committed record; {} where it has none."""
    path = Path(records) / f"{slug.split('/')[-1]}.json"
    if not path.is_file():
        return {}
    record = json.loads(path.read_text(encoding='utf-8'))
    return shapes_of(record) if record.get('block') == slug else {}


def corrected(text_evidence: set, slug: str, records: Path = RECORDS) -> set:
    """The settings the PHP text says are read per device, with the render's answer in place of the text's where it has one."""
    proven = proven_shapes(slug, records)
    return (set(text_evidence) | {a for a, s in proven.items() if 'device' == s}) - {a for a, s in proven.items() if 'one' == s}
