<?php
/**
 * Stand-ins for WcClassicStylesTrimTest, loaded in that test's own process: the style registry, the page tests and the
 * optimiser's classic-markup flag, each driven by globals the test sets.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound -- stand-ins for WordPress and WooCommerce functions.

namespace SGS\Blocks {
	if ( ! function_exists( __NAMESPACE__ . '\\sgs_wc_classic_markup_rendered' ) ) {
		/** Stand-in for the optimiser's classic-markup flag, driven by the test. */
		function sgs_wc_classic_markup_rendered(): bool {
			return ! empty( $GLOBALS['sgs_test_page']['classic'] );
		}
	}
}

namespace {
	if ( ! defined( 'SGS_BLOCKS_PATH' ) ) {
		define( 'SGS_BLOCKS_PATH', dirname( __DIR__, 3 ) . '/' );
	}
	if ( ! defined( 'SGS_BLOCKS_URL' ) ) {
		define( 'SGS_BLOCKS_URL', 'https://example.test/wp-content/plugins/sgs-blocks/' );
	}
	if ( ! function_exists( 'add_action' ) ) {
		function add_action(): void {} // phpcs:ignore
	}
	if ( ! function_exists( 'wp_style_is' ) ) {
		function wp_style_is( $handle, $status = 'enqueued' ) { // phpcs:ignore
			return in_array( $handle, $GLOBALS['sgs_test_enqueued_styles'] ?? array(), true );
		}
	}
	if ( ! function_exists( 'wp_dequeue_style' ) ) {
		function wp_dequeue_style( $handle ): void { // phpcs:ignore
			$GLOBALS['sgs_test_dequeued_styles'][] = $handle;
			$GLOBALS['sgs_test_enqueued_styles']   = array_values( array_diff( $GLOBALS['sgs_test_enqueued_styles'] ?? array(), array( $handle ) ) );
		}
	}
	if ( ! function_exists( 'wp_styles' ) ) {
		function wp_styles() { // phpcs:ignore
			return $GLOBALS['sgs_test_wp_styles'];
		}
	}
	if ( ! function_exists( 'wp_is_block_theme' ) ) {
		function wp_is_block_theme() { // phpcs:ignore
			return true;
		}
	}
	if ( ! function_exists( 'is_woocommerce' ) ) {
		function is_woocommerce() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_woocommerce'] );
		}
	}
	if ( ! function_exists( 'is_cart' ) ) {
		function is_cart() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_cart'] );
		}
	}
	if ( ! function_exists( 'is_checkout' ) ) {
		function is_checkout() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_checkout'] );
		}
	}
	if ( ! function_exists( 'is_account_page' ) ) {
		function is_account_page() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_account_page'] );
		}
	}
	if ( ! function_exists( 'is_store_notice_showing' ) ) {
		function is_store_notice_showing() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_store_notice_showing'] );
		}
	}

	require_once __DIR__ . '/apply-filters-override-stub.php';
	require_once dirname( __DIR__, 3 ) . '/includes/wc-classic-styles-trim.php';

	/** A style registry stand-in: registered handles with src, ver and extra, and add_data(). */
	class Sgs_Test_Wc_Trim_Styles { // phpcs:ignore
		public $registered = array();
		public function add_data( $handle, $key, $value ) {
			$this->registered[ $handle ]->extra[ $key ] = $value;
			return true;
		}
	}

}
