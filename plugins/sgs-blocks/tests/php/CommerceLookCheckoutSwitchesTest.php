<?php
/**
 * The Checkout look's two switches (includes/woocommerce/commerce-look/cards.php::sgs_commerce_look_option_dot_css and
 * summary.php::sgs_commerce_look_summary_placement_css): the option cards' selector dot (`sgsOptionHideDot`) and where the
 * order summary sits once WooCommerce stacks the checkout (`sgsSummaryPlacement`). Both are off by default and print no CSS
 * then; each non-default value prints its rules on the selector rows of selectors.json under the scope class.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit tests/php/CommerceLookCheckoutSwitchesTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookCheckoutSwitchesTest extends TestCase {

	private const R3 = '.sgs-x.sgs-x.sgs-x';

	private const INPUT = 'label.wc-block-components-radio-control__option .wc-block-components-radio-control__input';

	private const ACTIONS = '.sgs-x .wc-block-components-sidebar-layout:not(.is-large) .wc-block-checkout__actions';

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * The writer's CSS for a block, run in a child process (its include files define functions the PHPUnit process must not load).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block = 'checkout' ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgssw' );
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

	public function test_default_prints_nothing_for_either_switch(): void {
		foreach ( array( 'checkout', 'cart' ) as $block ) {
			$css = $this->css( array(), $block );
			$this->assertStringNotContainsString( 'radio-control__input', $css, "$block: no dot rule by default" );
			$this->assertStringNotContainsString( 'reading-flow', $css, "$block: no summary placement by default" );
			$this->assertStringNotContainsString( 'order:1', $css, "$block: no reordering by default" );
		}
		$other = $this->css( array( 'sgsOptionBorderColour' => '#123456', 'sgsStackBelow' => '700px' ) );
		$this->assertStringNotContainsString( 'radio-control__input', $other, 'other option and layout settings never print the dot rule' );
		$this->assertStringNotContainsString( 'reading-flow', $other );
	}

	public function test_hiding_the_dot_stretches_the_input_over_the_card_and_removes_its_marks(): void {
		$css = $this->css( array( 'sgsOptionHideDot' => true ) );
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . '{position:absolute;inset:0;width:100%;height:100%;', $css );
		$this->assertStringContainsString( 'border:0;border-radius:inherit;background:transparent;cursor:pointer;}', $css );
		$this->assertStringContainsString( 'margin:0;transform:none;', $css, 'WooCommerce centres the input with a translate; left in place it lifts the stretched input off its card' );
		$this->assertStringContainsString(
			self::R3 . ' ' . self::INPUT . '::before,' . self::R3 . ' ' . self::INPUT . '::after{display:none;}',
			$css,
			'the circle and dot are the input\'s two pseudo-elements'
		);
	}

	public function test_hiding_the_dot_keeps_the_input_reachable_and_leaves_focus_to_the_focus_system(): void {
		$css = $this->css( array( 'sgsOptionHideDot' => true ) );
		$start = strpos( $css, self::R3 . ' ' . self::INPUT . '{' );
		$this->assertNotFalse( $start );
		$input_rule = substr( $css, $start, strpos( $css, '}', $start ) - $start + 1 );
		$this->assertDoesNotMatchRegularExpression( '/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|pointer-events\s*:\s*none/', $input_rule, 'the input stays focusable and operable' );
		$this->assertStringNotContainsString( 'outline', $css, 'a block never draws or suppresses its own outline' );
		$this->assertStringNotContainsString( ':focus', $css, 'no focus rule of its own' );
	}

	public function test_the_dot_switch_prints_only_for_true_and_only_on_the_checkout(): void {
		foreach ( array( false, 'false', 0, '', null, 'hidden' ) as $value ) {
			$this->assertStringNotContainsString( 'radio-control__input', $this->css( array( 'sgsOptionHideDot' => $value ) ), 'the value ' . var_export( $value, true ) . ' prints nothing' );
		}
		$this->assertStringNotContainsString( 'radio-control__input', $this->css( array( 'sgsOptionHideDot' => true ), 'cart' ), 'the Cart has no option cards' );
	}

	public function test_summary_after_stacks_the_actions_and_orders_the_summary_holder_last(): void {
		$css = $this->css( array( 'sgsSummaryPlacement' => 'after' ) );
		$this->assertStringContainsString( self::ACTIONS . '{display:contents;}', $css );
		$this->assertStringContainsString( '.wc-block-checkout__form:has(> .wc-block-checkout__actions){display:flex;flex-direction:column;reading-flow:flex-visual;}', $css );
		$this->assertStringContainsString( self::ACTIONS . ' > :has(.checkout-order-summary-block-fill-wrapper){order:1;}', $css );
	}

	public function test_summary_placement_is_keyed_to_woocommerces_own_stacked_state_not_a_pixel_breakpoint(): void {
		// The primary button's hover lift prints at every setting (its own media query and pixel fallback), so judge what the setting adds.
		$css = str_replace( $this->css( array() ), '', $this->css( array( 'sgsSummaryPlacement' => 'after' ) ) );
		$this->assertStringContainsString( ':not(.is-large)', $css );
		$this->assertStringNotContainsString( '@media', $css, 'no media query and so no pixel breakpoint' );
		$this->assertDoesNotMatchRegularExpression( '/\d+px/', $css, 'no pixel literal' );
	}

	public function test_summary_placement_prints_only_for_after_and_only_on_the_checkout(): void {
		foreach ( array( 'before', '', 'sideways', true, 1, null ) as $value ) {
			$css = $this->css( array( 'sgsSummaryPlacement' => $value ) );
			$this->assertStringNotContainsString( 'reading-flow', $css, 'the value ' . var_export( $value, true ) . ' prints nothing' );
			$this->assertStringNotContainsString( 'order:1', $css );
		}
		$this->assertStringNotContainsString( 'reading-flow', $this->css( array( 'sgsSummaryPlacement' => 'after' ), 'cart' ), 'the Cart has no Place order row' );
	}

	public function test_the_settings_and_selector_rows_are_declared(): void {
		$table = json_decode( (string) file_get_contents( $this->root() . 'includes/woocommerce/commerce-look/selectors.json' ), true )['rows'];
		foreach ( array( 'option_radio', 'option_radio_mark', 'actions_stacked', 'summary_fill_holder' ) as $row ) {
			$this->assertArrayHasKey( $row, $table );
			$this->assertArrayNotHasKey( 'cart', $table[ $row ], "$row applies to the Checkout only" );
			$this->assertNotSame( '', (string) $table[ $row ]['checkout'] );
			$this->assertStringNotContainsString( '(', str_replace( array( ':not(.is-large)', ':has(.checkout-order-summary-block-fill-wrapper)' ), '', $table[ $row ]['checkout'] ), "$row: no other functional pseudo-class (the table splits a row on commas)" );
		}
		$this->assertSame( 3, $table['option_radio']['root_repeat'], 'the dot rule out-ranks WooCommerce\'s three-class radio rules' );
		$this->assertSame( 'narrow', $table['actions_stacked']['needs']['viewport'] );
		$this->assertSame( 'narrow', $table['summary_fill_holder']['needs']['viewport'] );
		$registered = file_get_contents( $this->root() . 'includes/extension-attributes.generated.php' );
		$this->assertStringContainsString( "'sgsOptionHideDot' => array( 'type' => 'boolean' )", $registered );
		$this->assertStringContainsString( "'sgsSummaryPlacement' => array( 'type' => 'string' )", $registered );
		$scope = file_get_contents( $this->root() . 'includes/extension-attributes-scope.generated.php' );
		$this->assertStringContainsString( "'sgsOptionHideDot'", $scope );
		$this->assertStringContainsString( "'sgsSummaryPlacement'", $scope );
	}
}
