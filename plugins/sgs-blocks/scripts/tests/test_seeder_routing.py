"""
test_seeder_routing.py
======================
The css_property seeder (`behavioural-analyser/extract-signatures.py`) must route
every setting that paints. One test per routing gap the 2026-10-04 route-data audit
measured, each on a
minimal PHP fixture run through the seeder's own functions:

  A   helper suffixes are derived from the helper source, not a hand list
  B   PHP files beside render.php in the block folder are read
  C1  callees of a function the block hands $attributes to are followed
  C2  includes/ emitters, including a loop over a literal prefix map
  D1  value-helper arguments are derived from the helper source
  D2  a config map passed by variable is read
  D3  a custom property set by one block and read by another block's CSS
  D5  interpolated strings and composite `transition` values
  G   box-shaped per-device settings declare supports.sgs.boxFamilies
      statement splitting: a selector variable after a `}` is still traced
      overrides: the three corrected routes, no entries for missing rows
      DB path: $SGS_FRAMEWORK_DB, and sgs-update-v2.py --db skips children
      that would write the default DB

SEEDER_ROOT (optional) points the suite at another checkout's plugins/sgs-blocks,
which is how the "fails without the fix" run is made against HEAD.

Run from repo root:
    python -m pytest plugins/sgs-blocks/scripts/tests/test_seeder_routing.py -v
"""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

PLUGIN_ROOT = Path(os.environ.get("SEEDER_ROOT") or Path(__file__).resolve().parents[2])
ANALYSER = PLUGIN_ROOT / "scripts" / "behavioural-analyser"
sys.path.insert(0, str(ANALYSER))


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module


es = _load("extract_signatures_under_test", ANALYSER / "extract-signatures.py")


def _extended(php: str, attrs: set[str], slug: str, tmp_path: Path, includes: str = "", siblings: "dict[str, str] | None" = None) -> dict:
    """Run the supplementary pass on a fixture block folder and fixture includes."""
    import php_include_graph
    import php_source_index
    import seeder_shapes

    block_dir = tmp_path / slug
    block_dir.mkdir()
    (block_dir / "render.php").write_text(php, encoding="utf-8")
    for name, text in (siblings or {}).items():
        (block_dir / name).write_text(text, encoding="utf-8")
    contracts = es._helper_contracts()
    index = dict(contracts["index"])
    for fn in php_source_index.parse_functions(es._strip_php_comments(includes), tmp_path / "fixture.php"):
        index[fn.name] = fn
    own = es._strip_php_comments(php)
    ext, ext_own = php_include_graph.extended_source(
        own, own, block_dir, index,
        set(contracts["prefix_helpers"]) | set(contracts["composers"]),
        set(contracts["prefix_helpers"]), set(es._CONFIG_MAP_BASE_HOVER_PROPS),
        es._strip_php_comments,
    )
    return seeder_shapes.gather_php_evidence(es, ext, ext_own, slug, attrs, contracts["vocab"], extended=True)


# ── A: helper suffix maps derived from the helper source ──────────────────────

def test_a_typography_helper_suffixes_come_from_the_helper_body():
    php = "$css = sgs_typography_css_rule( $attributes, 'attribution', '.u .sgs-quote__attribution' );"
    attrs = {"attributionFontFamily", "attributionTextAlign", "attributionTextWrap",
             "attributionTextColumns", "attributionWritingMode", "attributionFontSize"}
    props, elements = es._attrs_from_helper_calls(php, attrs, "quote")
    assert props["attributionFontFamily"] == {"font-family"}
    assert props["attributionTextAlign"] == {"text-align"}
    assert props["attributionTextWrap"] == {"text-wrap"}
    assert props["attributionTextColumns"] == {"column-count"}
    assert props["attributionWritingMode"] == {"writing-mode"}
    assert props["attributionFontSize"] == {"font-size"}
    assert elements["attributionFontFamily"] == {"attribution"}


