<?php
/**
 * SGS Shop Filters — the narrow-screen layout, filter panel style and desktop heading, as body classes. The settings
 * are attributes of the shop template's blocks, read through `shop_block_setting()`; the card minimum width and the
 * gaps are painted by the product list block itself (the sgs-blocks plugin, includes/woocommerce/shop-settings/css.php).
 * Each default renders what the stylesheet draws when nothing is set; see the CSS comments in assets/css/woocommerce.css
 * for the selectors each class feeds.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

/**
 * Add the narrow-grid and plain-filter-panel body classes when their
 * settings are turned on. Both classes are only ever matched inside a
 * `.sgs-shop-layout` / `#sgs-shop-filters` selector in woocommerce.css, so
 * adding them site-wide (rather than only on shop pages) is harmless: they
 * do nothing outside those selectors' contexts.
 *
 * @param string[] $classes Existing body classes.
 * @return string[] Filtered body classes.
 */
function add_shop_layout_body_classes( array $classes ): array {
	if ( 'grid' === shop_block_setting( 'sgs_shop_narrow_layout', 'rows' ) ) {
		$classes[] = 'sgs-shop-narrow-grid';
	}

	if ( 'plain' === shop_block_setting( 'sgs_shop_filter_panel_style', 'panel' ) ) {
		$classes[] = 'sgs-shop-filters-plain';
	}

	if ( ! wp_validate_boolean( shop_block_setting( 'sgs_shop_filter_desktop_heading', true ) ) ) {
		$classes[] = 'sgs-shop-filters-no-desktop-heading';
	}

	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_layout_body_classes' );
