<?php
/**
 * The buy box's spacing settings (spacing.php): the price row's margin, the space above each option picker, between a picker's
 * label and its options, between its options, between the kept Add to Cart and the flow's opener, and between the lines of the buy box column. Each is off by default: an
 * empty value prints no rule, so a block that never set one renders what it rendered before.
 *
 * Every case renders the real render.php through the QA harness (BuyboxSnapshotTest::render_fixture).
 *
 * Run with: vendor/bin/phpunit --filter BuyboxSpacingTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxSpacingTest extends TestCase {

	/** The scoped CSS of one buy box, its scope class replaced by BB. */
	private static function css( array $attrs = array() ): string {
		$html = BuyboxSnapshotTest::render_fixture( 'standard', $attrs, null, array(), true );
		preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $html, $m );
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', implode( "\n", $m[1] ) );
	}

	public function test_nothing_set_prints_none_of_the_spacing_rules(): void {
		$css = self::css();
		$this->assertStringNotContainsString( '.buybox__price-row{margin', $css );
		$this->assertStringNotContainsString( 'wp-block-sgs-buybox .sgs-option-picker{margin-top', $css );
		$this->assertStringNotContainsString( 'sgs-buybox__picker-label-row,.BB', $css );
		$this->assertStringNotContainsString( '.sgs-option-picker__options{gap', $css );
		$this->assertStringNotContainsString( '.sgs-buybox__cart-actions{gap', $css );
		$this->assertStringNotContainsString( '.sgs-buybox__config-col{gap', $css );
	}

	public function test_the_price_row_margin_prints_each_set_side_on_the_row(): void {
		$css = self::css( array( 'priceRowMargin' => array( 'top' => '20px' ) ) );
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .buybox__price-row{margin-top:20px;}', $css );
		$css = self::css( array( 'priceRowMargin' => array( 'top' => '20px', 'bottom' => '1rem' ) ) );
		$this->assertStringContainsString( '.buybox__price-row{margin-top:20px;margin-bottom:1rem;}', $css );
	}

	public function test_the_picker_group_gap_is_the_top_margin_of_each_option_picker(): void {
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-option-picker{margin-top:26px;}', self::css( array( 'pickerGroupGap' => '26px' ) ) );
	}

	public function test_the_picker_label_gap_is_the_bottom_margin_of_the_label_row_and_the_pickers_own_legend(): void {
		$this->assertStringContainsString(
			'.BB.wp-block-sgs-buybox .sgs-buybox__picker-label-row,.BB.wp-block-sgs-buybox .sgs-option-picker .sgs-option-picker__label{margin-bottom:12px;}',
			self::css( array( 'pickerLabelGap' => '12px' ) )
		);
	}

	public function test_the_picker_pill_gap_is_the_gap_of_each_options_row(): void {
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-option-picker .sgs-option-picker__options{gap:8px;}', self::css( array( 'pickerPillGap' => '8px' ) ) );
	}

	public function test_the_cart_actions_gap_is_the_gap_between_the_two_buttons(): void {
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-buybox__cart-actions{gap:10px;}', self::css( array( 'cartActionsGap' => '10px' ) ) );
	}

	public function test_the_column_gap_is_the_gap_between_the_lines_of_the_buy_box_column(): void {
		$css = self::css( array( 'configColGap' => '22px' ) );
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-buybox__config-col,', $css );
		$this->assertStringContainsString( ',.BB.wp-block-sgs-buybox .sgs-buybox__extras:not(.sgs-buybox__extras--before,.sgs-buybox__extras--before-cart){gap:22px;}', $css, 'the blocks under the buttons are lines of the column too' );
		$this->assertStringNotContainsString( 'config-col', self::css( array() ), 'empty leaves the stylesheet to it' );
	}

	public function test_a_value_that_is_not_a_css_length_prints_nothing(): void {
		$css = self::css( array( 'pickerGroupGap' => 'red; display:none', 'cartActionsGap' => '10px}body{x' ) );
		$this->assertStringNotContainsString( 'display:none', $css );
		$this->assertStringNotContainsString( 'body{x', $css );
	}
}
