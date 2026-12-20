"""proven_shape.py: whether a setting holds one value per device, from what its block renders.

`object_attr_shape.py` reads the block's PHP text and the setting's name, so it can miss a call it has no pattern for. The
setting records (`scripts/data/setting-records/<block>.json`) hold what `scripts/setting-record/check.py` saw when the block
really rendered each box in both forms, one box and one box per device: that answer wins over the text's.

  'device'  a per-device value printed a rule in a width media query, where the same setting's single value printed none
  'one'     the setting painted boxes, and no per-device value printed such a rule
            (a rule the setting only switches on, a header's float animation, shows nothing of the form its value takes)
  absent    the record has nothing of this setting to judge by; the button kit's declared shape, then the text's answer, stands

A rule on a part the offline render does not draw (WooCommerce's own sign-in form) keeps no test value in the record. Its media
queries still speak: a rule for tablets and one for phones are a value per device.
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
PLUGIN = Path(__file__).resolve().parents[2]
KIT = PLUGIN / 'src' / 'components' / 'button-kit' / 'registry.json'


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
        elif any(is_box(v) for e in entries if 'switched-on' != e.get('kind') for v in e.get('values') or []):
            out[setting] = 'one'
        elif not values and len({t for e in tiered for t in e['tiers'] if WIDTH_MEDIA.match(str(t))}) > 1:
            out[setting] = 'device'
    return out


@functools.lru_cache(maxsize=None)
def proven_shapes(slug: str, records: Path = RECORDS) -> dict:
    """shapes_of the block's committed record; {} where it has none."""
    path = Path(records) / f"{slug.split('/')[-1]}.json"
    if not path.is_file():
        return {}
    record = json.loads(path.read_text(encoding='utf-8'))
    return shapes_of(record) if record.get('block') == slug else {}


def kit_device_attrs(block_json: dict, registry: dict) -> set:
    """The settings of a block's built-in buttons that the button kit stores, edits and prints per device: each declared prefix
    (`supports.sgs.builtinButtons`) with every registry row whose `value_shape` is per device, where the block has the setting."""
    declared = ((block_json.get('supports') or {}).get('sgs') or {}).get('builtinButtons') or []
    buttons = declared if isinstance(declared, list) else [declared]
    bases = [r['base'] for g in (registry.get('groups') or {}).values() for r in g if str(r.get('value_shape') or '').startswith('device_')]
    return {f"{b.get('prefix')}{base}" for b in buttons for base in bases} & set(block_json.get('attributes') or {})


def declared_by_kit(slug: str) -> set:
    """kit_device_attrs of the block's own block.json; empty for a block that has none."""
    path = PLUGIN / 'src' / 'blocks' / slug.split('/')[-1] / 'block.json'
    if not path.is_file():
        return set()
    return kit_device_attrs(json.loads(path.read_text(encoding='utf-8')), json.loads(KIT.read_text(encoding='utf-8')))


def corrected(text_evidence: set, slug: str, records: Path = RECORDS) -> set:
    """The settings read per device: what the render proved, else what the button kit declares, else what the PHP text says."""
    proven = proven_shapes(slug, records)
    return (set(text_evidence) | declared_by_kit(slug) | {a for a, s in proven.items() if 'device' == s}) - {a for a, s in proven.items() if 'one' == s}
