<?php
/**
 * WooCommerce buttons take the full button preset (resting, hover colours, lift and timing) from one shared helper,
 * and a block's own link decoration switches the global underline sweep off for the same links.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ButtonPresetCssTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ButtonPresetCssTest extends TestCase {

	private const LOGIN  = '.x .sgs-account__wc form .woocommerce-form-login__submit';
	private const REG    = '.x .sgs-account__wc form .woocommerce-form-register__submit';
	private const SECOND = '--wp--custom--button-presets--secondary--';
	private const FIRST  = '--wp--custom--button-presets--primary--';

	/**
	 * Run a PHP snippet with the plugin's helpers loaded and return what it prints.
	 *
	 * @param string $code    Snippet body (after the includes).
	 * @param array  $presets The site's buttonPresets.
	 */
	private function run_php( string $code, array $presets = array() ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsbp' );
		file_put_contents(
			$script,
			"<?php\nfunction wp_get_global_settings( \$path = array() ) { \$all = array( 'custom' => array( 'buttonPresets' => " . var_export( $presets, true ) . " ) ); foreach ( (array) \$path as \$key ) { \$all = \$all[ \$key ] ?? array(); } return \$all; }\n"
			. "define( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/account/helpers-account-look-css.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n" . $code
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/**
	 * @param array<string, mixed> $attrs Account block attributes.
	 */
	private function account( array $attrs, array $presets = array() ): string {
		return $this->run_php( 'echo sgs_account_login_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), ".x" );', $presets );
	}

	private function assertFullPreset( string $css, string $selector, string $vars ): void {
		$this->assertStringContainsString( $selector . ':hover{', $css, "{$selector} has a hover rule" );
		$this->assertStringContainsString( 'transform:var(' . $vars . 'hover-lift,translateY(-3px))', $css, 'hover lift token with the 3px fallback' );
		$time = ' var(' . $vars . 'hover-transition,0.25s) var(' . $vars;
		$this->assertStringContainsString( 'transition:background-color' . $time . 'hover-easing-colour,var(' . $vars . 'hover-easing,ease)),', $css, 'the colours take the preset\'s colour curve, else its one curve, with the 0.25s fallback' );
		$this->assertStringContainsString( 'box-shadow' . $time . 'hover-easing-shadow,var(' . $vars . 'hover-easing,ease)),', $css, 'the shadow takes its own curve' );
		$this->assertStringContainsString( 'transform' . $time . 'hover-easing,ease),', $css, 'the move keeps the preset\'s curve' );
	}

	public function test_sign_in_and_create_account_take_their_own_full_preset(): void {
		$css = $this->account(
			array(
				'loginButtonStyle'    => 'primary',
				'registerButtonStyle' => 'secondary',
			)
		);
		$this->assertFullPreset( $css, self::LOGIN, self::FIRST );
		$this->assertFullPreset( $css, self::REG, self::SECOND );
		$this->assertStringNotContainsString( self::REG . '{background:var(' . self::FIRST, $css, 'the register button does not take the sign-in preset' );
	}

	public function test_all_forms_scope_gives_every_form_button_the_login_preset(): void {
		$css = $this->account(
			array(
				'loginButtonStyle' => 'primary',
				'loginButtonScope'  => 'all-forms',
			)
		);
		$this->assertFullPreset( $css, self::REG, self::FIRST );
		$this->assertFullPreset( $css, '.x .sgs-account__wc form.woocommerce-EditAccountForm button[type="submit"]', self::FIRST );
	}

	public function test_the_account_buttons_press_where_the_sites_preset_holds_a_pressed_look(): void {
		$presses = array( 'primary' => array( 'active-transform' => 'translate(3px,3px)', 'active-shadow' => '0 0 0 #000' ) );
		$attrs   = array( 'loginButtonStyle' => 'primary', 'registerButtonStyle' => 'secondary', 'loginButtonShadowHover' => '7px 7px 0 0', 'loginButtonShadowColourHover' => '#333' );
		$css     = $this->account( $attrs, $presses );
		// `:active` twice weighs more than the button's own hover shadow, which prints later on the same selector.
		$this->assertStringContainsString( self::LOGIN . ':active:active{transform:var(' . self::FIRST . 'active-transform);box-shadow:var(' . self::FIRST . 'active-shadow);', $css, 'MUST FAIL: the sign-in button presses' );
		$this->assertStringContainsString( '@media(prefers-reduced-motion:reduce){' . self::LOGIN . ':active:active{transform:none;}}', $css, 'MUST FAIL: no movement under reduced motion' );
		$this->assertStringNotContainsString( self::REG . ':active', $css, 'a preset with no pressed look prints none' );
		$this->assertStringNotContainsString( ':active', $this->account( $attrs ), 'a site whose presets hold no pressed look prints none' );
	}

	public function test_every_selector_of_a_list_presses(): void {
		$css = $this->run_php( 'echo sgs_button_preset_css( ".a, .b", "primary" );', array( 'primary' => array( 'active-shadow' => 'none' ) ) );
		$this->assertStringContainsString( '.a:active:active{box-shadow:', $css, 'MUST FAIL' );
		$this->assertStringContainsString( '.b:active:active{box-shadow:', $css, 'MUST FAIL' );
	}

	public function test_nothing_prints_without_a_preset(): void {
		$this->assertSame( '', $this->account( array() ) );
	}

	public function test_a_cart_button_gets_the_same_motion(): void {
		$css = $this->run_php( 'echo \SGS\Blocks\sgs_commerce_look_css( array( "sgsButtonBorderStyle" => "solid" ), "cart", "sgs-x" );' );
		$this->assertFullPreset( $css, '.sgs-x .wp-block-woocommerce-proceed-to-checkout-block .wp-element-button', self::FIRST );
	}

	public function test_link_decoration_switches_the_sweep_off_for_the_same_links(): void {
		$css = $this->account( array( 'loginLinkTextDecoration' => 'underline' ) );
		$this->assertStringContainsString( '.x .sgs-account__wc form .lost_password a{text-decoration:underline;}', $css, 'the decoration prints' );
		$this->assertStringContainsString( '.x .sgs-account__wc form .lost_password a::after{content:none;}', $css, 'the sweep is off for the lost-password link' );
		$this->assertStringContainsString( '.x .sgs-account__wc form .woocommerce-privacy-policy-text a::after{content:none;}', $css, 'the sweep is off for the privacy link' );
	}

	public function test_no_decoration_leaves_the_sweep_alone(): void {
		$css = $this->account( array( 'loginLinkColour' => 'text' ) );
		$this->assertStringNotContainsString( '::after', $css );
	}

	public function test_reduced_motion_removes_the_transition_and_the_hover_movement(): void {
		$css = $this->account( array( 'loginButtonStyle' => 'primary' ) );
		$this->assertStringContainsString( '@media (prefers-reduced-motion: reduce){' . self::LOGIN . '{transition:none;}' . self::LOGIN . ':hover{transform:none;scale:none;rotate:none;}}', $css );
	}

	public function test_the_theme_hover_rules_have_a_reduced_motion_guard(): void {
		$dir = dirname( __DIR__, 4 ) . '/theme/sgs-theme/assets/css/';
		foreach ( array( 'core-blocks-critical.css', 'core-blocks.css' ) as $file ) {
			$css = (string) file_get_contents( $dir . $file );
			$this->assertMatchesRegularExpression( '/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.(wp-block-button__link|sgs-header-cta \.wp-block-button__link)(?::where\(:not\(\.wc-block-components-button\)\))?:hover\s*\{[^}]*transform:\s*none/s', $css, $file );
		}
	}
}
