"""The identity derivation follows each unit and reads each file once per run, and a new run reads changed files again."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import identity_sources as I  # noqa: E402


def test_a_unit_is_followed_once_and_callers_cannot_change_the_answer(tmp_path, monkeypatch):
    php = tmp_path / "includes" / "a.php"
    php.parent.mkdir()
    php.write_text("<?php function sgs_a() { sgs_b(); } function sgs_b() { echo '<p></p>'; }", encoding="utf-8")
    index = I.RepoIndex(tmp_path, [php.parent], tmp_path / "blocks", tmp_path / "src")
    index._callees.clear()
    calls = []
    real = index._read_callees
    monkeypatch.setattr(index, "_read_callees", lambda u: calls.append(u.key) or real(u))
    unit = index.functions["sgs_a"][0]
    first, _ = index.callees(unit)
    first.clear()
    second, _ = index.callees(unit)
    assert calls == [unit.key]
    assert [u.key for u in second] == ["includes/a.php::sgs_b"]


def test_a_new_derivation_reads_a_changed_file_again(tmp_path):
    f = tmp_path / "view.js"
    f.write_text("one", encoding="utf-8")
    assert I.source_text(f) == "one"
    f.write_text("two", encoding="utf-8")
    assert I.source_text(f) == "one"
    I.forget()
    assert I.source_text(f) == "two"


def test_a_new_derivation_strips_and_scans_a_changed_script_again(tmp_path):
    import identity_markup as M  # noqa: PLC0415

    f = tmp_path / "view.js"
    f.write_text("const one = 1;", encoding="utf-8")
    assert "one" in M._js_file_code(f)
    f.write_text("const two = 2;", encoding="utf-8")
    I.forget()
    M._js_file_code.cache_clear()  # as Extractor.__init__ does
    assert "two" in M._js_file_code(f)
