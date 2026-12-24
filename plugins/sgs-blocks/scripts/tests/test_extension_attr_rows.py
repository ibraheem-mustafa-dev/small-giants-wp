"""test_extension_attr_rows.py: pytest coverage for
sgs-update-v2.py::_seed_extension_attr_rows and the layer 2.6 routing columns.

The editor extensions add their `sgs*` attributes client-side, so no block.json
declares them and Stage 1 never made `block_attributes` rows for them. The seeder
reads src/blocks/extensions/extension-roster.json and writes `source='sgs-ext'`
rows for every block that opts in.

Every test runs on an in-memory DB with fixture block.json files in a temp
directory; the shared framework DB is never opened. `SGS_UPDATE_V2_PATH` points
the loader at another copy of the seeder (used to run this file against the seeder
as committed before the change).
"""
from __future__ import annotations

import importlib.util
import json
import os
import sqlite3
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

sys.stdout.reconfigure(encoding="utf-8") if hasattr(sys.stdout, "reconfigure") else None

REPO_ROOT = Path(__file__).resolve().parents[4]
SCRIPTS_DIR = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts"
REAL_BLOCKS_DIR = REPO_ROOT / "plugins" / "sgs-blocks" / "src" / "blocks"


def _load_seeder():
    path = Path(os.environ.get("SGS_UPDATE_V2_PATH") or SCRIPTS_DIR / "sgs-update-v2.py")
    spec = importlib.util.spec_from_file_location("sgs_update_v2_ext_rows_under_test", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


SGS = _load_seeder()

# The real roster has no extension that a block can hide and none that carries hover routing, so these two
# synthetic extensions keep the `denylist` + `hideSlug` and the hover-routing paths of the seeder covered.
FIXTURE_MOTION_EXTENSION = {
    "id": "fixtureMotion",
    "file": "fixture-motion.js",
    "rule": {"mode": "denylist", "hideSlug": "fixtureMotion"},
    "attributes": {
        "sgsFixtureMotion": {"type": "string", "default": "none", "role": "behaviour"},
        "sgsFixtureMotionStart": {"type": "string", "default": "", "role": "behaviour"},
    },
}
FIXTURE_HOVER_EXTENSION = {
    "id": "fixtureHover",
    "file": "fixture-hover.js",
    "rule": {"mode": "allowlist", "enabledSlug": "fixtureHover", "requiresClassName": True},
    "attributes": {
        "sgsFixtureLift": {"type": "number", "default": 0, "role": "visual", "css_property": "transform", "css_state": "hover"},
        "sgsFixtureIndent": {"type": "number", "default": 0, "role": "visual", "css_property": "padding-left", "css_state": "hover"},
    },
}
_REAL_LOAD_ROSTER = SGS._load_extension_roster


@pytest.fixture(autouse=True)
def _roster_with_fixture_extensions():
    roster = [*_REAL_LOAD_ROSTER(), FIXTURE_MOTION_EXTENSION, FIXTURE_HOVER_EXTENSION]
    with patch.object(SGS, "_load_extension_roster", return_value=roster):
        yield


def _make_db(blocks: list[str]) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.executescript(
        """
        CREATE TABLE blocks (slug TEXT PRIMARY KEY, source TEXT, is_stale INTEGER DEFAULT 0,
                             title TEXT, category TEXT, type TEXT);
        CREATE TABLE block_supports (id INTEGER PRIMARY KEY, block_slug TEXT, support_name TEXT,
                                     source TEXT DEFAULT 'sgs', is_stale INTEGER DEFAULT 0);
        CREATE TABLE block_capabilities (id INTEGER PRIMARY KEY, block_slug TEXT);
        CREATE TABLE block_attributes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            block_slug TEXT NOT NULL,
            attr_name TEXT NOT NULL,
            attr_type TEXT NOT NULL,
            default_value TEXT,
            enum_values TEXT,
            description TEXT,
            is_responsive INTEGER DEFAULT 0,
            role TEXT,
            source TEXT NOT NULL DEFAULT 'sgs',
            css_layer TEXT,
            css_property TEXT,
            css_element TEXT,
            css_state TEXT,
            css_tier TEXT,
            tier_shape TEXT,
            UNIQUE(block_slug, attr_name)
        );
        """
    )
    conn.executemany("INSERT INTO blocks (slug, source) VALUES (?, 'sgs')", [(b,) for b in blocks])
    conn.commit()
    return conn


def _write_block(blocks_dir: Path, slug: str, supports_sgs: dict | None = None, supports: dict | None = None) -> None:
    folder = blocks_dir / slug.replace("sgs/", "", 1)
    folder.mkdir(parents=True)
    body = {"name": slug, "attributes": {}, "supports": {**(supports or {}), "sgs": supports_sgs or {}}}
    (folder / "block.json").write_text(json.dumps(body), encoding="utf-8")


def _fixture(tmp_path: Path):
    """sgs/container opts into childSizing + the fixture hover extension; sgs/plain opts into nothing;
    sgs/quiet opts out of the fixture motion extension."""
    _write_block(tmp_path, "sgs/container", {"enabledExtensions": ["childSizing", "fixtureHover"]})
    _write_block(tmp_path, "sgs/plain")
    _write_block(tmp_path, "sgs/quiet", {"hideExtensions": ["fixtureMotion"]})
    return _make_db(["sgs/container", "sgs/plain", "sgs/quiet"])


def _attrs(conn: sqlite3.Connection, slug: str, source: str | None = "sgs-ext") -> set[str]:
    sql = "SELECT attr_name FROM block_attributes WHERE block_slug = ?"
    params: list = [slug]
    if source:
        sql += " AND source = ?"
        params.append(source)
    return {r[0] for r in conn.execute(sql, params).fetchall()}


def _row(conn: sqlite3.Connection, slug: str, attr: str):
    conn.row_factory = sqlite3.Row
    try:
        return conn.execute(
            "SELECT * FROM block_attributes WHERE block_slug = ? AND attr_name = ?", (slug, attr)
        ).fetchone()
    finally:
        conn.row_factory = None


def _apply_layers(conn: sqlite3.Connection):
    """Run the real `_apply_attr_classification_overrides` with the other layers stubbed
    so only layer 2.6 (the extension roster) is under test."""
    with (
        patch.object(SGS, "_load_css_property_classifications", return_value={}),
        patch.object(SGS, "_collect_boxfamily_overrides", return_value={}),
        patch.object(SGS, "_collect_fx_attr_namespace_overrides", return_value={}),
        patch.object(SGS, "ATTR_CLASSIFICATION_OVERRIDES", {}),
    ):
        return SGS._apply_attr_classification_overrides(conn, blocks_dir=REAL_BLOCKS_DIR, dry_run=False)


def test_container_gets_child_sizing_rows(tmp_path):
    """The worked example: an opted-in block gets sgsChildSizing as an sgs-ext row
    carrying its enum, tier shape and default."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    row = _row(conn, "sgs/container", "sgsChildSizing")
    assert row is not None, "sgs/container opted into childSizing but has no sgsChildSizing row"
    assert row["source"] == "sgs-ext"
    assert row["attr_type"] == "object"
    # `span` joined the choices in 4d5a62316 (a child can span grid columns).
    assert json.loads(row["enum_values"]) == ["fit", "fill", "fixed", "span"]
    assert row["tier_shape"] == "tier_object"
    assert row["default_value"] == "{}"
    assert "sgsChildWidth" in _attrs(conn, "sgs/container")


def test_block_without_the_opt_in_gets_no_child_sizing(tmp_path):
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    assert "sgsChildSizing" not in _attrs(conn, "sgs/plain")
    assert "sgsChildSizing" not in _attrs(conn, "sgs/quiet")
    assert not {a for a in _attrs(conn, "sgs/plain") if a.startswith("sgsFixture") and a != "sgsFixtureMotion" and a != "sgsFixtureMotionStart"}, "hover is opt-in"


def test_hide_extensions_blocks_get_none_of_the_hidden_extension(tmp_path):
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    quiet = _attrs(conn, "sgs/quiet")
    assert not {a for a in quiet if a.startswith("sgsFixtureMotion")}, "the fixture motion extension is hidden on sgs/quiet"
    # Positive control: the same block still gets the extensions it did not hide.
    assert "sgsHideOnMobile" in quiet and "sgsCustomCss" in quiet
    assert "sgsFixtureMotion" in _attrs(conn, "sgs/plain"), "an unhidden block gets the fixture motion extension"


def test_rows_survive_the_stage_9_prune(tmp_path):
    """Stage 9 deletes source='sgs' rows missing from block.json; sgs-ext rows must outlive it."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    conn.execute(
        "INSERT INTO block_attributes (block_slug, attr_name, attr_type, source) "
        "VALUES ('sgs/container', 'ghostAttr', 'string', 'sgs')"
    )
    before = len(_attrs(conn, "sgs/container", "sgs-ext"))
    live_attrs = {slug: frozenset() for slug in ("sgs/container", "sgs/plain", "sgs/quiet")}
    SGS._prune_orphans_on_conn(
        conn, ".test", frozenset(live_attrs), {slug: frozenset() for slug in live_attrs},
        live_attrs, SGS._PRUNE_MODE_AGGRESSIVE, False,
    )
    assert "ghostAttr" not in _attrs(conn, "sgs/container", "sgs"), "negative control: the prune must have run"
    assert len(_attrs(conn, "sgs/container", "sgs-ext")) == before > 0


