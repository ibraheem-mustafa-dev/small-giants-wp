"""sgs/icon draws its glyph as an svg, an icon font or a text character (an emoji, an arrow), and iconSize sizes all of
them: an svg by its inline-size and block-size, an icon font and a text character by font-size. The record places a
setting only where a fixture renders it, so the fixture must render the text and the icon-font glyph, or iconSize is
recorded as painting an svg width alone and Fill can never pair a draft glyph's font-size with it.

MUST FAIL on the fixtures before this change: no sgs/icon variant draws an emoji or a dashicon, so the plan has no
instance with those sources and the committed record has no iconSize placement on a text glyph.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import instances as I  # noqa: E402

PLUGIN = HERE.parents[2]
FIXTURES = PLUGIN / 'scripts' / 'setting-record' / 'fixtures.json'
RECORD = PLUGIN / 'scripts' / 'data' / 'setting-records' / 'icon.json'


def test_the_plan_renders_a_text_glyph_and_an_icon_font_glyph_MUST_FAIL():
    fixtures = json.loads(FIXTURES.read_text(encoding='utf8'))
    pl = I.plan('icon', PLUGIN, fixtures, scan=False)
    sources = {i['attrs'].get('iconSource') for i in pl['instances']}
    assert {'emoji', 'dashicon'} <= sources, sources
    emoji = [i for i in pl['instances'] if i['attrs'].get('iconSource') == 'emoji']
    assert any(i['attrs'].get('emojiChar') for i in emoji), 'an emoji instance with a character of its own'


def test_the_record_places_iconSize_on_the_text_glyph_font_size_MUST_FAIL():
    entries = json.loads(RECORD.read_text(encoding='utf8'))['entries']
    sized = {(e['part'], tuple(e['props'])) for e in entries if e['setting'] == 'iconSize' and not e['tiers']}
    assert ('sgs-icon__emoji', ('font-size',)) in sized, sorted(sized)
    assert ('sgs-icon__dashicon', ('font-size',)) in sized, sorted(sized)
    assert ('sgs-icon__svg', ('inline-size',)) in sized, 'the svg placement stays'


def test_negative_control_the_svg_glyph_is_not_given_a_font_size():
    entries = json.loads(RECORD.read_text(encoding='utf8'))['entries']
    assert not [e for e in entries if e['setting'] == 'iconSize' and e['part'] == 'sgs-icon__svg' and 'font-size' in e['props']]
