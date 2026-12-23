<?php
/**
 * The price filter on a shop that enters prices one way and shows them the other with regard to tax.
 *
 * On such a shop WooCommerce below 11.3.0 lists the tax classes in use with `$wpdb->get_col()`, which hands the Standard
 * class (an empty string) back as null, and then passes each one to a `string` parameter: every address with
 * `min_price` or `max_price` answers with a server error. WooCommerce keeps that list in the object cache and reads it
 * from there first, so the list is put there as strings before the price clauses are built. Nothing is stored in the
 * database, and no price or tax setting changes.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Fill WooCommerce's cached list of tax classes with strings when a query filters by price.
 *
 * Runs on `posts_clauses` one step before WooCommerce's own callbacks and returns the clauses as they came.
 *
 * @param array     $clauses Query clauses.
 * @param \WP_Query $query   The query being built.
 * @return array
 */
function sgs_prime_price_filter_tax_classes( $clauses, $query ) {
	if ( ! $query->get( 'min_price' ) && ! $query->get( 'max_price' ) ) {
		return $clauses;
	}
	if ( ! defined( 'WC_VERSION' ) || version_compare( WC_VERSION, '11.3.0', '>=' ) || ! class_exists( '\WC_Cache_Helper' ) ) {
		return $clauses;
	}

	$key    = \WC_Cache_Helper::get_cache_prefix( 'filter_clauses' ) . 'tax_classes';
	$cached = wp_cache_get( $key );
	// A persistent object cache can already hold the list with its null: WooCommerce stores it before it fails.
	if ( is_array( $cached ) && $cached && ! in_array( null, $cached, true ) ) {
		return $clauses;
	}

	global $wpdb;
	$classes = $wpdb->get_col( "SELECT DISTINCT tax_class FROM {$wpdb->wc_product_meta_lookup}" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- WooCommerce's own query, cached below; the table name is its own.
	wp_cache_set( $key, array_map( 'strval', $classes ) );

	return $clauses;
}
add_filter( 'posts_clauses', __NAMESPACE__ . '\\sgs_prime_price_filter_tax_classes', 9, 2 );
