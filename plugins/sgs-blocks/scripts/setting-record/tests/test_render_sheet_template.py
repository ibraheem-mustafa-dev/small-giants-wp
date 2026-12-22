"""render.py's cache key and a block that prints from a compiled sheet template (src/sheet-templates/<block>-<use>/)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import render as RN  # noqa: E402


def plugin(tmp_path, css=None):
    for d in ('includes', 'src/shared', 'src/blocks/extensions', 'src/blocks/line', 'src/blocks/other', 'src/sheet-templates/line-switch'):
        (tmp_path / d).mkdir(parents=True, exist_ok=True)
    f = tmp_path / 'build/sheet-templates/line-switch/style-index.css'
    if css is not None:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(css, encoding='utf-8')
    return tmp_path


def test_a_render_made_before_the_build_is_never_handed_back_after_it(tmp_path):
    """MUST FAIL without the template in the key: the timeline's renders with no build were reused once the build was there."""
    before = RN.code_hash(plugin(tmp_path), (), {'line'})
    built = RN.code_hash(plugin(tmp_path, 'a{}'), (), {'line'})
    changed = RN.code_hash(plugin(tmp_path, 'b{}'), (), {'line'})
    assert len({before, built, changed}) == 3


def test_a_block_with_no_template_keeps_its_key(tmp_path):
    assert RN.code_hash(plugin(tmp_path), (), {'other'}) == RN.code_hash(plugin(tmp_path, 'a{}'), (), {'other'})


def test_a_block_whose_template_is_not_built_says_so(tmp_path):
    with pytest.raises(ValueError, match='not built in this checkout'):
        RN.Renderer(plugin(tmp_path), {}, tmp_path, 'line')
