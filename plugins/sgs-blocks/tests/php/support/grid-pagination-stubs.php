<?php
/**
 * The WordPress functions Grid_Pagination calls, for tests run in their own process.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable
if ( ! function_exists( 'sanitize_html_class' ) ) {
	function sanitize_html_class( $v ) {
		return $v;
	}
}
if ( ! function_exists( 'sanitize_key' ) ) {
	function sanitize_key( $v ) {
		return $v;
	}
}
if ( ! function_exists( 'absint' ) ) {
	function absint( $v ) {
		return abs( (int) $v );
	}
}
if ( ! function_exists( 'esc_attr' ) ) {
	function esc_attr( $v ) {
		return htmlspecialchars( (string) $v );
	}
}
if ( ! function_exists( 'esc_html' ) ) {
	function esc_html( $v ) {
		return htmlspecialchars( (string) $v );
	}
}
if ( ! function_exists( '__' ) ) {
	function __( $v ) {
		return $v;
	}
}
require_once dirname( __DIR__, 3 ) . '/includes/class-grid-pagination.php';
