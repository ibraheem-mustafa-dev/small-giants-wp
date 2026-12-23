<?php
/**
 * Standalone check of inc/speculative-loading.php: `php tests/run-speculative-loading-standalone.php`.
 *
 * @package SGS\Theme
 */

// phpcs:disable

define( 'ABSPATH', __DIR__ . '/' );

$GLOBALS['filters'] = array();
function add_filter( $hook, $callback, $priority = 10, $args = 1 ) {
	$GLOBALS['filters'][ $hook ][] = $callback;
}
function apply_test_filter( $hook, $value ) {
	foreach ( $GLOBALS['filters'][ $hook ] ?? array() as $callback ) {
		$value = $callback( $value );
	}
	return $value;
}
function home_url( $path = '' ) {
	return rtrim( $GLOBALS['home'], '/' ) . $path;
}
function wp_parse_url( $url, $component = -1 ) {
	return parse_url( $url, $component );
}
function untrailingslashit( $value ) {
	return rtrim( $value, '/\\' );
}

$failed = 0;
function ok( $condition, $label ) {
	global $failed;
	$failed += $condition ? 0 : 1;
	echo ( $condition ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
}

$file = dirname( __DIR__ ) . '/inc/speculative-loading.php';
if ( is_readable( $file ) ) {
	require $file;
}

$GLOBALS['home'] = 'https://example.test';
$defaults        = array( 'mode' => 'auto', 'eagerness' => 'auto' );
$config          = apply_test_filter( 'wp_speculation_rules_configuration', $defaults );
ok( 'moderate' === $config['eagerness'] && 'auto' === $config['mode'], 'core default eagerness becomes moderate; the mode stays core\'s (prefetch)' );
ok( null === apply_test_filter( 'wp_speculation_rules_configuration', null ), 'switched off (a signed-in visitor) stays switched off' );
$chosen = array( 'mode' => 'prerender', 'eagerness' => 'eager' );
ok( $chosen === apply_test_filter( 'wp_speculation_rules_configuration', $chosen ), 'a choice another plugin or the site made is kept' );

ok( array( '/kept' ) === apply_test_filter( 'wp_speculation_rules_href_exclude_paths', array( '/kept' ) ), 'without WooCommerce nothing is added' );

function wc_get_page_permalink( $page ) {
	return $GLOBALS['pages'][ $page ] ?? home_url( '/' );
}

$GLOBALS['pages'] = array(
	'cart'      => 'https://example.test/basket/',
	'checkout'  => 'https://example.test/pay/',
	'myaccount' => 'https://example.test/my-account/',
);
$paths = apply_test_filter( 'wp_speculation_rules_href_exclude_paths', array() );
ok( array( '/basket', '/basket/*', '/pay', '/pay/*', '/my-account', '/my-account/*' ) === $paths, 'basket, checkout and account pages (and everything under them, sign-out included) by their real addresses' );

$GLOBALS['home']  = 'https://example.test/sub';
$GLOBALS['pages'] = array(
	'cart'      => 'https://example.test/sub/shop/basket/',
	'checkout'  => 'https://example.test/sub/order/',
	'myaccount' => 'https://example.test/sub/account/',
);
$paths = apply_test_filter( 'wp_speculation_rules_href_exclude_paths', array() );
ok( in_array( '/shop/basket/*', $paths, true ) && ! in_array( '/sub/order', $paths, true ) && in_array( '/order', $paths, true ), 'a site in a sub-folder: paths are relative to its home, which core prefixes' );

$GLOBALS['home']  = 'https://example.test';
$GLOBALS['pages'] = array( 'cart' => 'https://example.test/basket/' ); // Checkout and account pages not set.
$paths            = apply_test_filter( 'wp_speculation_rules_href_exclude_paths', array() );
ok( array( '/basket', '/basket/*' ) === $paths, 'an unset shop page (WooCommerce answers with the home address) never excludes the whole site' );

echo $failed ? "\n$failed failed\n" : "\nall passed\n";
exit( $failed ? 1 : 0 );
