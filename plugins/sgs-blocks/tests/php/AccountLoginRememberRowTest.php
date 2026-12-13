<?php
/**
 * The sign-in form's 'remember-row' layout wraps like the draft's flex-wrap row: the Forgotten-password link drops under the tick
 * when there is no room (375), instead of a fixed two-column grid that squeezes the label. 'beside-button' keeps its grid. The laid-out
 * boxes are measured in Chromium by tests/playwright/account-login-row-wrap.check.mjs.
 *
 * Run: php vendor/bin/phpunit --filter AccountLoginRememberRowTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class AccountLoginRememberRowTest extends TestCase {

	private function css( string $placement ): string {
		return (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-account-login-look-standalone.php' ) . ' ' . escapeshellarg( $placement ) . ' 2>&1' );
	}

	public function test_remember_row_wraps_when_there_is_no_room(): void {
		$css = $this->css( 'remember-row' );
		$this->assertStringContainsString( 'woocommerce-form-login', $css, 'runner printed no login rules: ' . $css );
		$wraps = str_contains( $css, 'flex-wrap:wrap' ) || preg_match( '/repeat\(\s*auto-(fit|fill)/', $css );
		$this->assertTrue( (bool) $wraps, 'remember-row is a fixed two-column grid that never wraps (neither flex-wrap:wrap nor auto-fit columns): ' . $css );
	}

	public function test_remember_row_is_not_a_fixed_two_column_grid(): void {
		$this->assertStringNotContainsString( 'grid-template-columns:minmax(0,1fr) auto', $this->css( 'remember-row' ) );
	}

	public function test_beside_button_keeps_its_grid(): void {
		$this->assertStringContainsString( 'grid-template-columns:auto minmax(0,1fr)', $this->css( 'beside-button' ) );
	}

	public function test_both_layouts_hide_the_woocommerce_clearfix_of_the_dissolved_row(): void {
		foreach ( array( 'remember-row', 'beside-button' ) as $placement ) {
			$this->assertMatchesRegularExpression(
				'/\.woocommerce-form-login > \.form-row:has\(\.woocommerce-form-login__submit\)::before,[^{}]*\.form-row:has\(\.woocommerce-form-login__submit\)::after\{display:none;\}/',
				$this->css( $placement ),
				$placement
			);
		}
		$this->assertStringNotContainsString( '::before', $this->css( '' ) );
	}

	public function test_no_placement_prints_no_login_layout(): void {
		$css = $this->css( '' );
		$this->assertStringNotContainsString( 'display:grid', $css );
		$this->assertStringNotContainsString( 'display:flex', $css );
	}
}
