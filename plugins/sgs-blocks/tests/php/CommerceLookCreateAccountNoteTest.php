<?php
/**
 * The helper line under the Checkout's create-account tick box (`sgsCheckoutStrings.createAccountNote`,
 * includes/woocommerce/commerce-look/fields.php::sgs_commerce_look_account_note_css) and its look settings (the
 * `account_note` row of selectors.json). Unset, nothing is printed.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit tests/php/CommerceLookCreateAccountNoteTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookCreateAccountNoteTest extends TestCase {

	private const SEL = '.sgs-x .wc-block-checkout__create-account .wc-block-components-checkbox__label::after';

	/**
	 * The writer's CSS, run in a child process.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block = 'checkout' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsan' );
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
	 * The set line is drawn inside the label, whole, on a line of its own.
	 */
	public function test_the_line_is_drawn_under_the_label(): void {
		$line = 'Optional. Follow this order and keep your addresses and saved frames for next time.';
		$css  = $this->css( array( 'sgsCheckoutStrings' => array( 'createAccountNote' => $line ) ) );
		$this->assertStringContainsString( self::SEL . '{content:"' . $line . '";display:block;', $css );
	}

	/**
	 * A quote, a backslash or a closing tag cannot leave the CSS string.
	 */
	public function test_the_text_cannot_leave_its_string(): void {
		$css = $this->css( array( 'sgsCheckoutStrings' => array( 'createAccountNote' => 'Say "hi" \\ a < b; {now}' ) ) );
		$this->assertStringContainsString( 'content:"Say \\22 hi\\22  \\5c  a \\3c  b\\3b  \\7b now\\7d ";', $css );
	}

	/**
	 * Unset, blank, or on the Cart, nothing is printed.
	 */
	public function test_unset_prints_nothing(): void {
		$this->assertStringNotContainsString( '::after', $this->css( array( 'sgsCheckoutStrings' => array( 'loginLink' => 'Sign in' ) ) ) );
		$this->assertStringNotContainsString( '::after', $this->css( array( 'sgsCheckoutStrings' => array( 'createAccountNote' => '  ' ) ) ) );
		$this->assertStringNotContainsString( '::after', $this->css( array( 'sgsCheckoutStrings' => array( 'createAccountNote' => 'x' ) ), 'cart' ) );
	}

	/**
	 * The look settings come after the line's own rule, so they win.
	 */
	public function test_the_look_settings_paint_the_line(): void {
		$css = $this->css(
			array(
				'sgsCheckoutStrings' => array( 'createAccountNote' => 'x' ),
				'sgsAccountNoteColour' => '#123456',
			)
		);
		$this->assertStringContainsString( self::SEL . '{color:#123456;}', $css );
		$this->assertLessThan( strpos( $css, '{color:#123456;}' ), strpos( $css, 'content:"x"' ) );
	}

	/**
	 * The box carries on round the password field WooCommerce draws after the tick, and the shared edge comes off both.
	 */
	public function test_the_box_carries_on_round_the_password_field(): void {
		$box  = '.sgs-x.sgs-x .wc-block-checkout__create-account';
		$join = ' + .wc-block-components-address-form__password';
		$css  = $this->css(
			array(
				'sgsCreateAccountBoxBorderWidth' => array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), '2px' ),
				'sgsCreateAccountBoxBorderStyle' => 'dashed',
			)
		);
		$this->assertStringContainsString( $box . $join . '{border-style:dashed', $css );
		$this->assertStringContainsString( $box . $join . '{margin-top:0;padding-top:0;border-top-width:0;', $css );
		$this->assertStringContainsString( $box . ':has(+ .wc-block-components-address-form__password){margin-bottom:0;border-bottom-width:0;', $css );
		$this->assertStringNotContainsString( 'address-form__password', $this->css( array() ) );
	}
}
