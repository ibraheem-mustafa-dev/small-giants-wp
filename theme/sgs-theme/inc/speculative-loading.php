<?php
/**
 * WordPress's speculative loading, tuned: the next page is fetched when a visitor points at or presses a link, not only
 * once the press is under way. Core's own rules stay as they are: nothing for signed-in visitors, no address with a
 * query string (so no add-to-basket or nonce address), no `rel="nofollow"` link. A prefetch runs no script, so
 * analytics count a page only when it is visited.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Core's default eagerness (`conservative`) becomes `moderate`. A value the site or a plugin chose is kept, and so is
 * the mode, which core resolves to `prefetch`.
 *
 * @param mixed $config Core's configuration, or null when speculative loading is off.
 * @return mixed
 */
function speculation_rules_eagerness( $config ) {
	if ( is_array( $config ) && 'auto' === ( $config['eagerness'] ?? '' ) ) {
		$config['eagerness'] = 'moderate';
	}
	return $config;
}
add_filter( 'wp_speculation_rules_configuration', __NAMESPACE__ . '\\speculation_rules_eagerness' );

/**
 * Never fetch the basket, checkout or account pages ahead: they are personal, and the sign-out address sits under the
 * account page. Each is left out by the address the shop gives it, with everything under it.
 *
 * @param string[] $paths Path patterns relative to the home address.
 * @return string[]
 */
function speculation_rules_shop_exclusions( $paths ): array {
	$paths = (array) $paths;
	if ( ! function_exists( 'wc_get_page_permalink' ) ) {
		return $paths;
	}
	$home = untrailingslashit( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ) );
	foreach ( array( 'cart', 'checkout', 'myaccount' ) as $page ) {
		$path = untrailingslashit( (string) wp_parse_url( wc_get_page_permalink( $page ), PHP_URL_PATH ) );
		if ( '' !== $home && 0 === strpos( $path, $home . '/' ) ) {
			$path = substr( $path, strlen( $home ) );
		}
		// An unset page answers with the home address, which would leave out the whole site.
		if ( '' === $path || $path === $home ) {
			continue;
		}
		$paths[] = $path;
		$paths[] = $path . '/*';
	}
	return $paths;
}
add_filter( 'wp_speculation_rules_href_exclude_paths', __NAMESPACE__ . '\\speculation_rules_shop_exclusions' );
