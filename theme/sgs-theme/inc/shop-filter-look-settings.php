<?php
/**
 * The look of the shop's filter controls that the theme reads from the shop template's
 * blocks: capitals on the drawer's buttons, and whether the sort menu draws the theme's
 * arrow or the browser's own. Emitted as body classes that assets/css/woocommerce.css
 * reads, so no element carries an inline style. The option text size, the swatch growth,
 * the sticky column gap and the phone gap are painted by their owner blocks (the sgs-blocks
 * plugin, includes/woocommerce/shop-settings/css.php).
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

/**
 * `sgs-shop-sort-native` on <body> when the sort menu keeps the browser's arrow, `sgs-shop-sort-joined` when its open list joins the button,
 * `sgs-shop-drawer-caps` when the drawer's buttons are in capitals.
 *
 * @param string[] $classes Body classes.
 * @return string[]
 */
function add_shop_filter_look_body_class( array $classes ): array {
	$arrow = shop_block_setting( 'sgs_shop_sort_arrow', 'theme' );
	if ( 'browser' === $arrow ) {
		$classes[] = 'sgs-shop-sort-native';
	} elseif ( 'joined' === $arrow ) {
		$classes[] = 'sgs-shop-sort-joined';
	}
	if ( wp_validate_boolean( shop_block_setting( 'sgs_shop_drawer_caps', false ) ) ) {
		$classes[] = 'sgs-shop-drawer-caps';
	}
	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_filter_look_body_class' );
