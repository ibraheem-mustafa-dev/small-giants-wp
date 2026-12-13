<?php
/**
 * The cart panel's close button has an offset setting (panelCloseOffset, per device): a plain margin-right length on the
 * close button that replaces the stylesheet's fixed -10px (the glyph, not the 44px hit area, lines up with the padding).
 * Unset prints nothing and keeps the -10px, so no site changes until it opts in. A draft whose close box ends on the
 * header's padding edge (Eye Care: right edge 1416 at 1440) sets 0px; the stylesheet's default leaves the box at 1426.
 *
 * Run: php vendor/bin/phpunit --filter CartPanelCloseOffsetTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/CartPanelScopedCssTrait.php';

final class CartPanelCloseOffsetTest extends TestCase {

	use CartPanelScopedCssTrait;

	private const P = '.sgs-cart-x.sgs-cart__panel';

	public function test_close_offset_prints_a_margin_right_on_the_close_button(): void {
		$css = $this->cart_panel_css( array( 'panelCloseOffset' => array( 'desktop' => '4px' ) ) );
		$this->assertMatchesRegularExpression(
			'/' . preg_quote( self::P . ' .sgs-cart__panel-close', '/' ) . '\{[^}]*margin-right:4px/',
			$css,
			'panelCloseOffset 4px prints no margin-right on .sgs-cart__panel-close, so the stylesheet\'s fixed -10px stays'
		);
	}

	public function test_a_zero_offset_prints_a_zero_margin_that_overrides_the_stylesheet_minus_ten(): void {
		$css = $this->cart_panel_css( array( 'panelCloseOffset' => array( 'desktop' => '0px' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right:0px[;}]/', $css, 'a 0px offset (the draft\'s padding edge) prints no margin-right:0px' );
	}

	public function test_a_negative_offset_and_a_per_device_value_print_at_their_own_widths(): void {
		$css = $this->cart_panel_css(
			array(
				'panelCloseOffset' => array(
					'desktop' => '-10px',
					'mobile'  => '0px',
				),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right:-10px/', $css, 'the desktop value is the base rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*\.sgs-cart__panel-close\{[^}]*margin-right:0px/', $css, 'the mobile value prints inside a media query' );
	}

	public function test_an_unsafe_or_empty_value_prints_nothing(): void {
		foreach ( array( '4px;color:red', '', 'url(x)' ) as $bad ) {
			$css = $this->cart_panel_css( array( 'panelCloseOffset' => array( 'desktop' => $bad ) ) );
			$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right/', $css, 'value "' . $bad . '" prints a margin' );
			$this->assertStringNotContainsString( 'color:red', $css );
		}
	}

	public function test_unset_prints_no_margin_on_the_close_button_and_the_other_close_settings_still_print(): void {
		$css = $this->cart_panel_css(
			array(
				'panelCloseSize'    => array( 'desktop' => '11px' ),
				'panelCloseTapSize' => array( 'desktop' => '48px' ),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg\{[^}]*width:11px/', $css, 'control: panelCloseSize still prints' );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\{[^}]*min-width:48px/', $css, 'control: panelCloseTapSize still prints' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right/', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right/', $this->cart_panel_css( array() ) );
	}

	public function test_the_offset_moves_only_the_close_button(): void {
		$css = $this->cart_panel_css( array( 'panelCloseOffset' => array( 'desktop' => '3px' ) ) );
		$this->assertSame( 1, substr_count( $css, 'margin-right:3px' ), 'one rule carries the offset' );
		$this->assertDoesNotMatchRegularExpression( '/(panel-header|panel-heading|panel-items)\{[^}]*margin-right/', $css );
	}

	public function test_the_stylesheet_keeps_its_minus_ten_default_and_the_block_declares_the_setting(): void {
		$root = dirname( __DIR__, 2 );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\s*\{[^}]*margin-right:\s*-10px/', (string) file_get_contents( $root . '/src/blocks/cart/style.css' ), 'control: the unset default is still -10px' );
		$json = json_decode( (string) file_get_contents( $root . '/src/blocks/cart/block.json' ), true );
		$this->assertSame( 'object', $json['attributes']['panelCloseOffset']['type'] ?? null );
		$this->assertSame( array(), $json['attributes']['panelCloseOffset']['default'] ?? null, 'off by default' );
		$this->assertSame( 'panelCloseOffset', $json['supports']['sgs']['elements']['panelClose']['attrMap']['css:margin-right'] ?? null, 'the close part\'s margin-right is the setting, so the part-look reader finds it' );
	}
}
