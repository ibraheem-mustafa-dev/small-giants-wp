<?php
/**
 * Cart and Checkout look table: the order summary's row gap paints the box that holds the rows, the summary bar's border
 * covers its open state, a delivery option's price can sit halfway down the option, every row that takes text settings
 * takes a colour, the words of a delivery option's description outrank the row for every option's description, and the
 * totals footer line takes a space.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceLookRecloneParts
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookReclonePartsTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * Run one writer expression in a child process (its include files define functions the PHPUnit process must not load).
	 *
	 * @param string $expression PHP expression that returns a string, run after the writer is loaded.
	 */
	private function run_php( string $expression ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgsct' );
		// The theme's font families are not loaded here: two stand in so a family slug resolves to its custom property.
		$families = "if ( ! function_exists( 'wp_get_global_settings' ) ) { function wp_get_global_settings() { return array( array( array( 'slug' => 'heading' ), array( 'slug' => 'body' ) ) ); } }
";
		file_put_contents(
			$script,
			"<?php
define( 'ABSPATH', " . var_export( $root, true ) . " );
define( 'SGS_BLOCKS_PATH', ABSPATH );
"
			. $families . "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';
"
			. 'echo ' . $expression . ';
'
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' -d display_errors=0 ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/**
	 * The writer's CSS for the attributes.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block = 'checkout' ): string {
		return $this->run_php( '\\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), ' . var_export( $block, true ) . ", 'sgs-x' )" );
	}

	/**
	 * The selector lists whose rule body holds the declaration.
	 *
	 * @param string $css  CSS text.
	 * @param string $decl Declaration, such as `gap:14px`.
	 * @return string[]
	 */
	private function selectors_of( string $css, string $decl ): array {
		preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$out = array();
		foreach ( $rules as $rule ) {
			if ( in_array( $decl, explode( ';', $rule[2] ), true ) ) {
				$out[] = trim( $rule[1] );
			}
		}
		return $out;
	}

	public function test_the_summary_gap_paints_the_box_holding_the_rows(): void {
		$gap  = array( 'sgsSummaryGap' => array( 'desktop' => '14px' ) );
		$list = implode( ',', $this->selectors_of( $this->css( $gap ), 'gap:14px' ) );
		$this->assertStringContainsString( '.wc-block-components-checkout-order-summary__content', $list );
		$this->assertStringContainsString( '.checkout-order-summary-block-fill', $list );
		$this->assertStringNotContainsString( '.wp-block-woocommerce-checkout-order-summary-block', $list );
		// The basket draws its rows straight in the block, so there the block is that box.
		$cart = implode( ',', $this->selectors_of( $this->css( $gap, 'cart' ), 'gap:14px' ) );
		$this->assertStringContainsString( '.wp-block-woocommerce-cart-order-summary-block', $cart );
	}

	public function test_the_summary_bar_border_covers_its_open_state(): void {
		$css = $this->css(
			array(
				'sgsBarBorderStyle' => 'solid',
				'sgsBarBorderWidth' => array(
					'mobile' => array(
						'top'    => '2px',
						'right'  => '2px',
						'bottom' => '2px',
						'left'   => '2px',
					),
				),
			)
		);
		$this->assertStringContainsString( '.wc-block-components-checkout-order-summary__title.is-open', $css );
	}

	public function test_a_price_in_the_middle_spans_the_name_and_description(): void {
		$css = $this->css( array( 'sgsRadioOptionLayoutPricePosition' => array( 'desktop' => 'center' ) ) );
		$this->assertStringContainsString( 'display:grid', $css );
		$this->assertStringContainsString( 'grid-row:1 / span 2', $css );
		$this->assertStringContainsString( ':has(.wc-block-components-radio-control__secondary-label)', $css );
		// A narrower device set back to the top takes the grid away again.
		$back = $this->css(
			array(
				'sgsRadioOptionLayoutPricePosition' => array(
					'desktop' => 'center',
					'mobile'  => 'start',
				),
			)
		);
		$this->assertMatchesRegularExpression( '/@media[^{]+\{[^{}]+\{display:flex;?\}/', $back );
		// Unset, at the top everywhere, or a word the column does not list: nothing prints.
		foreach ( array( array(), array( 'desktop' => 'start' ), array( 'desktop' => 'x;}body{' ) ) as $value ) {
			$this->assertStringNotContainsString( 'grid', $this->css( array( 'sgsRadioOptionLayoutPricePosition' => $value ) ) );
		}
	}

	public function test_every_row_with_text_settings_takes_a_colour(): void {
		$rows    = json_decode( (string) file_get_contents( $this->root() . 'includes/woocommerce/commerce-look/selectors.json' ), true )['rows'];
		$missing = array();
		foreach ( $rows as $id => $row ) {
			// A part whose words have a row of their own (`<id>_text`) takes its colour there.
			$words = $rows[ $id . '_text' ]['columns'] ?? array();
			if ( in_array( 'text', $row['columns'] ?? array(), true ) && ! in_array( 'colour', array_merge( $row['columns'], $words ), true ) ) {
				$missing[] = $id;
			}
		}
		$this->assertSame( array(), $missing );
	}

	public function test_a_delivery_description_colour_outranks_the_colour_for_every_option(): void {
		$css      = $this->css(
			array(
				'sgsShippingDescriptionColour' => '#5e4a3d',
				'sgsRadioDescriptionsColour'   => '#3a2a22',
			)
		);
		$delivery = $this->selectors_of( $css, 'color:#5e4a3d' );
		$every    = $this->selectors_of( $css, 'color:#3a2a22' );
		$this->assertNotEmpty( $delivery );
		$this->assertNotEmpty( $every );
		$this->assertGreaterThan( substr_count( explode( ',', $every[0] )[0], '.sgs-x' ), substr_count( explode( ',', $delivery[0] )[0], '.sgs-x' ) );
	}

	public function test_the_total_rows_space_sits_above_the_line_its_wrapper_draws(): void {
		$css = $this->css( array( 'sgsTotalsFooterItemMargin' => array( 'desktop' => array( 'top' => '4px' ) ) ) );
		$this->assertStringContainsString( '.wc-block-components-totals-wrapper:has(.wc-block-components-totals-footer-item)', implode( ',', $this->selectors_of( $css, 'margin-top:4px' ) ) );
		$line = $this->css( array( 'sgsTotalDivider' => array( 'desktop' => array( 'width' => '1px', 'style' => 'solid' ) ) ) );
		$this->assertStringContainsString( '.wc-block-components-totals-wrapper:has(.wc-block-components-totals-footer-item)', $line, 'the wrapper that draws the line' );
	}

	public function test_the_delivery_step_space_is_printed_after_the_rule_for_all_steps(): void {
		$css  = $this->css(
			array(
				'sgsStepMargin'  => array( 'desktop' => array( 'bottom' => '40px' ) ),
				'sgsDeliveryGap' => array( 'desktop' => '12px' ),
			)
		);
		$all  = strpos( $css, '40px' );
		$step = strpos( $css, 'margin-bottom:12px' );
		$this->assertNotFalse( $all );
		$this->assertNotFalse( $step );
		$this->assertGreaterThan( $all, $step );
	}
}
