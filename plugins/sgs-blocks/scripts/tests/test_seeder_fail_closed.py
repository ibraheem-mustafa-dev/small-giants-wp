"""A reseed child that runs out of time or fails stops the reseed (exit 1), names itself and what it left stale, and never
lets the next step read the previous output. A real child process sleeps past a one-second limit in each case."""
import importlib.util
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parents[1]
SLEEPER = [sys.executable, "-c", "import time; time.sleep(60)"]
FAILER = [sys.executable, "-c", "import sys; sys.stderr.write('planted failure'); sys.exit(3)"]


def _load():
    sys.path[:0] = [str(SCRIPTS / "dbschema"), str(SCRIPTS), str(SCRIPTS / "lib"), str(SCRIPTS / "content-role-detect")]
    spec = importlib.util.spec_from_file_location("sgs_update_failclosed", SCRIPTS / "sgs-update-v2.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


update = _load()


@pytest.fixture
def planted(monkeypatch):
    """Every subprocess.run the reseed makes starts the planted command instead, with the limit the caller asked for (1 second)."""
    monkeypatch.setattr(update, "SEEDER_CHILD_TIMEOUT_S", 1)
    state = {"command": SLEEPER, "started": 0}
    real = subprocess.run

    def run(command, **kwargs):
        state["started"] += 1
        return real(state["command"], **kwargs)

    monkeypatch.setattr(update.subprocess, "run", run)
    return state


def _conn():
    return sqlite3.connect(":memory:")


STEPS = {
    "css-property classifier": (lambda: update._run_css_property_classifier_seed(_conn()), "css-property-classifications.json"),
    "inspector-control-type seeder": (lambda: update._run_inspector_control_type_seed(_conn()), "inspector_control_type"),
    "component adoption seeder": (lambda: update._run_component_adoption_seed(_conn()), "components table"),
    "motion-fx registry seeder": (lambda: update._run_motion_fx_registry_seed(_conn()), "fx_effects"),
}


@pytest.mark.parametrize("name", sorted(STEPS))
@pytest.mark.parametrize("kind", ["timeout", "failure"])
def test_a_seeder_child_that_times_out_or_fails_stops_the_reseed(name, kind, planted, capsys):
    planted["command"] = SLEEPER if "timeout" == kind else FAILER
    step, stale = STEPS[name]
    with pytest.raises(SystemExit) as stop:
        step()
    assert stop.value.code not in (0, None)
    message = str(stop.value.code)
    assert "RESEED FAILED" in message and name.split()[0] in message and stale in message, message
    assert ("timed out after 1s" if "timeout" == kind else "exited 3") in message
    assert "RESEED FAILED" in capsys.readouterr().out  # also in the run's own log, not only on stderr


def test_a_timed_out_classifier_leaves_its_json_untouched_and_no_later_step_runs(planted, tmp_path, monkeypatch):
    out = tmp_path / "css-property-classifications.json"
    out.write_text("previous run", encoding="utf-8")
    monkeypatch.setattr(update, "_CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH", out)
    later = []
    with pytest.raises(SystemExit):
        update._run_css_property_classifier_seed(_conn())
        later.append("the step after it ran")  # reached only if the classifier warned instead of stopping
    assert later == [] and out.read_text(encoding="utf-8") == "previous run"


def test_a_variant_extractor_failure_stops_the_reseed(planted, tmp_path):
    block = tmp_path / "some-block"
    block.mkdir()
    (block / "variations.js").write_text("module.exports = {};", encoding="utf-8")
    with pytest.raises(SystemExit) as stop:
        update._extract_variation_attribute_values(block)
    assert "variant-values extractor for some-block" in str(stop.value.code)
    assert update._extract_variation_attribute_values(tmp_path) is None  # no variations.js: nothing to extract, nothing to fail


def test_a_roster_that_was_not_rebuilt_stops_the_reseed(planted, monkeypatch):
    monkeypatch.setattr(update, "ROSTER_TIMEOUT_S", 1)
    planted_run = update.subprocess.run

    def roster_only(command, **kwargs):  # the role map before it is left out: only the roster child is planted
        return planted_run(command, **kwargs) if "build-roster" in str(command[-1]) else subprocess.CompletedProcess(command, 0, "", "")

    monkeypatch.setattr(update.subprocess, "run", roster_only)
    with pytest.raises(SystemExit) as stop:
        update.stage_12_regenerate_roster()
    assert "build-roster" in str(stop.value.code) and "roster.json" in str(stop.value.code)


def test_the_standalone_rebuild_seeders_list_every_gap_then_stop(planted, tmp_path, monkeypatch, capsys):
    (tmp_path / "gen.py").write_text("", encoding="utf-8")
    monkeypatch.setattr(update, "_REBUILD_SEEDERS", (("gen.py", "markup_examples", ""), ("gen.py", "other_table", "")))
    with pytest.raises(SystemExit) as stop:
        update._run_standalone_seeders(tmp_path)
    assert planted["started"] == 2  # the second seeder was still tried
    assert "markup_examples" in str(stop.value.code) and "other_table" in str(stop.value.code)


@pytest.mark.parametrize("stage, result, failed", [
    (6, {"error": "generate-block-reference.py failed"}, True),
    (13, {"status": "ERROR", "error": "CSV folder not writable"}, True),
    (1, {"scanned": 105}, False),
    (8, {"status": "skipped", "reason": "SSH timed out"}, False),
    (2, {"error": "network down"}, False),  # a missing network never stops a reseed of local files
])
def test_a_stage_that_reports_an_error_stops_the_run(stage, result, failed):
    assert bool(update._stage_failure(stage, result)) is failed


def test_the_limit_is_a_real_timeout_not_a_loop(planted):
    """Guard against a vacuous pass: the planted child really is still sleeping when the limit hits."""
    import time
    began = time.monotonic()
    with pytest.raises(SystemExit):
        update._run_child("planted child", planted["command"], "its output", 1)
    assert 0.9 < time.monotonic() - began < 15


def test_a_motion_fields_seed_that_raises_rolls_back_and_stops_the_reseed(monkeypatch, capsys):
    """The in-process seeder: a planted exception stops the reseed (exit 1, tables named) and leaves the connection's rows as they were."""
    import seed_motion_fields

    conn = _conn()
    conn.execute("CREATE TABLE motion_targets (x)")
    conn.commit()

    def raises(connection):
        connection.execute("INSERT INTO motion_targets VALUES ('half written')")
        raise RuntimeError("planted failure")

    monkeypatch.setattr(seed_motion_fields, "seed_motion_fields", raises)
    with pytest.raises(SystemExit) as stop:
        update._run_motion_fields_seed(conn)
    message = str(stop.value.code)
    assert "RESEED FAILED" in message and "motion fields seeder" in message and "planted failure" in message
    assert "motion_targets and motion_fields" in message
    assert conn.execute("SELECT COUNT(*) FROM motion_targets").fetchone()[0] == 0  # rolled back, not half written
    assert "RESEED FAILED" in capsys.readouterr().out


def test_a_motion_fields_seed_that_works_returns_normally(monkeypatch, capsys):
    import seed_motion_fields

    monkeypatch.setattr(seed_motion_fields, "seed_motion_fields", lambda connection: (3, 7))
    update._run_motion_fields_seed(_conn())
    assert "motion_targets=3, motion_fields=7" in capsys.readouterr().out
