<?php
/**
 * Test runner: prints sgs_quantity_limits() and sgs_quantity_offered() for the product JSON in argv[1], with argv[2]'s
 * JSON merged into WooCommerce's quantity input args as the `woocommerce_quantity_input_args` filter would.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

define( 'ABSPATH', __DIR__ . '/' );
$sgs_filtered = json_decode( $argv[2] ?? '{}', true );
function apply_filters( $hook, $value ) {
	return 'woocommerce_quantity_input_args' === $hook ? array_merge( $value, $GLOBALS['sgs_filtered'] ) : $value;
}
require dirname( __DIR__, 3 ) . '/scripts/qa/lib/wc-product-stub.php';
require dirname( __DIR__, 3 ) . '/includes/helpers-quantity-limits.php';

$product = new WC_Product( json_decode( $argv[1], true ) );
echo json_encode( array( 'limits' => sgs_quantity_limits( $product ), 'offered' => sgs_quantity_offered( $product ) ) );