def test_a_typography_helper_routes_the_vendor_prefixed_text_outline():
    php = "$css = sgs_typography_css_rule( $attributes, 'title', '.u .sgs-brand-strip__title' );"
    attrs = {"titleTextWrap", "titleTextStrokeWidth", "titleTextStrokeColour", "titleTextStrokeColourHover"}
    props, elements = es._attrs_from_helper_calls(php, attrs, "brand-strip")
    assert props["titleTextWrap"] == {"text-wrap"}, "positive control: an unprefixed property still routes"
    assert props["titleTextStrokeWidth"] == {"-webkit-text-stroke-width"}
    assert props["titleTextStrokeColour"] == {"-webkit-text-stroke-color"}
    assert props["titleTextStrokeColourHover"] == {"-webkit-text-stroke-color"}
    assert elements["titleTextStrokeColour"] == {"title"}


def test_a_typography_helper_marks_the_text_outline_hover_colour_as_hover():
    php = "$css = sgs_typography_css_rule( $attributes, 'title', '.u .sgs-brand-strip__title' );"
    attrs = {"titleTextStrokeColour", "titleTextStrokeColourHover"}
    states: dict = {}
    es._attrs_from_helper_calls(php, attrs, "brand-strip", states)
    assert states.get("titleTextStrokeColourHover") == {"hover"}, "painted only through sgs_hover_state_rules"
    assert "titleTextStrokeColour" not in states, "negative control: the resting colour carries no state"


def test_a_derived_contracts_cover_every_former_hand_entry():
    former = {
        # The border suffixes (ColourBorder, ColourBorderHover, BorderStyle, BorderWidth, BorderRadius) are no longer here:
        # bea3f3315 moved the helper's border onto sgs_border_element_decls(), so they are routed through that assembler's map
        # (asserted below), not read out of the helper's own body.
        "sgs_button_element_style_css": {
            "ColourBackground": "background-color", "ColourText": "color",
            "ColourBackgroundHover": "background-color", "ColourTextHover": "color",
            "FontWeight": "font-weight", "FontSize": "font-size",
            "Padding": "padding", "WidthType": "width",
        },
        "sgs_typography_css_rule": {
            "FontSize": "font-size", "FontSizeTablet": "font-size", "FontSizeMobile": "font-size",
            "LineHeight": "line-height", "LineHeightTablet": "line-height", "LineHeightMobile": "line-height",
            "LetterSpacing": "letter-spacing", "LetterSpacingTablet": "letter-spacing",
            "LetterSpacingMobile": "letter-spacing", "FontWeight": "font-weight", "FontStyle": "font-style",
            "TextTransform": "text-transform", "TextDecoration": "text-decoration",
        },
    }
    helpers = es._helper_contracts()["prefix_helpers"]
    for helper, suffixes in former.items():
        for suffix, prop in suffixes.items():
            assert helpers[helper].suffix_props.get(suffix) == {prop}, (helper, suffix)
    border_moved = {"ColourBorder", "ColourBorderHover", "BorderStyle", "BorderWidth", "BorderRadius"}
    assert not border_moved & set(helpers["sgs_button_element_style_css"].suffix_props), "the border is painted by sgs_border_element_decls()"
    composers = es._helper_contracts()["composers"]
    assert composers["sgs_overlay_decls"] == {
        0: {"background-color"}, 1: {"background-image"}, 2: {"opacity"}, 3: {"mix-blend-mode"},
    }


def test_a_hover_suffixes_take_the_hover_state_from_the_helper_body():
    """sgs_link_colour_css paints LinkColourHover through sgs_hover_state_rules();
    sgs_button_element_style_css builds its *Hover declarations for
    sgs_hover_guarded_rule() (a hover emitter although its body names no `:hover`: it hands its selector to the hover-on-touch
    contract, 25ece0473). Their resting twins stay stateless. The border hover colour is no longer this helper's: bea3f3315."""
    states: dict = {}
    php = (
        "$css = sgs_link_colour_css( $attributes, 'description', '.u .sgs-timeline__description' );\n"
        "$css .= sgs_button_element_style_css( $attributes, 'cta', '.u .sgs-product-card__cta' );\n"
    )
    attrs = {
        "descriptionLinkColour", "descriptionLinkColourHover",
        "ctaColourBackground", "ctaColourBackgroundHover", "ctaColourTextHover",
        "ctaBorderWidth",
    }
    props, _elements = es._attrs_from_helper_calls(php, attrs, "timeline", states)
    assert props["descriptionLinkColourHover"] == {"background-image", "color"}
    assert states == {
        "descriptionLinkColourHover": {"hover"},
        "ctaColourBackgroundHover": {"hover"},
        "ctaColourTextHover": {"hover"},
    }