def test_existing_block_declared_row_is_never_touched(tmp_path):
    conn = _fixture(tmp_path)
    conn.execute(
        "INSERT INTO block_attributes (block_slug, attr_name, attr_type, default_value, source) "
        "VALUES ('sgs/container', 'sgsFixtureMotion', 'string', '\"fade-in\"', 'sgs')"
    )
    SGS._seed_extension_attr_rows(conn, tmp_path)
    row = _row(conn, "sgs/container", "sgsFixtureMotion")
    assert (row["source"], row["default_value"]) == ("sgs", '"fade-in"')
    assert conn.execute(
        "SELECT COUNT(*) FROM block_attributes WHERE block_slug='sgs/container' AND attr_name='sgsFixtureMotion'"
    ).fetchone()[0] == 1


def test_dropping_the_opt_in_removes_the_rows_and_a_rerun_is_stable(tmp_path):
    conn = _fixture(tmp_path)
    first = SGS._seed_extension_attr_rows(conn, tmp_path)
    again = SGS._seed_extension_attr_rows(conn, tmp_path)
    assert first["ext_rows_inserted"] > 0
    assert (again["ext_rows_inserted"], again["ext_rows_deleted"]) == (0, 0), "a second run changes nothing"
    (tmp_path / "container" / "block.json").write_text(
        json.dumps({"name": "sgs/container", "attributes": {}, "supports": {"sgs": {}}}), encoding="utf-8"
    )
    gone = SGS._seed_extension_attr_rows(conn, tmp_path)
    assert gone["ext_rows_deleted"] > 0
    assert not {"sgsChildSizing", "sgsChildWidth"} & _attrs(conn, "sgs/container")


