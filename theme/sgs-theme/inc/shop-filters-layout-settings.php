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

/**
 * The most options a WooCommerce checkbox filter list can print in the plain panel: past any list a shop holds, so the
 * block's own display limit never cuts a list short.
 */
const FILTER_LIST_DISPLAY_LIMIT = 9999;

/**
 * With the plain filter panel on, a checkbox filter list (the brand list) shows every option in its one scrolling box and
 * prints no "Show N more" button: the block's Interactivity context starts expanded with a display limit no list reaches.
 * WooCommerce prints the first 15 options on the server and the rest through its Interactivity template; without script the
 * server still prints those 15 (the same as before). The default panel and any block whose context holds no display limit are
 * left as WooCommerce prints them.
 *
 * @param string $block_content The rendered `woocommerce/product-filter-checkbox-list` block.
 * @return string The block with its context expanded, or as printed.
 */
function expand_plain_filter_list( string $block_content ): string {
	if ( 'plain' !== shop_block_setting( 'sgs_shop_filter_panel_style', 'panel' ) ) {
		return $block_content;
	}

	$tags = new \WP_HTML_Tag_Processor( $block_content );
	if ( ! $tags->next_tag( array( 'tag_name' => 'div' ) ) ) {
		return $block_content;
	}

	$raw     = $tags->get_attribute( 'data-wp-context' );
	$context = is_string( $raw ) ? json_decode( $raw, true ) : null;
	if ( ! is_array( $context ) || ! array_key_exists( 'displayLimit', $context ) ) {
		return $block_content;
	}

	$context['displayLimit'] = FILTER_LIST_DISPLAY_LIMIT;
	$context['isExpanded']   = true;
	$tags->set_attribute( 'data-wp-context', wp_json_encode( $context ) );
	return $tags->get_updated_html();
}
add_filter( 'render_block_woocommerce/product-filter-checkbox-list', __NAMESPACE__ . '\expand_plain_filter_list' );
