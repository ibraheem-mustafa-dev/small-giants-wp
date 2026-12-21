<?php
/**
 * Standalone runner for the nav drawer's itemTrailingIconColourHover (includes/nav-drawer-menu-parity-css.php): the colour a
 * row's trailing icon takes while its row is hovered or keyboard-focused. Unset prints no hover rule (the icon follows the row's
 * text colour, or its resting colour when itemTrailingIconColour is set); a value prints a guarded hover rule and an unguarded
 * focus rule on the icon part under the row, beating the resting rule; a hostile value cannot break out of the rule; block.json
 * declares the setting beside its resting partner and maps it to the trailing-icon part's hover state.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-nav-drawer-trailing-colour-hover-standalone.php
 * Exits 1 on any failure.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// CLI test harness (not shipped code).
// phpcs:disable

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}
if ( ! function_exists( 'esc_attr' ) ) {
	function esc_attr( $text ) {
		return htmlspecialchars( (string) $text, ENT_QUOTES );
	}
}
if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings( $path = array() ) {
		return array();
	}
}
$inc = dirname( __DIR__, 2 ) . '/includes/';
require_once $inc . 'helpers-tokens.php';
require_once $inc . 'helpers-responsive.php';
require_once $inc . 'helpers-hover-state.php';
require_once $inc . 'nav-menu-item-padding-css.php';
require_once $inc . 'nav-drawer-menu-parity-css.php';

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

$scope = '#u1';
$link  = $scope . ' .sgs-nav-drawer-menu__link';
$icon  = ' .sgs-nav-drawer-menu__trailing-icon';

$base = sgs_nav_drawer_menu_parity_css( array(), $scope, $link );
ok( false === strpos( $base, $link . ':hover' . $icon ), 'unset itemTrailingIconColourHover prints no icon hover rule' );
ok( $base === sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconColourHover' => '' ), $scope, $link ), 'an empty itemTrailingIconColourHover equals unset output' );

$rest_only = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconColour' => '#3a2a22' ), $scope, $link );
ok( false === strpos( $rest_only, ':hover' . $icon ), 'a resting colour alone prints no icon hover rule' );

$hover = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconColourHover' => '#3a2a22' ), $scope, $link );
ok( false !== strpos( $hover, $link . ':hover' . $icon . '{color:#3a2a22}' ), 'a hover colour prints on the icon part under the hovered row' );
ok( false !== strpos( $hover, $link . ':focus-visible' . $icon . '{color:#3a2a22}' ), 'the same colour prints for keyboard focus' );
ok( false !== strpos( $hover, SGS_HOVER_NOT_TOUCH ), 'the hover rule is touch-guarded, never a bare :hover' );

$both = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconColour' => '#111111', 'itemTrailingIconColourHover' => '#222222' ), $scope, $link );
ok( strpos( $both, '#111111' ) < strpos( $both, '#222222' ), 'the hover rule follows the resting rule, so it wins at equal weight' );

$bad = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconColourHover' => 'red;}body{display:none' ), $scope, $link );
ok( false === strpos( $bad, 'display:none' ), 'an unsafe colour cannot break out of the rule' );

$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/nav-drawer-menu/block.json' ), true );
ok( 'string' === ( $json['attributes']['itemTrailingIconColourHover']['type'] ?? '' ) && '' === ( $json['attributes']['itemTrailingIconColourHover']['default'] ?? null ), 'block.json declares itemTrailingIconColourHover as an empty-default string' );
ok( isset( $json['attributes']['itemTrailingIconColour'] ), 'its resting partner itemTrailingIconColour is declared' );
$part = $json['supports']['sgs']['elements']['trailing-icon'] ?? array();
ok( 'itemTrailingIconColourHover' === ( $part['states']['hover']['attrMap']['css:color'] ?? '' ), 'block.json maps it to the trailing-icon part\'s hover colour' );
ok( 'itemTrailingIconColour' === ( $part['attrMap']['css:color'] ?? '' ), 'and the resting colour to the same part' );

echo "\n==== $pass passed, $fail failed ====\n";
exit( $fail > 0 ? 1 : 0 );
