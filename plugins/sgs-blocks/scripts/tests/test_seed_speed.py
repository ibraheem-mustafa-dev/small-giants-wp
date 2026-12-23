"""The reseed and its scanners do each piece of work once: one read per file, one write per changed table."""
from __future__ import annotations

import importlib.util
import json
import re
import sqlite3
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]


def load(rel: str, name: str):
    sys.path.insert(0, str((SCRIPTS / rel).parent))
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / rel)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def tree(tmp_path: Path, files: dict) -> Path:
    for rel, text in files.items():
        path = tmp_path / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    return tmp_path


def test_block_file_consistency_word_lookup_matches_the_regex():
    audit = load("audit-block-file-consistency.py", "block_file_consistency")
    shared = "\nshared gapTablet $titlePrefix sgs_x( $a, 'cta' )\n"
    audit._set_shared_tail(shared)
    corpus = "own gap-mobile x_gap Own\u00e9" + shared
    for name in ("gap", "gapTablet", "x_gap", "Own", "Own\u00e9", "titlePrefix", "shared", "nothing", "gap-mobile"):
        assert audit.word_present(name, corpus) == bool(re.search(r"\b" + re.escape(name) + r"\b", corpus)), name
    pattern = re.compile(r"sgs_x\s*\(\s*[^,]+,\s*['\"]([a-z]*)['\"]")
    for text in (corpus, "sgs_x( sgs_x( $a, 'one' ) sgs_x($b, 'two')" + shared, "no call"):
        assert [m.span() for m in audit._find_iter(pattern, "sgs_x", text)] == [m.span() for m in pattern.finditer(text)]
    audit._set_shared_tail("")


def test_unchanged_setting_records_are_not_rewritten(tmp_path):
    seed = load("dbschema/seed_reference_data.py", "seed_reference_data_speed")
    schema = (SCRIPTS / "dbschema" / "schema.sql").read_text(encoding="utf-8")
    conn = sqlite3.connect(tmp_path / "fw.db")
    for table in seed._RECORD_TABLES:
        conn.execute(re.search(r"CREATE TABLE (?:IF NOT EXISTS )?%s \(.*?\);" % table, schema, re.S).group(0))
    records = tmp_path / "records"
    records.mkdir()
    record = {"block": "sgs/x", "schemaVersion": 2, "parts": ["root"], "entries": [
        {"setting": "a", "part": "root", "props": ["color"], "state": "", "tiers": ["base"], "kind": "value"}]}
    (records / "x.json").write_text(json.dumps(record), encoding="utf-8")
    seed._seed_setting_records(conn, records)
    written = conn.total_changes
    assert written > 0
    seed._seed_setting_records(conn, records)
    assert conn.total_changes == written
    record["entries"][0]["props"] = ["background-color"]
    (records / "x.json").write_text(json.dumps(record), encoding="utf-8")
    seed._seed_setting_records(conn, records)
    assert conn.total_changes > written
    assert conn.execute("SELECT props FROM setting_placements").fetchall() == [('["background-color"]',)]


def test_one_reseed_converges_a_database_behind_the_code(monkeypatch):
    import sqlite3

    seed = load("sgs-update-v2.py", "sgs_update_converge")
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE block_attributes (role TEXT, css_property TEXT)")
    conn.execute("INSERT INTO block_attributes VALUES (NULL, 'color')")
    runs = []

    def once(db, dry_run=False):
        runs.append(dry_run)
        if len(runs) == 2:
            db.execute("UPDATE block_attributes SET role = 'styling'")
        return {}

    monkeypatch.setattr(seed, "_stage_1_once", once)
    seed.stage_1_sgs_codebase_scan(conn)
    assert len(runs) == 2
    seed.stage_1_sgs_codebase_scan(conn)
    assert len(runs) == 3


def test_the_includes_folder_is_walked_once_for_all_blocks(monkeypatch):
    emits = load("lib/render_emits.py", "render_emits_once")
    walks = []
    rglob = Path.rglob

    def counted(self, pattern, *args, **kwargs):
        walks.append(pattern)
        return rglob(self, pattern, *args, **kwargs)

    monkeypatch.setattr(Path, "rglob", counted)
    for block in sorted(p.name for p in emits._BLOCKS_DIR.iterdir() if p.is_dir()):
        emits._render_source(block)
    assert len(walks) <= 1, walks[:5]


def test_one_php_source_is_stripped_and_expanded_once():
    signatures = load("behavioural-analyser/extract-signatures.py", "extract_signatures_once")
    preprocess = load("behavioural-analyser/php_preprocess.py", "php_preprocess_once")
    source = "<?php /* a */ $b = 'x // y'; echo \"c {$b}\"; # d\n"
    for function in (signatures._strip_php_comments, preprocess.expand_double_quoted):
        first = function(source)
        assert function(source) is first
        assert function.cache_info().hits == 1


