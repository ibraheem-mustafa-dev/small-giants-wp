<?php
/**
 * A set drawer logo width (`chromeLogoWidth`) lifts the stylesheet's default height cap with it, so the logo is the set
 * width at its own ratio; an unset width prints neither.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavDrawerChromeLogoWidthTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavDrawerChromeLogoWidthTest extends TestCase {

	/**
	 * The chrome row's scoped CSS for these attributes with a logo drawn. The partial is run directly, since the block
	 * harness has no media renderer for the logo's markup.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function chrome_css( array $attributes ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsndl' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/nav-drawer-chrome.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/nav-drawer-chrome-css.php', true ) . ';'
			. ' $urls = array( "desktop" => "a.svg", "tablet" => "a.svg", "mobile" => "a.svg", "id" => 0 );'
			. ' echo sgs_nav_drawer_chrome_css( ' . var_export( $attributes, true ) . ', ".sgs-nd-x", $urls, true, false );';
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_each_tier_with_a_width_lifts_the_height_cap(): void {
		$css = $this->chrome_css( array( 'chromeLogoWidth' => array( 'desktop' => '180px', 'mobile' => '120px' ) ) );

		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__chrome-logo :is\(img, svg\)\{width:180px;height:auto;max-height:none;?\}/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\.sgs-nav-drawer__chrome-logo :is\(img, svg\)\{width:120px;/', $css );
	}

	public function test_a_width_set_on_phones_only_lifts_the_cap_there(): void {
		$css = $this->chrome_css( array( 'chromeLogoWidth' => array( 'mobile' => '120px' ) ) );

		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*:is\(img, svg\)\{width:120px;height:auto;max-height:none;?\}/', $css );
		$this->assertSame( 1, substr_count( $css, 'max-height:none' ) );
	}

	public function test_a_logo_with_no_width_keeps_the_cap(): void {
		$css = $this->chrome_css( array() );
		$this->assertStringNotContainsString( 'max-height:none', $css );
		$this->assertStringNotContainsString( 'Fatal', $css );
	}
}
