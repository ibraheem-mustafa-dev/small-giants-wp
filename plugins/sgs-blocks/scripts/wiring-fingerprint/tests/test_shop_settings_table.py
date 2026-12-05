"""Settings the shop-settings table defines (one row per attribute, `settings.json`) are wired through the table, not by
literal: the panels file credits the control (L2) for each row whose `control` type it draws, and a row read through
`sgs_shop_setting` (directly, through a theme wrapper, or from a loop over ids) credits the front end (L4). The rows come
from the table's own file (wf_table.py), so a row dropped from it is reported again."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from wf_channel import Channel  # noqa: E402
from wf_extensions import scan_extensions  # noqa: E402
from wf_paint import PaintClassifier  # noqa: E402
from wf_table import SHOP_TABLE_REL, shop_panel_controls, shop_read_ids, shop_setting_rows, theme_inc_sources  # noqa: E402

PANELS = "src/blocks/extensions/shop-settings/panels.js"
PANELS_SRC = """import table from '../../../../includes/woocommerce/shop-settings/settings.json';
export const ROWS = table.settings.reduce( ( a, row ) => a, {} );
function Row( { row } ) {
	switch ( row.control ) {
		case 'toggle':
			return null;
		case 'select':
			return null;
		default:
			return null;
	}
}
"""
ROWS = [
    {"attr": "sgsShopPanelStyle", "read": "R", "control": "select", "ids": {"sgs_shop_filter_panel_style": "value"}},
    {"attr": "sgsShopDrawerCaps", "read": "R", "control": "toggle", "ids": {"sgs_shop_drawer_caps": "value"}},
    {"attr": "sgsShopSortArrow", "read": "R", "control": "range", "ids": {"sgs_shop_sort_arrow": "value"}},
]
# a theme file: a wrapper that hands its id on, a literal call, and a loop over a keyed list of ids
THEME_PHP = """<?php
function shop_block_setting( string $id, $default = false ) {
	return \\SGS\\Blocks\\sgs_shop_setting( $id );
}
function a() { return shop_block_setting( 'sgs_shop_filter_panel_style', 'panel' ); }
function b() {
	$map = array( 'sgs_shop_drawer_caps' => array( 'on', 'x' ) );
	foreach ( $map as $id => $on ) { shop_block_setting( $id ); }
}
"""
IDS = frozenset(i for r in ROWS for i in r["ids"])


def _plugin(tmp_path: Path, rows: list[dict], panels: str = PANELS_SRC) -> Path:
    table = tmp_path / SHOP_TABLE_REL
    table.parent.mkdir(parents=True)
    table.write_text(json.dumps({"settings": rows}), encoding="utf-8")
    (tmp_path / PANELS).parent.mkdir(parents=True)
    (tmp_path / PANELS).write_text(panels, encoding="utf-8")
    return tmp_path


def _run(tmp_path: Path, rows: list[dict] = ROWS, panels: str = PANELS_SRC, theme: str = THEME_PHP, with_panels: bool = True):
    plugin = _plugin(tmp_path, rows, panels)
    entry = {"id": "shop-settings", "file": "shop-settings/attributes.generated.js", "rule": {"mode": "named", "blocks": ["woocommerce/product-filters"]},
             "attributes": {r["attr"]: {"type": "string", "role": "layout", "css_property": "gap"} for r in ROWS}}
    files = {PANELS: {"prefixJsx": [], "prefixSuffixes": [], "setKeys": [], "literals": [], "callsSet": False,
                      "canvasReads": {}, "blockListBlock": False}}
    inp = SimpleNamespace(roster=[entry], table_names=frozenset(), shop_rows=shop_setting_rows(plugin), theme_php={"inc/x.php": theme},
                          facts={"extensions": [PANELS] if with_panels else [], "extensionReach": {}, "files": files})
    fe = SimpleNamespace(flow_texts=lambda *a, **k: Channel(), hook_reach=lambda: [], hook_derived=lambda: {},
                         analyser=SimpleNamespace(emits_css=lambda h: True))
    css = SimpleNamespace(has_class=lambda c: False, cp_read=lambda c: False)
    findings, _records = scan_extensions(inp, fe, css, "", SimpleNamespace(files=files, plugin=tmp_path), PaintClassifier([]))
    return {(f["attr"], f["link"]) for f in findings}


def test_reader_returns_the_rows_of_the_table(tmp_path):
    assert [r["attr"] for r in shop_setting_rows(_plugin(tmp_path, ROWS))] == [r["attr"] for r in ROWS]


def test_a_table_row_is_credited_its_control_and_its_front_end_read(tmp_path):
    got = _run(tmp_path)
    assert not {g for g in got if g[0] in ("sgsShopPanelStyle", "sgsShopDrawerCaps") and g[1] in ("L2", "L4", "L5")}, got


def test_a_name_not_in_the_table_stays_flagged(tmp_path):
    got = _run(tmp_path, rows=[r for r in ROWS if r["attr"] != "sgsShopPanelStyle"])
    assert ("sgsShopPanelStyle", "L2") in got and ("sgsShopPanelStyle", "L4") in got, got
    assert not {g for g in got if g[0] == "sgsShopDrawerCaps" and g[1] in ("L2", "L4")}, got


def test_an_r_row_whose_ids_no_php_file_reads_stays_l4(tmp_path):
    got = _run(tmp_path, theme=THEME_PHP.replace("'sgs_shop_filter_panel_style'", "'sgs_shop_other'"))
    assert ("sgsShopPanelStyle", "L4") in got and ("sgsShopPanelStyle", "L2") not in got, got
    assert ("sgsShopDrawerCaps", "L4") not in got, got


def test_a_row_read_only_through_an_unresolvable_variable_stays_l4(tmp_path):
    got = _run(tmp_path, theme=THEME_PHP.replace("foreach ( $map as $id => $on )", "foreach ( get_ids() as $id => $on )"))
    assert ("sgsShopDrawerCaps", "L4") in got and ("sgsShopPanelStyle", "L4") not in got, got


def test_a_row_the_panels_file_does_not_draw_stays_l2(tmp_path):
    got = _run(tmp_path)
    assert ("sgsShopSortArrow", "L2") in got, got   # its `range` control has no case in the panels file
    assert not {g for g in got if g[0] == "sgsShopDrawerCaps" and g[1] == "L2"}, got


def test_no_row_is_credited_a_control_when_the_panels_file_does_not_draw_from_the_table(tmp_path):
    got = _run(tmp_path, panels=PANELS_SRC.replace("settings.json", "other.json"))
    assert {(r["attr"], "L2") for r in ROWS} <= got, got
    got = _run(tmp_path / "b", with_panels=False)
    assert {(r["attr"], "L2") for r in ROWS} <= got, got


def test_panel_controls_are_the_case_labels_of_the_row_switch():
    assert shop_panel_controls(PANELS_SRC) == {"toggle", "select"}
    assert shop_panel_controls(PANELS_SRC.replace("switch ( row.control )", "switch ( other )")) == frozenset()


def test_read_ids_follow_a_wrapper_a_literal_and_a_keyed_loop():
    assert shop_read_ids([THEME_PHP], IDS) == {"sgs_shop_filter_panel_style", "sgs_shop_drawer_caps"}


def test_read_ids_follow_a_loop_over_keyed_tuples():
    php = """<?php