# ── D1: value helpers derived from the helper source ──────────────────────────

def test_d1_value_helper_arguments_route():
    php = "$decl = sgs_background_paint_decl( $attributes['fillColour'], $attributes['fillGradient'] );"
    props = es._attrs_from_value_composer_calls(php, {})
    assert props["fillColour"] == {"background-color"}
    assert props["fillGradient"] == {"background-image"}


def test_d1_family_helper_takes_its_property_from_the_call_literal():
    """sgs_box_object_longhands( $box, 'padding' ) builds `padding-top:…` from its string argument (CR6 P2-f):
    the box's attribute routes to the literal property; a property passed as a variable is never guessed."""
    families = es._helper_contracts()["families"]
    assert families["sgs_box_object_longhand_list"] == (0, 1)
    assert families["sgs_box_object_longhands"] == (0, 1)
    php = (
        "$p = sgs_box_object_longhands( $attributes['panelPadding'], 'padding' );\n"
        "$m = sgs_box_object_longhands( $attributes['margin'], 'margin' );\n"
        "$x = sgs_box_object_longhands( $attributes['otherBox'], $family );\n"
    )
    props = es._attrs_from_value_composer_calls(php, {})
    assert props["panelPadding"] == {"padding"}
    assert props["margin"] == {"margin"}
    assert "otherBox" not in props


# ── statement splitting: a selector variable after a closing brace ────────────

def test_selector_variable_after_a_closing_brace_is_traced():
    php = (
        "if ( $x ) {\n\t$y = 1;\n}\n"
        "$label_selector = '.' . $uid . ' .sgs-whatsapp-cta__label';\n"
        "$css = sgs_typography_css_rule( $attributes, 'label', $label_selector );\n"
    )
    elements, _states = es._build_php_selector_var_map(php, "whatsapp-cta")
    assert elements.get("label_selector") == "label"
    _props, helper_elements = es._attrs_from_helper_calls(php, {"labelFontSize"}, "whatsapp-cta")
    assert helper_elements["labelFontSize"] == {"label"}


# ── B: sibling PHP files ──────────────────────────────────────────────────────

def test_b_sibling_php_file_is_read(tmp_path):
    variant = "<?php\n$css .= sgs_typography_css_rule( $attributes, 'cardTitle', '.u .sgs-whatsapp-cta__card-title' );\n"
    ev = _extended("<?php\ninclude __DIR__ . '/variant-render.php';\n", {"cardTitleFontSize"},
                   "whatsapp-cta", tmp_path, siblings={"variant-render.php": variant})
    assert ev["raw"]["cardTitleFontSize"] == {"font-size"}


# ── C1/C2: includes callees, fixed and loop prefixes ──────────────────────────

_INCLUDES = """<?php
function sgs_fixture_panel_css( array $attrs, string $uid ): array {
	$css   = array();
	$css[] = sgs_fixture_inner_css( $attrs, $uid );
	$typography = array(
		'panelTitle' => '.sgs-cart__panel-heading',
		'itemName'   => '.sgs-cart__item-name',
	);
	foreach ( $typography as $prefix => $sel ) {
		$css[] = sgs_typography_css_rule( $attrs, $prefix, '.' . $uid . ' ' . $sel );
	}
	$paints = array(
		'panelCountColour' => array( '.sgs-cart__panel-count', 'color' ),
	);
	return $css;
}
function sgs_fixture_inner_css( array $attributes, string $uid ): string {
	return '.' . $uid . ' .sgs-cart__panel{border-top-width:' . absint( $attributes['panelRuleWidth'] ?? 0 ) . 'px;}';
}
"""


