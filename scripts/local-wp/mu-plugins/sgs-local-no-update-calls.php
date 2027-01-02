<?php
/**
 * Plugin Name: SGS local copies ask no outside service for updates (local mirror only)
 * Description: The dashboard, the profile screen and the block editor ask wordpress.org for updates, translations, events and
 * patterns while the page is being made, one call after another, each waiting up to its own limit. On a line that stalls, one
 * sign-in then takes about half a minute, and a clone signs in for every page it builds. On a local copy those calls are
 * answered at once with "service unavailable", which WordPress treats as "nothing new". Calls to any other host go out as
 * usual, and WP-CLI, which installs plugins from wordpress.org, is left alone. Installed on the WSL mirrors by
 * scripts/local-wp/sync-build.sh; never deployed to a hosted site.
 *
 * @package SGS\LocalWP
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Whether an address belongs to a service WordPress or WooCommerce asks for updates, news and patterns.
 *
 * @param string $url The address asked for.
 * @return bool
 */
function sgs_local_is_update_service( string $url ): bool {
	$host = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );
	return 1 === preg_match( '/(^|\.)(wordpress\.org|woocommerce\.com)$/', $host );
}

if ( ! ( defined( 'WP_CLI' ) && WP_CLI ) ) {
	add_filter(
		'pre_http_request',
		static function ( $answer, $args, $url ) {
			if ( false !== $answer || ! sgs_local_is_update_service( (string) $url ) ) {
				return $answer;
			}
			return array(
				'headers'  => array(),
				'body'     => '',
				'response' => array(
					'code'    => 503,
					'message' => 'Service Unavailable',
				),
				'cookies'  => array(),
				'filename' => null,
			);
		},
		10,
		3
	);
}
