"""Fix card R006 (python half): site_look.py::record_facts claims a value form for a setting in the class-carried state `current`
(the breadcrumb's current crumb: currentColour, currentFontWeight) only when the reader can hold that state. HELD has no
`current`, so `if state and not held: continue` drops every such form and the resolver refuses to emit a value for it.

    python -m pytest plugins/sgs-blocks/scripts/site-look/tests/test_fix_r006.py
"""
import sys
from pathlib import Path

LOOK = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(LOOK))
import site_look as SL  # noqa: E402


class _Reader:
    def ok(self, job):
        return True

    def style(self, job, held=(), only=None):
        return {}


def test_a_current_crumb_setting_is_given_its_value_form(monkeypatch):
    """MUST FAIL: the form a `current` marker took on is claimed (the class is shown applied, as the other held states show theirs)."""
    bridge = {
        'discover': [{'key': 'default-v0', 'isDefault': True, 'variant': 0, 'attrs': {}}],
        'forms': [{'key': 'currentColour-hex', 'setting': 'currentColour', 'state': 'current', 'props': ['color'], 'variant': 0,
                   'marker': {'form': 'hex'}}],
    }
    monkeypatch.setattr(SL, 'record_of', lambda short: {})
    monkeypatch.setattr(SL, 'record_paths', lambda record, elements, classes: {'currentColour': {'current': ['.item--current']}})
    monkeypatch.setattr(SL, 'form_accepted', lambda *a, **k: True)
    got = SL.record_facts('breadcrumbs', bridge, _Reader(), {}, {})
    assert got.get('currentColour', {}).get('forms') == ['hex'], f'record_facts claimed {got!r}'


def test_a_state_the_reader_cannot_hold_still_claims_no_form(monkeypatch):
    """Negative control: an unknown state (no class the reader can show applied) claims nothing."""
    bridge = {
        'discover': [{'key': 'default-v0', 'isDefault': True, 'variant': 0, 'attrs': {}}],
        'forms': [{'key': 'x-hex', 'setting': 'x', 'state': 'visited-ish', 'props': ['color'], 'variant': 0, 'marker': {'form': 'hex'}}],
    }
    monkeypatch.setattr(SL, 'record_of', lambda short: {})
    monkeypatch.setattr(SL, 'record_paths', lambda record, elements, classes: {'x': {'visited-ish': ['.a']}})
    monkeypatch.setattr(SL, 'form_accepted', lambda *a, **k: True)
    assert SL.record_facts('breadcrumbs', bridge, _Reader(), {}, {}) == {}


class _Recording(_Reader):
    def __init__(self):
        self.held = []

    def style(self, job, held=(), only=None):
        self.held.append(tuple(held))
        return {}


def _bridge(state):
    return {
        'discover': [{'key': 'default-v0', 'isDefault': True, 'variant': 0, 'attrs': {}}],
        'forms': [{'key': 'c-hex', 'setting': 'c', 'state': state, 'props': ['color'], 'variant': 0, 'marker': {'form': 'hex'}}],
    }


def test_the_current_state_is_held_as_the_class_the_reader_shows_applied(monkeypatch):
    """The reader is asked for the page with `current` held (and the baseline with it too, so the two renders differ only by the marker)."""
    monkeypatch.setattr(SL, 'record_of', lambda short: {})
    monkeypatch.setattr(SL, 'record_paths', lambda record, elements, classes: {'c': {'current': ['.item--current']}})
    monkeypatch.setattr(SL, 'form_accepted', lambda *a, **k: True)
    reader = _Recording()
    SL.record_facts('breadcrumbs', _bridge('current'), reader, {}, {})
    assert reader.held and all(h == ('current',) for h in reader.held), reader.held


def test_the_other_held_states_are_unchanged(monkeypatch):
    """Control: hover still holds hover only, focus holds focus then focus-visible, and a rest setting holds nothing."""
    assert SL.HELD['hover'] == ('hover',)
    assert SL.HELD['focus'] == ('focus', 'focus-visible')
    assert SL.held_for('current') == ('current',)
    monkeypatch.setattr(SL, 'record_of', lambda short: {})
    monkeypatch.setattr(SL, 'record_paths', lambda record, elements, classes: {'c': {'': ['.item a']}})
    monkeypatch.setattr(SL, 'form_accepted', lambda *a, **k: True)
    reader = _Recording()
    got = SL.record_facts('breadcrumbs', _bridge(None), reader, {}, {})
    assert got == {'c': {'forms': ['hex']}} and all(h == () for h in reader.held), (got, reader.held)
