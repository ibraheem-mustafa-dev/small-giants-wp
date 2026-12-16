"""A fixture's `harness.renderFile` stands in for the fixture block's own render.php, never for its children's."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import render as RN  # noqa: E402

PLUGIN = RN.DEFAULT_PLUGIN
FIXTURES = Path(__file__).resolve().parent.parent / 'fixtures.json'


def test_must_fail_a_child_renders_through_its_own_render_file_not_the_parents_wrapper():
    # MUST FAIL if a child keeps `--render-file`: the mega panel's wrapper drew every child (container, text, heading) as another
    # mega panel, so the panel's settings painted nothing and 43 placements of the record were lost.
    fixture = json.loads(FIXTURES.read_text(encoding='utf-8'))['sgs/mega-panel']
    assert (fixture.get('harness') or {}).get('renderFile'), 'the fixture names a render file'
    rn = RN.Renderer(PLUGIN, fixture, FIXTURES.parent, 'mega-panel')
    content, _inner = rn.render_inner(fixture.get('inner'))
    assert 'wp-block-sgs-container' in content
    assert 'sgs-mega-panel' not in content
