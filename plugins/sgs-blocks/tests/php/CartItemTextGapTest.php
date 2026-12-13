<?php
/**
 * The cart panel's item text column has a gap setting (itemTextGap, per device). The stylesheet spaces the column's lines (name, details, actions) with a
 * 4px flex gap; a draft that spaces the same lines with its own margins (Eye Care's bag: 2px, 4px and 10px, a 96px column beside a 96px picture) gets
 * the draft's spacing plus that 4px between every pair of lines, so each item row runs taller than the picture (109px against 96px). Setting 0px takes the
 * gap away. Unset prints nothing and keeps the 4px, so no site changes until it opts in.
 *
 * Run: php vendor/bin/phpunit --filter CartItemTextGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/CartPanelScopedCssTrait.php';

final class CartItemTextGapTest extends TestCase {

	use CartPanelScopedCssTrait;

	private const P = '.sgs-cart-x.sgs-cart__panel';

	public function test_a_zero_gap_prints_on_the_item_text_column(): void {
		$css = $this->cart_panel_css( array( 'itemTextGap' => array( 'desktop' => '0px' ) ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( self::P . ' .sgs-cart__item-info', '/' ) . '\{[^}]*gap:0px/', $css, 'itemTextGap 0px prints no gap on .sgs-cart__item-info, so the stylesheet\'s 4px stays between the lines' );
	}

	public function test_a_per_device_gap_prints_at_each_width(): void {
		$css = $this->cart_panel_css( array( 'itemTextGap' => array( 'desktop' => '2px', 'mobile' => '0px' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__item-info\{[^}]*gap:2px/', $css, 'the desktop value is the base rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*\.sgs-cart__item-info\{[^}]*gap:0px/', $css, 'the mobile value prints inside a media query' );
	}

	public function test_an_unsafe_or_empty_value_prints_nothing(): void {
		foreach ( array( '4px;color:red', '', 'url(x)' ) as $bad ) {
			$css = $this->cart_panel_css( array( 'itemTextGap' => array( 'desktop' => $bad ) ) );
			$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__item-info\{[^}]*gap/', $css, 'value "' . $bad . '" prints a gap' );
			$this->assertStringNotContainsString( 'color:red', $css );
		}
	}

	public function test_control_unset_prints_no_gap_on_the_column_and_the_other_item_settings_still_print(): void {
		$css = $this->cart_panel_css( array( 'itemGap' => array( 'desktop' => '12px' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__item\{[^}]*gap:12px/', $css, 'control: itemGap still prints on the item row' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__item-info\{[^}]*gap/', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__item-info\{[^}]*gap/', $this->cart_panel_css( array() ) );
	}

	public function test_the_gap_reaches_only_the_text_column(): void {
		$css = $this->cart_panel_css( array( 'itemTextGap' => array( 'desktop' => '3px' ) ) );
		$this->assertSame( 1, substr_count( $css, 'gap:3px' ), 'one rule carries the gap' );
	}

	public function test_the_stylesheet_keeps_its_four_pixel_default_and_the_block_declares_the_setting(): void {
		$root = dirname( __DIR__, 2 );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__item-info\s*\{[^}]*gap:\s*4px/', (string) file_get_contents( $root . '/src/blocks/cart/style.css' ), 'control: the unset default is still 4px' );
		$json = json_decode( (string) file_get_contents( $root . '/src/blocks/cart/block.json' ), true );
		$this->assertSame( 'object', $json['attributes']['itemTextGap']['type'] ?? null );
		$this->assertSame( array(), $json['attributes']['itemTextGap']['default'] ?? null, 'off by default' );
		$this->assertSame( 'itemTextGap', $json['supports']['sgs']['elements']['itemInfo']['attrMap']['css:gap'] ?? null, 'the text column is its own part with the gap as its setting, so the part-look reader finds it' );
	}
}
