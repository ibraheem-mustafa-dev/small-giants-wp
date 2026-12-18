"""computed.py: the corner longhands (border-top-left-radius and kin) are folded into border-radius as the browser computes it.

A block that prints its corners as longhands (the button kit's border rule) was read as square: the reader kept each longhand
under a private key and border-radius stayed at its initial 0px, so a site look said a button's default corners were square
while the live page drew 8px, and Fill took a draft's square corners as already shown (R150, the lens flow's Back button). The
expected strings are Chromium's getComputedStyle(el).borderRadius for the same declarations (measured 18 December 2026)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import computed as K  # noqa: E402

CORNERS = 'border-top-left-radius:{0};border-top-right-radius:{1};border-bottom-right-radius:{2};border-bottom-left-radius:{3}'


def radius(css):
    p = K.Page('<div class="sgs-t"><button class="b" hidden></button></div>', [css], 't')
    return p.computed(p.soup.select_one('.b'), None, 1440)['border-radius']


def test_must_fail_four_equal_corner_longhands_read_as_one_radius():
    assert radius('.b{' + CORNERS.format('8px', '8px', '8px', '8px') + '}') == '8px'


def test_one_corner_longhand_reads_as_the_browser_serialises_it():
    assert radius('.b{border-top-left-radius:8px}') == '8px 0px 0px'


def test_corner_longhands_take_the_shortest_four_value_form():
    assert radius('.b{border-top-left-radius:8px;border-bottom-right-radius:8px}') == '8px 0px'
    assert radius('.b{border-top-left-radius:8px;border-top-right-radius:8px}') == '8px 8px 0px 0px'
    assert radius('.b{' + CORNERS.format('1px', '2px', '3px', '2px') + '}') == '1px 2px 3px'


def test_a_longhand_after_the_shorthand_changes_only_its_corner():
    assert radius('.b{border-radius:4px;border-top-left-radius:8px}') == '8px 4px 4px'


def test_an_elliptical_corner_reads_with_its_vertical_radii_after_a_slash():
    assert radius('.b{border-radius:4px;border-top-left-radius:8px 2px}') == '8px 4px 4px / 2px 4px 4px'


def test_the_shorthand_after_a_longhand_sets_every_corner():
    assert radius('.b{border-top-left-radius:8px} .sgs-t .b{border-radius:3px}') == '3px'


def test_negative_control_a_shorthand_alone_reads_as_before():
    assert radius('.b{border-radius:6px}') == '6px'
    assert radius('.b{border-radius:6px 2px}') == '6px 2px'
    assert radius('.b{color:red}') == '0px'


def test_a_slash_inside_calc_is_not_the_vertical_radii_separator():
    assert ' / ' not in radius('.b{border-radius:calc(8px / 2) 2px;border-top-left-radius:8px}')
