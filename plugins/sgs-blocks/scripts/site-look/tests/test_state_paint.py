"""A state look holds what a rule of that state paints, never a value the element only carries through it
(site_look.py::StatePaint). SITE_LOOK_MUTATE=state-paint keeps every value read in the state: the must-fail run."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import site_look as SL  # noqa: E402

HTML = ('<nav class="sgs-x"><a class="sgs-x__link"><span class="sgs-x__text">A</span></a>'
        '<a class="sgs-x__own"><span class="sgs-x__dark">B</span></a><a class="sgs-x__var"></a></nav>')
CSS = ('.sgs-x{font-weight:400}.sgs-x__link{color:#00f;border-bottom:1px solid}.sgs-x__link:hover{color:#00f}'
       '.sgs-x__link:hover::after{content:"";background:#0f0}'
       '.sgs-x__own:hover{color:#f00;border:2px solid #0f0}.sgs-x__dark{color:#000}'
       '.sgs-x__var{opacity:var(--o);transform:none}.sgs-x__var:hover{--o:.5}')
LINK, TEXT, OWN, DARK, VAR = '.sgs-x__link', '.sgs-x__link > .sgs-x__text', '.sgs-x__own', '.sgs-x__own > .sgs-x__dark', '.sgs-x__var'


def paint(held=('hover',)):
    return SL.StatePaint(SL.CP.Page(HTML, [CSS], 'x', held=held))


def test_a_value_the_element_only_inherits_is_not_the_states():
    p = paint()
    assert not p(LINK, 'font-weight', 1440) and not p(LINK, 'opacity', 1440) and not p('', 'color', 1440)


def test_a_rule_that_prints_the_resting_value_again_is_the_states():
    assert paint()(LINK, 'color', 1440)


def test_a_change_reaches_a_child_that_takes_the_value_and_no_other():
    p = paint()
    assert p(TEXT, 'color', 1440) and not p(DARK, 'color', 1440) and not p(TEXT, 'background-color', 1440)


def test_a_colour_that_only_follows_the_text_colour_is_no_look_of_its_own():
    p = paint()
    assert not p(TEXT, 'outline-color', 1440) and not p(LINK, 'border-bottom-color', 1440)
    assert not p(TEXT, 'text-decoration-color', 1440) and not p(LINK, 'background-color', 1440)


def test_letters_made_transparent_for_a_gradient_are_no_look_and_flat_transparent_text_is():
    css = ('.sgs-x__g:hover{background-image:linear-gradient(red,blue);-webkit-background-clip:text;background-clip:text;color:transparent}'
           '.sgs-x__f:hover{color:transparent}.sgs-x__l{color:inherit}a:hover{color:inherit}')
    html = '<div class="sgs-x"><a class="sgs-x__g"><span class="sgs-x__i">A</span><a class="sgs-x__l">C</a></a><a class="sgs-x__f">B</a></div>'
    p = SL.StatePaint(SL.CP.Page(html, [css], 'x', held=('hover',)))
    clipped, inner, flat = '.sgs-x__g', '.sgs-x__g > .sgs-x__i', '.sgs-x__f'
    assert {clipped, inner, flat} <= set(p.nodes)
    assert not p(clipped, 'color', 1440) and not p(inner, 'color', 1440) and not p(clipped, 'border-top-color', 1440)
    assert p(clipped, 'background-image', 1440) and p(flat, 'color', 1440)
    # a link told to inherit, inside the clipped box, records the technique's marker too
    link = next(k for k in p.nodes if k.endswith('.sgs-x__l'))
    assert not p(link, 'color', 1440) and not p(link, 'text-decoration-color', 1440)


def test_a_shorthand_a_pseudo_element_and_a_custom_property_count():
    p = paint()
    assert p(OWN, 'border-top-color', 1440) and p(f'{LINK}::after', 'background-color', 1440)
    assert p(VAR, 'opacity', 1440) and not p(VAR, 'transform', 1440)


def test_no_state_held_paints_nothing():
    assert not paint(())(LINK, 'color', 1440)


def test_the_look_leaves_out_what_no_rule_paints():
    reading = {'1440': {LINK: {'color': 'rgb(0, 0, 255)', 'font-weight': '400'}}}
    assert SL.state_look(reading, [LINK], [], ['color', 'font-weight'], paint()) == {LINK: {'color': {'1440': 'rgb(0, 0, 255)'}}}