def test_c_includes_callees_and_prefix_loops_route(tmp_path):
    php = "<?php\n$rules = sgs_fixture_panel_css( $attributes, $uid );\n"
    attrs = {"panelTitleFontSize", "itemNameFontFamily", "panelCountColour", "panelRuleWidth"}
    ev = _extended(php, attrs, "cart", tmp_path, includes=_INCLUDES)
    assert ev["raw"]["panelTitleFontSize"] == {"font-size"}
    assert ev["raw"]["itemNameFontFamily"] == {"font-family"}
    assert ev["raw"]["panelCountColour"] == {"color"}
    assert ev["raw"]["panelRuleWidth"] == {"border-top-width"}
    assert ev["helper_elements"]["panelTitleFontSize"] == {"panel-heading"}


# ── D2: config map passed by variable ─────────────────────────────────────────

def test_d2_config_map_held_in_a_variable(tmp_path):
    php = (
        "<?php\n$map = array(\n\t'base' => 'backgroundColour',\n\t'hover' => 'backgroundColourHover',\n);\n"
        "$decls = sgs_fill_decls( $attributes, $map );\n"
    )
    ev = _extended(php, {"backgroundColour", "backgroundColourHover"}, "feature-grid", tmp_path)
    assert ev["config_map_props"]["backgroundColourHover"] == {"background-color"}
    assert ev["config_map_states"]["backgroundColourHover"] == {"hover"}


# ── D5: interpolated strings and composite transition ─────────────────────────

def test_d5_double_quoted_composite_transition(tmp_path):
    php = (
        "<?php\n$transition_duration = absint( $attributes['loopDuration'] ?? 300 );\n"
        "$transition_easing = (string) ( $attributes['loopEasing'] ?? 'ease' );\n"
        "$css[] = \".{$uid}.sgs-button{transition:all {$transition_duration}ms {$transition_easing};}\";\n"
    )
    ev = _extended(php, {"loopDuration", "loopEasing"}, "button", tmp_path)
    assert ev["raw"]["loopDuration"] == {"transition-duration"}
    assert ev["raw"]["loopEasing"] == {"transition-timing-function"}


# ── D3: custom property read by another block's stylesheet ────────────────────

def test_d3_custom_property_read_by_another_block(tmp_path):
    import seeder_shapes

    for slug, css in (("parent", ".sgs-parent{display:flex}"),
                      ("child", ".sgs-child{border-color:var(--sgs-parent-child-border)}")):
        (tmp_path / slug).mkdir()
        (tmp_path / slug / "style.css").write_text(css, encoding="utf-8")
    cross = seeder_shapes.CrossBlockCss(es, tmp_path)
    assert cross.resolve("--sgs-parent-child-border", "parent") == {"border-color"}


# ── G: box families declared ──────────────────────────────────────────────────

def test_g_box_shaped_tiers_declare_box_families():
    result = subprocess.run(
        ["node", str(PLUGIN_ROOT / "scripts" / "codemods" / "add-box-families.js"), "--check"],
        capture_output=True, text=True, encoding="utf-8",
    )
    assert result.returncode == 0, result.stdout + result.stderr
    cart = json.loads((PLUGIN_ROOT / "src" / "blocks" / "cart" / "block.json").read_text(encoding="utf-8"))
    assert cart["supports"]["sgs"]["boxFamilies"]["panelHeadPadding"] == ["panelHeadPadding"]


# ── overrides ────────────────────────────────────────

def _overrides() -> dict:
    data = json.loads((PLUGIN_ROOT / "scripts" / "attr-classification-overrides.json").read_text(encoding="utf-8"))
    return {(e["slug"], e["attr"]): e["fields"] for e in data["entries"]}


def test_wrong_routes_are_corrected():
    ov = _overrides()
    assert ov[("sgs/testimonial", "ratingSize")]["css_property"] == "height,width"
    assert ov[("sgs/nav-bar-menu", "collapsePoint")]["css_property"] is None
    assert ov[("sgs/nav-drawer", "modality")]["css_property"] is None


def test_every_override_points_at_a_declared_attribute():
    declared = set()
    for bj in (PLUGIN_ROOT / "src" / "blocks").glob("*/block.json"):
        j = json.loads(bj.read_text(encoding="utf-8"))
        declared |= {(j["name"], a) for a in (j.get("attributes") or {})}
    roster = json.loads((PLUGIN_ROOT / "src" / "blocks" / "extensions" / "extension-roster.json").read_text(encoding="utf-8"))
    ext_attrs = {a for ext in roster["extensions"] for a in ext["attributes"]}
    # core/* rows come from WordPress's own block.json files, outside this repo.
    stale = [
        k for k in _overrides()
        if k[0].startswith("sgs/") and k not in declared and k[1] not in ext_attrs
    ]
    assert stale == []


