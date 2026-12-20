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


def entry(setting, values, tiers=()):
    return {'setting': setting, 'values': values, 'tiers': list(tiers)}


@pytest.mark.parametrize('entries, want', [
    ([entry('a', [TIERED], [PHONE]), entry('a', [BOX])], {'a': 'device'}),
    ([entry('a', [BOX]), entry('a', [TIERED])], {'a': 'one'}),
    # the single box's own phone rule proves nothing about a per-device value
    ([entry('a', [BOX], [PHONE])], {'a': 'one'}),
    ([entry('a', [TIERED], ['@media (hover: hover)']), entry('a', [BOX])], {'a': 'one'}),
    ([entry('a', ['plain'])], {}),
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
