"""Stage 14's code read starts before Stage 1 in its own process, and is used only when it stands for a read made now."""
import importlib.util
import pickle
import subprocess
import sys
import sqlite3
from pathlib import Path
from types import SimpleNamespace

import pytest

SCRIPTS = Path(__file__).resolve().parents[1]
LIB = SCRIPTS / "lib"


def _load(name: str, relative: str):
    sys.path[:0] = [str(SCRIPTS / "dbschema"), str(SCRIPTS), str(LIB), str(SCRIPTS / "content-role-detect")]
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def update():
    return _load("update_stage14_under_test", "sgs-update-v2.py")


@pytest.fixture(autouse=True)
def _clean(update):
    update._IDENTITY_DERIVATION.clear()
    yield
    update._IDENTITY_DERIVATION.clear()


def _conn_with_table():
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE block_identity_facts (block_slug, fact, value, state, source, evidence)")
    return conn


def _finished(tmp_path, *, inputs="db-inputs", code=0, opened=("plugins/a.php",), rewritten=()):
    """An EarlyRead whose process has ended, with what it would have written."""
    from identity_early import EarlyRead

    read = EarlyRead.__new__(EarlyRead)
    read.db_inputs, read.folder = inputs, tmp_path / "early"
    read.folder.mkdir()
    (read.folder / "log.txt").write_text("source unreadable\n", encoding="utf-8")
    (read.folder / "out.pkl").write_bytes(pickle.dumps((list(opened), list(rewritten), ["row"], "extractor")))
    read.process = SimpleNamespace(wait=lambda *a: None, poll=lambda: code, returncode=code, kill=lambda: None)
    return read


def test_an_unchanged_read_is_handed_over_with_what_it_opened_checked(update, tmp_path):
    asked = []
    result, why = _finished(tmp_path).take("db-inputs", lambda opened: asked.append(opened) or [])
    assert (result, why) == ((["row"], "extractor"), "")
    assert asked == [["plugins/a.php"]]
    assert not (tmp_path / "early").exists()


@pytest.mark.parametrize("planted, now, moved, says", [
    ({}, "other-inputs", [], "database inputs changed"),
    ({}, "db-inputs", ["plugins/a.php"], "changed since the run began: plugins/a.php"),
    ({"rewritten": ("plugins/a.php",)}, "db-inputs", [], "written while it ran: plugins/a.php"),
    ({"code": 1}, "db-inputs", [], "it ended with 1: source unreadable"),
])
def test_a_read_that_cannot_stand_for_one_made_now_is_refused(update, tmp_path, planted, now, moved, says):
    result, why = _finished(tmp_path, **planted).take(now, lambda opened: moved)
    assert result is None and says in why
    assert not (tmp_path / "early").exists()


def test_what_stops_an_early_read():
    sys.path.insert(0, str(LIB))
    from reseed_inputs import moved_for_reader

    generated = "plugins/sgs-blocks/src/blocks/extensions/generated-fx-qualifying-blocks.json"
    written = "plugins/sgs-blocks/scripts/consistency/roster.json"
    before = {"plugins/a.php": "1", generated: "1", written: "1"}
    assert moved_for_reader(before, dict(before), ["plugins/a.php", "plugins/sgs-blocks/node_modules/gsap/index.js"]) == []
    assert moved_for_reader(before, {**before, "plugins/a.php": "2"}, []) == ["plugins/a.php"]
    assert moved_for_reader(before, {**before, "plugins/new.php": "1"}, []) == ["plugins/new.php"]
    # a file the run writes stops the read only if the read opened it
    assert moved_for_reader(before, {**before, written: "2"}, [generated]) == []
    assert moved_for_reader(before, {**before, generated: "2"}, [generated]) == [generated]
    assert moved_for_reader(before, dict(before), ["docs/unlisted.json"]) == ["docs/unlisted.json"]