def test_dry_run_writes_nothing(tmp_path):
    conn = _fixture(tmp_path)
    counts = SGS._seed_extension_attr_rows(conn, tmp_path, dry_run=True)
    assert counts["ext_rows_inserted"] > 0
    assert conn.execute("SELECT COUNT(*) FROM block_attributes").fetchone()[0] == 0


def test_routing_columns_come_from_layer_2_6_and_survive_the_reset(tmp_path):
    """css_property/css_element/css_state/role are reset to NULL every run, so they
    must be re-written from the roster; consumers' constraints are honoured."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    conn.execute("UPDATE block_attributes SET css_property = 'rogue' WHERE attr_name = 'sgsChildWidth'")
    _apply_layers(conn)
    width = _row(conn, "sgs/container", "sgsChildWidth")
    assert (width["css_property"], width["role"]) == (None, "layout"), "a width slot a block can already own stays NULL"
    sizing = _row(conn, "sgs/container", "sgsChildSizing")
    assert sizing["css_property"] is None, "a discovered enum has no css_property"
    lift = _row(conn, "sgs/container", "sgsFixtureLift")
    assert (lift["css_property"], lift["css_state"]) == ("transform", "hover")
    for attr in ("sgsFixtureLift", "sgsFixtureIndent"):
        row = _row(conn, "sgs/container", attr)
        assert row["css_property"] and row["css_state"] == "hover", f"{attr}: a hover row needs css_state"
    hide = {a: _row(conn, "sgs/plain", a) for a in ("sgsHideOnMobile", "sgsHideOnTablet", "sgsHideOnDesktop")}
    assert [r["css_tier"] for r in hide.values()] == ["mobile", "tablet", "desktop"], "one tier each, or the slot is ambiguous"
    assert all(r[0] is None for r in conn.execute("SELECT css_layer FROM block_attributes").fetchall())
    assert _row(conn, "sgs/plain", "sgsFixtureMotionStart")["css_property"] is None


def test_every_declared_role_is_an_existing_role():
    roles_json = json.loads((SCRIPTS_DIR / "data" / "roles.json").read_text(encoding="utf-8"))
    known = {k for k in roles_json if not k.startswith("__")}
    declared = {
        spec["role"]
        for ext in SGS._load_extension_roster()
        for spec in ext["attributes"].values()
    }
    assert declared, "the roster declares no roles"
    assert known, "roles.json lists no roles"
    assert declared <= known, f"roles not in roles.json: {sorted(declared - known)}"


def test_real_roster_gives_the_real_container_child_sizing():
    """Against the real roster and real block.json files: sgs/container lists childSizing."""
    block_json = json.loads((REAL_BLOCKS_DIR / "container" / "block.json").read_text(encoding="utf-8"))
    rows = SGS._extension_rows_for_block(SGS._load_extension_roster(), block_json)
    assert {"sgsChildSizing", "sgsChildWidth"} <= set(rows)


def _slot_clashes(roster):
    """Pairs of roster attributes on one CSS slot that one block can hold. A `named` extension sits only on the blocks
    it (or the attribute itself) names; every other extension can sit on any block."""
    by_slot: dict[tuple, list[tuple]] = {}
    clashes = []
    for ext in roster:
        rule = ext.get("rule") if isinstance(ext.get("rule"), dict) else {}
        named = rule.get("blocks") if rule.get("mode") == "named" else None
        for name, spec in ext["attributes"].items():
            if not spec.get("css_property"):
                continue
            slot = (spec["css_property"], spec.get("css_element"), spec.get("css_state"), spec.get("css_tier"))
            on = set(spec.get("blocks") or named or [])
            for other, other_on in by_slot.setdefault(slot, []):
                if not on or not other_on or on & other_on:
                    clashes.append((other, name, slot))
            by_slot[slot].append((name, on))
    return clashes


def test_no_two_roster_attributes_share_a_css_slot():
    """db-consistency/check_routing flags two attributes on one (css_property, css_element,
    css_state, css_tier) slot of a block, so the extensions one block can carry together must
    declare each slot once."""
    assert _slot_clashes(SGS._load_extension_roster()) == []


def test_slot_clash_is_found_only_where_one_block_can_hold_both():
    spec = {"css_property": "input:look", "css_element": "wrapper"}

    def ext(name, *blocks):
        rule = {"mode": "named", "blocks": list(blocks)} if blocks else {"mode": "universal"}
        return {"id": name, "rule": rule, "attributes": {name: dict(spec)}}

    assert _slot_clashes([ext("a", "x/one"), ext("b", "x/two")]) == []
    assert len(_slot_clashes([ext("a", "x/one"), ext("b", "x/one", "x/two")])) == 1
    assert len(_slot_clashes([ext("a", "x/one"), ext("b")])) == 1
    assert len(_slot_clashes([ext("a"), ext("b")])) == 1


def test_named_rule_with_seed_rows_seeds_the_woocommerce_blocks(tmp_path):
    """The Cart and Checkout look extension targets blocks SGS does not own: the seeder adds a `blocks` row
    (source 'woocommerce') for each and an sgs-ext row for each attribute, so the cloning route finds them."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    for slug in ("woocommerce/cart", "woocommerce/checkout"):
        assert conn.execute("SELECT source FROM blocks WHERE slug = ?", (slug,)).fetchone() == ("woocommerce",)
        attrs = _attrs(conn, slug)
        assert {"sgsFieldBackground", "sgsItemBorderRadius", "sgsStepTitleFontSize", "sgsBarBackground"} <= attrs
        row = _row(conn, slug, "sgsFieldBackground")
        assert row["default_value"] is None, "the look settings carry no default: absent is WooCommerce's look"
    # Negative control: a named extension without seedRows still seeds nothing for its block (core/post-content's list
    # settings; product-collection now has rows because shop-settings and cardMinWidth carry seedRows, afbc283f5 and 18a6773b7).
    assert not _attrs(conn, "core/post-content")


