<?php
/**
 * Stubs that count fetches of the saved shop template and fire the post cache hook.
 *
 * @package SGS\Blocks\Tests
 */

$GLOBALS['sgs_test_fetches']    = 0;
$GLOBALS['sgs_test_stylesheet'] = 'sgs-theme';
$GLOBALS['sgs_test_cleaners']   = array();

if ( ! function_exists( 'add_action' ) ) {
	function add_action( $tag, $callback ) {
		if ( 'clean_post_cache' === $tag ) {
			$GLOBALS['sgs_test_cleaners'][] = $callback;
		}
		return true;
	}
}
if ( ! function_exists( 'get_stylesheet' ) ) {
	function get_stylesheet() {
		return $GLOBALS['sgs_test_stylesheet'];
	}
}
if ( ! function_exists( 'get_block_template' ) ) {
	function get_block_template( $id, $type = 'wp_template' ) {
		++$GLOBALS['sgs_test_fetches'];
		return null === $GLOBALS['sgs_test_template'] ? null : (object) array( 'content' => $GLOBALS['sgs_test_template'] );
	}
}

function sgs_test_clean_post_cache( $post_type ) {
	foreach ( $GLOBALS['sgs_test_cleaners'] as $cleaner ) {
		$cleaner( 1, (object) array( 'post_type' => $post_type ) );
	}
}
