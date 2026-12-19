"""A WooCommerce block's look is WooCommerce's markup under WooCommerce's own rules, then the site's; and every look stands on WordPress's own
element defaults. Switches: SITE_LOOK_MUTATE=host-css, core-styles.

    python -m pytest plugins/sgs-blocks/scripts/site-look/tests/test_host_css.py
"""
import sys
from pathlib import Path

import pytest

LOOK = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LOOK))
import capture_host_css as CH  # noqa: E402
import host_block as H  # noqa: E402
import site_look as SL  # noqa: E402



def test_a_host_block_stands_on_the_captured_stylesheet():
    """MUST FAIL with SITE_LOOK_MUTATE=host-css: the checkout's heading box keeps WooCommerce's 16px below it."""
    css = SL.host_css('wc-checkout')
    assert '.wc-block-components-checkout-step__heading-container{' in css
    assert SL.host_css('button') == ''


def test_the_captured_stylesheet_is_in_the_key(monkeypatch):
    """MUST FAIL with SITE_LOOK_MUTATE=host-css: a new capture builds the look again."""
    def key():
        getattr(SL._key, 'cache_clear', lambda: None)()
        return SL._key('wc-checkout', True, 't')
    before = key()
    real = SL.host_css
    monkeypatch.setattr(SL, 'host_css', lambda short: real(short) and real(short) + '.x{top:1px}')
    assert key() != before


def test_a_host_block_with_no_capture_stops(monkeypatch, tmp_path):
    """A look drawn without WooCommerce's rules is wrong, so a missing capture is an error, never an empty sheet."""
    if 'host-css' in SL.MUTATE:
        pytest.skip('the mechanism is off')
    monkeypatch.setattr(SL, 'HOST_CSS', tmp_path)
    with pytest.raises(FileNotFoundError, match='capture_host_css.py'):
        SL.host_css('wc-checkout')


def test_a_button_with_no_theme_border_has_none():
    """MUST FAIL with SITE_LOOK_MUTATE=core-styles: WordPress prints `border-width:0` for a button the theme gives no border width."""
    border = SL.site_theme({})['styles']['elements']['button'].get('border') or {}
    assert 'width' in border


def test_the_theme_and_the_snapshot_win_over_wordpress():
    theme = SL.site_theme({'styles': {'elements': {'button': {'border': {'width': '3px'}}}}})
    assert theme['styles']['elements']['button']['border']['width'] == '3px'


def test_every_host_block_has_a_capture_that_matches_its_markup():
    assert CH.check() == 0


def test_the_capture_keeps_only_rules_the_markup_can_match():
    css = '.a{color:red}.b .a{color:blue}@media (min-width:1px){.a{top:0}.b{top:1px}}@font-face{font-family:x}.a:hover{color:green}'
    got = CH.trim(css, {'a'})
    assert '.a{color:red}' in got and '.a{top:0}' in got and '.a:hover{color:green}' in got
    assert '.b' not in got and 'font-face' not in got