def test_filter_chip_and_sort_settings_are_seeded_on_their_own_block(tmp_path):
    """The chip and sort look settings (filterLook, chipGap) are seeded on WooCommerce's filter chips and sort
    blocks, each attribute only on the block that has it, with its CSS property and element after layer 2.6, so
    part-look can pair the shop's chips and sort select."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    _apply_layers(conn)
    chips = _attrs(conn, "woocommerce/product-filter-chips")
    sort = _attrs(conn, "woocommerce/catalog-sorting")
    assert {"sgsChipGap", "sgsChipFontWeight", "sgsChipMinHeight", "sgsChipCountBackground", "sgsChipSelectedShadow", "sgsChipAllLabel"} <= chips
    assert {"sgsSortBackground", "sgsSortBorderColour", "sgsSortBorderWidth", "sgsSortBorderRadius", "sgsSortFontWeight"} <= sort
    # Each attribute lands on its own block only.
    assert not {a for a in chips if a.startswith("sgsSort")}, "a sort setting was seeded on the chips block"
    assert not {a for a in sort if a.startswith("sgsChip")}, "a chip setting was seeded on the sort block"
    for slug, attr, prop, element in (
        ("woocommerce/product-filter-chips", "sgsChipMinHeight", "min-height", "chip"),
        ("woocommerce/product-filter-chips", "sgsChipCountBackground", "background-color", "chip-count"),
        ("woocommerce/product-filter-chips", "sgsChipGap", "gap", "chip-list"),
        ("woocommerce/catalog-sorting", "sgsSortBorderColour", "border-color", "sort-select"),
    ):
        row = _row(conn, slug, attr)
        assert (row["css_property"], row["css_element"]) == (prop, element), f"{slug}.{attr}"
    # A mode or wording with no CSS property of its own is routed under `input:<name>` on its part; a behaviour
    # setting that paints no part keeps css_property NULL (the negative control).
    all_label = _row(conn, "woocommerce/product-filter-chips", "sgsChipAllLabel")
    assert (all_label["css_property"], all_label["css_element"]) == ("input:text", "chip-all")
    assert _row(conn, "woocommerce/product-filter-chips", "sgsChipSingle")["css_property"] is None


def test_chip_shape_and_results_count_settings_are_seeded_with_their_part(tmp_path):
    """The chip's text size, corner and padding and the results count's size and weight (filterLook) are seeded with
    their CSS property and part, the count's on WooCommerce's results count block only."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    _apply_layers(conn)
    for slug, attr, prop, element, kind in (
        ("woocommerce/product-filter-chips", "sgsChipFontSize", "font-size", "chip", "string"),
        ("woocommerce/product-filter-chips", "sgsChipRadius", "border-radius", "chip", "string"),
        ("woocommerce/product-filter-chips", "sgsChipPadding", "padding", "chip", "object"),
        ("woocommerce/product-results-count", "sgsCountFontSize", "font-size", "results-count", "string"),
        ("woocommerce/product-results-count", "sgsCountFontWeight", "font-weight", "results-count", "string"),
    ):
        row = _row(conn, slug, attr)
        assert (row["css_property"], row["css_element"], row["attr_type"]) == (prop, element, kind), f"{slug}.{attr}"
    # The results count also takes its shop-settings labels (afbc283f5) and the universal rows every host block takes (18a6773b7);
    # nothing of the chips' or the sort select's own settings.
    count_attrs = _attrs(conn, "woocommerce/product-results-count")
    assert {"sgsCountFontSize", "sgsCountFontWeight", "sgsShopCountLabel", "sgsHideOnMobile"} <= count_attrs
    assert not {a for a in count_attrs if a.startswith(("sgsChip", "sgsSort"))}


