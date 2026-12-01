<?php
/**
 * Plugin Name: SGS local copies load no tag manager or analytics plugin (local mirror only)
 * Description: A local copy is made from a client's site and carries its plugins, so a copy of a shop that runs Google Tag
 * Manager printed the client's live container: every local visit and screenshot run reached the client's real analytics, and
 * the container's widgets (a floating Trustpilot badge) drew over the clone's pages. This plugin takes the tag and analytics
 * plugins below out of the active list each request (they stay installed and their settings stay saved), so the copy renders
 * only what WordPress and SGS print. Installed on the WSL mirrors by scripts/local-wp/sync-build.sh; never deployed to a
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

add_filter(
	'option_active_plugins',
	static function ( $active ) {
		return is_array( $active ) ? array_values( array_diff( $active, sgs_local_no_tracking_plugins() ) ) : $active;
	}
);
