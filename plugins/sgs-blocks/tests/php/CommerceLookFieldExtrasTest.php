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
					'sgsCouponInputBorder'     => array( 'desktop' => array( 'width' => 2, 'style' => 'solid', 'colour' => '#3A2A22' ) ),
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
		$this->assertStringContainsString( '.sgs-x ' . $rule, $this->css( array( 'sgsCouponOpen' => true, 'sgsCouponHideToggle' => true ) ) );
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
				'sgsLoginLinkBorderBottom'   => array( 'desktop' => array( 'width' => '1px', 'style' => 'solid', 'colour' => '#141414' ) ),
				'sgsLoginPrefixColour'       => '#6B655E',
			)
		);
		$link   = '.sgs-x.sgs-x .wc-block-checkout__login-prompt';
		$prefix = '.sgs-x.sgs-x .sgs-checkout-login-prefix';
		$this->assertStringContainsString( "{$link}{color:#141414;}", $css );
		$this->assertStringContainsString( "{$link}{font-weight:700;text-decoration:underline;}", $css );
		$this->assertStringContainsString( "{$link}{border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#141414;}", $css );
		$this->assertStringContainsString( "{$prefix}{color:#6B655E;}", $css );
		$this->assertStringNotContainsString( 'login-prompt', $this->css( array() ) );
		$this->assertStringNotContainsString( 'login-prefix', $this->css( array( 'sgsLoginLinkColour' => '#141414' ) ) );
	}

	public function test_a_zero_field_padding_leaves_the_floating_label_its_room(): void {
		$zero  = array( 'desktop' => array( 'top' => '0px', 'right' => '14px', 'bottom' => '0px', 'left' => '14px' ) );
		$css   = $this->css( array( 'sgsFieldPadding' => $zero, 'sgsFieldInputPadding' => $zero ) );
		$input = '.wc-block-components-text-input input[type]';
		$rest  = '.wc-block-components-text-input:where(:not(.is-active)) input[type]:where(:not(:-webkit-autofill))';
		foreach ( array( '.sgs-x ', '.sgs-x.sgs-x.sgs-x ' ) as $scope ) {
			$this->assertStringContainsString( $scope . $rest, $css );
			$this->assertDoesNotMatchRegularExpression( '/' . preg_quote( $scope . $input, '/' ) . '[^{}]*\{[^}]*padding-top/', $css );
		}
		$this->assertStringContainsString( $rest . '{padding-top:0px;padding-bottom:0px;}', $css );

		// A padding that leaves room prints on every field, and a label that is not floating takes a zero one.
		$roomy = $this->css( array( 'sgsFieldInputPadding' => array( 'desktop' => array( 'top' => '18px', 'bottom' => '6px' ) ) ) );
		$this->assertStringContainsString( "{$input}{padding-top:18px;padding-bottom:6px;}", $roomy );
		$this->assertStringNotContainsString( 'is-active', $roomy );
		foreach ( array( 'above', 'placeholder' ) as $position ) {
			$this->assertStringNotContainsString( ':where(:not(.is-active))', $this->css( array( 'sgsFieldPadding' => $zero, 'sgsFieldLabelPosition' => $position ) ) );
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
}
