<?php
/**
 * The icon's current-page mark: which links carry their path for the view module, and which are marked as printed on a
 * WooCommerce account address. Run: php tests/php/run-icon-current-standalone.php
 *
 * @package SGS\Blocks
 */

define( 'ABSPATH', __DIR__ );

$state = array( 'account' => false );

function wp_parse_url( $url, $component = -1 ) {
	return parse_url( $url, $component ); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url
}
function home_url() {
	return 'https://shop.test';
}
function esc_attr( $text ) {
	return htmlspecialchars( (string) $text, ENT_QUOTES );
}
function is_account_page() {
	return $GLOBALS['state']['account'];
}
function wc_get_page_id( $page ) {
	return 'myaccount' === $page ? 5 : 0;
}
function url_to_postid( $url ) {
	$pages = array(
		'/my-account/' => 5,
		'/sign-in/'    => 6,
		'/basket/'     => 7,
	);
	return $pages[ (string) parse_url( $url, PHP_URL_PATH ) ] ?? 0; // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url
}
function has_block( $name, $post ) {
	return 'sgs/account' === $name && 6 === $post;
}

require dirname( __DIR__, 2 ) . '/includes/helpers-icon-current.php';

$failed = 0;
$check  = static function ( string $name, string $expected, string $actual ) use ( &$failed ) {
	$ok      = $expected === $actual;
	$failed += $ok ? 0 : 1;
	echo ( $ok ? 'PASS ' : 'FAIL ' ) . $name . ( $ok ? '' : " (got '$actual')" ) . "\n";
};
$pink = array( 'backgroundColourCurrent' => 'accent' );
$path = static function ( string $p ): string {
	return ' data-sgs-nav-path="' . $p . '"';
};

$check( 'off the account area a link carries its path', $path( '/sign-in/' ), sgs_icon_current_link_attrs( $pink, '/sign-in/' ) );
$state['account'] = true;
$check( 'a page holding the account block is current on an account address', ' aria-current="page"', sgs_icon_current_link_attrs( $pink, '/sign-in/' ) );
$check( 'the account page itself is current on an account address', ' aria-current="page"', sgs_icon_current_link_attrs( $pink, 'https://shop.test/my-account/' ) );
$check( 'a link to another page is left to its path', $path( '/basket/' ), sgs_icon_current_link_attrs( $pink, '/basket/' ) );
$check( 'another site\'s account page is never current', '', sgs_icon_current_link_attrs( $pink, 'https://other.test/my-account/' ) );
$check( 'an icon with no current look gets nothing', '', sgs_icon_current_link_attrs( array(), '/sign-in/' ) );

echo $failed ? "$failed FAILED\n" : "ALL PASSED\n";
exit( $failed ? 1 : 0 );
