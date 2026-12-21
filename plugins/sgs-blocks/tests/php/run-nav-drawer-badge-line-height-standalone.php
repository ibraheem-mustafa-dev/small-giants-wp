<?php
/**
 * Standalone runner for the nav drawer's itemBadgeLineHeight (includes/nav-drawer-menu-parity-css.php, which
 * prints the badge's type through includes/nav-menu-item-padding-css.php::sgs_nav_item_badge_css). Unset prints
 * no line-height (the badge inherits the row's); a per-device value prints on the badge part only, unitless
 * unless itemBadgeLineHeightUnit names a unit; block.json declares the setting and maps it to the badge part.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-nav-drawer-badge-line-height-standalone.php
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
$inc = dirname( __DIR__, 2 ) . '/includes/';
require_once $inc . 'helpers-tokens.php';
require_once $inc . 'helpers-responsive.php';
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
$badge = '#u1 .sgs-nav-drawer-menu__badge';

$base = sgs_nav_drawer_menu_parity_css( array(), $scope, $link );
ok( false === strpos( $base, 'line-height' ), 'unset itemBadgeLineHeight prints no line-height' );
ok( $base === sgs_nav_drawer_menu_parity_css( array( 'itemBadgeLineHeight' => array() ), $scope, $link ), 'an empty itemBadgeLineHeight equals unset output' );

$one = sgs_nav_drawer_menu_parity_css( array( 'itemBadgeLineHeight' => array( 'desktop' => 1.2 ) ), $scope, $link );
ok( false !== strpos( $one, $badge . '{line-height:1.2;}' ) || false !== strpos( $one, $badge . '{line-height:1.2}' ), 'a desktop value prints a unitless line-height on the badge' );
ok( 1 === substr_count( $one, 'line-height' ), 'one value prints one line-height rule, nowhere else' );

$tiers = sgs_nav_drawer_menu_parity_css( array( 'itemBadgeLineHeight' => array( 'desktop' => 1.2, 'mobile' => 1.4 ) ), $scope, $link );
ok( false !== strpos( $tiers, 'line-height:1.4' ) && false !== strpos( $tiers, '@media' ), 'a mobile value prints inside a media query' );

$em = sgs_nav_drawer_menu_parity_css( array( 'itemBadgeLineHeight' => array( 'desktop' => 1.5 ), 'itemBadgeLineHeightUnit' => 'em' ), $scope, $link );
ok( false !== strpos( $em, 'line-height:1.5em' ), 'itemBadgeLineHeightUnit em prints the unit' );

$bad = sgs_nav_drawer_menu_parity_css( array( 'itemBadgeLineHeight' => array( 'desktop' => '1;}body{display:none' ) ), $scope, $link );
ok( false === strpos( $bad, 'display:none' ), 'an unsafe line height cannot break out of the rule' );

// WordPress discards a block attribute its block.json does not declare, so the setting must be declared.
$json  = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/nav-drawer-menu/block.json' ), true );
$attrs = $json['attributes'] ?? array();
ok( 'object' === ( $attrs['itemBadgeLineHeight']['type'] ?? '' ) && array() === ( $attrs['itemBadgeLineHeight']['default'] ?? null ), 'block.json declares itemBadgeLineHeight as an empty per-device object' );
ok( 'string' === ( $attrs['itemBadgeLineHeightUnit']['type'] ?? '' ) && '' === ( $attrs['itemBadgeLineHeightUnit']['default'] ?? null ), 'block.json declares itemBadgeLineHeightUnit, unitless by default' );
ok( 'itemBadgeLineHeight' === ( $json['supports']['sgs']['elements']['badge']['attrMap']['css:line-height'] ?? '' ), 'the badge element maps css:line-height to itemBadgeLineHeight' );

echo "\n$pass passed, $fail failed\n";
exit( $fail > 0 ? 1 : 0 );
