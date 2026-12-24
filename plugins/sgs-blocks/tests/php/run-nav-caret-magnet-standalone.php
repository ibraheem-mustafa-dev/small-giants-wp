<?php
/**
 * Standalone runner: the nav bar's caret rides the item magnet with the label (sgs_nav_menu_caret_css).
 *
 * With `itemMagnetEnabled` the bar's caret takes the label's pull (`translate` from `--sgs-mag-x/y`, the same follow
 * transition), alone or beside the turn timing's `transform` transition; with the magnet off, and for the drawer's
 * expander, nothing about the caret changes.
 *
 * Plain PHP, no PHPUnit. Exits non-zero on any failure.
 *   php plugins/sgs-blocks/tests/php/run-nav-caret-magnet-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// CLI test harness (not shipped code).
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing
// phpcs:disable Squiz.PHP.Eval.Discouraged

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}

foreach ( array( 'esc_attr', 'esc_html', 'sanitize_key', 'sanitize_html_class', 'sanitize_hex_color' ) as $sgs_stub ) {
	if ( ! function_exists( $sgs_stub ) ) {
		eval( "function {$sgs_stub}( \$s ) { return (string) \$s; }" ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- fixed identity stubs for a CLI test.
	}
}
if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings() {
		return array();
	}
}
if ( ! function_exists( 'wp_parse_args' ) ) {
	function wp_parse_args( $args, $defaults = array() ) {
		return array_merge( $defaults, (array) $args );
	}
}

$pass = 0;
$fail = 0;

function ok( bool $cond, string $label ): void {
	global $pass, $fail;
	if ( $cond ) {
		++$pass;
		echo "PASS  $label\n";
	} else {
		++$fail;
		echo "FAIL  $label\n";
	}
}

$root = dirname( __DIR__, 2 );
require_once $root . '/includes/render-helpers.php';
require_once $root . '/includes/nav-menu-caret-css.php';

$follow = 'translate:var(--sgs-mag-x,0px) var(--sgs-mag-y,0px)';
$ease   = 'translate var(--sgs-mag-dur,0ms) var(--sgs-mag-ease,ease-out)';

$on = sgs_nav_menu_caret_css( '.u', 'sgs-nav-bar-menu', array( 'itemMagnetEnabled' => true ) );
ok( false !== strpos( $on, '.u .sgs-nav-bar-menu__caret{' . $follow . ';transition:' . sgs_nav_item_transition_list( array( $ease ), true ) . ';}' ), 'magnet on: the caret takes the label pull with the follow transition' );

$turn = sgs_nav_menu_caret_css( '.u', 'sgs-nav-bar-menu', array( 'itemMagnetEnabled' => true, 'submenuCaretTurnDuration' => 300, 'submenuCaretTurnEasing' => 'custom', 'submenuCaretTurnEasingCustom' => 'cubic-bezier(0.16, 0.84, 0.32, 1)' ) );
ok( false !== strpos( $turn, '.u .sgs-nav-bar-menu__caret{' . $follow . ';transition:' . sgs_nav_item_transition_list( array( 'transform 300ms cubic-bezier(0.16, 0.84, 0.32, 1)', $ease ), true ) . ';}' ), 'magnet on with a turn timing: one transition list holds the turn and the follow' );
ok( 1 === preg_match_all( '/__caret\{[^}]*transition:(?!none)/', $turn ), 'magnet on with a turn timing: one caret rule, so neither transition overrides the other' );
ok( false !== strpos( $turn, '@media (prefers-reduced-motion: reduce){.u .sgs-nav-bar-menu__caret{transition:none;}}' ), 'magnet on with a turn timing: reduced motion still removes the transitions' );

$off = sgs_nav_menu_caret_css( '.u', 'sgs-nav-bar-menu', array( 'submenuCaretTurnDuration' => 300 ) );
ok( false === strpos( $off, 'translate' ), 'magnet off: no translate, no follow transition' );
ok( false !== strpos( $off, '.u .sgs-nav-bar-menu__caret{transition:' . sgs_nav_item_transition_list( array( 'transform 300ms ease' ), true ) . ';}' ), 'magnet off: the turn timing keeps its own speed, with the item fade beside it' );
ok( '' === sgs_nav_menu_caret_css( '.u', 'sgs-nav-bar-menu', array() ), 'magnet off, nothing set: nothing printed' );

$drawer = sgs_nav_menu_caret_css( '.u', 'sgs-nav-drawer-menu', array( 'itemMagnetEnabled' => true ) );
ok( false === strpos( $drawer, 'translate' ), 'drawer expander: the bar\'s follow rule never prints' );

echo "\n$pass passed, $fail failed\n";
exit( $fail > 0 ? 1 : 0 );
