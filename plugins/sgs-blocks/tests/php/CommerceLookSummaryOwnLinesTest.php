<?php
/**
 * The order summary draws only the lines the draft draws. With the card on the side column (`sgsSummaryWrapsButton`) the summary
 * block inside it drops the frame and the line under Total that WooCommerce paints on it, and the discount code panel drops the
 * solid lines WooCommerce draws above and below it. `sgsSummaryFirstRowDivider` draws the draft's line above the Subtotal row alone.
 * Inputs: the saved shop-look settings the route wrote for Mama's cart and checkout and for Eye Care's checkout.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookSummaryOwnLinesTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/** The writer's CSS for a block's attributes, run in a child process (as CommerceLookCheckoutSummaryCardTest does). */
	private function css( array $attrs, string $block ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgsoln' );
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

	/** @return array<string, mixed> */
	private function attrs( string $name ): array {
		return json_decode( (string) file_get_contents( $this->root() . "tests/fixtures/commerce-look-summary-lines/$name-attrs.json" ), true );
	}

	/** The declarations of every rule whose selector contains `$needle`, joined. */
	private function declarations( string $css, string $needle ): string {
		preg_match_all( '/([^{}]+)\{((?:[^{}]|\{[^{}]*\})*)\}/', $css, $rules, PREG_SET_ORDER );
		$found = array();
		foreach ( $rules as $rule ) {
			if ( false !== strpos( $rule[1], $needle ) ) {
				$found[] = $rule[2];
			}
		}
		return implode( ';', $found );
	}

	/** Whether some rule whose selector contains `$needle` clears the given border side (0 or none). */
	private function clears( string $css, string $needle, string $side ): bool {
		$names = '(?:border|border-' . $side . '|border-width|border-style|border-' . $side . '-width|border-' . $side . '-style)';
		return 1 === preg_match( '/(?:^|;)\s*' . $names . '\s*:\s*(?:0(?:px)?|none)(?:\s+(?:0(?:px)?|none))*\s*(?:;|$)/', $this->declarations( $css, $needle ) );
	}

	public function test_the_cart_clears_the_line_under_total_and_the_lines_round_the_discount_code(): void {
		$css = $this->css( $this->attrs( 'mamas-cart' ), 'cart' );
		$this->assertStringContainsString( 'wc-block-components-totals-footer-item', $css, 'sanity: the writer printed the summary rules' );
		$this->assertTrue( $this->clears( $css, 'cart-order-summary-block', 'bottom' ), 'the line WooCommerce draws under the cart summary block (under Total) is cleared' );
		$this->assertTrue( $this->clears( $css, 'cart-order-summary-coupon-form-block', 'top' ), 'the solid line above the discount code panel is cleared' );
		$this->assertTrue( $this->clears( $css, 'cart-order-summary-coupon-form-block', 'bottom' ), 'the solid line below the discount code panel is cleared' );
	}

	public function test_the_checkout_clears_the_frame_round_the_summary_and_the_lines_round_the_discount_code(): void {
		foreach ( array( 'mamas-checkout', 'eye-care-checkout' ) as $site ) {
			$css = $this->css( $this->attrs( $site ), 'checkout' );
			foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
				$this->assertTrue( $this->clears( $css, 'wp-block-woocommerce-checkout-order-summary-block', $side ), "$site: the frame's $side edge round the summary block is cleared" );
			}
			$this->assertTrue( $this->clears( $css, 'checkout-order-summary-coupon-form-block', 'top' ), "$site: the line above the discount code panel is cleared" );
			$this->assertTrue( $this->clears( $css, 'checkout-order-summary-coupon-form-block', 'bottom' ), "$site: the line below the discount code panel is cleared" );
		}
	}

	public function test_control_a_card_drawn_on_the_summary_block_itself_keeps_its_lines_and_the_coupon_lines(): void {
		foreach ( array( 'mamas-cart' => 'cart', 'mamas-checkout' => 'checkout' ) as $site => $block ) {
			$attrs = $this->attrs( $site );
			unset( $attrs['sgsSummaryWrapsButton'] );
			$css = $this->css( $attrs, $block );
			$this->assertStringNotContainsString( 'coupon-form-block{border-top:0', $css, "$site: no card on the column, no coupon-line clear" );
			$this->assertFalse( $this->clears( $css, "wp-block-woocommerce-$block-order-summary-block", 'top' ), "$site: the summary block that is the card keeps its border" );
		}
	}

	public function test_control_a_block_with_no_summary_settings_prints_no_such_rule(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$css = $this->css( array(), $block );
			$this->assertStringNotContainsString( 'coupon-form-block', $css, "$block: a site that sets nothing keeps WooCommerce's own lines" );
			$this->assertStringNotContainsString( 'subtotal-block', $css, "$block: no first-row line unless set" );
		}
	}

	public function test_the_line_above_the_subtotal_row_is_drawn_from_its_own_setting(): void {
		foreach ( array( 'mamas-cart' => 'cart', 'mamas-checkout' => 'checkout' ) as $site => $block ) {
			$attrs = $this->attrs( $site );
			$this->assertArrayNotHasKey( 'sgsSummaryFirstRowDivider', $attrs, "$site: sanity: the saved patch holds no first-row line" );
			$this->assertStringNotContainsString( 'subtotal-block', $this->css( $attrs, $block ), "$site: control: unset draws nothing above Subtotal" );
			$attrs['sgsSummaryFirstRowDivider'] = array(
				'desktop' => array( 'width' => '2px', 'style' => 'dashed', 'colour' => 'mm-rule' ),
				'mobile'  => array( 'width' => '1px', 'style' => 'dashed', 'colour' => 'mm-rule' ),
			);
			$css = $this->css( $attrs, $block );
			$this->assertSame( 1, preg_match( '/-order-summary-subtotal-block\s*\{[^}]*border-top-width:2px[^}]*border-top-style:dashed/', $css ), "$site: the dashed 2px line sits on the Subtotal row's top edge" );
			$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*subtotal-block\s*\{[^}]*border-top-width:1px/', $css, "$site: the mobile width is its own" );
			$this->assertStringContainsString( '.sgs-x .wp-block-woocommerce-' . $block . '-order-summary-subtotal-block', $css, "$site: the rule is scoped to the block" );
		}
	}
}