def test_native_setting_rows_are_seeded_with_their_part_and_survive_the_reset(tmp_path):
    """WooCommerce's own chip colours (dbschema/native-setting-rows.json) get source='native' rows under the chips
    block, their CSS property and part written by layer 2.7, so part-look pairs the draft's chip fill, border and text."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    counts = SGS._seed_native_setting_rows(conn)
    assert counts["native_rows_inserted"] == 6 and not counts["native_rows_no_block"]
    conn.execute("UPDATE block_attributes SET css_property = 'rogue' WHERE attr_name = 'customChipBackground'")
    with patch.object(SGS, "_collect_native_setting_overrides", wraps=SGS._collect_native_setting_overrides) as layer:
        _apply_layers(conn)
        assert layer.called
    for attr, prop, element in (
        ("customChipBackground", "background-color", "chip"),
        ("customChipBorder", "border-color", "chip"),
        ("customChipText", "color", "chip"),
        ("customSelectedChipBackground", "background-color", "chip-selected"),
    ):
        row = _row(conn, "woocommerce/product-filter-chips", attr)
        assert (row["source"], row["css_property"], row["css_element"], row["role"]) == ("native", prop, element, "color"), attr
    # A rerun is stable; a row dropped from the file is deleted; an attribute another source holds is never touched.
    assert SGS._seed_native_setting_rows(conn)["native_rows_inserted"] == 0
    rows_file = tmp_path / "native.json"
    rows_file.write_text(json.dumps({"blocks": {"woocommerce/product-filter-chips": {"customChipText": {"type": "string"}, "sgsChipGap": {"type": "string"}}, "woocommerce/no-such-block": {"x": {"type": "string"}}}}), encoding="utf-8")
    again = SGS._seed_native_setting_rows(conn, rows_path=rows_file)
    assert again["native_rows_deleted"] == 5
    assert again["native_rows_no_block"] == ["woocommerce/no-such-block.x"]
    assert _attrs(conn, "woocommerce/product-filter-chips", "native") == {"customChipText"}
    assert _row(conn, "woocommerce/product-filter-chips", "sgsChipGap")["source"] == "sgs-ext"


def test_native_setting_rows_dry_run_writes_nothing(tmp_path):
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    assert SGS._seed_native_setting_rows(conn, dry_run=True)["native_rows_inserted"] == 6
    assert not _attrs(conn, "woocommerce/product-filter-chips", "native")


def test_seed_rows_rows_are_removed_when_the_rule_goes(tmp_path):
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    without = [e for e in _REAL_LOAD_ROSTER() if e.get("id") != "commerceLook"]
    with patch.object(SGS, "_load_extension_roster", return_value=without):
        counts = SGS._seed_extension_attr_rows(conn, tmp_path)
    assert counts["ext_rows_deleted"] > 0
    assert not _attrs(conn, "woocommerce/cart")
    left = {r[0] for r in conn.execute("SELECT slug FROM blocks WHERE source = 'woocommerce'").fetchall()}
    assert not left & {"woocommerce/cart", "woocommerce/checkout"}
    # Every other seedRows rule keeps its blocks (read from the roster: the filter look, the shop settings, the card minimum).
    kept = {b for e in without if (e.get("rule") or {}).get("seedRows") for b in e["rule"].get("blocks", [])}
    assert kept and left == kept


def test_host_blocks_take_the_universal_rows_with_the_sgs_blocks_routing(tmp_path):
    """A host block (WooCommerce's, named by a seedRows rule) declares no block.json, so the seeder gives it the universal
    extensions' rows by the same predicate the sgs blocks use: the device-visibility switches carry the routing columns
    an sgs block's rows carry, and product-collection's card gap and minimum width (a seedRows rule) get rows with a part."""
    conn = _fixture(tmp_path)
    SGS._seed_extension_attr_rows(conn, tmp_path)
    _apply_layers(conn)
    for slug in ("woocommerce/cart", "woocommerce/product-template", "woocommerce/product-collection"):
        for attr, tier in (("sgsHideOnMobile", "mobile"), ("sgsHideOnTablet", "tablet"), ("sgsHideOnDesktop", "desktop")):
            row = _row(conn, slug, attr)
            assert row is not None, f"{slug} has no {attr} row"
            assert (row["css_property"], row["css_element"], row["css_tier"]) == ("display", "wrapper", tier), f"{slug}.{attr}"
    for attr, prop in (("sgsCardGap", "gap"), ("sgsCardMinWidth", "grid-template-columns:min")):
        row = _row(conn, "woocommerce/product-collection", attr)
        assert (row["css_property"], row["css_element"]) == (prop, "product-grid"), attr
    # Negative control: an sgs-only denylist extension (focus rests) is not given to a host block.
    assert _row(conn, "woocommerce/cart", "sgsFocusRests") is None
