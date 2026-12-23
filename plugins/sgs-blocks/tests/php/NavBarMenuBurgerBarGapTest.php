<?php
/**
 * The burger's bar gap (nav-bar-menu burgerBarGap): the setting writes the stack height that spreads the bars and also the
 * stack's real `gap`, so a stack that lays its bars from the top (justify-content normal) keeps the same space between them
 * (Eye Care's burger, whose bars the draft draws 6.5px apart, 2026-12-09).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavBarMenuBurgerBarGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavBarMenuBurgerBarGapTest extends TestCase {

	/**
	 * Run sgs_nav_bar_menu_trigger_css() in a child process (its include files define functions the PHPUnit process must not
	 * load) and return the CSS it prints.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function trigger_css( array $attrs ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsnb' );
		file_put_contents(
			$script,
			"<?php
define( 'ABSPATH', " . var_export( $root, true ) . " );
define( 'SGS_BLOCKS_PATH', ABSPATH );
"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
"
			. "require_once ABSPATH . 'includes/nav-menu-trigger-css.php';
"
			. 'echo sgs_nav_bar_menu_trigger_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ", true ), '.u', array(), 'text' );
"
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		return $out;
	}

	public function test_a_bar_gap_writes_the_stack_height_and_the_real_gap(): void {
		$css = $this->trigger_css( array( 'burgerBarGap' => array( 'desktop' => 6.5 ) ) );

		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__burger-icon{', $css, 'positive control: the icon rule printed' );
		$this->assertStringContainsString( '--sgs-nbm-icon-h:calc(3 * var(--sgs-nbm-bar-px, 2px) + 2 * 6.5px);', $css, 'the stack height the bars spread across' );
		$this->assertStringContainsString( 'gap:6.5px;', $css, 'the real gap between the bars' );
	}

	public function test_a_tablet_bar_gap_prints_in_its_media_query_and_none_prints_nothing(): void {
		$css = $this->trigger_css( array( 'burgerBarGap' => array( 'desktop' => 6, 'tablet' => 4 ) ) );
		$this->assertStringContainsString( 'gap:6px;', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\{[^{}]*gap:4px;/', $css, 'the tablet value in a media query' );

		$none = $this->trigger_css( array() );
		$this->assertStringNotContainsString( '__burger-icon{gap:', $none, 'negative control: no setting, no gap rule on the icon' );
		$this->assertStringNotContainsString( '--sgs-nbm-icon-h:calc(', $none, 'negative control: no setting, no stack height' );
	}
}
