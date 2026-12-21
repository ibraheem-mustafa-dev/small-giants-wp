<?php
/**
 * Standalone runner for the nav drawer's itemTrailingIconPosition, itemTrailingIconFontFamily and the
 * accordion expander height (includes/nav-drawer-menu-parity-css.php). Unset gives no new CSS (negative
 * control); 'row-end', a font family and itemMinHeight give the new rules; an unsafe font family is refused.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-nav-drawer-trailing-position-standalone.php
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
// A theme font preset the font family sanitiser can turn into its preset variable.
if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings( $path = array() ) {
		return array( 'theme' => array( array( 'slug' => 'body', 'fontFamily' => 'Karla, sans-serif' ) ) );
	}
}
$inc = dirname( __DIR__, 2 ) . '/includes/';
require_once $inc . 'helpers-tokens.php';
require_once $inc . 'helpers-responsive.php';
require_once $inc . 'nav-drawer-menu-parity-css.php';
require_once $inc . 'nav-menu-item-padding-css.php';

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

$base = sgs_nav_drawer_menu_parity_css( array(), $scope, $link );
ok( false === strpos( $base, 'trailing-icon{margin-inline-start:auto' ), 'unset position: icon keeps its after-label margin' );
ok( false === strpos( $base, 'accordion-summary:not(' ), 'unset itemMinHeight: no expander height rule' );
ok( $base === sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconPosition' => 'after-label' ), $scope, $link ), 'after-label output equals unset output' );

$row_end = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconPosition' => 'row-end' ), $scope, $link );
ok( false !== strpos( $row_end, '#u1 .sgs-nav-drawer-menu__trailing-icon{margin-inline-start:auto;}' ), 'row-end pushes the icon to the row end' );
ok( false !== strpos( $row_end, '--sgs-ndm-caret-tap-min,44px) - var(--sgs-ndm-trail-w,1em)) / 2)' ), 'row-end centres the icon on the expander line' );
ok( false !== strpos( $row_end, ':not(.sgs-nav-drawer-menu__item--has-submenu) > .sgs-nav-drawer-menu__link:has(> .sgs-nav-drawer-menu__trailing-icon){padding-inline-end:var(--sgs-nav-link-pad-end,0);}' ), 'row-end drops the leaf row end padding unless itemPadding saves a right side' );
ok( false === strpos( $row_end, 'link:has(> .sgs-nav-drawer-menu__trailing-icon){padding-inline-end:0;}' ), 'the leaf row end padding is never forced to a bare 0 (that beat a saved itemPadding right at 0,5,0)' );

// A saved itemPadding right is published per tier on the root, and the leaf row reads it back.
$saved = array( 'itemTrailingIconPosition' => 'row-end', 'itemPadding' => array( 'tablet' => array( 'right' => '2px' ) ) );
$pad   = sgs_nav_item_padding_css( $scope, 'sgs-nav-drawer-menu', $saved );
ok( false !== strpos( $pad, '--sgs-nav-link-pad-end:2px' ), 'itemPadding right is published as --sgs-nav-link-pad-end at its tier' );
ok( false !== strpos( $pad, 'padding-right:2px' ), 'itemPadding right is also painted on the link itself (what the summary row keeps)' );
ok( false === strpos( sgs_nav_item_padding_css( $scope, 'sgs-nav-drawer-menu', array( 'itemPadding' => array( 'tablet' => array( 'left' => '4px' ) ) ) ), '--sgs-nav-link-pad-end' ), 'itemPadding with no right side publishes no end variable, so the leaf row stays at 0' );
ok( false === strpos( $row_end, '--sgs-ndm-trail-w:' ), 'no circle: no trail-w variable' );

$ring = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconPosition' => 'row-end', 'caretBoxOnTrailingIcon' => true, 'caretBoxSize' => array( 'desktop' => '40px', 'mobile' => '36px' ) ), $scope, $link );
ok( false !== strpos( $ring, '#u1{--sgs-ndm-trail-w:40px;}' ) && false !== strpos( $ring, '--sgs-ndm-trail-w:36px' ), 'ringed trailing icon publishes its circle width per tier' );

$min = sgs_nav_drawer_menu_parity_css( array( 'itemMinHeight' => array( 'desktop' => '72', 'mobile' => '72' ) ), $scope, $link );
ok( false !== strpos( $min, '#u1 .sgs-nav-drawer-menu__accordion-summary:not(.sgs-nav-drawer-menu__accordion-summary--row){height:72px' ), 'itemMinHeight gives the expander the link height' );

// itemTrailingIconFontFamily: opt-in, only on the trailing icon, through the shared font family sanitiser.
ok( false === strpos( $base, 'font-family' ), 'unset itemTrailingIconFontFamily prints no font-family' );
ok( $base === sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconFontFamily' => '' ), $scope, $link ), 'an empty itemTrailingIconFontFamily equals unset output' );
$fam = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconFontFamily' => 'body' ), $scope, $link );
ok( false !== strpos( $fam, '#u1 .sgs-nav-drawer-menu__trailing-icon{font-family:var(--wp--preset--font-family--body);}' ), 'a preset slug prints its preset variable on the trailing icon' );
$list = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconFontFamily' => '"Open Sans", sans-serif' ), $scope, $link );
ok( false !== strpos( $list, '.sgs-nav-drawer-menu__trailing-icon{font-family:"Open Sans", sans-serif;}' ), 'a CSS font list is kept' );
$bad = sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconFontFamily' => 'x;}body{display:none' ), $scope, $link );
ok( false === strpos( $bad, ';}body' ) && false === strpos( $bad, '{display:none' ) && false === strpos( $bad, '}body{' ), 'an unsafe font family cannot break out of the rule' );
ok( false === strpos( sgs_nav_drawer_menu_parity_css( array( 'itemTrailingIconFontFamily' => 'var(--x;}' ), $scope, $link ), '--x;}' ), 'an unclosed var() reference is refused' );

echo "\n$pass passed, $fail failed\n";
exit( $fail > 0 ? 1 : 0 );
