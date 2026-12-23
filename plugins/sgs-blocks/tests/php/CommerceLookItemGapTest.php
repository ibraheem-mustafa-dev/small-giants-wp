<?php
/**
 * The space between line items sits between them only: nothing under the last row. The separator switch also removes
 * WooCommerce's 1px line under the Cart's table.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookItemGapTest extends TestCase {

	private function css( array $attrs, string $block = 'cart' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsgap' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n"
			. 'echo \\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), '
			. var_export( $block, true ) . ", 'sgs-x' );\n"
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/** The selector of every rule that declares `margin-block-end`. */
	private function gap_selectors( string $css ): array {
		preg_match_all( '/([^{}]+)\{[^{}]*margin-block-end:[^{}]*\}/', $css, $rules );
		return $rules[1];
	}

	public function test_the_gap_is_not_drawn_under_the_last_row(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$selectors = $this->gap_selectors( $this->css( array( 'sgsItemGap' => '16px' ), $block ) );
			$this->assertCount( 1, $selectors, "$block prints one gap rule" );
			foreach ( explode( ',', $selectors[0] ) as $one ) {
				$this->assertStringEndsWith( ':not(:last-child)', $one, "$block: every selector of the gap leaves the last row out" );
			}
		}
		$this->assertSame( array(), $this->gap_selectors( $this->css( array() ) ), 'unset prints no gap' );
	}

	public function test_the_separator_switch_also_removes_the_line_under_the_cart_table(): void {
		$css = $this->css( array( 'sgsItemHideSeparators' => true ) );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-cart-items{border-bottom-width:0;}', $css, 'two scope classes out-rank WooCommerce\'s two classes' );
		$this->assertStringNotContainsString( 'border-bottom-width:0', $this->css( array( 'sgsItemGap' => '16px' ) ), 'the switch off keeps the line' );
		$this->assertStringNotContainsString( 'border-bottom-width:0', $this->css( array( 'sgsItemHideSeparators' => true ), 'checkout' ), 'the checkout summary has no table' );
	}
}
