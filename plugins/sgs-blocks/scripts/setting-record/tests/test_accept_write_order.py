"""Records written by one parallel run are marked `accepted` the same whichever was written first. Fast: no render.

    python -m pytest plugins/sgs-blocks/scripts/setting-record/tests/test_accept_write_order.py
"""
import concurrent.futures
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

SETREC = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SETREC))
import accept as AC  # noqa: E402
import check as CK  # noqa: E402


def record(block, entries):
    return {'block': block, 'schemaVersion': 2, 'entries': entries, 'proofKeys': []}


ENTRY = {'setting': 'sgsFocusRests', 'part': 'sgs-info-toggle', 'props': ['color'], 'state': 'focus', 'tiers': []}
DOCS = {'alpha': record('sgs/alpha', [{**ENTRY, 'unproved': 'part-not-rendered'}]), 'beta': record('sgs/beta', [dict(ENTRY)])}


class Now:
    """A pool that runs each block as it is submitted, so the order submitted is the order written."""

    def __init__(self, **_):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def submit(self, fn, *a):
        done = concurrent.futures.Future()
        done.set_result(fn(*a))
        return done


@pytest.mark.parametrize('order', [('alpha', 'beta'), ('beta', 'alpha')])
def test_acceptance_does_not_depend_on_which_record_was_written_first(tmp_path, monkeypatch, order):
    def write(args, block):
        doc = json.loads(json.dumps(DOCS[block]))
        AC.mark_against_folder(doc, args.write_dir)  # as check.py::check_block marks the record it writes
        (args.write_dir / f'{block}.json').write_text(json.dumps(doc), encoding='utf-8')
        return 0

    (tmp_path / 'untouched.json').write_text(json.dumps(record('sgs/untouched', [{**ENTRY, 'unproved': 'blind'}])), encoding='utf-8')
    monkeypatch.setattr(concurrent.futures, 'ProcessPoolExecutor', Now)
    monkeypatch.setattr(CK, '_check_in_worker', write)
    monkeypatch.setattr(CK, '_size', lambda plugin, block: -order.index(block))
    assert CK.check_many(SimpleNamespace(blocks=list(order), write_dir=tmp_path, plugin=SETREC, jobs=2)) == 0
    assert json.loads((tmp_path / 'alpha.json').read_text(encoding='utf-8'))['entries'][0]['accepted'] == 'proved on sgs/beta'
    assert 'accepted' not in json.loads((tmp_path / 'untouched.json').read_text(encoding='utf-8'))['entries'][0]  # not written: left alone
