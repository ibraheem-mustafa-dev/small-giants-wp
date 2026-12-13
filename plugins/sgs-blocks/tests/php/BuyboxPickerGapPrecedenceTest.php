<?php
/**
 * The gap of a picker's options row has one owner per place: inside a buy box it is the buy box's `pickerPillGap`; a standalone
 * sgs/option-picker takes its own `tileGap` (tile style). The two never meet on one picker, and if they did the buy box's rule wins.
 *
 * - option-picker `tileGap` alone prints its custom property and no gap rule; the buy box prints its rule and no tile-gap property.
 * - The buy box forwards no `tileGap` to the pickers it draws, so a drawn picker holds one gap source only.
 * - The buy box's gap rule outranks the picker's own tile gap rule in selector specificity (the buy box's scope class first).
 *
 * Run with: vendor/bin/phpunit --filter BuyboxPickerGapPrecedenceTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxPickerGapPrecedenceTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const ITEMS = array(
		array( 'key' => 'a', 'label' => 'A' ),
		array( 'key' => 'b', 'label' => 'B' ),
	);

	/** The scoped CSS of one buy box, its scope class replaced by BB. */
	private static function buybox_css( array $attrs = array() ): string {
		$html = BuyboxSnapshotTest::render_fixture( 'standard', $attrs, null, array(), true );
		preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $html, $m );
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', implode( "\n", $m[1] ) );
	}

	/** Class count of a selector (no ids or attribute selectors appear in these rules). */
	private function specificity( string $selector ): int {
		return preg_match_all( '/\.[A-Za-z_-][\w-]*/', $selector );
	}

	public function test_a_standalone_tile_picker_prints_its_gap_as_a_custom_property_only(): void {
		$out = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'pillStyle' => 'tile', 'tileGap' => '14px' ) );
		$this->assertStringContainsString( '--sgs-option-picker-tile-gap:14px', $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/__options\{[^}]*gap:/', $out['css'], 'the picker prints no gap rule of its own: the stylesheet reads the property' );
	}

	public function test_a_buy_box_prints_its_gap_rule_and_no_tile_gap_property(): void {
		$css = self::buybox_css( array( 'pickerPillGap' => '12px' ) );
		$this->assertStringContainsString( '.BB.wp-block-sgs-buybox .sgs-option-picker .sgs-option-picker__options{gap:12px;}', $css );
		$this->assertStringNotContainsString( 'sgs-option-picker-tile-gap', $css );
		$this->assertStringNotContainsString( '.sgs-option-picker__options{gap', self::buybox_css(), 'unset prints nothing' );
	}

	public function test_the_buy_box_forwards_no_tile_gap_to_the_pickers_it_draws(): void {
		$dir = dirname( __DIR__, 2 ) . '/src/blocks/buybox';
		foreach ( glob( $dir . '/*.php' ) as $file ) {
			$this->assertStringNotContainsString( "'tileGap'", (string) file_get_contents( $file ), basename( $file ) . ' forwards no tileGap: pickerPillGap is the one gap source inside a buy box' );
		}
	}

	public function test_the_buy_box_rule_outranks_the_pickers_own_tile_gap_rule(): void {
		$css_out = self::buybox_css( array( 'pickerPillGap' => '12px' ) );
		$this->assertSame( 1, preg_match( '/([^{}]*\.sgs-option-picker \.sgs-option-picker__options)\{gap:12px;\}/', $css_out, $m ), 'the rule prints' );
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/option-picker/style.css' );
		$this->assertSame( 1, preg_match( '/(\.sgs-option-picker--tile \.sgs-option-picker__options)\s*\{[^}]*gap:\s*var\(--sgs-option-picker-tile-gap/', $css, $t ), 'the picker\'s own tile gap rule' );
		$this->assertGreaterThan( $this->specificity( $t[1] ), $this->specificity( trim( $m[1] ) ), 'the buy box rule wins on any picker inside it' );
	}
}
