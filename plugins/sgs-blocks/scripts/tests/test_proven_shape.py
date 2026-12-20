"""proven_shape.py: what a block's setting record proves about a setting holding one value per device."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'lib'))
import proven_shape as P  # noqa: E402

BOX = {s: '4px' for s in ('top', 'right', 'bottom', 'left')}
TIERED = {t: BOX for t in ('desktop', 'tablet', 'mobile')}
PHONE = '@media (max-width: 767px)'
TABLET = '@media (max-width: 1023px)'


def entry(setting, values, tiers=()):
    return {'setting': setting, 'values': values, 'tiers': list(tiers)}


@pytest.mark.parametrize('entries, want', [
    ([entry('a', [TIERED], [PHONE]), entry('a', [BOX])], {'a': 'device'}),
    ([entry('a', [BOX]), entry('a', [TIERED])], {'a': 'one'}),
    # the single box's own phone rule proves nothing about a per-device value
    ([entry('a', [BOX], [PHONE])], {'a': 'one'}),
    ([entry('a', [TIERED], ['@media (hover: hover)']), entry('a', [BOX])], {'a': 'one'}),
    ([entry('a', ['plain'])], {}),
    # a part the render does not draw keeps no value: a tablet and a phone rule say per device, one alone says nothing
    ([entry('a', [], [TABLET]), entry('a', [], [PHONE]), entry('a', [])], {'a': 'device'}),
    ([entry('a', [], [PHONE]), entry('a', [])], {}),
    ([entry('a', [BOX], [TABLET]), entry('a', [BOX], [PHONE])], {'a': 'one'}),
    # a rule the setting only switches on (a header's float animation) shows nothing of the form its value takes
    ([{**entry('a', [BOX, TIERED]), 'kind': 'switched-on'}], {}),
    ([], {}),
])
def test_shapes_of(entries, want):
    assert P.shapes_of({'entries': entries}) == want


def test_the_render_corrects_the_text_both_ways(tmp_path):
    record = {'block': 'sgs/card', 'entries': [entry('pad', [TIERED], [PHONE]), entry('ring', [BOX])]}
    (tmp_path / 'card.json').write_text(json.dumps(record), encoding='utf-8')
    assert P.corrected({'ring', 'unseen'}, 'sgs/card', tmp_path) == {'pad', 'unseen'}


def test_a_block_without_a_record_keeps_the_text_answer(tmp_path):
    assert P.corrected({'ring'}, 'sgs/none', tmp_path) == {'ring'}


REGISTRY = {'groups': {'box': [{'base': 'Padding', 'value_shape': 'device_sides'}, {'base': 'BorderWidth', 'value_shape': 'sides'},
                               {'base': 'MinHeight', 'tier_shape': 'tier_object'}]}}


@pytest.mark.parametrize('buttons, want', [([{'prefix': 'go'}, {'prefix': 'back'}], {'goPadding'}), ({'prefix': 'go'}, {'goPadding'}), (None, set())])
def test_the_kit_names_the_boxes_it_stores_per_device(buttons, want):
    block = {'supports': {'sgs': {'builtinButtons': buttons}}, 'attributes': {'goPadding': {}, 'goBorderWidth': {}, 'goMinHeight': {}, 'padding': {}}}
    assert P.kit_device_attrs(block, REGISTRY) == want


def test_a_kit_button_with_no_render_to_judge_by_is_per_device_unless_a_render_says_otherwise(tmp_path):
    got = P.corrected(set(), 'sgs/buybox', tmp_path)
    assert {'addToCartPadding', 'addToCartBorderRadius', 'flowOpenerPadding'} <= got and 'addToCartBorderWidth' not in got
    record = {'block': 'sgs/buybox', 'entries': [entry('addToCartPadding', [BOX])]}
    (tmp_path / 'one').mkdir()
    (tmp_path / 'one' / 'buybox.json').write_text(json.dumps(record), encoding='utf-8')
    assert 'addToCartPadding' not in P.corrected(set(), 'sgs/buybox', tmp_path / 'one')
