"""Detector 1 reads a setting printed through the plugin's own word cleaner as words, and refuses a cleaner it does not know.

`sgs_rich_text_kses( $attributes['label'], false )` prints words, always: it takes no part in the "is it an SVG?" question asked
of wp_kses, so a setting whose statement also draws an icon stays words. A function of ours that returns its own first parameter
through wp_kses and is handed a block setting is a word cleaner too: one the detector does not name would leave its settings with
no role and no word said about it. These tests run the real detector and the real classifier over planted files.

Run with: python -m pytest plugins/sgs-blocks/scripts/tests/test_d1_own_word_cleaners.py
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

DETECT = Path(__file__).resolve().parents[1] / "content-role-detect"
DETECTOR = DETECT / "detector1_render_escaping.php"

RENDER = """<?php
$label = $attributes['buttonLabel'] ?? '';
$note  = $attributes['noteText'] ?? '';
echo '<button><svg viewBox="0 0 1 1"></svg>' . sgs_rich_text_kses( $label, false ) . '</button>';
echo '<div>' . wp_kses( $attributes['drawing'], $allowed_svg ) . '</div>';
"""

NEW_CLEANER = """<?php
function sgs_new_cleaner( $words, bool $links = true ): string {
	$words = is_scalar( $words ) ? (string) $words : '';
	return wp_kses( $words, array() );
}
"""


def _php(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["php", str(DETECTOR), *args], capture_output=True, text=True, encoding="utf-8")


def _categories(render: Path) -> dict[str, set[str]]:
    raw = render.with_suffix(".ndjson")
    raw.write_text(_php(str(render)).stdout, encoding="utf-8")
    out = subprocess.run(
        [sys.executable, str(DETECT / "classify_detector1.py"), str(raw)], capture_output=True, text=True, encoding="utf-8", check=True
    ).stdout
    found: dict[str, set[str]] = {}
    for line in filter(None, map(str.strip, out.splitlines())):
        row = json.loads(line)
        found.setdefault(row["attr_key"], set()).add(row["final_category"])
    return found


def _planted(tmp_path: Path, **files: str) -> list[str]:
    paths = []
    for name, text in files.items():
        path = tmp_path / f"{name}.php"
        path.write_text(text, encoding="utf-8")
        paths.append(str(path))
    return paths


def test_a_setting_printed_through_the_plugins_own_cleaner_is_words_even_beside_a_drawing(tmp_path):
    render = Path(_planted(tmp_path, render=RENDER)[0])
    found = _categories(render)
    assert found["buttonLabel"] == {"visible-text"}
    assert found["drawing"] == {"svg-markup"}, "wp_kses keeps its own question"
    assert "noteText" not in found, "a setting nothing prints gets no row"


def test_the_detector_and_the_classifier_name_the_same_cleaners():
    listed = re.search(r"const OWN_WORD_CLEANERS = \[([^\]]*)\]", DETECTOR.read_text(encoding="utf-8")).group(1)
    names = re.findall(r"'(\w+)'", listed)
    assert names
    sys.path.insert(0, str(DETECT))
    from classify_detector1 import FUNC_CATEGORY  # noqa: E402

    assert {n: FUNC_CATEGORY.get(n) for n in names} == {n: "visible-text" for n in names}
    assert {n for n in FUNC_CATEGORY if n.startswith("sgs_")} == set(names)


def test_a_cleaner_the_detector_does_not_know_is_refused_when_a_setting_is_printed_through_it(tmp_path):
    direct = "<?php\necho sgs_new_cleaner( $attributes['title'] ?? '' );\n"
    by_name = "<?php\n$title = $attributes['title'] ?? '';\necho '<p>' . sgs_new_cleaner( $title ) . '</p>';\n"
    for call in (direct, by_name):
        r = _php("--unknown-cleaners", *_planted(tmp_path, helper=NEW_CLEANER, render=call))
        assert r.returncode == 1, call
        assert "sgs_new_cleaner()" in r.stdout


def test_a_cleaner_no_setting_goes_through_and_a_function_that_cleans_something_else_are_let_be(tmp_path):
    other_value = "<?php\necho sgs_new_cleaner( get_the_title() );\n"
    assert _php("--unknown-cleaners", *_planted(tmp_path, helper=NEW_CLEANER, render=other_value)).returncode == 0
    builds = "<?php\nfunction sgs_box( $title ) {\n\t$html = sgs_draw( $title );\n\treturn wp_kses( $html, array() );\n}\necho sgs_box( $attributes['title'] );\n"
    assert _php("--unknown-cleaners", *_planted(tmp_path, helper=builds)).returncode == 0


def test_every_cleaner_the_blocks_print_settings_through_is_known():
    r = _php("--unknown-cleaners")
    assert r.returncode == 0, r.stdout + r.stderr
