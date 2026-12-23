"""regenerate-generated-files.py: order, stopping on a failure, and date-only rewrites."""
from __future__ import annotations

import importlib.util
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("regenerate", SCRIPTS / "regenerate-generated-files.py")
regenerate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(regenerate)


def test_every_listed_generator_exists():
    for wave in regenerate.waves(True):
        for step in wave:
            assert (SCRIPTS / step.split()[0]).is_file(), step


def test_only_a_failure_that_feeds_later_waves_stops_them():
    ran = []

    def runner(step):
        ran.append(step)
        return step, 1 if step.startswith("bad") else 0, 0.0, ""

    assert regenerate.run_waves([["bad-source"], ["bad-db", "b"], ["c"]], runner, feeding=(["bad-db", "b"],)) == 1
    assert sorted(ran) == ["b", "bad-db", "bad-source"]


def test_a_date_only_rewrite_is_put_back(tmp_path):
    same, changed = tmp_path / "same.md", tmp_path / "changed.md"
    same.write_bytes(b"Generated 2026-01-01\nrows 3\n")
    changed.write_bytes(b"Generated 2026-01-01\nrows 3\n")

    def rewrite():
        same.write_bytes(b"Generated 2026-02-02\nrows 3\n")
        changed.write_bytes(b"Generated 2026-02-02\nrows 4\n")

    assert regenerate.keep_dates([same, changed], rewrite) == [same]
    assert same.read_bytes() == b"Generated 2026-01-01\nrows 3\n"
    assert changed.read_bytes() == b"Generated 2026-02-02\nrows 4\n"
