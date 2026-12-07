"""lib/setting_record_cache.py: which render folders the clean-up deletes, and which it must leave."""
import os
import sys
import time
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS / "lib"))
import setting_record_cache as SRC  # noqa: E402

DAY = 24 * 3600


def folder(root: Path, name: str, age_days: float) -> Path:
    d = root / name
    d.mkdir(parents=True)
    (d / "render.json").write_text("{}", encoding="utf-8")
    then = time.time() - age_days * DAY
    os.utime(d, (then, then))
    return d


def test_the_oldest_folders_past_the_newest_kept_are_deleted(tmp_path):
    dirs = [folder(tmp_path, f"{i:016x}", 2 + i) for i in range(5)]
    assert SRC.prune(tmp_path, keep=2) == 3
    assert [d.exists() for d in dirs] == [True, True, False, False, False]


def test_a_folder_written_in_the_last_day_stays_however_many_there_are(tmp_path):
    dirs = [folder(tmp_path, f"{i:016x}", 0.1) for i in range(4)]
    assert SRC.prune(tmp_path, keep=1) == 0 and all(d.exists() for d in dirs)


def test_a_folder_not_named_by_a_code_hash_is_never_deleted(tmp_path):
    named = [folder(tmp_path, n, 90) for n in ("passes", "reports", "scss", "shipped", "standins", "self-test")]
    assert SRC.prune(tmp_path, keep=0) == 0 and all(d.exists() for d in named)


def test_it_stops_when_its_time_is_up_and_a_missing_cache_is_no_error(tmp_path):
    old = folder(tmp_path, "0" * 16, 9)
    assert SRC.prune(tmp_path, keep=0, budget_s=0) == 0 and old.exists()
    assert SRC.prune(tmp_path / "none") == 0


def test_it_cleans_the_folder_the_check_writes_to(monkeypatch):
    sys.path.insert(0, str(SCRIPTS / "setting-record"))
    import render
    if not os.environ.get("SGS_SETTING_RECORD_CACHE"):
        assert SRC.cache_root() == render.CACHE_ROOT
    monkeypatch.setenv("SGS_SETTING_RECORD_CACHE", "X:/elsewhere")
    assert SRC.cache_root() == Path("X:/elsewhere")
