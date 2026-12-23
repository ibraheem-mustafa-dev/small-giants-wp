"""What the cascade reader keeps and reuses (cascade.py::SelectMemo, ::_resting) and which errors it
may swallow. Fast: no render.

    python -m pytest plugins/sgs-blocks/scripts/setting-record/tests/test_cascade_reuse.py
"""
import sys
from pathlib import Path

import pytest
from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import cascade as C  # noqa: E402

HTML = '<div class="sgs-x"><p>one</p><a href="/a">two</a></div>'
RULES = C.flatten('.sgs-x p{color:red}.sgs-x p:nth-nonsense(1){color:blue}.sgs-x a:hover{color:green}', 1, 10_000)


def soup():
    return BeautifulSoup(HTML, 'html.parser')


@pytest.fixture(autouse=True)
def fresh_memo():
    keep, C.Cascade.memo = C.Cascade.memo, C.SelectMemo()
    yield
    C.Cascade.memo = keep


def test_a_second_page_of_the_same_markup_selects_nothing_again():
    first = C.Cascade(soup(), RULES)
    run = C.Cascade.memo.selects
    second = C.Cascade(soup(), RULES)
    assert C.Cascade.memo.selects == run and C.Cascade.memo.reused == run
    assert [len(v) for v in first.match.values()] == [len(v) for v in second.match.values()]
    assert first.errors == second.errors == 1  # the unreadable selector is counted each time


def test_an_unexpected_error_in_a_selection_is_not_read_as_no_match(monkeypatch):
    def broken(sel, page):
        raise AttributeError('a fault in the reader')
    monkeypatch.setattr(C, 'select', broken)
    with pytest.raises(AttributeError):
        C.Cascade(soup(), RULES)
