<?php
/**
 * Tests: sgs/account's `registerHidePasswordStrength` setting (EC-285): off by default, so a site keeps WooCommerce's strength bar
 * under the create-account password; on, the block's wrapper carries the class that hides the bar and its hint, and the inspector
 * holds the control.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter AccountPasswordStrengthTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class AccountPasswordStrengthTest extends TestCase {

	private function block_file( string $name ): string {
		return (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/account/' . $name );
	}

	public function test_the_setting_is_an_off_by_default_boolean(): void {
		$block = json_decode( $this->block_file( 'block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$attr  = $block['attributes']['registerHidePasswordStrength'] ?? null;
		$this->assertIsArray( $attr );
		$this->assertSame( 'boolean', $attr['type'] );
		$this->assertFalse( $attr['default'] );
	}

	public function test_the_wrapper_carries_the_hiding_class_only_when_the_setting_is_on(): void {
		$render = $this->block_file( 'render.php' );
		$this->assertMatchesRegularExpression( "/if \\( ! empty\\( \\\$attributes\\['registerHidePasswordStrength'\\] \\) \\) \\{\\s*\\\$wrapper_classes\\[\\] = 'sgs-account--no-password-strength';/", $render );
	}

	public function test_the_class_hides_the_bar_and_its_hint(): void {
		$css = $this->block_file( 'style.css' );
		$this->assertMatchesRegularExpression( '/\\.sgs-account--no-password-strength[^{]*\\.woocommerce-password-strength[^{]*\\{[^}]*display:\\s*none/s', $css );
		$this->assertMatchesRegularExpression( '/\\.sgs-account--no-password-strength[^{]*\\.woocommerce-password-hint/s', $css );
	}

	public function test_the_inspector_has_the_control(): void {
		$this->assertStringContainsString( 'registerHidePasswordStrength', $this->block_file( 'ExtraPanels.js' ) );
	}
}
