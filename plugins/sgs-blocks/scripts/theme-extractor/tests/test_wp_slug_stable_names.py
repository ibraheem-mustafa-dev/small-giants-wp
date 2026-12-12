"""Fix R007 (python half): every slug the pipeline mints is a fixed point of WordPress's own naming (`_wp_to_kebab_case`), so the
variable `--wp--preset--color--<slug>` the blocks print is the one WordPress defines (Indus IN-168, IN-139: custom-0a6e93 printed an
undefined variable and the colour fell back to the inherited text). Covers the port (scripts/wp_slug.py) against WordPress's own
output (tests/wp-kebab-cases.json), token_extras.py::alt_colours, palette.py::build_palette's raw token slug, confirmed_palette.py's
refusal, and the snapshot gates (snapshot_palette_roster.rewritten_preset_slugs behind push-theme-snapshot.py::renamed_slug_guard
and check-snapshot-palette-roster.py). The JavaScript half is scripts/computed-route/tests/wp-slug-stable-names.test.mjs.

Run:  cd plugins/sgs-blocks/scripts/theme-extractor && python -m pytest tests/test_wp_slug_stable_names.py -q
"""
from __future__ import annotations

import importlib.util
import json
import pathlib
import sys

import pytest

HERE = pathlib.Path(__file__).resolve().parent
PKG = HERE.parent
SCRIPTS = PKG.parent
REPO = SCRIPTS.parents[2]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(PKG))
sys.path.insert(0, str(SCRIPTS))

import confirmed_palette as cp  # noqa: E402
import palette  # noqa: E402
import snapshot_palette_roster as roster  # noqa: E402
import test_token_extras as base  # noqa: E402  (its run() helper and README)
import wp_slug  # noqa: E402

CASES = json.loads((HERE / "wp-kebab-cases.json").read_text(encoding="utf-8"))["cases"]


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.parametrize("given,expected", CASES)
def test_the_port_reproduces_wordpress_output(given, expected):
    assert wp_slug.wp_kebab(given) == expected
    assert wp_slug.is_stable(given) == (given == expected)


def _minted(tmp_path, readme_hex_bullets: str, census_hexes: list[str]):
    """Run alt_colours over a README listing the hexes, the draft's code using each of them."""
    html = "".join(f'<i style="color:{h}">x</i>' for h in census_hexes)
    d = base.folder(tmp_path, readme="## Design Tokens\nColours\n" + readme_hex_bullets)
    import usage_census
    entries = base.te.alt_colours(d, [{"slug": "brand-gold", "color": "#D8CA50"}], usage_census.census_colours(html), [])
    return {e["slug"]: e["color"] for e in entries}


def test_minted_colour_slugs_are_wordpress_kebab_with_the_drafts_hex(tmp_path):
    """MUST FAIL (today): every README alt colour is minted under the form WordPress prints, holding its own hex."""
    minted = _minted(tmp_path, "- alt `#0A6E93`, `#5E6873`, `#DCEBF1`, `#123456`\n", ["#0A6E93", "#5E6873", "#DCEBF1", "#123456"])
    assert minted == {"custom-0-a-6-e-93": "#0A6E93", "custom-5-e-6873": "#5E6873", "custom-dcebf-1": "#DCEBF1", "custom-123456": "#123456"}
    assert all(wp_slug.is_stable(s) for s in minted)


def test_control_a_hex_with_no_letter_digit_boundary_keeps_its_plain_slug(tmp_path):
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    assert _minted(tmp_path / "a", "- alt `#123456`\n", ["#123456"]) == {"custom-123456": "#123456"}
    assert _minted(tmp_path / "b", "- alt `#ABCDEF`\n", ["#ABCDEF"]) == {"custom-abcdef": "#ABCDEF"}


def test_readme_alt_colour_end_to_end(tmp_path):
    snap, done = base.run(tmp_path)
    minted = [e["slug"] for e in snap["settings"]["color"]["palette"] if e["slug"].startswith("custom-")]
    assert minted == ["custom-0-a-6-e-93"] and done["palette"] == minted


def test_a_raw_draft_token_name_with_a_letter_digit_boundary_takes_wordpress_form():
    """palette.py keeps the client's own token name as the slug; the form WordPress prints is blue-500, not blue500."""
    trace: list = []
    pal = palette.build_palette({"blue500": "#1d4ed8", "brand": "#123456"}, [], {}, trace)
    slugs = {e["slug"] for e in pal}
    assert "blue-500" in slugs and "blue500" not in slugs
    assert "brand" in slugs  # control: a plain token name is untouched


def _intake(token, role):
    return {"palette": {"rows": [{"token": token, "hex": "#0A6E93", "role": role}]},
            "review": [{"rowId": f"palette:{token}", "rowType": "palette-role", "mark": f"role:{role}"}]}


def test_confirm_refuses_a_custom_slug_wordpress_renames_and_names_the_fix():
    framework = cp.framework_slugs(json.loads((REPO / "theme" / "sgs-theme" / "theme.json").read_text(encoding="utf-8")))
    with pytest.raises(cp.ConfirmError, match=r"custom-0-a-6-e-93"):
        cp.confirmed_map(_intake("--a", "custom-0a6e93"), framework)
    confirmed, _ = cp.confirmed_map(_intake("--a", "custom-0-a-6-e-93"), framework)
    assert list(confirmed) == ["custom-0-a-6-e-93"]
    assert list(cp.confirmed_map(_intake("--b", "custom-mystery"), framework)[0]) == ["custom-mystery"]


def test_draft_custom_slugs_include_wordpress_form_so_a_stale_proposal_is_dropped():
    rows = {"palette": {"rows": [{"token": "--blue500"}]}}
    assert {"blue500", "custom-blue500", "blue-500", "custom-blue-500"} <= cp.draft_custom_slugs(rows)


def _snapshot(*slugs, fonts=(), sizes=()):
    return {"settings": {"color": {"palette": [{"slug": s, "color": "#000000", "name": s} for s in slugs]},
                         "typography": {"fontFamilies": [{"slug": s, "name": s, "fontFamily": "x"} for s in fonts],
                                        "fontSizes": [{"slug": s, "name": s, "size": "1rem"} for s in sizes]}}}


def test_gate_refuses_palette_font_family_and_font_size_slugs_wordpress_renames():
    problems = roster.rewritten_preset_slugs(_snapshot("custom-0a6e93", "primary", fonts=["display2"], sizes=["2xl", "x-large"]))
    text = "\n".join(problems)
    assert len(problems) == 3
    assert "custom-0-a-6-e-93" in text and "display-2" in text and "2-xl" in text
    assert "primary" not in text and "x-large" not in text


def test_the_push_guard_refuses_a_renamed_slug_and_passes_a_stable_snapshot():
    push = _load("push_theme_snapshot_under_test", "push-theme-snapshot.py")
    assert push.renamed_slug_guard(_snapshot("custom-0a6e93"))
    assert push.renamed_slug_guard(_snapshot("custom-0-a-6-e-93", "custom-mystery")) == []


def test_every_committed_snapshot_and_the_framework_pass_the_gate():
    """Other clients: no committed snapshot (Mama's, Eye Care, Indus, the rest) or theme.json holds a slug WordPress renames."""
    files = sorted((REPO / "sites").glob("*/theme-snapshot.json")) + [REPO / "theme" / "sgs-theme" / "theme.json"]
    assert len(files) >= 3
    for f in files:
        assert roster.rewritten_preset_slugs(json.loads(f.read_text(encoding="utf-8"))) == [], f
