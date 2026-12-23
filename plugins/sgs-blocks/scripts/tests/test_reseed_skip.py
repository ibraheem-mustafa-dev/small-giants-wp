"""A reseed is skipped only when everything the last good run read and wrote is as it left it: one planted change per kind of
input brings the full run (sgs-update-v2.py::_skip_unchanged_reseed, lib/reseed_inputs.py)."""
import argparse
import importlib.util
import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(SCRIPTS / "dbschema"), str(SCRIPTS), str(SCRIPTS / "lib")]
spec = importlib.util.spec_from_file_location("sgs_update_skip_under_test", SCRIPTS / "sgs-update-v2.py")
update = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update)
import reseed_inputs  # noqa: E402

TREE = {
    "plugins/sgs-blocks/src/blocks/one/block.json": "{}",
    "plugins/sgs-blocks/includes/helpers.php": "<?php // one",
    "plugins/sgs-blocks/scripts/consistency/roster.json": "[]",
    "theme/sgs-theme/theme.json": "{}",
    "scripts/computed-route/data/decisions.json": "{}",
    "sites/a-client/theme-snapshot.json": "{}",
    ".githooks/sgs-gates.sh": "# gates",
}


@pytest.fixture
def world(tmp_path, monkeypatch):
    """A small checkout and database, with the record of a good run on them."""
    repo, db = tmp_path / "repo", tmp_path / "fw.db"
    for name, text in TREE.items():
        (repo / name).parent.mkdir(parents=True, exist_ok=True)
        (repo / name).write_text(text, encoding="utf-8")
    (tmp_path / "fw db data").mkdir()
    (tmp_path / "fw db data" / "blocks.csv").write_text("slug\n", encoding="utf-8")
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE schema_metadata (key TEXT PRIMARY KEY, value TEXT)")
    conn.execute("CREATE TABLE blocks (slug TEXT)")
    now = datetime.now(timezone.utc).isoformat()
    conn.executemany("INSERT INTO schema_metadata VALUES (?, ?)", [("last_full_refresh_ts", now), ("wp_version_indexed", "7.1")])
    conn.commit()
    conn.close()
    monkeypatch.setattr(update, "REPO_ROOT", repo)
    monkeypatch.setattr(update, "SGS_DB", db)
    monkeypatch.setenv("SGS_FRAMEWORK_DB", str(db))
    drift = []
    monkeypatch.setattr(update, "stage_8_drift_gate", lambda *a, **k: drift.append(1) or {"status": "synced"})
    args = argparse.Namespace(force=False, refresh_upstream=False, wp_version="7.1", prune_mode="aggressive")
    record = reseed_inputs.record_path(db)
    update._record_reseed(record, update._inputs_snapshot(args), args)
    return argparse.Namespace(repo=repo, db=db, args=args, record=record, drift=drift, csv=tmp_path / "fw db data")


def skipped(world) -> bool:
    return update._skip_unchanged_reseed(world.args, world.record, update._inputs_snapshot(world.args))


def test_nothing_changed_skips_and_still_runs_the_drift_gate(world):
    assert skipped(world) and skipped(world)
    assert world.drift == [1, 1]


def _write(name, text):
    def change(world, monkeypatch):
        (world.repo / name).parent.mkdir(parents=True, exist_ok=True)
        (world.repo / name).write_text(text, encoding="utf-8")
    return change


def _sql(statement):
    def change(world, monkeypatch):
        conn = sqlite3.connect(world.db)
        conn.execute(statement)
        conn.commit()
        conn.close()
    return change


PLANTED = {
    "a block file edited": _write("plugins/sgs-blocks/src/blocks/one/block.json", '{"a": 1}'),
    "a new file in a folder it lists": _write("plugins/sgs-blocks/src/blocks/two/block.json", "{}"),
    "a PHP file edited": _write("plugins/sgs-blocks/includes/helpers.php", "<?php // two"),
    "a theme file": _write("theme/sgs-theme/theme.json", '{"a": 1}'),
    "a site snapshot": _write("sites/a-client/theme-snapshot.json", '{"a": 1}'),
    "the commit gate list the tooling catalogue reads": _write(".githooks/sgs-gates.sh", "# other gates"),
    "a route data file": _write("scripts/computed-route/data/decisions.json", '{"a": 1}'),
    "a file it wrote, edited by hand": _write("plugins/sgs-blocks/scripts/consistency/roster.json", "[1]"),
    "a CSV export deleted": lambda world, monkeypatch: (world.csv / "blocks.csv").unlink(),
    "a table edited by hand": _sql("INSERT INTO blocks VALUES ('sgs/by-hand')"),
    "another tool version": lambda world, monkeypatch: monkeypatch.setattr(reseed_inputs, "_version", lambda command: "v0"),
    "an environment variable": lambda world, monkeypatch: monkeypatch.setenv("SGS_PLANTED", "1"),
    "another run argument": lambda world, monkeypatch: setattr(world.args, "prune_mode", "conservative"),
    "the force flag": lambda world, monkeypatch: setattr(world.args, "force", True),
    "a stale upstream scrape": lambda world, monkeypatch: monkeypatch.setattr(update, "_upstream_cache_hit", lambda *a, **k: None),
    "no record": lambda world, monkeypatch: world.record.unlink(),
}


@pytest.mark.parametrize("planted", sorted(PLANTED))
def test_a_planted_change_brings_the_full_run(world, monkeypatch, planted):
    PLANTED[planted](world, monkeypatch)
    assert not skipped(world)
    assert world.drift == []


def test_a_file_that_moved_during_the_run_leaves_no_record(world):
    before = update._inputs_snapshot(world.args)
    world.record.unlink()
    (world.repo / "plugins/sgs-blocks/includes/helpers.php").write_text("<?php // edited mid-run", encoding="utf-8")
    update._record_reseed(world.record, before, world.args)
    assert not world.record.exists()


def test_a_value_of_the_environment_is_never_stored(world, monkeypatch):
    monkeypatch.setenv("SGS_PLANTED_KEY", "planted-secret-value")
    update._record_reseed(world.record, update._inputs_snapshot(world.args), world.args)
    assert "planted-secret-value" not in world.record.read_text(encoding="utf-8")
    assert "SGS_PLANTED_KEY" in world.record.read_text(encoding="utf-8")