# ── DB path ───────────────────────────────────────────────────────────────────

def test_seeder_reads_sgs_framework_db_env(tmp_path, monkeypatch):
    monkeypatch.setenv("SGS_FRAMEWORK_DB", str(tmp_path / "copy.db"))
    module = _load("extract_signatures_env_under_test", ANALYSER / "extract-signatures.py")
    assert module.DB_PATH == tmp_path / "copy.db"


def test_update_db_flag_skips_children_that_ignore_the_env(tmp_path, monkeypatch):
    update = _load("sgs_update_v2_db_under_test", PLUGIN_ROOT / "scripts" / "sgs-update-v2.py")
    marker = tmp_path / "ran.txt"
    blind = tmp_path / "blind_child.py"
    blind.write_text(f"DB = '.claude/skills/sgs-wp-engine/sgs-framework.db'\nopen(r'{marker}', 'w').write('x')\n", encoding="utf-8")
    aware = tmp_path / "aware_child.py"
    aware.write_text(f"import os\nos.environ.get('SGS_FRAMEWORK_DB')\nopen(r'{marker}', 'w').write('y')\n", encoding="utf-8")
    monkeypatch.setattr(subprocess, "run", subprocess.run)
    update._guard_children_for_db_override()
    subprocess.run([sys.executable, str(blind)], check=True)
    assert not marker.exists()
    subprocess.run([sys.executable, str(aware)], check=True)
    assert marker.read_text() == "y"


def test_update_db_flag_runs_children_that_name_no_database(tmp_path, monkeypatch):
    update = _load("sgs_update_v2_db_free_under_test", PLUGIN_ROOT / "scripts" / "sgs-update-v2.py")
    marker = tmp_path / "ran.txt"
    free = tmp_path / "validate-motion-presets.mjs"
    free.write_text(f"import fs from 'fs'; fs.writeFileSync(String.raw`{marker}`, 'z');", encoding="utf-8")
    monkeypatch.setattr(subprocess, "run", subprocess.run)
    update._guard_children_for_db_override()
    done = subprocess.run(["node", str(free)], capture_output=True, text=True)
    assert done.returncode == 0 and marker.read_text() == "z"


def test_update_db_flag_ignores_the_shared_path_named_only_in_a_comment(tmp_path, monkeypatch):
    update = _load("sgs_update_v2_comment_under_test", PLUGIN_ROOT / "scripts" / "sgs-update-v2.py")
    marker = tmp_path / "ran.txt"
    child = tmp_path / "commented_child.py"
    child.write_text(f"# reads ~/.claude/skills/sgs-wp-engine/sgs-framework.db when run by hand\nopen(r'{marker}', 'w').write('c')\n", encoding="utf-8")
    monkeypatch.setattr(subprocess, "run", subprocess.run)
    update._guard_children_for_db_override()
    subprocess.run([sys.executable, str(child)], check=True)
    assert marker.read_text() == "c"


