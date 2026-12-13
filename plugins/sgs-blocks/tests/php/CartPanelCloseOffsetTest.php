<?php
/**
 * The cart panel's close button has an offset setting (panelCloseOffset, per device): a plain margin length on the inline end of the
 * close button (margin-right on a left-to-right site, margin-left on a right-to-left one: sgs_close_offset_end_margin) that replaces the stylesheet's fixed -10px (the glyph, not the 44px hit area, lines up with the padding).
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
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\s*\{[^}]*margin-inline-end:\s*-10px/', (string) file_get_contents( $root . '/src/blocks/cart/style.css' ), 'control: the unset default is still -10px, on the inline end' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\s*\{[^}]*margin-right/', (string) file_get_contents( $root . '/src/blocks/cart/style.css' ), 'the stylesheet default names no physical side' );
		$json = json_decode( (string) file_get_contents( $root . '/src/blocks/cart/block.json' ), true );
		$this->assertSame( 'object', $json['attributes']['panelCloseOffset']['type'] ?? null );
		$this->assertSame( array(), $json['attributes']['panelCloseOffset']['default'] ?? null, 'off by default' );
		$this->assertSame( 'panelCloseOffset', $json['supports']['sgs']['elements']['panelClose']['attrMap']['css:margin-right'] ?? null, 'the close part\'s margin-right is the setting, so the part-look reader finds it' );
	}
	public function test_a_left_to_right_site_prints_exactly_the_css_it_always_did(): void {
		// The CSS of representative saved values, byte for byte as before the offset followed the inline axis: margin-right, nothing else new.
		$cases = array(
			array( 'desktop' => '4px' ),
			array( 'desktop' => '0px' ),
			array( 'desktop' => '-10px', 'mobile' => '0px' ),
			array( 'desktop' => '2px', 'tablet' => '6px', 'mobile' => '-3px' ),
		);
		foreach ( $cases as $offset ) {
			$ltr = $this->cart_panel_css( array( 'panelCloseOffset' => $offset ), false );
			$rtl = $this->cart_panel_css( array( 'panelCloseOffset' => $offset ), true );
			$this->assertStringNotContainsString( 'margin-left', $ltr, 'a left-to-right site prints no margin-left on the close button' );
			$this->assertSame( $ltr, str_replace( 'margin-left:', 'margin-right:', $rtl ), 'the two directions differ only in the side: ' . json_encode( $offset ) );
			foreach ( $offset as $value ) {
				$this->assertStringContainsString( 'margin-right:' . $value, $ltr );
				$this->assertStringContainsString( 'margin-left:' . $value, $rtl );
			}
		}
	}

	public function test_a_right_to_left_site_puts_the_offset_on_the_inline_end_which_is_the_left(): void {
		$css = $this->cart_panel_css( array( 'panelCloseOffset' => array( 'desktop' => '4px' ) ), true );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-left:4px/', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-right/', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-cart__panel-close\{[^}]*margin-left/', $this->cart_panel_css( array(), true ), 'control: unset prints nothing on a right-to-left site either' );
	}

	public function test_the_shared_helper_names_the_inline_end_margin(): void {
		$root = dirname( __DIR__, 2 );
		$run  = static function ( bool $rtl ) use ( $root ): string {
			$script = tempnam( sys_get_temp_dir(), 'sgsoff' );
			file_put_contents( $script, '<?php define( "ABSPATH", "/" ); function is_rtl() { return ' . ( $rtl ? 'true' : 'false' ) . '; } require ' . var_export( $root . '/includes/helpers-close-offset.php', true ) . '; echo sgs_close_offset_end_margin();' );
			try {
				return trim( (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' ) );
			} finally {
				@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		};
		$this->assertSame( 'margin-right', $run( false ) );
		$this->assertSame( 'margin-left', $run( true ) );
	}
}
