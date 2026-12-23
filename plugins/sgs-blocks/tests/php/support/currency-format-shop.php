<?php
/**
 * A euro shop with the symbol after the amount, for tests run in their own process.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable
function get_woocommerce_currency_symbol() {
	return '&euro;';
}
function wc_get_price_decimals() {
	return 2;
}
function wc_get_price_decimal_separator() {
	return ',';
}
function wc_get_price_thousand_separator() {
	return '.';
}
function get_option( $name, $fallback = false ) {
	return 'woocommerce_currency_pos' === $name ? 'right_space' : $fallback;
}
if ( ! function_exists( 'add_action' ) ) {
	function add_action() {}
}
if ( ! function_exists( 'add_filter' ) ) {
	function add_filter() {}
}
require_once dirname( __DIR__, 3 ) . '/includes/price-trim-zeros.php';
require_once dirname( __DIR__, 3 ) . '/includes/gift-card/class-gift-card-money.php';