def test_a_typography_family_under_one_elements_two_names_is_filed_under_one(tmp_path):
    """A title whose size is read from its class and whose line height the manifest claims by name is one part."""
    block = tmp_path / "widget"
    block.mkdir()
    (block / "block.json").write_text(json.dumps({"supports": {"sgs": {"elements": {
        "panelTitle": {"selector": ".sgs-widget__panel-heading"},
        "totalValue": {"selector": ".sgs-widget__total .sgs-widget__value"},
        "listed": {"selector": ".sgs-widget__a, .sgs-widget__b"},
        "compound": {"selector": ".sgs-widget .sgs-other__pill"},
    }}}}), encoding="utf-8")
    classes = es._load_element_classes(block)
    assert classes == {"panelTitle": "panel-heading", "totalValue": "value"}

    def entry(attr, element, prop="font-size"):
        return {"slug": "sgs/widget", "attr": attr, "fields": {"css_property": prop, "css_element": element}}

    def run(entries, overrides=None):
        es._one_part_per_family(entries, overrides or {}, {"sgs/widget": classes})
        return [e["fields"]["css_element"] for e in entries]

    split = lambda: [entry("headFontSize", "panel-heading"), entry("headLineHeight", "panelTitle", "line-height")]
    assert run(split()) == ["panel-heading", "panel-heading"]
    # A nested selector's last class is the element's class too.
    assert run([entry("totalFontSize", "value"), entry("totalFontWeight", "totalValue", "font-weight")]) == ["value", "value"]
    # An override pinning a member to the manifest's name makes that the family's name.
    assert run(split(), {("sgs/widget", "headLineHeight"): {"css_element": "panelTitle"}}) == ["panelTitle", "panelTitle"]
    # The opposite: two different elements stay apart, and a family under one name is left as it is.
    assert run([entry("headFontSize", "panel-heading"), entry("headFontWeight", "panel-close", "font-weight")]) == ["panel-heading", "panel-close"]
    assert run([entry("headFontSize", "panelTitle")]) == ["panelTitle"]
    # Another family's name never moves this one.
    assert run([entry("headFontSize", "panel-heading"), entry("noteFontSize", "panelTitle")]) == ["panel-heading", "panelTitle"]


def test_every_setting_of_one_part_is_filed_under_one_name():
    """A card's saving pill was `savingBadge` for its background and `saving-badge` for its words' colour, so the route
    could not tell that the colour is the pill's and wrote the card's own text colour on it."""
    def entry(attr, element, prop="color"):
        return {"slug": "sgs/widget", "attr": attr, "fields": {"css_property": prop, "css_element": element}}

    def run(entries, overrides=None):
        es._one_name_per_part(entries, overrides or {}, {"sgs/widget": {"savingBadge": "saving-badge"}})
        return [e["fields"]["css_element"] for e in entries]

    # The manifest's key, however many of the part's settings carry the class; a pinned name is never rewritten.
    assert run([entry("a", "savingBadge"), entry("b", "saving-badge"), entry("c", "saving-badge")]) == ["savingBadge"] * 3
    pins = {("sgs/widget", "c"): {"css_element": "saving-badge"}}
    assert run([entry("a", "saving-badge"), entry("c", "saving-badge")], pins) == ["savingBadge", "saving-badge"]
    # Opposite: another part, a part under one name and a setting with no part are left.
    assert run([entry("a", "price"), entry("b", "savingBadge"), entry("c", None)]) == ["price", "savingBadge", None]


def test_only_a_manifest_element_that_is_its_class_has_two_names(tmp_path):
    block = tmp_path / "widget"
    block.mkdir()
    elements = {
        "savingBadge": {"selector": ".sgs-widget__saving-badge"}, "price": {"selector": ".sgs-widget__price"},
        "tab": {"selector": ".sgs-widget__tab"}, "activeTab": {"selector": ".sgs-widget__tab--active"},
        "openRow": {"selector": ".sgs-widget__row--open"},
        "totalValue": {"selector": ".sgs-widget__total .sgs-widget__value"}, "sumValue": {"selector": ".sgs-widget__sum .sgs-widget__value"},
    }
    (block / "block.json").write_text(json.dumps({"supports": {"sgs": {"elements": elements}}}), encoding="utf-8")
    assert es.one_name_elements(block) == {"savingBadge": "saving-badge"}


def test_a_ternary_test_on_the_attribute_array_does_not_drop_the_variables_built_from_it():
    """`$fallback = f( $attributes ) ? 'a' : 'b'` holds one of two literals: the array only chooses. A value that IS
    taken from the array (`f( $attributes )`, and `f( $attributes ) ?: 'b'`) still names no one attribute."""
    import helper_maps

    php = "$fallback = {rhs}; $angle = $attributes['angle']; $band = compose( $angle, $fallback );"
    kept = lambda rhs: helper_maps.unambiguous_var_attr(es, php.replace("{rhs}", rhs)).get("band")
    assert kept("scope( $attributes )['item'] ? 'var(--x, a)' : 'b'") == "angle"
    assert kept("scope( $attributes )") is None
    assert kept("scope( $attributes ) ?: 'b'") is None
    assert kept("scope( $attributes ) ?? 'b'") is None
    assert kept("'?' . scope( $attributes )") is None
