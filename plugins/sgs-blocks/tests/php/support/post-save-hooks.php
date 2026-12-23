<?php
/**
 * The CSS registry loaded over a tiny hook system, and a post save that fires the hooks WordPress fires.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable
$GLOBALS['sgs_test_hooks']  = array();
$GLOBALS['sgs_test_purges'] = 0;
if ( ! function_exists( 'add_action' ) ) {
	function add_action( $hook, $callback, $priority = 10, $args = 1 ) {
		$GLOBALS['sgs_test_hooks'][ $hook ][] = array( $callback, $args );
	}
}
if ( ! function_exists( 'add_filter' ) ) {
	function add_filter() {}
}
function has_action( $hook ) {
	return true;
}
function do_action( $hook, ...$values ) {
	if ( 'litespeed_purge_all' === $hook ) {
		++$GLOBALS['sgs_test_purges'];
	}
	foreach ( $GLOBALS['sgs_test_hooks'][ $hook ] ?? array() as $registered ) {
		$registered[0]( ...array_slice( $values, 0, $registered[1] ) );
	}
}
function get_option( $name, $fallback = false ) {
	return $fallback;
}
function update_option() {}
function wp_upload_dir() {
	return array( 'basedir' => sys_get_temp_dir() . '/sgs-no-such-dir', 'baseurl' => '' );
}
function trailingslashit( $path ) {
	return $path . '/';
}
function is_post_status_viewable( $status ) {
	return 'publish' === $status;
}
function wp_is_post_autosave( $id ) {
	return false;
}
function wp_is_post_revision( $id ) {
	return 'revision' === $GLOBALS['sgs_test_post']->post_type;
}
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-css-registry.php';

/** The status transition, then save_post, as wp_insert_post() fires them. */
function sgs_test_save_post( string $old, string $new_status, string $type ): void {
	$post                     = (object) array( 'ID' => 5, 'post_type' => $type, 'post_status' => $new_status );
	$GLOBALS['sgs_test_post'] = $post;
	do_action( 'transition_post_status', $new_status, $old, $post );
	do_action( 'save_post', 5, $post, true );
}
