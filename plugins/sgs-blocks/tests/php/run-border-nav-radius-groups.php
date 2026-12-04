<?php
/**
 * Child-process runner for BorderNavFamilyMoveTest's radius-only groups.
 *
 * The radius path calls wp_style_engine_get_styles(); several test files stub it differently, so the first one PHPUnit
 * loads wins. This runner loads only the stub in WordPress's own return shape, builds each group's CSS the way its render
 * path does (unset, then a saved length), and prints the CSS as JSON.
 *
 * Usage: php tests/php/run-border-nav-radius-groups.php <base64 of the JSON cases>
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

define( 'ABSPATH', __DIR__ . '/' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- WordPress's own constant, outside WordPress.

require_once __DIR__ . '/stubs/wp-functions.php';
require_once __DIR__ . '/stubs/style-engine-border-radius.php';

$sgs_dir = dirname( __DIR__, 2 ) . '/includes/';
foreach ( array( 'helpers-responsive.php', 'helpers-border-style.php', 'helpers-hover-state.php', 'helpers-motion-easing.php', 'helpers-css-safety.php', 'helpers-tokens.php', 'helpers-box.php', 'helpers-item-effects.php', 'mega-panel-drawer-extras-css.php', 'nav-drawer-chrome-extras-css.php', 'nav-drawer-menu-extras-css.php', 'nav-menu-item-padding-css.php' ) as $sgs_file ) {
	if ( is_file( $sgs_dir . $sgs_file ) ) {
		require_once $sgs_dir . $sgs_file;
	}
}

/**
 * One group's CSS for the given attributes.
 *
 * @param string $group Group key.
 * @param array  $attrs Attributes.
 * @return string CSS.
 */
function sgs_test_group_css( string $group, array $attrs ): string {
	switch ( $group ) {
		case 'drawerShell':
		case 'drawerLink':
			return sgs_mega_panel_drawer_shell_css( $attrs, '.u', '.u .row' );
		case 'drawerCardTag':
			return sgs_mega_panel_drawer_card_tag_css( $attrs, '.u .aside' );
		case 'chromeLogoBox':
			return sgs_nav_drawer_chrome_extras_css( $attrs, '.u', true );
		case 'itemMedia':
			return sgs_nav_drawer_menu_extras_css( $attrs + array( 'itemMedia' => 'featured-image' ), '.u' );
		case 'itemBadge':
			return sgs_nav_item_badge_css( '.u .badge', $attrs );
	}
	return '';
}

$sgs_cases   = json_decode( (string) base64_decode( (string) ( $argv[1] ?? '' ), true ), true );
$sgs_results = array();
foreach ( $sgs_cases as $sgs_name => $sgs_case ) {
	$sgs_results[ $sgs_name ] = array(
		'unset' => sgs_test_group_css( $sgs_case['group'], array() ),
		'set'   => sgs_test_group_css( $sgs_case['group'], $sgs_case['attrs'] ),
	);
}
echo json_encode( $sgs_results, JSON_THROW_ON_ERROR ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped, WordPress.WP.AlternativeFunctions.json_encode_json_encode -- JSON to a test process, outside WordPress.
