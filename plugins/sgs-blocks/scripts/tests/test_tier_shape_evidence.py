"""test_tier_shape_evidence.py: a box setting is per-device (`tier_object`) when the block's PHP prints it per device, wherever
that code sits: a helper in a subfolder of includes/ (the account block's), a table of settings one printer unpacks, or a closure
that returns the setting (the accordion's filter bar). A box no code prints per device stays `box_only`. Reads PHP and block.json
only; the framework DB is opened for its breakpoint words, never written.
"""
from __future__ import annotations

import importlib.util
import os
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8") if hasattr(sys.stdout, "reconfigure") else None

PLUGIN = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = PLUGIN / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR / "lib"))

import object_attr_shape as shape  # noqa: E402


def _load_seeder():
    path = Path(os.environ.get("SGS_UPDATE_V2_PATH") or SCRIPTS_DIR / "sgs-update-v2.py")
    spec = importlib.util.spec_from_file_location("sgs_update_v2_tier_evidence_under_test", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


SGS = _load_seeder()

TABLE = """
function rows() { return array(
    array( 'menuPadding', 'box', '@r nav', array( 'padding' ), '' ),
    array( 'menuToggle', 'tog' ),
); }
function cell( array $row, array $attributes ) {
    list( $attr, $kind, $sel, $props, $wrap ) = $row;
    $value = $attributes[ $attr ] ?? null;
    $specs[] = array( 'value' => $value, 'css' => 'padding' );
}
"""
CLOSURE = """
$tier = static function ( string $key ) use ( $attributes ): array {
    return is_array( $attributes[ $key ] ?? null ) ? $attributes[ $key ] : array();
};
$rules = array( array( 'value' => $tier( 'bandPadding' ), 'css' => 'padding' ) );
$other = $tier( 'readOnly' );
"""


def test_a_row_table_names_the_settings_its_printer_unpacks():
    assert shape._setting_table_tier_attrs(TABLE) == {"menuPadding"}


def test_negative_control_a_table_whose_printer_emits_no_per_device_value_names_none():
    assert shape._setting_table_tier_attrs(TABLE.replace("'value' => $value", "'colour' => $value")) == set()
    assert shape._setting_table_tier_attrs(TABLE.replace("$attributes[ $attr ]", "$defaults[ $attr ]")) == set()


def test_a_closure_that_returns_the_setting_counts_where_its_result_is_a_per_device_value():
    assert shape._closure_read_tier_attrs(CLOSURE) == {"bandPadding"}


def test_negative_control_a_closure_that_reads_another_array_names_none():
    assert shape._closure_read_tier_attrs(CLOSURE.replace("$attributes[ $key ]", "$defaults[ $key ]")) == set()


def test_the_real_account_accordion_and_text_boxes():
    found = {b: SGS._render_tier_attrs_for_block(PLUGIN / "src" / "blocks" / b / "render.php") for b in ("account", "accordion", "text")}
    # Printed by helpers in includes/account/ and includes/accordion-filter.php.
    assert {"menuItemPadding", "accountFieldsetMargin", "accountLegendPadding", "fieldPadding"} <= found["account"]
    assert {"filterBandPadding", "filterChipsPadding", "filterSearchPadding"} <= found["accordion"]
    # Negative controls: one box for every device.
    assert "menuSidebarBorderWidth" not in found["account"]
    assert "borderWidth" not in found["text"]


def test_a_sibling_of_an_include_in_a_subfolder_is_read_from_that_subfolder(tmp_path, monkeypatch):
    includes = tmp_path / "includes"
    (includes / "account").mkdir(parents=True)
    block = tmp_path / "src" / "blocks" / "x"
    block.mkdir(parents=True)
    (block / "render.php").write_text("require_once dirname( __DIR__, 3 ) . '/includes/account/a.php';", encoding="utf-8")
    (includes / "account" / "a.php").write_text("require_once __DIR__ . '/b.php';", encoding="utf-8")
    (includes / "account" / "b.php").write_text("$s = array( 'value' => $attributes['rowPadding'] ?? null );", encoding="utf-8")
    monkeypatch.setattr(SGS, "_INCLUDES_DIR", includes)
    assert SGS._render_tier_attrs_for_block(block / "render.php") == {"rowPadding"}
