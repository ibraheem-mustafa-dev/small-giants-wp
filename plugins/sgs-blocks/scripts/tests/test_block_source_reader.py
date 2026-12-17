"""
test_block_source_reader.py
===========================
Pytest suite for the seeder's block-source readers (scripts/dbschema/block_source.py: an editor option list read as code,
a PHP allow-list read with the tokenizer, an array setting's item fields) and for how Stage 1 merges them with block.json.

Run from repo root:
    python -m pytest plugins/sgs-blocks/scripts/tests/test_block_source_reader.py -v
"""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS / "dbschema"))

import block_source  # noqa: E402

_SPEC = importlib.util.spec_from_file_location("sgs_update_v2_block_source", SCRIPTS / "sgs-update-v2.py")
_SEED = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_SEED)


def test_reader_self_test_passes():
    assert block_source._self_test() == 0


def test_real_blocks_state_their_values():
    source = block_source.BlockSource.read()
    assert source.choices("icon-list", "markerType", {"type": "string", "default": "icon"})[0] == ["icon", "emoji", "bullet", "numbered", "none"]
    assert source.choices("card-grid", "variant", {"type": "string", "default": "card"})[0] == ["card", "overlay"]
    assert source.item_fields("timeline", "entries", {"type": "array", "default": [{"date": "", "title": "", "description": "", "icon": "", "image": ""}]})[:5] == ["date", "title", "description", "icon", "image"]


def test_merge_keeps_block_json_and_names_gaps():
    source = block_source.BlockSource.read()
    gaps: list = []
    attrs = {
        "variant": {"type": "string", "default": "card", "enum": ["only"]},
        "markerType": {"type": "string", "default": "icon"},
        "transitionEasing": {"type": "string", "default": "ease"},
    }
    merged = _SEED._with_source_declarations(attrs, "icon-list", "sgs/icon-list", source, gaps)
    assert merged["variant"]["enum"] == ["only"], "block.json wins"
    assert merged["markerType"]["enum"][-1] == "none"
    assert "enum" not in merged["transitionEasing"] and not gaps, "a setting the block never lists is neither"
    gaps.clear()
    _SEED._with_source_declarations({"transitionEasing": {"type": "string", "default": "ease"}}, "gallery", "sgs/gallery", source, gaps)
    assert gaps and gaps[0][:3] == ("sgs/gallery", "transitionEasing", "enum"), "a list built at run time is a named gap"


def test_real_tier_objects_state_the_choices_of_one_tier():
    """FW-F: a per-breakpoint object has no enum in block.json, so the seeder takes the choices of one tier from the source."""
    source = block_source.BlockSource.read()
    gaps: list = []
    attrs = {
        "alignItems": {"type": "object", "default": {"desktop": "stretch"}},  # feature-grid: TierSelectControl options
        "textAlign": {"type": "object", "default": {}},  # feature-grid reads no text alignment: neither
    }
    merged = _SEED._with_source_declarations(attrs, "feature-grid", "sgs/feature-grid", source, gaps)
    # feature-grid's own list is the first four. It also draws the container's ContainerWrapperControls with showLayout={false},
    # which hides only the panel's Layout type and grid columns (the controls LayoutPanel guards on that prop); LayoutPanel's
    # Align items is guarded by the stored layout, not by showLayout, so its list (Baseline, added in 41c8f15b7) stays in the
    # union. The first four keep their order; Baseline is the shared panel's, a value CSS honours on a grid.
    assert merged["alignItems"]["enum"][:4] == ["stretch", "start", "center", "end"]
    assert set(merged["alignItems"]["enum"]) <= {"stretch", "start", "center", "end", "baseline"}
    # Every layout alignment setting the 2026-11-22 per-device change moved onto TierSelectControl states its choices
    # (sgs/container's LayoutPanel): a renamed or new per-device control the reader does not know empties them all.
    layout = {a: {"type": "object", "default": {}} for a in ("alignItems", "justifyContent", "justifyItems", "alignContent")}
    held = _SEED._with_source_declarations(layout, "container", "sgs/container", source, gaps)
    for a in layout:
        assert "center" in (held[a].get("enum") or []), f"sgs/container {a} states no choices"
    assert "enum" not in merged["textAlign"] and not gaps
    # Text alignment through the shared TypographyControls row (a target with showTextAlign) states the row's own list.
    typo = _SEED._with_source_declarations({"textAlign": {"type": "object", "default": {}}}, "text", "sgs/text", source, gaps)
    assert typo["textAlign"]["enum"] == ["left", "center", "right", "justify"]
    # Negative control: a record object (not a tier object) never takes choices, and a declared enum still wins.
    kept = _SEED._with_source_declarations({"orgLogo": {"type": "object", "default": {"id": 0}}}, "feature-grid", "sgs/feature-grid", source, gaps)
    assert "enum" not in kept["orgLogo"]
    assert block_source.is_tier_object({"type": "object", "default": {"mobile": "x"}}) and not block_source.is_tier_object({"type": "object", "default": {"id": 1}})


