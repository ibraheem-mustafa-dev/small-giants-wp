"""Check #8's native-setting channel: a `source='native'` row that dbschema/native-setting-rows.json lists is explained
(its css_property is reseed-durable), and a native row the file does not list stays rogue.

Run: python -m pytest plugins/sgs-blocks/scripts/db-consistency/tests/test_native_setting_channel.py
"""
from __future__ import annotations

import importlib.util
import json
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHECK = HERE.parent / "check_css_property_reseed.py"
ROWS = HERE.parents[1] / "dbschema" / "native-setting-rows.json"


def _check_module():
    """The check as `db_consistency.check_css_property_reseed` (the folder name has a hyphen, and the check imports
    `.models`), registered the way test_f6_consistency.py and run.py do."""
    import types

    pkg_dir = CHECK.parent
    if "db_consistency" not in sys.modules:
        pkg = types.ModuleType("db_consistency")
        pkg.__path__ = [str(pkg_dir)]
        pkg.__package__ = "db_consistency"
        sys.modules["db_consistency"] = pkg
    for name in ("models", "check_css_property_reseed"):
        mod_id = f"db_consistency.{name}"
        if mod_id not in sys.modules:
            spec = importlib.util.spec_from_file_location(mod_id, str(pkg_dir / f"{name}.py"))
            mod = importlib.util.module_from_spec(spec)
            sys.modules[mod_id] = mod
            spec.loader.exec_module(mod)
    return sys.modules["db_consistency.check_css_property_reseed"]


def _conn(rows: list[tuple[str, str]]) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, source TEXT)")
    conn.executemany("INSERT INTO block_attributes VALUES (?, ?, 'native')", rows)
    return conn


def test_a_listed_native_row_is_explained_and_an_unlisted_one_is_not():
    listed = json.loads(ROWS.read_text(encoding="utf-8"))["blocks"]
    slug, attrs = next(iter(listed.items()))
    attr = next(a for a, spec in attrs.items() if spec.get("css_property"))
    mod = _check_module()
    sources = mod._legitimate_sources(_conn([(slug, attr), (slug, "notListedAnywhere")]))
    assert sources[(slug, attr)].get("css_property") == attrs[attr]["css_property"], "a listed native row is explained"
    assert (slug, "notListedAnywhere") not in sources, "negative control: a native row the file does not list stays rogue"
