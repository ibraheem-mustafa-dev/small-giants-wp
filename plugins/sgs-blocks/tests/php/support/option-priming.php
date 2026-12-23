<?php
/**
 * Stubs that record the hook and the options primed.
 *
 * @package SGS\Blocks\Tests
 */

$GLOBALS['sgs_test_hooks']  = array();
$GLOBALS['sgs_test_primed'] = array();

if ( ! function_exists( 'add_action' ) ) {
	function add_action( $tag, $callback, $priority = 10 ) {
		$GLOBALS['sgs_test_hooks'][ $tag ] = array(
			'callback' => $callback,
			'priority' => $priority,
		);
		return true;
	}
}
if ( ! function_exists( 'wp_prime_option_caches' ) ) {
	function wp_prime_option_caches( $names ) {
		$GLOBALS['sgs_test_primed'][] = $names;
	}
}
