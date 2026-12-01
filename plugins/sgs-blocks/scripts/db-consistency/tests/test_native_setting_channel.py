"""Check #8's native-setting channel: a `source='native'` row that dbschema/native-setting-rows.json lists is explained
(its css_property is reseed-durable) by that file alone, a native row the file does not list stays rogue and Check B names
the file, and a listed native row whose stored css_property or css_element differs from the file's is a violation.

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


def _listed() -> list[tuple[str, str, dict]]:
    """Every (block, attr, spec) the file lists with both a css_property and a css_element, in file order."""
    blocks = json.loads(ROWS.read_text(encoding="utf-8"))["blocks"]
    return [
        (slug, attr, spec)
        for slug, attrs in blocks.items()
        for attr, spec in attrs.items()
        if spec.get("css_property") and spec.get("css_element")
    ]


def _conn(rows: list[tuple]) -> sqlite3.Connection:
    """block_attributes with the columns check #8 reads; each row is (slug, attr, css_property, css_element), source 'native'."""
    conn = sqlite3.connect(":memory:")
    conn.execute(
        "CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, source TEXT, css_property TEXT, css_layer TEXT, "
        "css_element TEXT, css_state TEXT, css_tier TEXT, derived_selector TEXT)"
    )
    conn.executemany(
        "INSERT INTO block_attributes (block_slug, attr_name, source, css_property, css_element) VALUES (?, ?, 'native', ?, ?)",
        [r if len(r) == 4 else (*r, None, None) for r in rows],
    )
    return conn


def test_a_listed_native_row_is_explained_by_the_native_layer_and_an_unlisted_one_is_not():
    mod = _check_module()
    without = mod._legitimate_sources(_conn([]))
    # A listed setting no other channel explains, so only the native layer can supply its value.
    own = [(slug, attr, spec) for slug, attr, spec in _listed() if (slug, attr) not in without]
    assert own, "native-setting-rows.json lists a setting with a css_property that no other channel explains"
    slug, attr, spec = own[0]
    conn = _conn([(slug, attr), (slug, "notListedAnywhere")])
    assert mod._collect_native_setting_overrides(conn.cursor())[(slug, attr)]["css_property"] == spec["css_property"]
    sources = mod._legitimate_sources(conn)
    assert sources[(slug, attr)].get("css_property") == spec["css_property"], "a listed native row is explained"
    assert (slug, "notListedAnywhere") not in sources, "negative control: a native row the file does not list stays rogue"


def _native_violations(violations, slug: str) -> dict[str, str]:
    return {v.key: v.detail for v in violations if v.block == slug and ":native-mismatch:" in v.key}


def test_a_native_row_whose_stored_value_differs_from_the_file_is_reported_and_a_matching_one_is_not():
    listed = _listed()
    assert len(listed) >= 3, "native-setting-rows.json lists at least three settings with a css_property and a css_element"
    (slug, good, good_spec), (slug2, bad_prop, prop_spec), (slug3, bad_el, el_spec) = listed[:3]
    conn = _conn([
        (slug, good, good_spec["css_property"], good_spec["css_element"]),
        (slug2, bad_prop, "outline-color", prop_spec["css_element"]),
        (slug3, bad_el, el_spec["css_property"], "not-a-part"),
    ])
    mod = _check_module()
    found = {}
    for s in {slug, slug2, slug3}:
        found.update(_native_violations(mod.run(conn), s))
    keys = set(found)
    assert f"cssprop:native-mismatch:{slug2}:{bad_prop}" in keys, "a stored css_property the file does not declare is reported"
    assert f"cssprop:native-mismatch:{slug3}:{bad_el}" in keys, "a stored css_element the file does not declare is reported"
    assert f"cssprop:native-mismatch:{slug}:{good}" not in keys, "a row matching the file is not reported"
    assert "native-setting-rows.json" in found[f"cssprop:native-mismatch:{slug2}:{bad_prop}"]


def test_check_b_names_the_native_setting_file_for_a_rogue_row():
    slug = _listed()[0][0]
    mod = _check_module()
    rogue = [v for v in mod.run(_conn([(slug, "notListedAnywhere", "color", "chip")])) if v.key == f"cssprop:rogue:{slug}:notListedAnywhere"]
    assert rogue, "a native row the file does not list is rogue"
    assert "dbschema/native-setting-rows.json" in rogue[0].detail
    assert "dbschema/native-setting-rows.json" in rogue[0].fix


def test_an_override_entry_wins_over_the_native_file_as_the_seeder_merges_them(monkeypatch):
    slug, attr, spec = _listed()[0]
    mod = _check_module()
    monkeypatch.setitem(mod.ATTR_CLASSIFICATION_OVERRIDES, (slug, attr), {"css_property": "outline-color"})
    keys = set(_native_violations(mod.run(_conn([(slug, attr, "outline-color", spec["css_element"])])), slug))
    assert f"cssprop:native-mismatch:{slug}:{attr}" not in keys, "the override's value is the one the seeder stores"


def test_a_field_the_native_file_omits_keeps_an_earlier_layer_value_as_the_seeder_merges_them(monkeypatch):
    """The seeder merges the derived layer, fx:*, the extension roster, the native file and the overrides in that order, and a
    field one layer omits keeps the earlier layer's value: a native row the file gives no css_element holds the derived
    layer's, and that is no mismatch."""
    slug, attr, spec = _listed()[0]
    mod = _check_module()
    real = mod._collect_native_setting_overrides
    monkeypatch.setattr(mod, "_collect_native_setting_overrides", lambda cur: {
        k: ({"css_property": v["css_property"]} if k == (slug, attr) else v) for k, v in real(cur).items()
    })
    monkeypatch.setattr(mod, "_load_css_property_classifications", lambda: {(slug, attr): {"css_element": "from-derived"}})
    keys = set(_native_violations(mod.run(_conn([(slug, attr, spec["css_property"], "from-derived")])), slug))
    assert f"cssprop:native-mismatch:{slug}:{attr}" not in keys, "the derived layer's css_element is what the seeder stores"
    wrong = set(_native_violations(mod.run(_conn([(slug, attr, spec["css_property"], "not-a-part")])), slug))
    assert f"cssprop:native-mismatch:{slug}:{attr}" in wrong, "negative control: a value no layer declares is still reported"
