<?php
/**
 * A block's real render.php on a shop listing, for ShopHeadingTest: the render harness requires this file in its own
 * scope (--render-file). The case comes from the SGS_SHOP_HEADING_CASE environment variable: `block` (`heading`, the
 * default, or `label`), `found` (how many products the listing's query found), `listing` (the request is a
 * shop listing), `get` (the address's parameters), `archive` ({taxonomy, slug}: a term's own page), `canonical` (also run
 * the canonical printer and append what it prints).
 *
 * @package SGS\Blocks\Tests
 */

$sgs_case = json_decode( (string) getenv( 'SGS_SHOP_HEADING_CASE' ), true ) ?: array();
$_GET     = $sgs_case['get'] ?? array(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- test input.

$GLOBALS['sgs_test_shop_case'] = $sgs_case;
// The listing's own query, as WordPress holds it on the shop.
$GLOBALS['wp_query'] = (object) array( 'found_posts' => $sgs_case['found'] ?? 0 );

if ( ! function_exists( 'is_shop' ) ) {
	function is_shop() {
		return ! empty( $GLOBALS['sgs_test_shop_case']['listing'] ) && empty( $GLOBALS['sgs_test_shop_case']['archive'] );
	}
	function is_product_taxonomy() {
		return ! empty( $GLOBALS['sgs_test_shop_case']['archive'] );
	}
	function get_queried_object() {
		$archive = $GLOBALS['sgs_test_shop_case']['archive'] ?? null;
		return $archive ? (object) $archive : null;
	}
}
if ( ! function_exists( 'wp_unslash' ) ) {
	function wp_unslash( $value ) {
		return $value;
	}
}
if ( ! function_exists( 'get_query_var' ) ) {
	function get_query_var( $name, $fallback = '' ) {
		return $fallback;
	}
}
if ( ! function_exists( 'get_pagenum_link' ) ) {
	function get_pagenum_link( $page = 1, $escape = true ) {
		return 'https://example.test/shop/?' . http_build_query( $_GET ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- test input.
	}
}
if ( ! function_exists( 'remove_query_arg' ) ) {
	function remove_query_arg( $key, $url ) {
		$parts = explode( '?', (string) $url, 2 );
		parse_str( $parts[1] ?? '', $query );
		unset( $query[ $key ] );
		return $parts[0] . ( $query ? '?' . http_build_query( $query ) : '' );
	}
}

require dirname( __DIR__, 3 ) . '/src/blocks/' . ( 'label' === ( $sgs_case['block'] ?? '' ) ? 'label' : 'heading' ) . '/render.php';

if ( ! empty( $sgs_case['canonical'] ) && function_exists( 'SGS\Blocks\sgs_shop_heading_canonical' ) ) {
	\SGS\Blocks\sgs_shop_heading_canonical();
}
