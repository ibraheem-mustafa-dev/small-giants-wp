"""The removals guard (removals.py, R248): a regeneration that drops a placement nothing replaces is refused unless the
accepted file says why. The first test is the one that must fail without the guard."""
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import removals as RM  # noqa: E402


def entry(setting, part, props, state=None, selector=None, **extra):
    return {'setting': setting, 'part': part, 'props': props, 'state': state, 'tiers': [], 'selector': selector or f'.{part}', **extra}


OLD = [entry('asideWidth', 'sgs-mega-aside', ['width', 'flex-basis']),
       entry('borderColour', 'ROOT', ['border-color'], selector='.sgs-mega-panel .sgs-mega-aside'),
       entry('panelBg', 'ROOT', ['background-color'])]


def test_a_dropped_placement_is_lost():
    new = [OLD[1], OLD[2]]
    assert [e['setting'] for e in RM.lost(OLD, new)] == ['asideWidth']


def test_an_unchanged_or_added_run_loses_nothing():
    assert RM.lost(OLD, OLD + [entry('extra', 'sgs-x', ['color'])]) == []


def test_a_renamed_part_with_the_same_selector_survives():
    new = [OLD[0], {**OLD[1], 'part': 'sgs-mega-aside'}, OLD[2]]
    assert RM.lost(OLD, new) == []


def test_a_renamed_part_with_another_selector_is_lost():
    new = [OLD[0], {**OLD[1], 'part': 'sgs-mega-aside', 'selector': '.other'}, OLD[2]]
    assert [e['setting'] for e in RM.lost(OLD, new)] == ['borderColour']


def test_a_changed_state_or_property_is_lost():
    new = [OLD[0], {**OLD[1], 'state': 'hover'}, {**OLD[2], 'props': ['color']}]
    assert {e['setting'] for e in RM.lost(OLD, new)} == {'borderColour', 'panelBg'}


def test_an_unchecked_runner_entry_is_not_compared():
    assert RM.lost([entry('s', 'p', ['c'], runner='x')], []) == []


def test_only_a_stated_reason_accepts_a_loss(tmp_path):
    gone = RM.lost(OLD, [OLD[1], OLD[2]])
    f = tmp_path / 'accepted.json'
    line = {'setting': 'asideWidth', 'part': 'sgs-mega-aside', 'props': ['width', 'flex-basis'], 'state': None}
    f.write_text(json.dumps({'sgs/mega-panel': [{**line, 'why': ''}]}), encoding='utf-8')
    assert RM.unaccepted('sgs/mega-panel', gone, f) == gone
    f.write_text(json.dumps({'sgs/mega-panel': [{**line, 'why': 'the setting was removed from block.json in commit abc'}]}), encoding='utf-8')
    assert RM.unaccepted('sgs/mega-panel', gone, f) == []
    assert RM.unaccepted('sgs/other', gone, f) == gone


def test_must_fail_refuse_stops_a_write_that_drops_a_placement(tmp_path):
    # MUST FAIL if check.py stops calling removals.refuse or refuse stops raising: the record on disk would lose placements unseen.
    rec = tmp_path / 'mega-panel.json'
    rec.write_text(json.dumps({'entries': OLD}), encoding='utf-8')
    none = tmp_path / 'none.json'
    with pytest.raises(SystemExit, match='loses 1 placement'):
        RM.refuse(rec, 'sgs/mega-panel', [OLD[1], OLD[2]], none)
    RM.refuse(rec, 'sgs/mega-panel', OLD, none)  # nothing lost: no stop
    RM.refuse(tmp_path / 'new.json', 'sgs/mega-panel', [], none)  # no record on disk yet: no stop


def test_check_py_calls_the_guard_before_it_writes():
    src = (Path(__file__).resolve().parents[1] / 'check.py').read_text(encoding='utf-8')
    assert src.index('RM.refuse(write') < src.index('write.write_text(json.dumps(doc')


def test_the_accepted_file_in_the_repo_parses_and_every_line_has_a_reason():
    if not RM.ACCEPTED.is_file():
        pytest.skip('no accepted removals')
    for block, lines in json.loads(RM.ACCEPTED.read_text(encoding='utf-8')).items():
        assert re.match(r'(sgs|woocommerce)/[a-z0-9-]+$', block)
        for a in lines:
            assert str(a.get('why') or '').strip(), (block, a)