_CHOICES_JS = SCRIPTS / "dbschema" / "block-source-choices.js"

_PANEL = """
import { SelectControl } from '@wordpress/components';
export function Panel( { attributes, setAttributes, showLayout = true } ) {
	return (
		<>
			{ showLayout && (
				<SelectControl value={ attributes.layout } options={ [ { value: 'flex' }, { value: 'grid' } ] } />
			) }
			<SelectControl value={ attributes.align } options={ [ { value: 'start' }, { value: 'end' } ] } />
		</>
	);
}
"""


def _read_choices(tmp_path, edit_js):
    import json
    import subprocess

    block = tmp_path / "src" / "blocks" / "demo"
    block.mkdir(parents=True)
    (block / "block.json").write_text(json.dumps({"attributes": {"layout": {"type": "string"}, "align": {"type": "string"}}}), encoding="utf-8")
    (block / "Panel.js").write_text(_PANEL, encoding="utf-8")
    (block / "edit.js").write_text("import { Panel } from './Panel';\n" + edit_js, encoding="utf-8")
    done = subprocess.run(["node", str(_CHOICES_JS), str(tmp_path / "src" / "blocks")], capture_output=True, text=True, cwd=SCRIPTS.parent, check=True)
    return json.loads(done.stdout).get("demo", {})


def test_a_panel_drawn_with_showlayout_false_offers_no_layout_type_choices(tmp_path):
    shown = _read_choices(tmp_path / "on", "export default function Edit( p ) { return <Panel { ...p } />; }")
    hidden = _read_choices(tmp_path / "off", "export default function Edit( p ) { return <Panel { ...p } showLayout={ false } />; }")
    assert shown["layout"]["values"] == ["flex", "grid"]  # negative control: the same panel drawn with its layout controls on
    assert "layout" not in hidden  # the Layout type control is guarded by showLayout, so it is not drawn
    # The panel's other control is not guarded by that prop and still counts.
    assert hidden["align"]["values"] == ["start", "end"]


def test_a_hide_layout_prop_set_true_hides_the_same_controls(tmp_path):
    panel_hide = _PANEL.replace("showLayout = true", "hideLayout = false").replace("{ showLayout &&", "{ ! hideLayout &&")
    block = tmp_path / "src" / "blocks" / "demo"
    block.mkdir(parents=True)
    import json
    import subprocess

    (block / "block.json").write_text(json.dumps({"attributes": {"layout": {"type": "string"}, "align": {"type": "string"}}}), encoding="utf-8")
    (block / "Panel.js").write_text(panel_hide, encoding="utf-8")
    (block / "edit.js").write_text("import { Panel } from './Panel';\nexport default function Edit( p ) { return <Panel { ...p } hideLayout={ true } />; }", encoding="utf-8")
    done = subprocess.run(["node", str(_CHOICES_JS), str(tmp_path / "src" / "blocks")], capture_output=True, text=True, cwd=SCRIPTS.parent, check=True)
    read = json.loads(done.stdout)["demo"]
    assert "layout" not in read and read["align"]["values"] == ["start", "end"]


def test_real_layout_type_of_blocks_that_own_their_layout_drops_the_panels_list():
    import json
    import subprocess

    blocks = SCRIPTS.parent / "src" / "blocks"
    done = subprocess.run(["node", str(_CHOICES_JS), str(blocks)], capture_output=True, text=True, check=True)
    read = json.loads(done.stdout)
    # sgs/gallery draws its own Layout type (LayoutSettingsPanel) and the container panel with showLayout={ false }: the
    # container panel's flex and stack are not its choices.
    assert read["gallery"]["layout"]["values"] == ["", "grid", "masonry", "scroll", "carousel"]
    # sgs/feature-grid and sgs/post-grid draw no Layout type from the container panel at all.
    assert "layout" not in read["feature-grid"] and "layout" not in read["post-grid"]
    # Negative control: sgs/container draws the panel with its layout controls on.
    assert read["container"]["layout"]["values"] == ["", "flex", "stack", "grid"]
