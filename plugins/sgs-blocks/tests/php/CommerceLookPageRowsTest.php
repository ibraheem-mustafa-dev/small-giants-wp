<?php
/**
 * The Cart and Checkout page fixes (F-60): the item card's settings out-rank WooCommerce's narrow-block rules, its
 * narrow grid keeps the line total inside the card, the summary that wraps the button drops the theme's inner card, an
 * empty totals wrapper takes no padding, a select with its label above keeps its arrow on the select, and the gift
 * step's title is laid out inside its card (includes/woocommerce/commerce-look/, src/blocks/gift-order/style.css).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceLookPageRowsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookPageRowsTest extends TestCase {

	private const R4 = '.sgs-x.sgs-x.sgs-x.sgs-x';

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * The writer's CSS for a block, run in a child process (its include files define functions the PHPUnit process
	 * must not load).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgscl' );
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

	/**
	 * A four-side box for every device key given.
	 *
	 * @param string $v Side value.
	 * @return array<string, array<string, string>>
	 */
	private function box( string $v ): array {
		return array(
			'desktop' => array(
				'top'    => $v,
				'right'  => $v,
				'bottom' => $v,
				'left'   => $v,
			),
		);
	}

	public function test_item_card_settings_out_rank_the_narrow_rules(): void {
		$css = $this->css(
			array(
				'sgsItemBackground' => '#ffffff',
				'sgsItemPadding'    => $this->box( '14px' ),
			),
			'cart'
		);
		// WooCommerce's narrow rule for the row's bottom line is (0,5,1); the card's rules now lead with the scope class four times and the table (0,6,1).
		$this->assertStringContainsString( self::R4 . ' table.wc-block-cart-items .wc-block-cart-items__row{background-color:#ffffff;}', $css );
		$this->assertStringContainsString( self::R4 . ' table.wc-block-cart-items .wc-block-cart-items__row{padding-top:14px;padding-right:14px', $css );
		$this->assertStringNotContainsString( '.sgs-x .wc-block-cart-items__row{', $css, 'the weak selector is gone' );
	}

	public function test_narrow_item_grid_keeps_the_total_inside_the_card(): void {
		$narrow = self::R4 . ' .wc-block-components-sidebar-layout:not(.is-large) table.wc-block-cart-items .wc-block-cart-items__row';
		$css    = $this->css( array( 'sgsItemBackground' => '#ffffff' ), 'cart' );
		$this->assertStringContainsString( $narrow . '{grid-template-columns:80px minmax(0,1fr) 0 auto;}', $css );
		$thumb = $this->css(
			array(
				'sgsItemBackground' => '#ffffff',
				'sgsItemThumbSize'  => array( 'desktop' => '72px' ),
			),
			'cart'
		);
		$this->assertStringContainsString( $narrow . '{grid-template-columns:auto minmax(0,1fr) 0 auto;}', $thumb, 'a set thumbnail size sizes the picture column' );
		// Negative controls: no card setting, and the checkout, print no grid.
		$this->assertStringNotContainsString( 'grid-template-columns', $this->css( array( 'sgsItemHideHeader' => true ), 'cart' ) );
		$this->assertStringNotContainsString( 'grid-template-columns', $this->css( array( 'sgsItemBackground' => '#ffffff' ), 'checkout' ) );
	}

	public function test_a_summary_that_wraps_its_column_drops_the_inner_card(): void {
		$inner = '.sgs-x .wc-block-cart__sidebar .wp-block-woocommerce-cart-order-summary-block{background:transparent;border:0;border-radius:0;padding:0;}';
		$this->assertStringContainsString(
			$inner,
			$this->css(
				array(
					'sgsSummaryWrapsButton' => true,
					'sgsSummaryBackground'  => '#ffffff',
				),
				'cart'
			)
		);
		// The checkout's switch drops the card inside its totals column the same way.
		$this->assertStringContainsString(
			'.sgs-x .wc-block-checkout__sidebar .wp-block-woocommerce-checkout-order-summary-block{background:transparent;border:0;border-radius:0;padding:0;}',
			$this->css(
				array(
					'sgsSummaryWrapsButton' => true,
					'sgsSummaryBackground'  => '#ffffff',
				),
				'checkout'
			)
		);
		// Negative controls: without the switch the summary block keeps its own card, on the cart and on the checkout.
		$this->assertStringNotContainsString( 'background:transparent', $this->css( array( 'sgsSummaryBackground' => '#ffffff' ), 'cart' ) );
		$this->assertStringNotContainsString( 'background:transparent', $this->css( array( 'sgsSummaryBackground' => '#ffffff' ), 'checkout' ) );
	}

	public function test_an_empty_totals_wrapper_takes_no_padding(): void {
		$css = $this->css( array( 'sgsTotalsWrapperPadding' => $this->box( '8px' ) ), 'checkout' );
		$this->assertStringContainsString( ':not(:has(.wc-block-components-totals-footer-item)):not(:empty):not(:has(> :only-child:empty)){padding-top:8px', $css );
	}

	public function test_a_select_with_its_label_above_keeps_its_arrow_on_the_select(): void {
		$css = $this->css(
			array(
				'sgsFieldLabelPosition' => 'above',
				'sgsFieldColour'        => '#222222',
			),
			'checkout'
		);
		$this->assertStringContainsString( '.sgs-x .wc-blocks-components-select .wc-blocks-components-select__container{display:grid;grid-template-columns:minmax(0,1fr);background:none;}', $css );
		// The field's white moves from the box, which also holds the label, to the select; the fill setting replaces it there.
		$this->assertStringContainsString( '.sgs-x .wc-blocks-components-select__select{grid-row:2;grid-column:1;background-color:#fff;}', $css );
		$filled = $this->css( array( 'sgsFieldLabelPosition' => 'above', 'sgsFieldBackground' => '#eeeeee' ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-blocks-components-select__select{grid-row:2;grid-column:1;}', $filled );
		$this->assertStringContainsString( '.sgs-x .wc-blocks-components-select .wc-blocks-components-select__label{grid-row:1;grid-column:1;}', $css );
		$this->assertStringContainsString( '.sgs-x .wc-blocks-components-select .wc-blocks-components-select__expand{grid-row:2;grid-column:1;}', $css );
		$this->assertStringContainsString( '.sgs-x.sgs-x.sgs-x .wc-blocks-components-select__select{padding-inline-end:40px;}', $css, 'the room out-ranks the focused select rule (0,3,0)' );
		preg_match_all( '/:focus\{([^}]*)\}/', $css, $focused );
		$this->assertSame( array( 'color:#222222;' ), $focused[1], 'the box being typed in keeps its text colour only; the ring is the focus system\'s' );
		// Negative control: the floating label (WooCommerce's own) prints none of it.
		$floating = $this->css(
			array(
				'sgsFieldLabelPosition' => 'floating',
				'sgsFieldColour'        => '#222222',
			),
			'checkout'
		);
		$this->assertStringNotContainsString( 'select__expand', $floating );
	}

	public function test_root_repeat_rows_keep_their_selectors(): void {
		// A row that already carried root_repeat prints the same selector now that the shared helper applies it.
		$css = $this->css( array( 'sgsTotalsItemPadding' => $this->box( '4px' ) ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x.sgs-x.sgs-x .wc-block-components-totals-item{padding-top:4px', $css );
		$this->assertStringNotContainsString( '.sgs-x.sgs-x.sgs-x.sgs-x', $css, 'the repeat is applied once' );
	}

	public function test_the_gift_step_title_is_laid_out_inside_its_card(): void {
		$css = str_replace( "\r\n", "\n", (string) file_get_contents( $this->root() . 'src/blocks/gift-order/style.css' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-gift-order__title \{[^}]*float: left;[^}]*width: 100%;/', $css );
		$this->assertStringContainsString( ".sgs-gift-order__title + * {\n\tclear: both;", $css );
	}

	public function test_a_gap_between_delivery_options_makes_their_list_a_column(): void {
		$list = '.sgs-x .wc-block-checkout__shipping-option .wc-block-components-radio-control';
		$css  = $this->css( array( 'sgsShippingOptionControlGap' => array( 'desktop' => '10px' ) ), 'checkout' );
		$this->assertStringContainsString( str_replace( '.sgs-x ', ':where(.sgs-x) ', $list ) . '{display:flex;flex-direction:column;}', $css, 'without the weight of the scope, so a site\'s own layout wins' );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $list, '/' ) . '\{gap:\s*10px/', $css );
		$this->assertStringNotContainsString( 'flex-direction:column', $this->css( array( 'sgsItemBackground' => '#ffffff' ), 'checkout' ), 'no gap set, no column' );
	}

	public function test_a_floating_label_stands_where_the_text_starts(): void {
		$pad  = array(
			'desktop' => array( 'left' => '14px' ),
			'mobile'  => array( 'left' => '20px' ),
		);
		$css  = $this->css( array( 'sgsFieldPadding' => $pad ), 'checkout' );
		$rule = '/\.sgs-x\.sgs-x \.wc-block-components-text-input label[^{}]*\{left:calc\(%s \+ 1px\);\}/';
		$this->assertMatchesRegularExpression( sprintf( $rule, '14px' ), $css );
		$this->assertMatchesRegularExpression( sprintf( $rule, '20px' ), $css, 'each device follows its own padding' );
		$above = $this->css( array( 'sgsFieldPadding' => $pad, 'sgsFieldLabelPosition' => 'above' ), 'checkout' );
		$this->assertStringNotContainsString( '+ 1px)', $above, 'a label above the field has no such offset' );
		$this->assertStringNotContainsString( '+ 1px)', $this->css( array( 'sgsFieldPadding' => array( 'desktop' => array( 'top' => '9px' ) ) ), 'checkout' ), 'no left padding, nothing to follow' );
	}

	public function test_inline_step_numbers_drop_the_room_of_the_hanging_number(): void {
		$rule = '/\.sgs-x\.sgs-x [^{}]*checkout-step--with-step-number\{padding-left:0;\}/';
		$this->assertMatchesRegularExpression( $rule, $this->css( array( 'sgsStepNumberPlacement' => 'inline' ), 'checkout' ) );
		$own = array( 'desktop' => array( 'left' => '26px' ) );
		$this->assertDoesNotMatchRegularExpression( $rule, $this->css( array( 'sgsStepNumberPlacement' => 'inline', 'sgsStepPadding' => $own ), 'checkout' ), 'a left padding of its own stays' );
		$this->assertDoesNotMatchRegularExpression( $rule, $this->css( array( 'sgsStepNumberHideDot' => true ), 'checkout' ), 'a number that still hangs keeps its room' );
	}

	public function test_the_sign_in_words_leave_the_line_a_lifted_title_sits_on(): void {
		$lift = array( 'desktop' => array( 'top' => '-16px', 'bottom' => '14px' ) );
		$css  = $this->css( array( 'sgsStepHeadingContainerMargin' => $lift ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-block-checkout__contact-fields .wc-block-components-checkout-step__heading-content{display:block;text-align:start;}', $css, 'the sign-in words are running text' );
		$this->assertMatchesRegularExpression( '/\.sgs-x\.sgs-x \.wc-block-checkout__login-prompt[^{}]*\.sgs-checkout-login-prefix[^{}]*\{display:inline;float:none;margin:0;/', $css );
		$this->assertStringContainsString( '.sgs-x .wc-block-checkout__contact-fields .wc-block-components-checkout-step__title{margin-bottom:14px;}', $css );
		$this->assertStringNotContainsString( '__heading-content{display:block', $this->css( array( 'sgsStepHeadingContainerMargin' => $this->box( '7px' ) ), 'checkout' ), 'a title inside the box keeps the row WooCommerce gives it' );
	}

	public function test_a_place_order_label_with_a_width_spreads_its_words_and_price(): void {
		$css = $this->css( array( 'sgsPlaceOrderLabelWidth' => array( 'desktop' => '100%' ) ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-checkout-place-order-button__text{justify-content:space-between;}', $css );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-checkout-place-order-button__separator{display:none;}', $css );
		$this->assertStringNotContainsString( 'button__separator', $this->css( array( 'sgsItemBackground' => '#ffffff' ), 'checkout' ), 'no width, no change' );
	}

	public function test_the_summary_below_the_form_keeps_the_row_gap_above_it(): void {
		$css = $this->css( array( 'sgsSummaryPlacement' => 'after', 'sgsRowGap' => array( 'desktop' => '24px' ) ), 'checkout' );
		$this->assertMatchesRegularExpression( '/has\(\.checkout-order-summary-block-fill-wrapper\)\{margin-top:24px;\}/', $css );
	}

	public function test_the_gift_title_takes_the_step_heading_lift(): void {
		$css = $this->css( array( 'sgsStepHeadingContainerMargin' => $this->box( '7px' ) ), 'checkout' );
		$this->assertMatchesRegularExpression( '/\.sgs-x \.sgs-gift-order--checkout > \.sgs-gift-order__title\s*\{[^}]*7px/', $css );
	}

	public function test_the_select_and_the_apartment_link_take_the_space_below_a_field(): void {
		$rule = '/checkout-step__content \.wc-blocks-components-select[^{}]*address_2-toggle\{margin-bottom:14px;\}/';
		$this->assertMatchesRegularExpression( $rule, $this->css( array( 'sgsFieldInStepMargin' => array( 'desktop' => array( 'top' => '0px', 'bottom' => '14px' ) ) ), 'checkout' ) );
		$this->assertStringNotContainsString( 'address_2-toggle', $this->css( array( 'sgsFieldInStepMargin' => array( 'desktop' => array( 'top' => '8px' ) ) ), 'checkout' ), 'space above only: WooCommerce already spaces these two from above' );
	}

	public function test_the_code_row_lines_up_under_a_label_above_it(): void {
		$css = $this->css( array( 'sgsFieldLabelPosition' => 'above', 'sgsCouponControlHeight' => array( 'desktop' => '48px' ) ), 'checkout' );
		$this->assertMatchesRegularExpression( '/\.sgs-x\.sgs-x\.sgs-x\.sgs-x [^{}]*totals-coupon__input\.wc-block-components-text-input[^{}]*\{height:auto;\}/', $css );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-totals-coupon__form{align-items:flex-end;}', $css );
		$this->assertStringNotContainsString( 'align-items:flex-end', $this->css( array( 'sgsCouponControlHeight' => array( 'desktop' => '48px' ) ), 'checkout' ), 'a floating label adds no height' );
	}

	public function test_coupon_padding_takes_only_the_sides_it_sets_and_the_gift_card_row_lines_up(): void {
		$panel = '.sgs-x .wp-block-woocommerce-checkout-order-summary-coupon-form-block{';
		$css   = $this->css( array( 'sgsCouponPadding' => array( 'desktop' => array( 'left' => '0px', 'right' => '0px' ) ) ), 'checkout' );
		$this->assertStringContainsString( $panel . 'padding-right:0px;padding-left:0px;}', $css, 'the space above and below stays WooCommerce\'s' );
		$this->assertMatchesRegularExpression( '/\.sgs-x\.sgs-x \.sgs-gift-card-panel\{padding-right:0px;padding-left:0px;?\}/', $css );
		$all = $this->css( array( 'sgsCouponPadding' => $this->box( '7px' ) ), 'checkout' );
		$this->assertStringContainsString( $panel . 'padding-top:0px;padding-right:0px;padding-bottom:0px;padding-left:0px;}', $all );
		$phone = $this->css( array( 'sgsCouponPadding' => array( 'mobile' => array( 'left' => '12px' ) ) ), 'checkout' );
		$this->assertSame( 1, substr_count( $phone, $panel ), 'a phone value clears nothing on wider screens' );
		$this->assertStringContainsString( '@media(max-width:767.98px){' . $panel . 'padding-left:0px;}', $phone );
		$this->assertDoesNotMatchRegularExpression( '/sgs-gift-card-panel\{[^}]*(top|bottom)/', $all, 'the gift card row keeps its own height' );
	}

	public function test_a_chosen_card_with_its_own_edge_drops_the_ring_woocommerce_draws(): void {
		$this->assertMatchesRegularExpression( '/option-checked[^{}]*\{border-color:[^;]+;box-shadow:none;\}/', $this->css( array( 'sgsOptionChosenBorderColour' => '#111111' ), 'checkout' ) );
		$own = $this->css( array( 'sgsOptionChosenBorderColour' => '#111111', 'sgsOptionChosenShadow' => '4px 4px 0 0', 'sgsOptionChosenShadowColour' => '#111111' ), 'checkout' );
		$this->assertStringNotContainsString( 'box-shadow:none', $own, 'a shadow of its own replaces the ring' );
		$this->assertStringNotContainsString( 'box-shadow:none', $this->css( array( 'sgsOptionChosenBackground' => '#eeeeee' ), 'checkout' ), 'without an edge the ring still marks the choice' );
	}

	public function test_a_card_with_a_minimum_height_centres_its_words(): void {
		$css = $this->css( array( 'sgsOptionMinHeight' => array( 'desktop' => '66px' ) ), 'checkout' );
		$this->assertMatchesRegularExpression( '/radio-control__option[^{}]*\{display:flex;align-items:center;\}/', $css );
		$this->assertStringContainsString( '__option-layout{flex:1 1 auto;min-width:0;}', $css );
		$this->assertMatchesRegularExpression( '/radio-control__input\{top:50%;transform:translateY\(-50%\);\}/', $css, 'the radio stands beside the words' );
		$this->assertStringNotContainsString( 'top:50%', $this->css( array( 'sgsOptionMinHeight' => array( 'desktop' => '66px' ), 'sgsOptionHideDot' => true ), 'checkout' ), 'a hidden dot covers the card' );
		$this->assertStringNotContainsString( 'flex:1 1 auto', $this->css( array( 'sgsOptionBackground' => '#ffffff' ), 'checkout' ) );
	}

	public function test_a_gap_between_the_item_lines_is_not_added_to_by_a_grown_name(): void {
		$this->assertStringContainsString( '.wc-block-components-product-name{flex-grow:0;}', $this->css( array( 'sgsItemTextGap' => array( 'desktop' => '0px' ) ), 'checkout' ) );
		$this->assertStringNotContainsString( 'flex-grow', $this->css( array( 'sgsItemTextTop' => array( 'desktop' => '0px' ) ), 'checkout' ) );
	}

	public function test_the_edit_link_stays_on_the_heading_row_of_a_stacked_summary(): void {
		$this->assertStringContainsString( '.sgs-x .checkout-order-summary-block-fill-wrapper .wc-block-components-checkout-step__heading{display:flex;justify-content:space-between;', $this->css( array( 'sgsSummaryEditLinkLabel' => 'Edit' ), 'checkout' ) );
		$this->assertStringNotContainsString( 'space-between', $this->css( array( 'sgsItemBackground' => '#ffffff' ), 'checkout' ) );
	}

	public function test_the_row_gap_stands_below_a_stacked_summary_that_comes_before_the_button(): void {
		$rule = '/\.sgs-x\.sgs-x\.sgs-x \.checkout-order-summary-block-fill-wrapper\{margin-bottom:28px;\}/';
		$gap  = array( 'tablet' => '28px' );
		$this->assertMatchesRegularExpression( $rule, $this->css( array( 'sgsRowGap' => $gap ), 'checkout' ) );
		$this->assertDoesNotMatchRegularExpression( $rule, $this->css( array( 'sgsRowGap' => $gap, 'sgsSummaryPlacement' => 'after' ), 'checkout' ), 'after the button the gap is above it' );
	}

	public function test_a_filled_step_title_leaves_the_stacked_summary_heading_alone(): void {
		$css = $this->css( array( 'sgsStepTitleBackground' => '#fbf3dc' ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .checkout-order-summary-block-fill-wrapper .wc-block-components-checkout-step__title{background:none;padding-left:0;padding-right:0;}', $css );
		$this->assertStringNotContainsString( 'fill-wrapper .wc-block-components-checkout-step__title', $this->css( array( 'sgsStepBackground' => '#fbf3dc' ), 'checkout' ) );
	}

	public function test_a_payment_option_shows_its_own_cards_fill(): void {
		$rule = '/accordion-option \.wc-block-components-radio-control__option\{background:none;\}/';
		$this->assertMatchesRegularExpression( $rule, $this->css( array( 'sgsOptionBackground' => '#ffffff' ), 'checkout' ) );
		$this->assertDoesNotMatchRegularExpression( $rule, $this->css( array( 'sgsOptionChosenBackground' => '#ffeecc' ), 'checkout' ), 'no fill of its own to cover the card' );
	}

	public function test_the_line_above_the_first_row_holds_on_a_stacked_checkout(): void {
		$css = $this->css( array( 'sgsSummaryFirstRowDivider' => array( 'desktop' => array( 'width' => '2px', 'style' => 'dashed' ) ) ), 'checkout' );
		$this->assertStringContainsString( self::R4 . ' .wp-block-woocommerce-checkout-order-summary-subtotal-block{', $css );
	}

	public function test_the_gift_tiles_leave_no_space_under_themselves_at_the_end_of_the_step(): void {
		$this->assertMatchesRegularExpression( '/\.sgs-gift-order__tiles:last-child\s*\{\s*margin-bottom:\s*0;/', (string) file_get_contents( $this->root() . 'src/blocks/gift-order/style.css' ) );
	}
}
