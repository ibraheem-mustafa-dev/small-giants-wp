<?php
/**
 * Links that clear a product filter from the message a product list shows when nothing matches.
 *
 * WooCommerce's chips clear from inside the filters block only, and its own "clear any filters" link leaves category
 * and brand filters in place. Inside `woocommerce/product-collection-no-results`, a link or button whose address is
 * `#clear-filters` clears every filter, and one naming filters (`#clear-price`, `#clear-product_cat`, `#clear-<attribute>`,
 * several with a comma) clears those and keeps the rest. The address becomes the page's own without those filters, so the
 * link works before any script has loaded, and the list refreshes in place through WooCommerce's own navigation.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

add_filter( 'render_block_woocommerce/product-collection-no-results', __NAMESPACE__ . '\sgs_clear_filter_links' );

/**
 * The query parameters a clear address drops.
 *
 * @param string   $names   What follows `#clear-`: `filters`, or filter names separated by commas.
 * @param string[] $present Parameter names on the current address.
 * @return string[] Empty when nothing named is a filter.
 */
function sgs_clear_filter_params( string $names, array $present ): array {
	if ( 'filters' === $names ) {
		$known = array( 'min_price', 'max_price', 'rating_filter' );
		if ( function_exists( 'wc_get_container' ) && class_exists( '\Automattic\WooCommerce\Internal\ProductFilters\Params' ) ) {
			$known = array_merge( $known, (array) wc_get_container()->get( \Automattic\WooCommerce\Internal\ProductFilters\Params::class )->get_param_keys() );
		}
		$known = array_merge( $known, ...array_map( __NAMESPACE__ . '\sgs_chip_group_param_keys', array( 'taxonomy/product_cat', 'taxonomy/product_tag', 'taxonomy/product_brand' ) ) );
		return array_values(
			array_filter(
				array_map( 'strval', $present ),
				static fn( $key ) => in_array( $key, $known, true ) || 1 === preg_match( '/^(filter|query_type)_/', $key )
			)
		);
	}
	$keys = array();
	foreach ( array_filter( array_map( 'trim', explode( ',', $names ) ) ) as $name ) {
		$type = 'price' === $name ? 'price' : ( taxonomy_exists( $name ) ? 'taxonomy/' . $name : ( taxonomy_exists( 'pa_' . $name ) ? 'attribute/' . $name : '' ) );
		$keys = array_merge( $keys, sgs_chip_group_param_keys( $type ) );
	}
	return $keys;
}

/**
 * Give the clear links of the "nothing matches" message their address.
 *
 * @param mixed $block_content Rendered message (empty while the list has products).
 * @return mixed
 */
function sgs_clear_filter_links( $block_content ) {
	if ( ! is_string( $block_content ) || false === strpos( $block_content, '#clear-' ) ) {
		return $block_content;
	}
	$tags = new \WP_HTML_Tag_Processor( $block_content );
	while ( $tags->next_tag( 'a' ) ) {
		$href = (string) $tags->get_attribute( 'href' );
		if ( 1 !== preg_match( '/^#clear-(.+)$/', $href, $named ) ) {
			continue;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- reads the parameter names only.
		$present = array_keys( $_GET );
		$keys    = sgs_clear_filter_params( rawurldecode( $named[1] ), $present );
		// A list's own page number goes too: the cleared list starts at its first page.
		$pages = array_filter( array_map( 'strval', $present ), static fn( $key ) => 1 === preg_match( '/^(paged|query-\d+-page|query-page)$/', $key ) );
		$tags->set_attribute( 'href', esc_url_raw( remove_query_arg( array_merge( $keys, $pages ) ) ) );
		$tags->set_attribute( 'data-wp-on--click', 'woocommerce/product-collection::actions.navigate' );
	}
	return $tags->get_updated_html();
}
