"""Stage 2's upstream-scrape cache (sgs-update-v2.py)."""
import importlib.util
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]

def _load():
    sys.path.insert(0, str(SCRIPTS / "dbschema"))
    sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location("sgs_update_speedups_under_test", SCRIPTS / "sgs-update-v2.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _conn(refreshed_hours_ago, version="7.1"):
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE schema_metadata (key TEXT PRIMARY KEY, value TEXT)")
    if refreshed_hours_ago is not None:
        stamp = (datetime.now(timezone.utc) - timedelta(hours=refreshed_hours_ago)).isoformat()
        conn.executemany("INSERT INTO schema_metadata VALUES (?, ?)", [("last_full_refresh_ts", stamp), ("wp_version_indexed", version)])
    return conn


def test_recent_refresh_for_the_same_version_skips_the_scrape(monkeypatch):
    update = _load()
    calls = []
    monkeypatch.setattr(update, "_mode_b_refresh_upstream", lambda *a, **k: calls.append(k) or {"status": "refreshed"})
    result = update.stage_2_core_gutenberg_cache_refresh(_conn(2), wp_version="7.1")
    assert result["status"] == "cached" and calls == []


def test_old_refresh_other_version_missing_record_or_force_scrape(monkeypatch):
    update = _load()
    calls = []
    monkeypatch.setattr(update, "_mode_b_refresh_upstream", lambda *a, **k: calls.append(k) or {"status": "refreshed"})
    for conn, kwargs in ((_conn(25), {}), (_conn(2, "7.0"), {}), (_conn(None), {}), (_conn(2), {"force": True})):
        assert update.stage_2_core_gutenberg_cache_refresh(conn, wp_version="7.1", **kwargs)["status"] == "refreshed"
    assert len(calls) == 4


def test_a_refresh_where_every_source_failed_is_not_stamped(monkeypatch):
    update = _load()
    conn = _conn(None)
    assert update.record_upstream_refresh(conn, "7.1", "2026-11-04T00:00:00+00:00", []) is False
    assert update._upstream_cache_hit(conn, "7.1") is None
    assert update.record_upstream_refresh(conn, "7.1", datetime.now(timezone.utc).isoformat(), ["gutenberg-block-library"]) is True
    assert update._upstream_cache_hit(conn, "7.1") is not None
