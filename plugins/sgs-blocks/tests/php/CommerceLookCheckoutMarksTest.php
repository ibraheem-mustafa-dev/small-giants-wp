<?php
/**
 * The Checkout look's three marks (includes/woocommerce/commerce-look/cards.php::sgs_commerce_look_step_connector_css,
 * step-title.php::sgs_commerce_look_step_title_hug_css, cards.php::sgs_commerce_look_radio_checked_css, and the `step_connector`, `option_radio`
 * and `step_title` rows of selectors.json): the line WooCommerce draws down the left of numbered steps (`sgsStepConnector`,
 * `sgsStepConnectorColour`), the radio circle's size, border and chosen fill (`sgsRadioIndicator*`), and the step title's
 * fill and padding so it can sit on the step box's border (`sgsStepTitleBackground`, `sgsStepTitlePadding`), and where the
 * step number sits, whether it ends in a dot and its colour (::sgs_commerce_look_step_number_css, `numbered_step_title`,
 * `sgsStepNumberPlacement`, `sgsStepNumberHideDot`, `sgsStepNumberColour`). Every one is
 * unset by default and prints nothing then.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit tests/php/CommerceLookCheckoutMarksTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookCheckoutMarksTest extends TestCase {

	private const R1 = '.sgs-x';

	private const R3 = '.sgs-x.sgs-x.sgs-x';

	private const FORM = '.wc-block-checkout__form--with-step-numbers .wc-block-components-checkout-step--with-step-number';

	private const INPUT = 'label.wc-block-components-radio-control__option .wc-block-components-radio-control__input';

	private const TITLE = '.wc-block-components-checkout-step__title';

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
		$script = tempnam( sys_get_temp_dir(), 'sgsmk' );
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

	private function connector_list( string $lead ): string {
		return $lead . ' ' . self::FORM . ' .wc-block-components-checkout-step__content::before,'
			. $lead . ' ' . self::FORM . ' .wc-block-components-checkout-step__description::before';
	}

	/** What a setting adds to the block's output when nothing is set (the primary button's hover lift prints always). */
	private function added( array $attrs, string $block = 'checkout' ): string {
		return str_replace( $this->css( array(), $block ), '', $this->css( $attrs, $block ) );
	}

	public function test_unset_prints_nothing_for_every_mark(): void {
		foreach ( array( 'checkout', 'cart' ) as $block ) {
			$css = $this->css( array(), $block );
			$this->assertStringNotContainsString( 'step-number', $css, "$block: no connector rule by default" );
			$this->assertStringNotContainsString( 'radio-control__input', $css, "$block: no radio rule by default" );
			$this->assertStringNotContainsString( 'checkout-step__title', $css, "$block: no title rule by default" );
			$this->assertStringNotContainsString( 'fit-content', $css );
		}
		$other = $this->css( array( 'sgsStepBackground' => '#123456', 'sgsOptionBorderColour' => '#654321', 'sgsStepTitleGap' => array( 'desktop' => '4px' ) ) );
		$this->assertStringNotContainsString( 'step-number', $other, 'other step and option settings never print the connector rule' );
		$this->assertStringNotContainsString( 'radio-control__input', $other );
		$this->assertStringNotContainsString( 'fit-content', $other, 'a title with no fill is not shrunk' );
	}

	public function test_a_hidden_connector_removes_the_line_on_both_of_woocommerces_pseudo_elements(): void {
		$css = $this->css( array( 'sgsStepConnector' => 'hidden' ) );
		$this->assertStringContainsString( $this->connector_list( self::R3 ) . '{display:none;}', $css );
	}

	public function test_the_connector_colour_paints_the_lines_left_edge_and_leaves_the_line_shown(): void {
		$css = $this->css( array( 'sgsStepConnectorColour' => '#123456' ) );
		$this->assertStringContainsString( $this->connector_list( self::R3 ) . '{border-left-color:#123456;}', $css );
		$this->assertStringNotContainsString( 'display:none', $this->added( array( 'sgsStepConnectorColour' => '#123456' ) ) );
	}

	public function test_the_connector_prints_only_for_the_value_hidden_and_only_on_the_checkout(): void {
		foreach ( array( 'shown', '', 'sideways', true, 1, null ) as $value ) {
			$this->assertStringNotContainsString( 'step-number', $this->css( array( 'sgsStepConnector' => $value ) ), 'the value ' . var_export( $value, true ) . ' prints nothing' );
		}
		$this->assertStringNotContainsString( 'step-number', $this->css( array( 'sgsStepConnector' => 'hidden', 'sgsStepConnectorColour' => '#123456' ), 'cart' ), 'the Cart has no numbered steps' );
	}

	public function test_the_radio_circle_takes_size_and_border_on_the_input_under_three_scope_classes(): void {
		$css = $this->css(
			array(
				'sgsRadioIndicatorWidth'  => array( 'desktop' => '22px' ),
				'sgsRadioIndicatorHeight' => array( 'desktop' => '22px' ),
				'sgsRadioIndicatorBorder' => array( 'desktop' => array( 'width' => '2px', 'style' => 'solid', 'colour' => '#3a2a22' ) ),
			)
		);
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . '{width:22px;}', $css );
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . '{height:22px;}', $css );
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . '{border-width:2px;border-style:solid;border-color:#3a2a22;}', $css );
	}

	public function test_the_chosen_fill_paints_the_whole_circle_and_its_dot_so_the_chosen_circle_is_solid(): void {
		$css = $this->css( array( 'sgsRadioIndicatorCheckedFill' => '#3a2a22' ) );
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . ':checked{background-color:#3a2a22;}', $css );
		$this->assertStringContainsString( self::R3 . ' ' . self::INPUT . ':checked::before{background:#3a2a22;}', $css );
		$this->assertStringNotContainsString( ' ' . self::INPUT . '{background', $css, 'the unchosen circle keeps WooCommerce\'s own fill' );
		$this->assertStringNotContainsString( 'radio-control__input', $this->css( array( 'sgsRadioIndicatorCheckedFill' => '#3a2a22' ), 'cart' ), 'the Cart has no option cards' );
	}

	public function test_hiding_the_dot_wins_over_the_circle_settings(): void {
		$css = $this->css(
			array(
				'sgsOptionHideDot'             => true,
				'sgsRadioIndicatorWidth'       => array( 'desktop' => '22px' ),
				'sgsRadioIndicatorBorder'      => array( 'desktop' => array( 'width' => '2px' ) ),
				'sgsRadioIndicatorCheckedFill' => '#3a2a22',
			)
		);
		$this->assertStringContainsString( 'position:absolute;inset:0;width:100%;height:100%;', $css, 'the stretched input is still printed' );
		$this->assertStringNotContainsString( '{width:22px;}', $css, 'no width that would shrink the stretched input' );
		$this->assertStringNotContainsString( 'border-width:2px', $css );
		$this->assertStringNotContainsString( ':checked', $css );
	}

	public function test_a_step_title_fill_hugs_the_words_and_takes_its_padding(): void {
		$css = $this->css(
			array(
				'sgsStepTitleBackground' => '#fcebbe',
				'sgsStepTitlePadding'    => array( 'desktop' => array( 'top' => '0', 'right' => '8px', 'bottom' => '0', 'left' => '8px' ) ),
			)
		);
		$this->assertStringContainsString( self::R1 . ' ' . self::TITLE . '{background-color:#fcebbe;}', $css );
		$this->assertStringContainsString( self::R1 . ' ' . self::TITLE . '{width:fit-content;}', $css, 'WooCommerce\'s title is as wide as its row; a fill that wide would cover the border it should sit on' );
		$this->assertStringContainsString( 'padding', $css );
		$this->assertStringContainsString( '8px', $css );
	}

	public function test_a_step_title_padding_alone_does_not_shrink_the_title(): void {
		$css = $this->css( array( 'sgsStepTitlePadding' => array( 'desktop' => array( 'top' => '0', 'right' => '8px', 'bottom' => '0', 'left' => '8px' ) ) ) );
		$this->assertStringContainsString( 'checkout-step__title', $css );
		$this->assertStringNotContainsString( 'fit-content', $css );
	}

	public function test_an_inline_number_sits_in_the_title_row_at_every_width(): void {
		$title = self::R3 . ' ' . self::FORM . ' ' . self::TITLE;
		$css   = $this->added( array( 'sgsStepNumberPlacement' => 'inline' ) );
		$this->assertStringContainsString( $title . '{display:flex;align-items:center;}', $css, 'the title becomes the row the gap spaces' );
		$this->assertStringContainsString( $title . '::before{position:static;left:auto;right:auto;top:auto;transform:none;}', $css, 'the number leaves its hanging place' );
		$this->assertStringNotContainsString( 'content:', $css, 'the dot stays unless it is hidden' );
	}

	public function test_a_hidden_dot_draws_the_bare_number_wherever_it_sits(): void {
		$number = self::R3 . ' ' . self::FORM . ' ' . self::TITLE . '::before';
		$css    = $this->added( array( 'sgsStepNumberHideDot' => true ) );
		$this->assertSame( $number . '{content:counter(checkout-step);content:counter(checkout-step)/"";}', $css, 'only the number, at WooCommerce\'s placement' );
		$both = $this->added( array( 'sgsStepNumberPlacement' => 'inline', 'sgsStepNumberHideDot' => true ) );
		$this->assertStringContainsString( 'position:static', $both );
		$this->assertStringContainsString( 'content:counter(checkout-step);', $both );
	}

	public function test_the_step_number_prints_only_for_its_values_and_only_on_the_checkout(): void {
		foreach ( array( 'beside', '', 'sideways', true, 1, null ) as $value ) {
			$this->assertSame( '', $this->added( array( 'sgsStepNumberPlacement' => $value ) ), 'the placement ' . var_export( $value, true ) . ' prints nothing' );
		}
		foreach ( array( false, 'true', 1, null ) as $value ) {
			$this->assertSame( '', $this->added( array( 'sgsStepNumberHideDot' => $value ) ), 'the dot switch ' . var_export( $value, true ) . ' prints nothing' );
		}
		$this->assertStringNotContainsString( 'counter(checkout-step)', $this->css( array( 'sgsStepNumberPlacement' => 'inline', 'sgsStepNumberHideDot' => true ), 'cart' ), 'the Cart has no numbered steps' );
		$this->assertStringNotContainsString( 'checkout-step__title', $this->css( array( 'sgsStepNumberPlacement' => 'inline' ), 'cart' ) );
	}

	public function test_the_step_number_colour_paints_the_number(): void {
		$css = $this->added( array( 'sgsStepNumberColour' => '#6f6152' ) );
		$this->assertStringContainsString( '.wc-block-components-checkout-step--with-step-number .wc-block-components-checkout-step__title::before{color:#6f6152', $css );
	}

	public function test_the_settings_rows_and_registrations_are_declared(): void {
		$table = json_decode( (string) file_get_contents( $this->root() . 'includes/woocommerce/commerce-look/selectors.json' ), true )['rows'];
		$this->assertArrayHasKey( 'step_connector', $table );
		$this->assertArrayNotHasKey( 'cart', $table['step_connector'], 'numbered steps are the Checkout only' );
		$this->assertSame( 3, $table['step_connector']['root_repeat'], 'out-ranks WooCommerce\'s dark-controls rule' );
		$this->assertFalse( $table['step_connector']['probe'], 'a pseudo-element never matches a query' );
		$this->assertSame( 'sgsRadioIndicator', $table['option_radio']['prefix'] );
		$this->assertSame( 'option-mark', $table['option_radio']['element'], 'the part the draft\'s mark locator finds' );
		$this->assertSame( array( 'width', 'height', 'border' ), $table['option_radio']['columns'] );
		$this->assertContains( 'fill', $table['step_title']['columns'] );
		$this->assertContains( 'padding', $table['step_title']['columns'] );
		$registered = file_get_contents( $this->root() . 'includes/extension-attributes.generated.php' );
		foreach ( array( 'sgsStepConnector' => 'string', 'sgsStepConnectorColour' => 'string', 'sgsRadioIndicatorCheckedFill' => 'string', 'sgsRadioIndicatorBorder' => 'object', 'sgsRadioIndicatorWidth' => 'object', 'sgsRadioIndicatorHeight' => 'object', 'sgsStepTitleBackground' => 'string', 'sgsStepTitlePadding' => 'object', 'sgsStepNumberPlacement' => 'string', 'sgsStepNumberHideDot' => 'boolean', 'sgsStepNumberColour' => 'string' ) as $name => $type ) {
			$this->assertStringContainsString( "'$name' => array( 'type' => '$type' )", $registered, "$name is registered on the server" );
		}
		$scope = file_get_contents( $this->root() . 'includes/extension-attributes-scope.generated.php' );
		foreach ( array( 'sgsStepConnector', 'sgsStepConnectorColour', 'sgsRadioIndicatorCheckedFill', 'sgsStepTitleBackground', 'sgsStepNumberPlacement', 'sgsStepNumberHideDot', 'sgsStepNumberColour' ) as $name ) {
			$this->assertStringContainsString( "'$name'", $scope );
		}
	}
}
