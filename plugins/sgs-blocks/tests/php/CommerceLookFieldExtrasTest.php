<?php
/**
 * Cart and Checkout look: the code box, the folded discount code box, filled floating-label fields, the account box, the
 * country field, phone columns, placeholder labels, the sign-in link, the terms link and the guest line.
 *
 * Run with: php vendor/bin/phpunit --filter CommerceLookFieldExtrasTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookFieldExtrasTest extends TestCase {

	/**
	 * The writer's CSS for a block, run in a child process (its include files define functions the PHPUnit process must not load).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block = 'checkout' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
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

	public function test_the_code_box_takes_a_fill_a_border_and_a_type_size_and_apply_takes_no_shadow(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$css   = $this->css(
				array(
					'sgsCouponInputBackground' => '#FFFAF0',
					'sgsCouponInputBorder'     => array(
						'desktop' => array(
							'width'  => 2,
							'style'  => 'solid',
							'colour' => '#3A2A22',
						),
					),
					'sgsCouponInputFontSize'   => 15,
					'sgsCouponApplyShadow'     => 'none',
				),
				$block
			);
			$input = ".sgs-x .wp-block-woocommerce-{$block}-order-summary-coupon-form-block .wc-block-components-totals-coupon__input.wc-block-components-text-input input[type],.sgs-x .sgs-gift-card-panel__field.wc-block-components-text-input input[type]";
			$apply = ".sgs-x .wp-block-woocommerce-{$block}-order-summary-coupon-form-block .wc-block-components-totals-coupon__button.wc-block-components-button,.sgs-x .sgs-gift-card-panel__apply.wc-block-components-button";
			$this->assertStringContainsString( "{$input}{background-color:#FFFAF0;}", $css );
			$this->assertStringContainsString( "{$input}{border-width:2px;border-style:solid;border-color:#3A2A22;}", $css );
			$this->assertStringContainsString( "{$input}{font-size:15px;}", $css );
			$this->assertStringContainsString( "{$apply}{box-shadow:none;}", $css );
		}
	}

	public function test_placeholder_words_sit_in_the_code_box_and_leave_the_gift_card_label_alone(): void {
		$css = $this->css( array( 'sgsCheckoutStrings' => array( 'couponPlaceholder' => 'Discount code' ) ) );
		$this->assertStringContainsString( '.wc-block-components-text-input:not(.sgs-gift-card-panel__field):has(> input:not([value=""])) > label', $css );
		$this->assertStringContainsString( 'clip-path:inset(50%)', $css );
		$this->assertStringNotContainsString( 'display:none', $css );
		$this->assertStringNotContainsString( '> label', $this->css( array() ) );
	}

	public function test_an_open_code_box_can_drop_its_toggle_only_while_open(): void {
		$rule = '.wp-block-woocommerce-checkout-order-summary-coupon-form-block .wc-block-components-totals-coupon .wc-block-components-panel__button[aria-expanded="true"]{display:none;}';
		$this->assertStringContainsString(
			'.sgs-x ' . $rule,
			$this->css(
				array(
					'sgsCouponOpen'       => true,
					'sgsCouponHideToggle' => true,
				)
			)
		);
		foreach ( array( array( 'sgsCouponOpen' => true ), array( 'sgsCouponHideToggle' => true ), array() ) as $attrs ) {
			$this->assertStringNotContainsString( 'panel__button', $this->css( $attrs ) );
		}
	}

	public function test_the_sign_in_link_and_the_words_before_it_are_styled_apart(): void {
		$css    = $this->css(
			array(
				'sgsLoginLinkColour'         => '#141414',
				'sgsLoginLinkFontWeight'     => '700',
				'sgsLoginLinkTextDecoration' => 'underline',
				'sgsLoginLinkBorderBottom'   => array(
					'desktop' => array(
						'width'  => '1px',
						'style'  => 'solid',
						'colour' => '#141414',
					),
				),
				'sgsLoginPrefixColour'       => '#6B655E',
			)
		);
		$link   = '.sgs-x.sgs-x .wc-block-checkout__login-prompt,.sgs-x.sgs-x .sgs-checkout-login-link';
		$prefix = '.sgs-x.sgs-x .sgs-checkout-login-prefix,.sgs-x.sgs-x .sgs-checkout-login-line';
		$this->assertStringContainsString( "{$link}{color:#141414;}", $css );
		$this->assertStringContainsString( "{$link}{font-weight:700;text-decoration:underline;}", $css );
		$this->assertStringContainsString( "{$link}{border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#141414;}", $css );
		$this->assertStringContainsString( "{$prefix}{color:#6B655E;}", $css );
		$this->assertStringNotContainsString( 'login-prompt', $this->css( array() ) );
		$this->assertStringNotContainsString( 'login-prefix', $this->css( array( 'sgsLoginLinkColour' => '#141414' ) ) );
	}

	public function test_the_box_being_typed_in_keeps_its_text_colour_and_its_frame(): void {
		$attrs = array(
			'sgsFieldColour'      => '#3A2A22',
			'sgsFieldBorderStyle' => 'solid',
			'sgsFieldBorderWidth' => array( 'desktop' => array( 'top' => '2px', 'right' => '2px', 'bottom' => '2px', 'left' => '2px' ) ),
		);
		$text  = '.sgs-x .wc-block-components-form .wc-block-components-text-input.is-active input[type]:focus,.sgs-x .wc-block-components-form .wc-block-components-text-input input:-webkit-autofill:focus';
		$typed = $text . ',.sgs-x.sgs-x .wc-blocks-components-select__select:focus,.sgs-x.sgs-x .wc-block-components-textarea:focus';
		$css   = $this->css( $attrs );
		$this->assertStringContainsString( "{$typed}{color:#3A2A22;}", $css );
		$this->assertStringContainsString( "{$typed}{border-style:solid;border-width:2px 2px 2px 2px;}", $css );

		// The basket has text boxes only, with a selector of its own.
		$cart = '.sgs-x .wc-block-components-text-input.is-active input[type]:focus,.sgs-x .wc-block-components-text-input input:-webkit-autofill:focus';
		$css  = $this->css( $attrs, 'cart' );
		$this->assertStringContainsString( "{$cart}{color:#3A2A22;}", $css );
		$this->assertStringNotContainsString( 'textarea:focus', $css );

		// A field look without its own text colour or frame leaves typing as WooCommerce draws it.
		$this->assertStringNotContainsString( 'input[type]:focus{', $this->css( array( 'sgsFieldBorderRadius' => array( 'desktop' => '14px' ) ) ) );
	}

	public function test_a_zero_field_padding_leaves_the_floating_label_its_room(): void {
		$zero  = array(
			'desktop' => array(
				'top'    => '0px',
				'right'  => '14px',
				'bottom' => '0px',
				'left'   => '14px',
			),
		);
		$css   = $this->css(
			array(
				'sgsFieldPadding'      => $zero,
				'sgsFieldInputPadding' => $zero,
			)
		);
		$input = '.wc-block-components-text-input input[type]';
		$rest  = '.wc-block-components-text-input:where(:not(.is-active)) input[type]:where(:not(:-webkit-autofill))';
		foreach ( array( '.sgs-x ', '.sgs-x.sgs-x.sgs-x ' ) as $scope ) {
			$this->assertStringContainsString( $scope . $rest, $css );
			$this->assertDoesNotMatchRegularExpression( '/' . preg_quote( $scope . $input, '/' ) . '[^{}]*\{[^}]*padding-top/', $css );
		}
		$this->assertStringContainsString( $rest . '{padding-top:0px;padding-bottom:0px;}', $css );

		// A padding that leaves room prints on every field, and a label that is not floating takes a zero one.
		$roomy = $this->css(
			array(
				'sgsFieldInputPadding' => array(
					'desktop' => array(
						'top'    => '18px',
						'bottom' => '6px',
					),
				),
			)
		);
		$this->assertStringContainsString( "{$input}{padding-top:18px;padding-bottom:6px;}", $roomy );
		$this->assertStringNotContainsString( 'is-active', $roomy );
		foreach ( array( 'above', 'placeholder' ) as $position ) {
			$this->assertStringNotContainsString(
				':where(:not(.is-active))',
				$this->css(
					array(
						'sgsFieldPadding'       => $zero,
						'sgsFieldLabelPosition' => $position,
					)
				)
			);
		}
	}

	public function test_the_terms_links_take_their_own_colour(): void {
		$this->assertStringNotContainsString( '.wc-block-checkout__terms a', $this->css( array() ) );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-checkout__terms a{color:#3A2A22;}', $this->css( array( 'sgsTermsLinkColour' => '#3A2A22' ) ) );
	}

	public function test_the_pay_button_keeps_the_preset_lift_until_a_distance_is_set(): void {
		$still = '{transform:none;translate:none;}';
		$this->assertStringNotContainsString( $still, $this->css( array() ) );
		$this->assertStringContainsString( $still, $this->css( array( 'sgsButtonHoverLiftDistance' => '0px' ) ) );
		$this->assertStringContainsString( '-2px', $this->css( array( 'sgsButtonHoverLiftDistance' => '2px' ) ) );
	}

	public function test_the_guest_line_is_hidden_from_view_and_kept_for_screen_readers(): void {
		$this->assertStringNotContainsString( 'guest-checkout-notice', $this->css( array() ) );
		$css = $this->css( array( 'sgsGuestNoticeHidden' => true ) );
		$this->assertStringContainsString( '.sgs-x .wc-block-checkout__guest-checkout-notice{position:absolute;', $css );
		$this->assertStringNotContainsString( 'display:none', $css );
		// The switch paints beside the field look, not instead of it.
		$both = $this->css(
			array(
				'sgsGuestNoticeHidden' => true,
				'sgsFieldColour'       => '#111111',
			)
		);
		$this->assertStringContainsString( 'guest-checkout-notice{', $both );
		$this->assertStringContainsString( 'color:#111111', $both );
		$this->assertStringNotContainsString( 'guest-checkout-notice', $this->css( array( 'sgsGuestNoticeHidden' => true ), 'cart' ) );
	}

	public function test_the_country_drop_down_hides_only_while_it_offers_one_country(): void {
		$field = '.wc-block-components-address-form__country';
		$this->assertStringNotContainsString( $field, $this->css( array() ) );
		$this->assertStringContainsString( $field . ':not(:has(option:not([disabled]) ~ option:not([disabled]))){display:none;}', $this->css( array( 'sgsCountryHidden' => true ) ) );
	}

	public function test_sign_in_looks_reach_the_line_below_the_account_box(): void {
		$css = $this->css(
			array(
				'sgsLoginLinkBorderBottom' => array(
					'desktop' => array(
						'width'  => 1,
						'style'  => 'solid',
						'colour' => '#111111',
					),
				),
				'sgsLoginPrefixColour'     => '#6B655E',
				'sgsLoginLineMargin'       => array( 'desktop' => array( 'top' => '6px' ) ),
				'sgsShippingFreeColour'    => '#6F6152',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-checkout-login-link[^{]*\{[^}]*border-bottom/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-checkout-login-line[^{]*\{color:#6B655E/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-checkout-login-line[^{]*\{margin[^}]*6px/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-delivery-card__price--free[^{]*\{color:#6F6152/', $css );
	}

	public function test_a_coloured_label_drawn_as_placeholder_is_not_faded_again(): void {
		$plain = $this->css( array( 'sgsFieldLabelPosition' => 'placeholder' ) );
		$this->assertStringContainsString( 'opacity:0.75', $plain );
		$set = $this->css(
			array(
				'sgsFieldLabelPosition' => 'placeholder',
				'sgsFieldLabelColour'   => '#757575',
			)
		);
		$this->assertStringNotContainsString( 'opacity:0.75', $set );
	}

	public function test_two_address_columns_on_phones_are_off_until_set(): void {
		$half = ':not([class*="__address_"],[class*="__company"]){flex:1 0 calc(50% - 12px);}';
		$this->assertStringNotContainsString( $half, $this->css( array() ) );
		$css = $this->css( array( 'sgsAddressColumnsMobile' => 2 ) );
		$this->assertStringContainsString( $half, $css );
		$this->assertStringContainsString( 'column-gap:12px', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*max-width[^{]*\{[^@]*flex-wrap:wrap/', $css );
		// A column gap the site set stays.
		$gap = $this->css(
			array(
				'sgsAddressColumnsMobile' => 2,
				'sgsAddressFormColumnGap' => array( 'mobile' => '8px' ),
			)
		);
		$this->assertStringNotContainsString( 'column-gap:12px', $gap );
	}

	public function test_a_placeholder_label_shows_inside_the_empty_box_only(): void {
		$label = '.wc-block-components-text-input:has(> input:not([value=""])) > label{position:absolute;';
		$this->assertStringNotContainsString( $label, $this->css( array( 'sgsFieldLabelPosition' => 'floating' ) ) );
		$css = $this->css( array( 'sgsFieldLabelPosition' => 'placeholder' ) );
		$this->assertStringContainsString( $label, $css );
		$this->assertStringNotContainsString( 'flex-direction:column', $css );
	}

	public function test_the_create_account_row_takes_a_box(): void {
		$css = $this->css(
			array(
				'sgsCreateAccountBoxBorder'  => array(
					'desktop' => array(
						'width'  => 2,
						'style'  => 'dashed',
						'colour' => '#3A2A22',
					),
				),
				'sgsCreateAccountBoxRadius'  => array( 'desktop' => '18px' ),
				'sgsCreateAccountBoxPadding' => array(
					'desktop' => array(
						'top'    => '10px',
						'right'  => '16px',
						'bottom' => '10px',
						'left'   => '16px',
					),
				),
			)
		);
		$this->assertStringContainsString( 'border-style:dashed', $css );
		$this->assertStringContainsString( '.sgs-x.sgs-x .wc-block-checkout__create-account{', $css );
		$this->assertStringContainsString( 'border-top-left-radius:18px', $css );
		$this->assertStringContainsString( 'padding', $css );
	}
}
