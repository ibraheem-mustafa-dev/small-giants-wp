"""The cut readings the value forms and state looks take (site_look.py::part_reading) hold exactly what the full reading holds
for those paths and longhands. Fast: no render.

    python -m pytest plugins/sgs-blocks/scripts/site-look/tests/test_part_reads.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import site_look as SL  # noqa: E402

HTML = ('<div class="sgs-x"><a class="sgs-x__link" href="/a">one</a><input class="sgs-x__field">'
        '<span class="sgs-x__tag">two</span></div>')
CSS = ('.sgs-x{color:red;gap:4px 8px;font-size:clamp(1rem, min(2vw, 3rem), 4rem)}.sgs-x__link{display:block;padding:2px}'
       '.sgs-x__link::before{content:"";width:3px}.sgs-x__field::placeholder{color:blue}')


class Pages:
    def __init__(self):
        self.memo = {}

    def get(self, job, held=()):
        return SL.CP.Page(HTML, [CSS], 'x', held=held)


def reader():
    return SL.Reader(Pages(), {'j': {'ok': True, 'html': HTML}}, SL.load_props())


def test_a_cut_reading_agrees_with_the_full_one_and_reads_only_what_was_asked():
    full = reader().style('j')
    paths = sorted(full['1440'])
    assert any(p.endswith('::before') for p in paths)
    paths = [p for p in paths if not p.endswith('::placeholder')]
    longhands = ['color', 'gap', 'font-size', 'width', 'padding-top']
    for path in paths:
        cut = SL.part_reading(reader(), 'j', (), [path], longhands)
        for w, els in cut.items():
            assert set(els) <= {path}, path  # nothing else was read
            want = {q: v for q, v in (full[w].get(path) or {}).items() if q in longhands}
            assert {q: v for q, v in (els.get(path) or {}).items() if q in longhands} == want, (path, w)


def test_a_placeholder_path_takes_the_full_reading():
    full = reader().style('j')
    path = next(p for p in full['1440'] if p.endswith('::placeholder'))
    assert SL.part_reading(reader(), 'j', (), [path], ['color'])['1440'][path] == full['1440'][path]
