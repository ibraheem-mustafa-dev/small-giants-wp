<?php
/**
 * The sign-in form's 'remember-row' layout wraps like the draft's flex-wrap row: the Forgotten-password link drops under the tick
 * when there is no room (375), instead of a fixed two-column grid that squeezes the label. 'beside-button' and 'button-row-end' wrap the same way. The laid-out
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
		return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-account-login-look-standalone.php' ) . ' ' . escapeshellarg( $placement ) . ' 2>&1' );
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

	public function test_the_button_row_wraps_so_the_link_is_never_squeezed(): void {
		foreach ( array( 'beside-button', 'button-row-end' ) as $placement ) {
			$css = $this->css( $placement );
			$this->assertStringContainsString( 'flex-wrap:wrap', $css, $placement );
			$this->assertStringNotContainsString( 'grid-template-columns:auto minmax(0,1fr)', $css, $placement );
		}
	}

	public function test_the_button_and_the_link_carry_the_same_room_below_so_they_sit_level(): void {
		$css = $this->css( 'button-row-end' );
		$this->assertStringContainsString( '.woocommerce-form-login__submit{flex:0 1 auto;order:4;margin:0 0 .75rem;}', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-account\.sgs-account #customer_login form\.woocommerce-form-login \.lost_password\{margin:0 0 \.75rem;\}/', $css );
	}

	public function test_button_row_end_is_the_same_row_with_its_two_items_at_its_ends(): void {
		$this->assertStringContainsString( 'justify-content:space-between', $this->css( 'button-row-end' ) );
		$this->assertSame( $this->css( 'beside-button' ), str_replace( 'justify-content:space-between', 'justify-content:flex-start', $this->css( 'button-row-end' ) ) );
	}

	public function test_both_layouts_hide_the_woocommerce_clearfix_of_the_dissolved_row(): void {
		foreach ( array( 'remember-row', 'beside-button', 'button-row-end' ) as $placement ) {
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
