<?php
/**
 * The checkout draws the totals column (.wc-block-checkout__sidebar) as the order-summary card when sgsSummaryWrapsButton is on,
 * as the cart already does, so a note placed after the order summary sits inside the card. The summary block inside the column drops
 * the card the theme paints on it; the narrow-width summary above the form, outside the column, keeps its card. Settings off, or
 * the cart, print what they printed before. The card's values are Mama's checkout summary settings (the shop-look patch of its
 * checkout surface: pink fill, 2px solid border, 28px corners).
 *
 * Run with: php vendor/bin/phpunit --filter CommerceLookCheckoutSummaryCardTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookCheckoutSummaryCardTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * The writer's CSS for a block, run in a child process (as CommerceLookItemLookTest does).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgsr139' );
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

	private const CARD = array(
		'sgsSummaryBackground'   => '#ffd9e0',
		'sgsSummaryBorderStyle'  => 'solid',
		'sgsSummaryBorderColour' => '#3a2a22',
		'sgsSummaryBorderWidth'  => array(
			'desktop' => array(
				'top'    => '2px',
				'right'  => '2px',
				'bottom' => '2px',
				'left'   => '2px',
			),
		),
		'sgsSummaryBorderRadius' => array(
			'desktop' => array(
				'topLeft'     => '28px',
				'topRight'    => '28px',
				'bottomRight' => '28px',
				'bottomLeft'  => '28px',
			),
		),
		'sgsSummaryPadding'      => array(
			'desktop' => array(
				'top'    => '24px',
				'right'  => '24px',
				'bottom' => '24px',
				'left'   => '24px',
			),
		),
	);

	/**
	 * The declaration block of the first rule whose selector list is exactly `$selector`, or ''.
	 */
	private function rule( string $css, string $selector ): string {
		return 1 === preg_match( '/(?:^|\})' . preg_quote( $selector, '/' ) . '\{([^}]*)\}/', $css, $m ) ? $m[1] : '';
	}

	public function test_the_checkout_card_paints_on_the_whole_totals_column_when_it_wraps_the_note(): void {
		$attrs = array( 'sgsSummaryWrapsButton' => true ) + self::CARD;
		$cart  = $this->css( $attrs, 'cart' );
		$this->assertStringContainsString( 'background-color:#ffd9e0;', $this->rule( $cart, '.sgs-x .wc-block-cart__sidebar' ), 'control: the cart already draws the column as the card' );

		$col = $this->rule( $this->css( $attrs, 'checkout' ), '.sgs-x :where(.wc-block-components-sidebar-layout.is-large) > .wc-block-checkout__sidebar,.sgs-x .checkout-order-summary-block-fill-wrapper' );
		$this->assertNotSame( '', $col, 'no rule paints the checkout totals column' );
		$this->assertStringContainsString( 'background-color:#ffd9e0;', $col );
		$this->assertStringContainsString( 'border-style:solid;', $col );
		$this->assertStringContainsString( 'border-color:#3a2a22;', $col );
		$this->assertMatchesRegularExpression( '/border-(top-)?width:2px/', $col, 'the 2px border' );
		$this->assertStringContainsString( '28px', $col, 'the 28px corners' );
	}

	public function test_the_summary_block_inside_the_column_drops_its_own_card_and_the_narrow_width_summary_outside_it_keeps_it(): void {
		$checkout = $this->css( array( 'sgsSummaryWrapsButton' => true ) + self::CARD, 'checkout' );
		$inner    = $this->rule( $checkout, '.sgs-x .wc-block-checkout__sidebar .wp-block-woocommerce-checkout-order-summary-block' );
		$this->assertSame( 'background:transparent;border:0;border-radius:0;padding:0;', $inner, 'one card shows, not a card inside a card' );
		$this->assertStringNotContainsString( 'checkout-order-summary-block-fill-wrapper{background:transparent', $checkout, 'the summary above the form at narrow widths is not reset' );
		$this->assertDoesNotMatchRegularExpression( '/fill-wrapper[^{}]*\{[^}]*background:transparent/', $checkout );
		$this->assertSame( 'border:0;border-radius:0;', $this->rule( $checkout, '.sgs-x .checkout-order-summary-block-fill' ), "WooCommerce's own frame goes inside the card" );
		$this->assertSame( '', $this->rule( $checkout, '.sgs-x .wc-block-checkout__sidebar' ), 'a stacked checkout leaves the column empty, so no rule paints it at every width' );
	}

	public function test_without_the_setting_the_checkout_card_paints_on_the_summary_block_as_before(): void {
		foreach ( array( array(), array( 'sgsSummaryWrapsButton' => false ) ) as $extra ) {
			$checkout = $this->css( $extra + self::CARD, 'checkout' );
			$this->assertStringNotContainsString( 'wc-block-checkout__sidebar{', $checkout, 'the column is not the card' );
			$this->assertStringContainsString( '.wp-block-woocommerce-checkout-order-summary-block', $checkout );
			$this->assertStringContainsString( 'background-color:#ffd9e0;', $checkout );
			$this->assertStringNotContainsString( 'background:transparent;border:0;border-radius:0;padding:0;', $checkout );
		}
	}

	public function test_the_cart_prints_exactly_what_it_printed_before(): void {
		$cart = $this->css( array( 'sgsSummaryWrapsButton' => true ) + self::CARD, 'cart' );
		$this->assertSame( 'background:transparent;border:0;border-radius:0;padding:0;', $this->rule( $cart, '.sgs-x .wc-block-cart__sidebar .wp-block-woocommerce-cart-order-summary-block' ) );
		$this->assertStringContainsString( 'background-color:#ffd9e0;', $this->rule( $cart, '.sgs-x .wc-block-cart__sidebar' ) );
	}

	public function test_the_rows_name_the_checkout_column_and_the_summary_inside_it(): void {
		$rows = json_decode( (string) file_get_contents( $this->root() . 'includes/woocommerce/commerce-look/selectors.json' ), true )['rows'];
		$this->assertSame( '.wc-block-checkout__sidebar', $rows['summary_sidebar']['checkout'] );
		$this->assertSame( '.wc-block-checkout__sidebar .wp-block-woocommerce-checkout-order-summary-block', $rows['summary_in_sidebar']['checkout'] );
		$this->assertSame( $rows['summary']['cart'], $rows['summary_in_sidebar']['cart'], 'the cart row is the one it always used' );
	}

	public function test_the_stacking_reset_leaves_a_card_column_its_side_padding(): void {
		$css  = $this->css( self::CARD + array( 'sgsSummaryWrapsButton' => true, 'sgsStackBelow' => '1024px' ), 'checkout' );
		$tail = substr( $css, (int) strpos( $css, 'padding-left:0;padding-right:0;}}' ) );
		$this->assertStringContainsString( 'padding-right:24px;', $tail );
		$this->assertStringContainsString( 'padding-left:24px;', $tail );
		$this->assertStringNotContainsString( 'padding-top', $tail );

		$off = $this->css( self::CARD + array( 'sgsStackBelow' => '1024px' ), 'checkout' );
		$this->assertStringNotContainsString( '.sgs-x.sgs-x.sgs-x.sgs-x', $off );
	}
}
