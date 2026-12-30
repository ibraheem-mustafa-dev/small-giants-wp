<?php
/**
 * The product filters and the sort menu while the chosen filters leave a shop listing empty.
 *
 * WooCommerce draws each filter's choices from the products the listing holds, and the sort menu only when it holds
 * any, so a choice nothing matches would take away the very controls that undo it. While the shopper's filters leave
 * the page's own listing empty, each filter's choices come from the same listing without those filters, and the sort
 * menu stays. A listing with products, and one that is empty with no filter chosen, are left as WooCommerce draws them.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

add_filter( 'woocommerce_pre_product_filter_data', __NAMESPACE__ . '\sgs_filter_data_without_choices', 20, 4 );
add_filter( 'render_block_data', __NAMESPACE__ . '\sgs_keep_sort_menu_when_filtered_empty', 20 );
add_filter( 'render_block_woocommerce/catalog-sorting', __NAMESPACE__ . '\sgs_restore_listing_total', 1 );

/**
 * A listing's query without the filters the shopper chose.
 *
 * @param array<string,mixed> $query_vars The listing's query.
 * @return array<string,mixed> The same query when no filter is chosen.
 */
function sgs_query_without_filter_choices( array $query_vars ): array {
	$chosen = array_filter( $query_vars, static fn( $value ) => is_scalar( $value ) && '' !== trim( (string) $value ) );
	$chosen = sgs_clear_filter_params( 'filters', array_keys( $chosen ) );
	if ( ! $chosen ) {
		return $query_vars;
	}
	if ( is_array( $query_vars['tax_query'] ?? null ) ) {
		// WooCommerce can hold a chosen rating or attribute as a clause of the listing's own taxonomy query.
		foreach ( $query_vars['tax_query'] as $key => $clause ) {
			$taxonomy = is_array( $clause ) ? (string) ( $clause['taxonomy'] ?? '' ) : '';
			if ( isset( $clause['rating_filter'] ) || ( str_starts_with( $taxonomy, 'pa_' ) && in_array( 'filter_' . substr( $taxonomy, 3 ), $chosen, true ) ) ) {
				unset( $query_vars['tax_query'][ $key ] );
			}
		}
	}
	return array_diff_key( $query_vars, array_flip( $chosen ) );
}

/**
 * Whether the shopper's chosen filters leave the page's own product listing empty.
 *
 * @return bool
 */
function sgs_listing_is_filtered_empty(): bool {
	global $wp_query;
	return $wp_query instanceof \WP_Query
		&& 'product_query' === $wp_query->get( 'wc_query' )
		&& 0 === (int) $wp_query->found_posts
		&& sgs_query_without_filter_choices( $wp_query->query_vars ) !== $wp_query->query_vars;
}

/**
 * A filter's choices from the listing without the chosen filters, while those filters leave it empty.
 *
 * @param mixed               $data       Null, or data another filter supplies.
 * @param string              $type       price, stock, rating, attribute or taxonomy.
 * @param array<string,mixed> $query_vars The query the choices are counted from.
 * @param array<string,mixed> $extra      The taxonomy counted, for an attribute or a taxonomy.
 * @return mixed
 */
function sgs_filter_data_without_choices( $data, $type, $query_vars, $extra ) {
	$provider = '\Automattic\WooCommerce\Internal\ProductFilters\FilterDataProvider';
	$clauses  = '\Automattic\WooCommerce\Internal\ProductFilters\QueryClauses';
	if ( null !== $data || ! is_array( $query_vars ) || 'product_query' !== ( $query_vars['wc_query'] ?? '' ) || ! class_exists( $provider ) || ! class_exists( $clauses ) || ! sgs_listing_is_filtered_empty() ) {
		return $data;
	}
	$unfiltered = sgs_query_without_filter_choices( $query_vars );
	if ( $unfiltered === $query_vars ) {
		return $data;
	}
	$counts = wc_get_container()->get( $provider )->with( wc_get_container()->get( $clauses ) );
	switch ( $type ) {
		case 'price':
			return $counts->get_filtered_price( $unfiltered );
		case 'stock':
			return $counts->get_stock_status_counts( $unfiltered, array_keys( wc_get_product_stock_status_options() ) );
		case 'rating':
			return $counts->get_rating_counts( $unfiltered );
		case 'attribute':
			return $counts->get_attribute_counts( $unfiltered, (string) ( $extra['taxonomy'] ?? '' ) );
		case 'taxonomy':
			return $counts->get_taxonomy_counts( $unfiltered, (string) ( $extra['taxonomy'] ?? '' ) );
	}
	return $data;
}

/**
 * Lets WooCommerce print the sort menu of a listing the chosen filters leave empty: it prints one only for a listing
 * with products, so the listing counts as holding one while the menu is drawn.
 *
 * @param array<string,mixed> $block The block about to render.
 * @return array<string,mixed>
 */
function sgs_keep_sort_menu_when_filtered_empty( $block ) {
	if ( 'woocommerce/catalog-sorting' === ( $block['blockName'] ?? '' ) && function_exists( 'wc_set_loop_prop' ) && sgs_listing_is_filtered_empty() && 0 === (int) wc_get_loop_prop( 'total', 0 ) ) {
		wc_set_loop_prop( 'total', 1 );
	}
	return $block;
}

/**
 * Gives the listing its own total back once the sort menu is drawn.
 *
 * @param mixed $content The rendered sort menu.
 * @return mixed
 */
function sgs_restore_listing_total( $content ) {
	if ( function_exists( 'wc_set_loop_prop' ) && sgs_listing_is_filtered_empty() ) {
		wc_set_loop_prop( 'total', 0 );
	}
	return $content;
}
