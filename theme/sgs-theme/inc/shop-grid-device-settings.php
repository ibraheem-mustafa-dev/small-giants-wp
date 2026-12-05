<?php
/**
 * SGS Shop Filters: the product grid's per-device settings. The sgs-blocks plugin owns them as attributes of the shop
 * template's product list block (`sgsShopGridColumns`, `sgsShopCardMinWidth`, `sgsShopGridGap`) and prints their CSS
 * itself (includes/woocommerce/shop-settings/css.php). The theme keeps the one thing that cannot be scoped to that
 * block: a body class.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * `sgs-shop-cards-upright` on <body> when the product list is set to two or more columns on any device: woocommerce.css
 * then keeps the product cards upright where a narrow grid would otherwise turn each into a one-a-row strip.
 *
 * @param string[] $classes Existing body classes.
 * @return string[] Filtered body classes.
 */
function add_shop_grid_device_body_class( array $classes ): array {
	if ( function_exists( '\SGS\Blocks\sgs_shop_columns_upright' ) && \SGS\Blocks\sgs_shop_columns_upright() ) {
		$classes[] = 'sgs-shop-cards-upright';
	}

	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_grid_device_body_class' );
