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
		$this->assertStringNotContainsString( 'sgs-buybox__picker-label-row + style', $css );
		$this->assertStringNotContainsString( '.sgs-buybox__instalments{margin', $css );
		$this->assertStringNotContainsString( '.buybox__cart-form{margin', $css );
		$this->assertStringNotContainsString( '--sgs-buybox-thumb-end', $css );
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

	public function test_the_picker_group_gap_sits_above_the_first_line_of_each_option_group(): void {
		// A group opens with its label row where it has one; the picker that follows a label row (with its own style tag
		// between them) is not the start of a group, so it takes no second helping of the space.
		$this->assertStringContainsString(
			'.BB.wp-block-sgs-buybox .sgs-buybox__picker-label-row,.BB.wp-block-sgs-buybox .sgs-option-picker:not(.sgs-buybox__picker-label-row + .sgs-option-picker,.sgs-buybox__picker-label-row + style + .sgs-option-picker){margin-top:26px;}',
			self::css( array( 'pickerGroupGap' => '26px' ) )
		);
	}

	public function test_the_space_above_the_cart_buttons_is_their_top_margin_only(): void {
		$css = self::css( array( 'cartActionsMargin' => array( 'top' => '6px', 'bottom' => '9px' ) ) );
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-buybox__cart-actions,.BB.wp-block-sgs-buybox .sgs-buybox__config-col > .buybox__cart-form{margin-top:6px;}', $css );
		$this->assertStringNotContainsString( '9px', $css );
	}

	public function test_the_line_under_the_buttons_takes_space_above_and_below(): void {
		$this->assertStringContainsString(
			'.BB.wp-block-sgs-buybox .sgs-buybox__instalments{margin-top:4px;margin-bottom:2px;}',
			self::css( array( 'instalmentsLineMargin' => array( 'top' => '4px', 'bottom' => '2px' ) ) )
		);
	}

	public function test_the_space_under_the_thumbnails_follows_the_strip(): void {
		$css = self::css( array( 'thumbStripEndSpace' => '6px' ) );
		$this->assertStringContainsString( '--sgs-buybox-thumb-end:6px', $css );
		$this->assertStringContainsString( 'margin-bottom:var(--sgs-buybox-thumb-end);', self::css( array( 'thumbStripEndSpace' => '6px', 'thumbsPerRow' => array( 'desktop' => 4 ) ) ), 'the grid rail sets its own margin, so it repeats the space' );
		$this->assertStringContainsString( 'var(--sgs-buybox-thumb-end, 0px)', (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/buybox/style.css' ), 'the scrolling rail takes it from the stylesheet' );
	}

	public function test_the_picker_label_gap_is_the_bottom_margin_of_the_label_row_and_the_pickers_own_legend(): void {
		$this->assertStringContainsString(
			'.BB.wp-block-sgs-buybox .sgs-buybox__picker-label-row,.BB.wp-block-sgs-buybox .sgs-option-picker .sgs-option-picker__label,.BB.wp-block-sgs-buybox .sgs-buybox-pick__group-title,.BB.wp-block-sgs-buybox .sgs-buybox-guided__group-title{margin-bottom:12px;}',
			self::css( array( 'pickerLabelGap' => '12px' ) )
		);
	}

	public function test_every_title_class_the_buy_box_prints_is_in_the_shared_list(): void {
		$dir  = dirname( __DIR__, 2 ) . '/src/blocks/buybox/';
		require_once $dir . 'spacing.php';
		$list = implode( ' ', sgs_buybox_title_selectors( '.BB' ) );
		foreach ( array( 'configurator.php' => 'sgs-buybox-pick__group-title', 'render.php' => 'sgs-buybox__picker-label-row' ) as $file => $class ) {
			$this->assertStringContainsString( 'class="' . $class . '"', (string) file_get_contents( $dir . $file ) );
			$this->assertStringContainsString( '.' . $class, $list );
		}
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
		$this->assertStringContainsString( ',.BB.wp-block-sgs-buybox .sgs-buybox__extras{gap:22px;}', $css, 'the added blocks above and below the buttons are lines of the column too' );
		$this->assertStringNotContainsString( 'config-col', self::css( array() ), 'empty leaves the stylesheet to it' );
	}

	public function test_pill_columns_per_device_set_the_options_grid_of_pill_pickers_only(): void {
		$this->assertStringNotContainsString( 'option-picker__options{grid-template-columns', self::css() );
		$css = self::css( array( 'pickerPillColumns' => array( 'desktop' => 3, 'mobile' => 99 ) ) );
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-option-picker:not(.sgs-option-picker--tile) .sgs-option-picker__options{grid-template-columns:repeat(3,minmax(0,1fr));}', $css );
		$this->assertStringNotContainsString( 'repeat(99', $css );
	}

	public function test_a_value_that_is_not_a_css_length_prints_nothing(): void {
		$css = self::css( array( 'pickerGroupGap' => 'red; display:none', 'cartActionsGap' => '10px}body{x' ) );
		$this->assertStringNotContainsString( 'display:none', $css );
		$this->assertStringNotContainsString( 'body{x', $css );
	}

	public function test_a_centred_button_with_a_separator_is_one_line_of_text(): void {
		$set  = array( 'addToCartShowPrice' => true, 'addToCartPriceSeparator' => '·', 'addToCartContentAlign' => array( 'desktop' => 'center' ) );
		$run  = '.BB.wp-block-sgs-buybox .buybox__add-to-cart:where(:has(> .buybox__cart-separator))';
		$css  = self::css( $set );
		$this->assertStringContainsString( $run . '{display:block;}', $css );
		$this->assertStringContainsString( $run . ' > .buybox__add-to-cart-content{display:inline;}', $css );
		$this->assertStringContainsString( $run . ' > .buybox__cart-separator{white-space:normal;}', $css );
		$phone = self::css( array( 'addToCartContentAlign' => array( 'desktop' => 'center', 'mobile' => 'space-between' ) ) + $set );
		$this->assertStringContainsString( '{' . $run . '{display:flex;}}', $phone, 'a width with the price apart keeps the row' );
		$icon = $run . ' .buybox__cart-icon';
		$this->assertStringContainsString( $icon . '{margin-inline-end:10px;}', $css );
		$this->assertStringContainsString( '{' . $icon . '{margin-inline-end:0;}}', $phone, 'no margin on top of the row\'s gap' );
		$wide = self::css( array( 'addToCartContentAlign' => array( 'desktop' => 'space-between', 'mobile' => 'center' ) ) + $set );
		$this->assertStringContainsString( $icon . '{margin-inline-end:0;}@media', $wide );
		$this->assertStringContainsString( '{' . $icon . '{margin-inline-end:10px;}}', $wide );
		foreach ( array(
			array( 'addToCartContentAlign' => array( 'desktop' => 'space-between' ) ),
			array( 'addToCartContentAlign' => array() ),
			array( 'addToCartPriceSeparator' => '' ),
			array( 'addToCartShowPrice' => false ),
		) as $apart ) {
			$this->assertStringNotContainsString( 'buybox__add-to-cart-content{display', self::css( $apart + $set ) );
		}
	}
}
