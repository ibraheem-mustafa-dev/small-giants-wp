"""R248: the record names the part of an element no `sgs-` class picks, and values a hover lift distance as a length."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import instances as I  # noqa: E402
import vocab as V  # noqa: E402


def test_must_fail_a_blocks_older_bem_class_names_its_part():
    # MUST FAIL if subject_part reads `sgs-` classes only: `.buybox__price--current` named no part, so the whole price
    # typography group (size, weight, family) was left out of the record.
    assert V.subject_part('.sgs-buybox.wp-block-sgs-buybox .buybox__price--current', 'buybox') == 'buybox__price'
    assert V.subject_part('.sgs-quote.wp-block-sgs-quote .wp-block-sgs-quote__attribution', 'quote') == 'wp-block-sgs-quote__attribution'


def test_must_fail_a_woocommerce_class_names_its_part():
    assert V.subject_part('.sgs-account.wp-block-sgs-account .sgs-account__wc form .woocommerce-form-login__submit', 'account') == 'woocommerce-form-login__submit'
    assert V.subject_part('.sgs-account.wp-block-sgs-account .woocommerce-Address-title :is(h2,h3)', 'account') == 'woocommerce-Address-title'


def test_must_fail_another_sgs_blocks_root_class_names_the_part_a_block_styles_in_it():
    # MUST FAIL if `wp-block-sgs-*` is refused: the mega panel's drawer link number is the `sgs/text` it holds.
    assert V.subject_part('.sgs-mega-panel.wp-block-sgs-mega-panel .sgs-mega-group > .wp-block-sgs-container > .sgs-container__inner > .wp-block-sgs-text', 'mega-panel') == 'wp-block-sgs-text'
    assert V.subject_part('.sgs-mega-panel .wp-block-group', 'mega-panel') is None


def test_the_root_a_wildcard_and_a_where_list_name_no_part():
    assert V.subject_part('.sgs-buybox.wp-block-sgs-buybox', 'buybox') is None
    assert V.subject_part('.sgs-account.wp-block-sgs-account.sgs-account .sgs-account__order *', 'account') is None
    assert V.subject_part(':where(.sgs-container--fit>*,.sgs-container--fit-band>.sgs-container__inner>*)', 'container') is None


def test_the_proof_finds_the_element_by_the_same_name():
    assert V.element_part(['buybox__price', 'buybox__price--current'], 'buybox') == 'buybox__price'
    assert V.element_part(['sgs-buybox', 'wp-block-sgs-buybox'], 'buybox') is None


def test_must_fail_a_hover_lift_distance_is_a_length_not_sample_text():
    # MUST FAIL if LIFT_NAME lacks `Lift(Distance)`: `*HoverLiftDistance` took "Sample text", which sgs_hover_lift_distance_px
    # rejects, so the setting painted nothing and counted as tested-no-paint.
    assert I.LIFT_NAME.search('loginButtonHoverLiftDistance')
    assert I.LIFT_NAME.search('addToCartHoverLift')
