<?php
/**
 * WooCommerce Related Products collection with "related by" nothing: every other product.
 *
 * The Product Collection block's Related Products collection has two toggles,
 * "Categories" and "Tags" (`query.relatedBy`). WooCommerce lists only products
 * sharing one of the shown product's ticked terms, and with both unticked it
 * lists nothing. Here, for a block whose own query says both are unticked, no
 * term has to be shared, so every other product is listed (WooCommerce's own
 * `woocommerce_product_related_posts_force_display` filter), with the block's
 * order and count. It covers the page and the editor preview.
 *
 * Only that collection's own query counts. Other callers of
 * `wc_get_related_products()`, and a plugin or theme that switches the two
 * `relate_by` filters off for the whole site, keep WooCommerce's behaviour.
 *
 * WooCommerce hands the collection at most 100 related products, so on a shop
 * with more than that the list is drawn from a random 100 on each request.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Whether the collection being queried right now asks to be related by nothing.
 *
 * @param bool|null $set New value; omit to read.
 * @return bool
 */
function sgs_related_by_nothing( ?bool $set = null ): bool {
	static $asked = false;

	if ( null !== $set ) {
		$asked = $set;
	}

	return $asked;
}

/**
 * Whether a collection's query is Related Products with both toggles off.
 *
 * A query with no `relatedBy` at all is WooCommerce's default: both on.
 *
 * @param mixed $collection The collection's name.
 * @param mixed $related_by The query's `relatedBy`.
 * @return bool
 */
function sgs_is_related_by_nothing( $collection, $related_by ): bool {
	return 'woocommerce/product-collection/related' === $collection
		&& is_array( $related_by )
		&& ! rest_sanitize_boolean( $related_by['categories'] ?? false )
		&& ! rest_sanitize_boolean( $related_by['tags'] ?? false );
}

/**
 * Mark the front end query of such a collection. Runs before WooCommerce builds it (priority 10).
 *
 * @param array     $query The query variables, passed through.
 * @param \WP_Block $block The block asking.
 * @return array
 */
function sgs_related_by_nothing_front_start( $query, $block ) {
	sgs_related_by_nothing( sgs_is_related_by_nothing( $block->context['collection'] ?? '', $block->context['query']['relatedBy'] ?? null ) );

	return $query;
}
add_filter( 'query_loop_block_query_vars', __NAMESPACE__ . '\\sgs_related_by_nothing_front_start', 9, 2 );

/**
 * Mark the editor preview query of such a collection. Runs before WooCommerce builds it (priority 10).
 *
 * @param array            $query   The query variables, passed through.
 * @param \WP_REST_Request $request The preview request.
 * @return array
 */
function sgs_related_by_nothing_preview_start( $query, $request ) {
	$context = $request->get_param( 'productCollectionQueryContext' );

	sgs_related_by_nothing( sgs_is_related_by_nothing( $context['collection'] ?? '', $request->get_param( 'relatedBy' ) ) );

	return $query;
}
add_filter( 'rest_product_query', __NAMESPACE__ . '\\sgs_related_by_nothing_preview_start', 9, 2 );

/**
 * Clear the mark once WooCommerce has built the query.
 *
 * @param array $query The query variables, passed through.
 * @return array
 */
function sgs_related_by_nothing_end( $query ) {
	sgs_related_by_nothing( false );

	return $query;
}
add_filter( 'query_loop_block_query_vars', __NAMESPACE__ . '\\sgs_related_by_nothing_end', 11 );
add_filter( 'rest_product_query', __NAMESPACE__ . '\\sgs_related_by_nothing_end', 11 );

/**
 * Relate every product while the marked collection is being queried.
 *
 * @param bool $force Whether every product is already counted as related.
 * @return bool
 */
function sgs_related_by_nothing_lists_all( $force ): bool {
	return $force || sgs_related_by_nothing();
}
add_filter( 'woocommerce_product_related_posts_force_display', __NAMESPACE__ . '\\sgs_related_by_nothing_lists_all' );
