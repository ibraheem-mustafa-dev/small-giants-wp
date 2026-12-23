<?php
/**
 * The far half of a split menu (nav-bar-menu with showBurger off) has neither the list nor a burger below the collapse
 * point, so its whole <nav> is hidden there: left in, it is an empty landmark and an empty flex item that still takes its
 * share of the row's gap (Eye Care's header right column, 6px wider than the draft's at 375, 2026-12-10).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavBarMenuFarHalfTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavBarMenuFarHalfTest extends TestCase {

	/**
	 * Run sgs_nav_shared_submenu_css() in a child process (its include files define functions the PHPUnit process must not
	 * load) and return the CSS it prints.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function submenu_css( array $attrs ): string {
		$root    = dirname( __DIR__, 2 ) . '/';
		$script  = tempnam( sys_get_temp_dir(), 'sgsnf' );
		$include = array( 'helpers-responsive.php', 'helpers-typography.php', 'nav-menu-treatments.php', 'sweep-css.php', 'nav-menu-css.php', 'nav-menu-submenu-link-css.php', 'nav-menu-submenu-css.php' );
		file_put_contents(
			$script,
			"<?php
define( 'ABSPATH', " . var_export( $root, true ) . " );
define( 'SGS_BLOCKS_PATH', ABSPATH );
"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
"
			. implode( '', array_map( static fn( string $f ): string => "require_once ABSPATH . 'includes/" . $f . "';
", $include ) )
			. 'function sgs_nav_shared_typography_hover_rule( array $a, string $p, string $s, string $c = "" ): string { return ""; } '
			. '$attrs = json_decode( ' . var_export( json_encode( $attrs ), true ) . ", true );
echo sgs_nav_shared_submenu_css( \$attrs, '.u', 'none', '', '', array(), array(), array(), 'sgs-nav-bar-menu' );
"
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		return $out;
	}

	public function test_a_menu_with_no_burger_is_hidden_below_its_collapse_point(): void {
		$css = $this->submenu_css( array( 'showBurger' => false, 'collapsePoint' => 1060 ) );

		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__bar{display:none;}', $css, 'positive control: the list rule printed' );
		$this->assertMatchesRegularExpression( '/@media[^{]*max-width:\s*1059\.98px[^{]*\{\.u\.sgs-nav-bar-menu\{display:none;\}\}/', $css, 'the whole nav hides below 1060' );
	}

	public function test_a_menu_with_its_burger_keeps_its_root_and_so_does_one_that_never_said(): void {
		foreach ( array( array( 'showBurger' => true, 'collapsePoint' => 1060 ), array( 'collapsePoint' => 1060 ) ) as $attrs ) {
			$css = $this->submenu_css( $attrs );
			$this->assertStringContainsString( '.u .sgs-nav-bar-menu__bar{display:none;}', $css, 'positive control: the list rule printed' );
			$this->assertStringNotContainsString( '.u.sgs-nav-bar-menu{display:none;}', $css, 'negative control: the nav that holds the burger stays' );
		}
	}
}