STUBBED_WORKER = """
import sys, time, types
from pathlib import Path
sys.path.insert(0, sys.argv[1])
repo = Path(sys.argv[3])

def derive_from(db):
    time.sleep(0.05)
    (repo / "read.txt").read_text()
    (repo / "rewritten.txt").write_text("again")
    (repo / "rewritten.txt").read_text()
    return ["row", db], "extractor"

sys.modules["block_identity_facts"] = types.SimpleNamespace(derive_from=derive_from)
import identity_early
identity_early.work(Path(sys.argv[2]))
"""


def test_the_process_reports_what_it_opened_and_what_was_written_meanwhile(tmp_path):
    repo, folder = tmp_path / "repo", tmp_path / "run"
    repo.mkdir()
    folder.mkdir()
    for name in ("read.txt", "rewritten.txt", "unread.txt"):
        (repo / name).write_text("x")
    (folder / "in.pkl").write_bytes(pickle.dumps(("db-inputs", str(repo))))
    subprocess.run([sys.executable, "-c", STUBBED_WORKER, str(LIB), str(folder), str(repo)], check=True, timeout=60)
    opened, rewritten, rows, _ = pickle.loads((folder / "out.pkl").read_bytes())
    assert opened == ["read.txt", "rewritten.txt"]
    assert rewritten == ["rewritten.txt"]
    assert rows == ["row", "db-inputs"]


def test_the_real_process_reads_the_checkout(update):
    """The whole saving rests on the process finishing and its result loading here."""
    from identity_early import EarlyRead
    from identity_markup import DbInputs

    inputs = DbInputs([], {}, {}, {}, {})
    result, why = EarlyRead(inputs, SCRIPTS.parents[2]).take(inputs, lambda opened: [])
    assert why == "" and len(result[0]) > 1000 and result[1].p.blocks.is_dir()


def test_without_the_table_no_early_read_is_started(update, monkeypatch):
    import identity_early

    monkeypatch.setattr(identity_early, "EarlyRead", lambda *a: pytest.fail("started"))
    update._start_identity_derivation(sqlite3.connect(":memory:"), {})
    assert update._collect_identity_derivation(None) is None


def test_stage_14_gets_the_read_once_and_a_refusal_is_printed(update, monkeypatch, capsys):
    import identity_early
    import identity_markup as markup

    made = []

    class Fake:
        def __init__(self, db_inputs, repo):
            made.append(db_inputs)

        def take(self, db_inputs, moved):
            return (None, "planted") if db_inputs == "changed" else ((["row"], "extractor"), "")

        def stop(self):
            pass

    monkeypatch.setattr(identity_early, "EarlyRead", Fake)
    monkeypatch.setattr(markup, "load_db_inputs", lambda conn: "db-inputs")
    update._start_identity_derivation(_conn_with_table(), {})
    assert update._collect_identity_derivation(None) == (["row"], "extractor")
    assert update._collect_identity_derivation(None) is None and made == ["db-inputs"]

    update._start_identity_derivation(_conn_with_table(), {})
    monkeypatch.setattr(markup, "load_db_inputs", lambda conn: "changed")
    assert update._collect_identity_derivation(None) is None
    assert "the early code read is not used (planted)" in capsys.readouterr().out


def test_seed_uses_the_finished_read_and_does_not_read_again(monkeypatch, tmp_path):
    facts = _load("facts_under_test3", "lib/block_identity_facts.py")
    monkeypatch.setattr(facts, "_derive", lambda *a, **k: pytest.fail("the code read ran again"))
    fake_x = SimpleNamespace(p=SimpleNamespace(live=tmp_path / "absent-live.json"))
    result = facts.seed(_conn_with_table(), dry_run=True, derived=([], fake_x))
    assert result["rows"] == 0 and result["blocks"] == 0


def test_seed_without_a_finished_read_runs_the_read_itself(monkeypatch, tmp_path):
    facts = _load("facts_under_test4", "lib/block_identity_facts.py")
    called = []
    fake_x = SimpleNamespace(p=SimpleNamespace(live=tmp_path / "absent-live.json"))
    monkeypatch.setattr(facts, "_derive", lambda conn, paths=None: called.append(1) or ([], fake_x))
    facts.seed(_conn_with_table(), dry_run=True)
    assert called == [1]
