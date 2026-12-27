<?php
/**
 * Buy box look settings that are off until set: the struck recommended price's colour, the selected thumbnail's shift, and the
 * option pill look (fill, border, words, weight) reaching the non-tile pickers of the ordinary buy box.
 *
 * Every case renders the real render.php through the QA harness (BuyboxSnapshotTest::render_fixture).
 *
 * Run with: vendor/bin/phpunit --filter BuyboxDraftLookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxDraftLookTest extends TestCase {

	/** The whole render of one buy box with its pickers, its scope class replaced by BB. */
	private static function html( array $attrs = array() ): string {
		$html = BuyboxSnapshotTest::render_fixture( 'standard', $attrs, null, array(), true );
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', $html );
	}

	public function test_nothing_set_prints_none_of_it(): void {
		$html = self::html();
		$this->assertStringContainsString( 'sgs-option-picker', $html, 'the pickers rendered' );
		$this->assertStringNotContainsString( '.buybox__rrp-price{color', $html );
		$this->assertStringNotContainsString( 'translate:', $html );
		$this->assertStringNotContainsString( '--sgs-op-text:', $html );
		$this->assertStringNotContainsString( '--sgs-op-bg:', $html );
	}

	public function test_the_recommended_price_takes_its_own_colour_without_the_fade(): void {
		$this->assertMatchesRegularExpression( '/\.BB\.wp-block-sgs-buybox \.buybox__rrp-price\{color:[^;]+;\}/', self::html( array( 'rrpPriceColour' => '#77716a' ) ) );
	}

	public function test_the_selected_thumbnail_shifts(): void {
		$this->assertStringContainsString(
			'.product-card__thumb[aria-current="true"]{translate:-2px -2px;}',
			self::html( array( 'thumbSelectedOffsetX' => '-2px', 'thumbSelectedOffsetY' => '-2px' ) )
		);
	}

	public function test_the_ordinary_buy_box_forwards_the_pill_look_to_its_pickers(): void {
		$html = self::html(
			array(
				'pickerStyle'                => 'outlined',
				'pickerPillBackgroundColour' => '#fefefd',
				'pickerPillBorderColour'     => '#e6e1da',
				'pickerPillTextColour'       => '#141413',
				'pickerPillTextColourHover'  => '#121211',
				'pickerPillFontWeight'       => '400',
			)
		);
		foreach ( array( '--sgs-op-bg:#fefefd', '#e6e1da', '--sgs-op-text:#141413', '--sgs-op-text-hover:#121211', '400' ) as $needle ) {
			$this->assertStringContainsString( $needle, $html );
		}
	}

	public function test_the_pill_padding_reaches_the_non_tile_pickers_only_when_set(): void {
		$this->assertStringNotContainsString( 'padding-top:1px;', self::html( array( 'pickerStyle' => 'outlined' ) ) );
		$this->assertMatchesRegularExpression(
			'/\.sgs-option-picker__pill\{[^}]*padding-top:1px;[^}]*padding-left:6px;/',
			self::html( array( 'pickerStyle' => 'outlined', 'pickerPillPadding' => array( 'desktop' => array( 'top' => '1px', 'right' => '6px', 'bottom' => '1px', 'left' => '6px' ) ) ) )
		);
	}

	public function test_the_option_tile_name_runs_across_its_tile_only_when_asked(): void {
		$rule = '.sgs-option-picker--tile .sgs-option-picker__pill-text{align-self:stretch;padding-inline:0;}';
		$this->assertStringNotContainsString( $rule, BuyboxSnapshotTest::render_fixture( 'standard', array(), null, array(), true ) );
		$this->assertStringContainsString( $rule, BuyboxSnapshotTest::render_fixture( 'standard', array( 'pickerOptionFullWidth' => true ), null, array(), true ) );
	}

	public function test_the_option_tile_name_takes_its_own_padding_as_the_whole_space(): void {
		$strip = '.sgs-option-picker--tile .sgs-option-picker__swatch{margin-bottom:0;}';
		$plain = BuyboxSnapshotTest::render_fixture( 'standard', array(), null, array(), true );
		$this->assertStringNotContainsString( $strip, $plain );
		$this->assertStringNotContainsString( 'padding-block:0;', $plain );
		$html = BuyboxSnapshotTest::render_fixture( 'standard', array( 'pickerOptionPadding' => array( 'top' => '6px', 'right' => '4px', 'bottom' => '6px', 'left' => '4px' ) ), null, array(), true );
		$this->assertMatchesRegularExpression( '/\.sgs-option-picker__pill-label\{[^}]*padding-top:6px;[^}]*padding-left:4px/', $html );
		$this->assertStringContainsString( $strip, $html );
		$this->assertStringContainsString( '.sgs-option-picker--tile .sgs-option-picker__option .sgs-option-picker__pill:is(.sgs-option-picker__pill--has-image,.sgs-option-picker__pill--has-colour){padding-block:0;}', $html );
		$this->assertStringNotContainsString( '.sgs-option-picker__pill{padding-block:0;}', $html, 'a tile with no picture or colour, a pack size with its price, keeps its own padding' );
	}
}