function f() {
	$labels = array( 'button' => array( 'sgs_shop_sort_arrow', 'x' ) );
	foreach ( $labels as $key => $pair ) { \\SGS\\Blocks\\sgs_shop_setting( $pair[0] ); }
}
"""
    assert shop_read_ids([php], IDS) == {"sgs_shop_sort_arrow"}


def test_a_wrapper_that_does_not_hand_its_id_on_is_not_a_reader():
    php = THEME_PHP.replace("sgs_shop_setting( $id )", "sgs_shop_setting( 'sgs_shop_unrelated' )")
    assert shop_read_ids([php], IDS) == frozenset()


def test_theme_sources_are_the_files_functions_php_loads(tmp_path):
    (tmp_path / "inc").mkdir()
    (tmp_path / "functions.php").write_text("<?php\nrequire_once __DIR__ . '/inc/a.php';\n", encoding="utf-8")
    (tmp_path / "inc" / "a.php").write_text("<?php\nrequire_once __DIR__ . '/b.php';\n", encoding="utf-8")
    (tmp_path / "inc" / "b.php").write_text("<?php\n", encoding="utf-8")
    (tmp_path / "inc" / "dead.php").write_text("<?php\n", encoding="utf-8")
    assert sorted(theme_inc_sources(tmp_path)) == ["functions.php", "inc/a.php", "inc/b.php"]
