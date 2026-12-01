<?php
/**
 * Plugin Name: SGS local copies load no tag manager or analytics plugin (local mirror only)
 * Description: A local copy is made from a client's site and carries its plugins, so a tag manager there prints the client's
 * live container: local visits reach the client's real analytics and the container's widgets (a floating review badge) draw
 * over a clone's pages. On a visitor's request (front end and REST) this plugin leaves the tag and analytics plugins below out
 * of the active list, so the copy renders only what WordPress and SGS print. The stored list is never changed by it: the
 * admin screens and WP-CLI, where plugins are switched on and off, read it unfiltered, and any other save of the list keeps
 * the hidden entries that were stored. Installed on the WSL mirrors by scripts/local-wp/sync-build.sh; never deployed to a
 * hosted site.
 *
 * @package SGS\LocalWP
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The plugin files kept off on a local copy: tag managers and analytics, which load third-party scripts that are no part of
 * the site's own rendering.
 *
 * @return string[] Plugin files as `active_plugins` lists them.
 */
function sgs_local_no_tracking_plugins(): array {
	return array(
		'duracelltomi-google-tag-manager/duracelltomi-google-tag-manager-for-wordpress.php',
		'google-site-kit/google-site-kit.php',
		'google-analytics-for-wordpress/googleanalytics.php',
		'ga-google-analytics/ga-google-analytics.php',
		'insert-headers-and-footers/ihaf.php',
		'facebook-for-woocommerce/facebook-for-woocommerce.php',
		'pixelyoursite/facebook-pixel-master.php',
	);
}

/**
 * Whether this request reads the active list unfiltered: the admin screens and WP-CLI, where plugins are switched.
 *
 * @return bool
 */
function sgs_local_no_tracking_reads_raw(): bool {
	return is_admin() || ( defined( 'WP_CLI' ) && WP_CLI );
}

add_filter(
	'option_active_plugins',
	static function ( $active ) {
		if ( ! is_array( $active ) || sgs_local_no_tracking_reads_raw() ) {
			return $active;
		}
		return array_values( array_diff( $active, sgs_local_no_tracking_plugins() ) );
	}
);

// A save made from a filtered read (a visitor request that updates the list) keeps the hidden entries the stored list holds.
add_filter(
	'pre_update_option_active_plugins',
	static function ( $value ) {
		global $wpdb;
		if ( ! is_array( $value ) || sgs_local_no_tracking_reads_raw() ) {
			return $value;
		}
		$stored = maybe_unserialize( $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", 'active_plugins' ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- the stored value, unfiltered by this plugin's own read filter.
		$kept   = is_array( $stored ) ? array_intersect( $stored, sgs_local_no_tracking_plugins() ) : array();
		return array_values( array_unique( array_merge( $value, $kept ) ) );
	}
);