def test_no_site_means_the_drift_gate_contacts_nothing(monkeypatch):
    seed = load("sgs-update-v2.py", "sgs_update_no_site")
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE schema_metadata (key TEXT, value TEXT)")
    conn.execute("INSERT INTO schema_metadata VALUES ('wp_version_indexed', '7.1')")
    calls = []

    def ssh(cmd, **kwargs):
        calls.append(cmd[0])
        return type("Done", (), {"returncode": 0, "stdout": "9.9\n", "stderr": ""})()

    monkeypatch.setattr(seed.subprocess, "run", ssh)
    monkeypatch.setenv("SGS_NO_SITE", "1")
    assert seed.stage_8_drift_gate(conn)["status"] == "skipped"
    assert calls == []
    monkeypatch.delenv("SGS_NO_SITE")  # the negative control: unset, the same call does reach ssh
    assert seed.stage_8_drift_gate(conn)["status"] == "drift_detected"
    assert calls == ["ssh"]
    assert conn.execute("SELECT value FROM schema_metadata").fetchall() == [("7.1",)]


def test_the_emit_classifier_reads_each_source_file_once(tmp_path, monkeypatch):
    emit = load("lib/emit_shape.py", "emit_shape_reads")
    reach = emit.RE
    require = "<?php\nrequire_once dirname( __DIR__, 3 ) . '/includes/shared.php';\n"
    root = tree(tmp_path, {"src/blocks/one/render.php": require, "src/blocks/two/render.php": require,
                           "includes/shared.php": "<?php\n$v = $attributes['label'];\n"})
    for name, path in (("_PLUGIN_DIR", root), ("_BLOCKS_DIR", root / "src/blocks"), ("_INCLUDES_DIR", root / "includes")):
        monkeypatch.setattr(reach, name, path)
    reads = []
    real = Path.read_text
    monkeypatch.setattr(Path, "read_text", lambda self, *a, **k: (reads.append(self.name), real(self, *a, **k))[1])
    emit.EmitContext([])
    assert reach.render_reads_attr("sgs/one", "label") and reach.render_reads_attr("sgs/two", "label")
    assert reads.count("shared.php") == 1
    (root / "includes/shared.php").write_text("<?php\n", encoding="utf-8")
    emit.EmitContext([])  # a new run looks again
    assert not reach.render_reads_attr("sgs/one", "label")
    monkeypatch.undo()
    reach.reset_caches()


def test_the_tier_scan_asks_once_whether_an_include_exists(tmp_path, monkeypatch):
    update = load("sgs-update-v2.py", "sgs_update_isfile")
    require = "<?php\nrequire_once SGS_DIR . '/includes/shared.php';\n"
    root = tree(tmp_path, {"one/render.php": require, "two/render.php": require, "includes/shared.php": "<?php\n"})
    monkeypatch.setattr(update, "_INCLUDES_DIR", root / "includes")
    asked = []
    real = Path.is_file
    monkeypatch.setattr(Path, "is_file", lambda self: (asked.append(str(self)), real(self))[1])
    update._reset_php_scan_memo()
    for block in ("one", "two"):
        update._render_tier_attrs_for_block(root / block / "render.php", lambda path: set())
    assert asked.count(str(root / "includes/shared.php")) == 1


def test_stage_1_starts_the_block_source_readers_first(monkeypatch):
    update = load("sgs-update-v2.py", "sgs_update_block_source")
    events = []

    class Stop(Exception):
        pass

    def index(*args):
        events.append("index")
        raise Stop

    monkeypatch.setattr(update.BlockSource, "read", classmethod(lambda cls, plugin_dir: events.append("read") or plugin_dir))
    monkeypatch.setattr(update, "_start_content_role_detectors", lambda: None)
    monkeypatch.setattr(update, "_start_component_scan", lambda: None)
    started = update._start_block_source
    monkeypatch.setattr(update, "_start_block_source", lambda d: (events.append("start"), started(d)))
    monkeypatch.setattr(update, "_prewarm_source_files", lambda d: events.append("prewarm"))
    monkeypatch.setattr(update, "_index_sgs_block_files", index)
    try:
        update._stage_1_once(sqlite3.connect(":memory:"), dry_run=False)
    except Stop:
        pass
    plugin = update.REPO_ROOT / "plugins" / "sgs-blocks"
    assert update._take_block_source(plugin) == plugin
    assert events.index("start") < events.index("prewarm") and events.count("read") == 1
    assert update._take_block_source(plugin) == plugin and events.count("read") == 2
