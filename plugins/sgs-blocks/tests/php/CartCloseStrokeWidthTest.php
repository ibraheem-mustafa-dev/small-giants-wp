<?php
/**
 * The cart drawer's close icon takes a line width setting (panelCloseStrokeWidth), the same shape as sgs/nav-bar-menu's
 * submenuCaretStrokeWidth: one length in rendered pixels, printed on the close glyph with non-scaling strokes so the width set is
 * the width painted whatever the glyph's size (R102, extending R099). Unset prints nothing, so no existing cart changes.
 *
 * Run: php vendor/bin/phpunit --filter CartCloseStrokeWidthTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartCloseStrokeWidthTest extends TestCase {

	/**
	 * The panel's scoped CSS for these attributes, built in a child process (sgs_cart_panel_css from includes/helpers-cart-panel-css.php).
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function panel_css( array $attributes ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgspanel' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' $attributes = ' . var_export( $attributes, true ) . ';'
			. ' echo json_encode( array( "css" => implode( "\n", sgs_cart_panel_css( $attributes, "sgs-cart-x", true ) ) ) );';
		file_put_contents( $script, $code );
		try {
			$out = (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"css"' ) ), true );
		$this->assertIsArray( $decoded, 'the child process did not return JSON: ' . $out );
		return (string) $decoded['css'];
	}

	public function test_the_width_prints_on_the_close_glyph_and_its_strokes_stay_in_rendered_pixels(): void {
		$css = $this->panel_css( array( 'panelCloseStrokeWidth' => '2.09px' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg\{[^}]*stroke-width:\s*2\.09px;/', $css, 'no stroke-width on the close glyph: [' . $css . ']' );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg \*\{[^}]*stroke-width:inherit;[^}]*vector-effect:non-scaling-stroke;/', $css, 'the glyph\'s strokes are not non-scaling' );
	}

	public function test_unset_prints_nothing_and_the_size_setting_still_prints(): void {
		$css = $this->panel_css( array( 'panelCloseSize' => array( 'desktop' => '11px' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg\{[^}]*width:11px/', $css, 'control: panelCloseSize still prints' );
		$this->assertStringNotContainsString( 'stroke-width', $css );
		$this->assertStringNotContainsString( 'vector-effect', $css );
	}

	public function test_the_width_and_the_size_sit_together_without_touching_each_other(): void {
		$css = $this->panel_css( array( 'panelCloseSize' => array( 'desktop' => '20px' ), 'panelCloseStrokeWidth' => '1.5px' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg\{[^}]*width:20px/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-close svg\{[^}]*stroke-width:\s*1\.5px;/', $css );
	}

	public function test_a_value_that_is_not_one_length_prints_nothing(): void {
		foreach ( array( 'thick', '2px; color:red', '2px 3px', '"><x', '' ) as $junk ) {
			$css = $this->panel_css( array( 'panelCloseStrokeWidth' => $junk ) );
			$this->assertStringNotContainsString( 'stroke-width', $css, 'a junk width [' . $junk . '] reached the CSS' );
		}
	}
}
