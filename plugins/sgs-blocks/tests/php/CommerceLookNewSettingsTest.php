<?php
/**
 * The Cart and Checkout look settings added for the shop pages (F-61): terms alignment, the error message under a
 * field, the basket summary title on narrow layouts, the stacking width, the totals line description and the shipping
 * method line, the checkout's quantity badge, the picture fit and the coupon panel that starts open. Each prints only
 * when set, on the row of selectors.json that names its part.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceLookNewSettingsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookNewSettingsTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * Runs PHP in a child process with the commerce look writer loaded (its include files define functions the PHPUnit
	 * process must not load).
	 *
	 * @param string $body PHP statements that echo the result.
	 */
	private function run_php( string $body ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgscl' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n" . $body
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/**
	 * The look CSS of a block with these settings, less the primary button's motion every block prints.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block ): string {
		$call = static fn( string $json ): string => 'echo \\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( $json, true ) . ', true ), ' . var_export( $block, true ) . ", 'sgs-x' );\n";
		$css  = $this->run_php( $call( (string) json_encode( $attrs ) ) );
		$base = $this->run_php( $call( '{}' ) );
		return str_replace( $base, '', $css );
	}

	public function test_terms_text_align(): void {
		$css = $this->css( array( 'sgsTermsTextAlign' => 'center' ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-block-checkout__terms,.sgs-x .wc-block-checkout__terms .wc-block-components-checkbox__label{text-align:center;}', $css );
	}

	public function test_error_message_type_and_colour(): void {
		$css = $this->css(
			array(
				'sgsErrorFontSize'     => 14,
				'sgsErrorFontSizeUnit' => 'px',
				'sgsErrorColour'       => '#b00020',
			),
			'checkout'
		);
		$this->assertStringContainsString( '.sgs-x .wc-block-components-validation-error,.sgs-x .wc-block-components-validation-error > p{font-size:14px;}', $css );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-validation-error,.sgs-x .wc-block-components-validation-error > p{color:#b00020;}', $css );
		$this->assertSame( 1, substr_count( $css, 'color:#b00020' ), 'the colour prints once, from its own column' );
	}

	public function test_summary_title_shown_on_narrow_layouts(): void {
		$css = $this->css( array( 'sgsSummaryTitleDisplay' => array( 'desktop' => 'block' ) ), 'cart' );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-components-sidebar .wc-block-cart__totals-title{display:block;}', $css );
		// Negative controls: a value the column does not list prints nothing; the checkout has no such row.
		$this->assertStringNotContainsString( 'display', $this->css( array( 'sgsSummaryTitleDisplay' => array( 'desktop' => 'flex' ) ), 'cart' ) );
		$this->assertStringNotContainsString( 'totals-title', $this->css( array( 'sgsSummaryTitleDisplay' => array( 'desktop' => 'block' ) ), 'checkout' ) );
	}

	public function test_stack_below_a_width(): void {
		$css = $this->css( array( 'sgsStackBelow' => '1024px' ), 'cart' );
		$this->assertStringContainsString( '@media (width < 1024px){.sgs-x.sgs-x.sgs-x .wc-block-components-sidebar-layout{flex-direction:column;}', $css );
		// MUST FAIL with the columns keyed on is-large: WooCommerce's script calls a 700px-wide block is-medium while its
		// container query still sizes the form 65%, so the stacked form kept 455px of 700 (EC-210/212).
		$this->assertStringContainsString( '.sgs-x.sgs-x.sgs-x .wc-block-components-sidebar-layout > .wc-block-components-main,.sgs-x.sgs-x.sgs-x .wc-block-components-sidebar-layout > .wc-block-components-sidebar{width:100%;max-width:none;flex:0 0 auto;padding-left:0;padding-right:0;}}', $css );
		$this->assertStringNotContainsString( 'is-large', $css, 'the stacking rule holds whatever width class WooCommerce gives the layout' );
		// It still out-ranks the column gap's form-column rule (scope plus is-large: four classes) when both are set.
		$both = $this->css( array( 'sgsStackBelow' => '1024px', 'sgsColumnGap' => array( 'desktop' => '40px' ) ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x.sgs-x.sgs-x .wc-block-components-sidebar-layout > .wc-block-components-main', $both );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-sidebar-layout.is-large > .wc-block-components-main', $both );
		// Negative controls: a percentage or junk is no media width.
		$this->assertSame( '', $this->css( array( 'sgsStackBelow' => '50%' ), 'cart' ) );
		$this->assertSame( '', $this->css( array( 'sgsStackBelow' => '1024px){body{display:none' ), 'cart' ) );
	}

	public function test_totals_description_and_shipping_via_line(): void {
		$css = $this->css(
			array(
				'sgsTotalsDescriptionColour' => '#3a2a22',
				'sgsShippingViaFontSize'     => 14,
				'sgsShippingViaFontSizeUnit' => 'px',
				'sgsShippingViaColour'       => '#3a2a22',
			),
			'cart'
		);
		$this->assertStringContainsString( '.sgs-x .wc-block-components-totals-item__description{color:#3a2a22;}', $css );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-components-totals-shipping .wc-block-components-totals-shipping__via{font-size:14px;}', $css );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-components-totals-shipping .wc-block-components-totals-shipping__via{color:#3a2a22;}', $css );
	}

	public function test_quantity_badge(): void {
		$css = $this->css(
			array(
				'sgsItemQuantityMinWidth'   => array( 'desktop' => '24px' ),
				'sgsItemQuantityMinHeight'  => array( 'desktop' => '24px' ),
				'sgsItemQuantityTop'        => array( 'desktop' => '-8px' ),
				'sgsItemQuantityRight'      => array( 'desktop' => '-8px' ),
				'sgsItemQuantityBackground' => '#3a2a22',
				'sgsItemQuantityTextColour' => '#fbf3dc',
			),
			'checkout'
		);
		$badge = '.sgs-x .wc-block-components-order-summary .wc-block-components-order-summary-item__quantity';
		foreach ( array( '{min-width:24px;}', '{min-height:24px;}', '{top:-8px;}', '{right:-8px;}', '{background-color:#3a2a22;}' ) as $decl ) {
			$this->assertStringContainsString( $badge . $decl, $css );
		}
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-components-order-summary .wc-block-components-order-summary-item__quantity span{color:#fbf3dc;}', $css );
		$this->assertStringNotContainsString( 'quantity', $this->css( array( 'sgsItemQuantityBackground' => '#3a2a22' ), 'cart' ), 'the cart has no badge' );
	}

	public function test_picture_fit(): void {
		$css = $this->css( array( 'sgsItemImageObjectFit' => array( 'desktop' => 'cover' ) ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-order-summary .wc-block-components-order-summary-item__image > img{object-fit:cover;}', $css );
		$this->assertStringNotContainsString( 'object-fit', $this->css( array( 'sgsItemImageObjectFit' => array( 'desktop' => 'url(x)' ) ), 'checkout' ) );
	}

	public function test_coupon_open_reaches_the_summary_script_only_when_set(): void {
		$out = $this->run_php(
			"echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsCouponOpen' => true ), '/bag/' ) ), \"\\n\";\n"
			. "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsItemShowBrand' => true ), '/bag/' ) ), \"\\n\";\n"
			. "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array(), '/bag/' ) );\n"
		);
		$lines = explode( "\n", trim( $out ) );
		$this->assertTrue( json_decode( $lines[0], true )['couponOpen'] ?? false, $out );
		$this->assertArrayNotHasKey( 'couponOpen', json_decode( $lines[1], true ), 'a block without the switch keeps its config' );
		$this->assertSame( array(), json_decode( $lines[2], true ) );
	}

	public function test_folded_bar_words_reach_the_summary_script_and_drop_the_chevron(): void {
		$words = array( 'sgsCheckoutStrings' => array( 'summaryShowLabel' => "Show order summary \u{25BE}" ) );
		$out   = $this->run_php(
			"echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsCheckoutStrings' => array( 'summaryShowLabel' => 'Show order', 'summaryHideLabel' => 'Hide order' ) ), '/bag/' ) ), \"\\n\";\n"
			. "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsCheckoutStrings' => array( 'summaryShowLabel' => 'Show order' ) ), '/bag/' ) ), \"\\n\";\n"
			. "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsCheckoutStrings' => array( 'summaryHideLabel' => 'Hide order' ) ), '/bag/' ) );\n"
		);
		$lines = explode( "\n", trim( $out ) );
		$this->assertSame( 'Show order', json_decode( $lines[0], true )['barShow'] ?? null, $out );
		$this->assertSame( 'Hide order', json_decode( $lines[0], true )['barHide'] ?? null, $out );
		$this->assertSame( 'Show order', json_decode( $lines[1], true )['barHide'] ?? null, 'the open bar keeps the closed words when it has none of its own' );
		$this->assertSame( array(), json_decode( $lines[2], true ), 'open words alone set nothing' );

		$icon = '.wc-block-components-checkout-order-summary__title-icon{display:none;}';
		$this->assertStringContainsString( $icon, $this->css( $words, 'checkout' ) );
		$this->assertStringNotContainsString( $icon, $this->css( array( 'sgsCheckoutStrings' => array( 'summaryShowLabel' => 'Show order summary' ) ), 'checkout' ), 'words without an arrow keep the chevron' );
		$this->assertStringNotContainsString( $icon, $this->css( $words, 'cart' ) );
	}

	public function test_email_example_address_is_held_back_under_a_floating_label(): void {
		$set = array( 'sgsCheckoutStrings' => array( 'emailPlaceholder' => 'you@example.com' ) );
		$out = $this->run_php( "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsCheckoutStrings' => array( 'emailPlaceholder' => 'you@example.com' ) ), '/bag/' ) );\n" );
		$this->assertSame( 'you@example.com', json_decode( trim( $out ), true )['emailPlaceholder'] ?? null, $out );
		$hold = 'input#email::placeholder{color:transparent;}';
		$this->assertStringContainsString( $hold, $this->css( $set, 'checkout' ) );
		$this->assertStringNotContainsString( $hold, $this->css( $set + array( 'sgsFieldLabelPosition' => 'above' ), 'checkout' ), 'a label above its box leaves the box free' );
		$this->assertStringNotContainsString( $hold, $this->css( array(), 'checkout' ) );
	}

	public function test_sign_in_words_below_the_contact_step(): void {
		$set = array(
			'sgsLoginPromptPlacement'       => 'below',
			'sgsCheckoutStrings'            => array( 'loginPrefix' => 'Already have an account? ' ),
			'sgsStepHeadingContainerMargin' => array( 'desktop' => array( 'top' => '-10px' ) ),
		);
		$css = $this->css( $set, 'checkout' );
		$this->assertStringContainsString( ':has(.sgs-checkout-login-line) .wc-block-checkout__login-prompt{display:none;}', $css );
		$this->assertStringNotContainsString( 'float:right', $css );
		$this->assertStringNotContainsString( 'wrap-reverse', $css, 'the lifted title rule is for words on the heading row' );
		unset( $set['sgsLoginPromptPlacement'] );
		$this->assertStringNotContainsString( 'sgs-checkout-login-line{', $this->css( $set, 'checkout' ) );

		$out    = $this->run_php( "echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( array( 'sgsLoginPromptPlacement' => 'below' ), '/bag/' ) );\n" );
		$config = json_decode( $out, true );
		$this->assertSame( 'below', $config['loginPlacement'] ?? null, $out );
	}

	public function test_sign_in_words_beside_a_lifted_title_read_as_one_run_of_text(): void {
		$set = array(
			'sgsCheckoutStrings'            => array( 'loginPrefix' => 'Already have an account? ' ),
			'sgsStepHeadingContainerMargin' => array( 'desktop' => array( 'top' => '-36px', 'bottom' => '20px' ) ),
			'sgsFieldInStepMargin'          => array( 'desktop' => array( 'bottom' => '14px' ) ),
		);
		$css = $this->css( $set, 'checkout' );
		$this->assertStringContainsString( '{display:block;text-align:start;}', $css );
		$this->assertStringContainsString( '{display:inline;float:none;margin:0;max-width:none;}', $css );
		$this->assertMatchesRegularExpression( '/\.wc-block-checkout__contact-fields \.wc-block-components-checkout-step__heading-container\{margin-bottom:14px;\}/', $css );
		$this->assertStringNotContainsString( 'wrap-reverse', $css );

		$config = static function ( self $test, array $attrs ): array {
			return (array) json_decode( $test->run_php( 'echo json_encode( \\SGS\\Blocks\\sgs_commerce_look_summary_extras( ' . var_export( $attrs, true ) . ", '/bag/' ) );\n" ), true );
		};
		$this->assertTrue( $config( $this, $set )['loginRunning'] ?? false );

		// A title that is not lifted keeps WooCommerce's own heading row.
		$set['sgsStepHeadingContainerMargin'] = array( 'desktop' => array( 'top' => '0px', 'bottom' => '20px' ) );
		$this->assertStringNotContainsString( '{display:block;text-align:start;}', $this->css( $set, 'checkout' ) );
		$this->assertArrayNotHasKey( 'loginRunning', $config( $this, $set ) );
	}

	public function test_a_set_field_gap_is_the_whole_space_under_a_label_above(): void {
		$set = array(
			'sgsFieldLabelPosition' => 'above',
			'sgsFieldWrapGap'       => array( 'desktop' => '6px' ),
		);
		$css = $this->css( $set, 'checkout' );
		$this->assertMatchesRegularExpression( '/margin-bottom:0\.4em;\}.*\{margin-bottom:0;\}/s', $css );
		unset( $set['sgsFieldWrapGap'] );
		$this->assertStringNotContainsString( '{margin-bottom:0;}', $this->css( $set, 'checkout' ) );
		// A floating label is WooCommerce's own: the gap changes nothing about it.
		$this->assertStringNotContainsString( '{margin-bottom:0;}', $this->css( array( 'sgsFieldWrapGap' => array( 'desktop' => '6px' ) ), 'checkout' ) );
	}

	public function test_the_empty_line_under_a_totals_row_goes_only_when_asked(): void {
		foreach ( array( 'checkout', 'cart' ) as $block ) {
			$css = $this->css( array( 'sgsTotalsHideEmptyLine' => true ), $block );
			$this->assertStringContainsString( '.wc-block-components-totals-item__description:empty{display:none;}', $css, $block );
			$this->assertStringNotContainsString( 'totals-item__description:empty', $this->css( array(), $block ), $block );
		}
	}

	public function test_a_lifted_step_title_takes_the_card_colour_below_the_line(): void {
		$set = array(
			'sgsStepTitleBackground'        => '#fbf3dc',
			'sgsStepBackground'             => '#fffaf0',
			'sgsStepHeadingContainerMargin' => array( 'desktop' => array( 'top' => '-15px' ) ),
		);
		$this->assertStringContainsString( 'background-image:linear-gradient(#fbf3dc 50%,#fffaf0 50%);', $this->css( $set, 'checkout' ) );
		$set['sgsStepHeadingContainerMargin'] = array( 'desktop' => array( 'top' => '4px' ) );
		$this->assertStringNotContainsString( 'linear-gradient', $this->css( $set, 'checkout' ) );
		unset( $set['sgsStepBackground'] );
		$set['sgsStepHeadingContainerMargin'] = array( 'desktop' => array( 'top' => '-15px' ) );
		$this->assertStringNotContainsString( 'linear-gradient', $this->css( $set, 'checkout' ) );
	}

	public function test_the_count_badge_is_clipped_not_removed(): void {
		$css = $this->css( array( 'sgsItemHideQuantityBadge' => true ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-order-summary .wc-block-components-order-summary-item__quantity{clip-path:inset(50%);}', $css );
		$this->assertStringNotContainsString( 'display:none', $css );
	}

	public function test_the_settings_are_declared_with_a_control(): void {
		// WordPress drops an attribute the editor does not declare, so each must be in the attribute lists and the roster.
		$js     = (string) file_get_contents( $this->root() . 'src/blocks/extensions/commerce-look/attributes.js' )
			. (string) file_get_contents( $this->root() . 'src/blocks/extensions/commerce-look/attributes-table.generated.js' );
		$roster = (string) file_get_contents( $this->root() . 'src/blocks/extensions/extension-roster.json' );
		$names  = array( 'sgsTermsTextAlign', 'sgsStackBelow', 'sgsCouponOpen', 'sgsErrorFontSize', 'sgsErrorColour', 'sgsSummaryTitleDisplay', 'sgsTotalsDescriptionColour', 'sgsShippingViaColour', 'sgsItemQuantityBackground', 'sgsItemQuantityTop', 'sgsItemQuantityTextColour', 'sgsItemImageObjectFit' );
		foreach ( $names as $name ) {
			$this->assertMatchesRegularExpression( '/\t' . $name . ': \{ type: /', $js, "{$name} is not declared" );
			$this->assertStringContainsString( '"' . $name . '": {', $roster, "{$name} is not in the roster" );
		}
		$panels = (string) file_get_contents( $this->root() . 'src/blocks/extensions/commerce-look/panels.js' );
		$this->assertStringContainsString( 'prefix="sgsTerms" showTextAlign', $panels, 'the terms text offers an alignment row' );
		$this->assertStringContainsString( 'sgsStackBelow: next', $panels );
		$this->assertStringContainsString( 'sgsCouponOpen: next', $panels );
		$this->assertStringContainsString( "case 'colour':", (string) file_get_contents( $this->root() . 'src/blocks/extensions/commerce-look/table-panels.js' ), 'a colour column draws a control' );
	}

	public function test_none_of_it_prints_unset(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$this->assertSame( '', $this->css( array( 'sgsItemHideHeader' => false ), $block ) );
		}
	}

	public function test_box_words_opacity_beats_the_faded_label_drawn_as_placeholder(): void {
		$css = $this->css(
			array(
				'sgsCheckoutStrings'          => array( 'couponPlaceholder' => 'Discount code' ),
				'sgsCouponPlaceholderOpacity' => array( 'desktop' => '1' ),
			),
			'checkout'
		);
		$this->assertStringContainsString( ':has(> input[value=""])) label', $css, 'a focused empty box keeps its words inside it, so the rule reaches it by its empty value too' );
		// The faded rule repeats the scope four times; the set opacity repeats it as often and prints after it.
		$this->assertMatchesRegularExpression( '/opacity:0\.75;\}.*(\.sgs-x){4} [^{}]*:not\(\.is-active\)[^{}]*label[^{}]*\{opacity:1;\}/s', $css );
	}
}
