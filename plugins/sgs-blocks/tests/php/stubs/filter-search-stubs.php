<?php
/**
 * Stand-ins for the two URL helpers sgs/filter-search's term list calls and the render harness does not define
 * (tests/php/FixR118Test.php loads this with auto_prepend_file). Each behaves like core for a plain relative URL.
 *
 * @package SGS\Blocks\Tests
 */

if ( ! function_exists( 'remove_query_arg' ) ) {
	function remove_query_arg( $key, $url = '' ) {
		return (string) $url;
	}
}

if ( ! function_exists( 'add_query_arg' ) ) {
	function add_query_arg( $key, $value = '', $url = '' ) {
		return (string) $url . ( str_contains( (string) $url, '?' ) ? '&' : '?' ) . rawurlencode( (string) $key ) . '=' . rawurlencode( (string) $value );
	}
}
