<?php
/**
 * Standalone test: the site-wide order number prefix (EC-282). Without the setting WooCommerce's number is untouched; with it,
 * `woocommerce_order_number` puts the prefix in front once, and the stored value is plain, trimmed and short.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-order-number-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
$GLOBALS['opts']    = array();
$GLOBALS['filters'] = array();
$GLOBALS['registered'] = array();
function add_action( $t, $cb, $p = 10, $a = 1 ) { $GLOBALS['actions'][ $t ][] = $cb; }
function add_filter( $t, $cb, $p = 10, $a = 1 ) { $GLOBALS['filters'][ $t ][] = $cb; }
function apply_filters( $t, $v, ...$args ) { foreach ( $GLOBALS['filters'][ $t ] ?? array() as $cb ) { $v = $cb( $v, ...$args ); } return $v; }
function get_option( $k, $d = false ) { return $GLOBALS['opts'][ $k ] ?? $d; }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function register_setting( $group, $name, $args ) { $GLOBALS['registered'][ $name ] = $args; }
require dirname( __DIR__, 2 ) . '/includes/class-order-number.php';

use SGS\Blocks\Order_Number;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
// The number as WooCommerce prints it: WC_Order::get_order_number() runs the filter over the order id.
$number = static fn( $id ) => apply_filters( 'woocommerce_order_number', (string) $id, null );

Order_Number::register();
ok( isset( $GLOBALS['filters']['woocommerce_order_number'] ), 'register() hooks the documented woocommerce_order_number filter' );
ok( '1517' === $number( 1517 ), 'no setting: the number is WooCommerce\'s own' );
$GLOBALS['opts'][ Order_Number::OPTION ] = array( 'prefix' => '' );
ok( '1517' === $number( 1517 ), 'an empty prefix changes nothing' );
$GLOBALS['opts'][ Order_Number::OPTION ] = array( 'prefix' => 'EC-' );
ok( 'EC-1517' === $number( 1517 ), 'the prefix goes in front of the number' );
ok( 'EC-1517' === $number( 1517 ) && 'EC-EC-1517' !== $number( 1517 ), 'and only once, however often the number is read' );
$GLOBALS['opts'][ Order_Number::OPTION ] = array( 'prefix' => "  <b>MM-</b> \n" );
ok( 'MM-1517' === $number( 1517 ), 'a stored prefix is read as plain text without tags or edge spaces' );
$GLOBALS['opts'][ Order_Number::OPTION ] = 'EC-';
ok( '1517' === $number( 1517 ), 'a stored value that is not an array of settings is ignored' );
ok( 'abcdefghijkl' === Order_Number::sanitize( array( 'prefix' => 'abcdefghijklmnop' ) )['prefix'], 'the saved prefix is cut to 12 characters' );
ok( array( 'prefix' => '' ) === Order_Number::sanitize( null ), 'a missing value saves as an empty prefix' );
Order_Number::register_setting();
$s = $GLOBALS['registered'][ Order_Number::OPTION ] ?? null;
ok( $s && 'object' === $s['type'] && isset( $s['show_in_rest']['schema']['properties']['prefix'] ) && array( 'prefix' => '' ) === $s['default'], 'the setting is registered with a REST schema and an empty default, so the block editor can save it' );
ok( ! isset( $s['show_in_rest']['schema']['properties']['prefix']['default'] ), 'the schema invents no prefix' );
echo $failures ? "\n$failures FAILED\n" : "\nALL PASSED\n";
exit( $failures ? 1 : 0 );
