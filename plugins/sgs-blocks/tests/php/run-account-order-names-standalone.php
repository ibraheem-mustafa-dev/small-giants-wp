<?php
/**
 * Standalone test: every place that shows an order item's name names the product, not the variation, and keeps a name the
 * shop's wording set (includes/cart-line-summary/functions.php::sgs_order_line_name); an order summary ends with the shop's
 * words for an order holding an item with add-ons (includes/account/helpers-account-orders-list.php::sgs_account_order_summary,
 * includes/account/helpers-account-order-detail.php::sgs_account_order_item_names,
 * the `orderEndingWithAddons` key of includes/cart-line-summary/wording.php).
 *
 * Run: php plugins/sgs-blocks/tests/php/run-account-order-names-standalone.php
 */

// phpcs:disable
namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['wording'] = array();
	function get_option( $n, $d = false ) { return 'sgs_cart_line_summary' === $n ? $GLOBALS['wording'] : $d; }
	function sanitize_key( $s ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $s ) ); }
	function sanitize_title( $s ) { return sanitize_key( $s ); }
	function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
	function wp_kses( $s, $a = array() ) { return strip_tags( (string) $s ); }
	function apply_filters( $n, $v ) { return $v; }
	function __( $t, $d = null ) { return $t; }
	function add_filter() {}
	function add_action() {}
	function wp_get_post_terms( $id, $tax, $args = array() ) { return 7 === $id ? array( 'Northbank' ) : array(); }

	function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES ); }
	function esc_url( $s ) { return (string) $s; }
	function wp_strip_all_tags( $s ) { return trim( strip_tags( (string) $s ) ); }
	function wp_kses_post( $s ) { return (string) $s; }
	function wp_get_attachment_image_url() { return ''; }
	function wc_price( $amount, $args = array() ) { return '£' . number_format( (float) $amount, 2 ); }

	class Test_Product {
		public function __construct( private string $type, private string $name, private string $title ) {}
		public function is_type( $t ) { return $t === $this->type; }
		public function get_name() { return $this->name; }
		public function get_title() { return $this->title; }
		public function get_image_id() { return 0; }
	}
	class Test_Item {
		public function __construct( private string $name, private $product, private array $meta = array(), private int $id = 0 ) {}
		public function get_name() { return $this->name; }
		public function get_product() { return $this->product; }
		public function get_product_id() { return $this->id; }
		public function get_meta( $k ) { return $this->meta[ $k ] ?? ''; }
		public function get_quantity() { return 1; }
		public function get_total() { return 139; }
		public function get_total_tax() { return 0; }
		// WooCommerce leaves a choice out of the rows when the stored name already says it, unless asked for all of them.
		public function get_formatted_meta_data( $hide = '_', $all = false ) {
			$rows = array();
			foreach ( $this->meta as $key => $value ) {
				if ( $all || false === stripos( $this->name, $value ) ) {
					$rows[] = (object) array( 'display_key' => $key, 'display_value' => $value );
				}
			}
			return $rows;
		}
	}
	class Test_Order {
		public function __construct( private array $items ) {}
		public function get_items() { return $this->items; }
		public function get_currency() { return 'GBP'; }
		public function get_formatted_line_subtotal( $item ) { return '£139.00'; }
		public function get_order_item_totals() { return array(); }
		public function get_shipping_methods() { return array(); }
		public function get_shipping_method() { return ''; }
	}

	$root = dirname( __DIR__, 2 ) . '/includes';
	require $root . '/cart-line-summary/wording.php';
	require $root . '/account/helpers-account-order-detail.php';
	require $root . '/order-items/helpers-order-items.php';

	$failures = 0;
	function ok( bool $cond, string $label ): void {
		global $failures;
		echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
		if ( ! $cond ) {
			++$failures;
		}
	}

	$variation = new Test_Product( 'variation', 'Harbour - Gold, S', 'Harbour' );
	$varied    = new Test_Item( 'Harbour - Gold, S', $variation, array(), 7 );
	$worded    = new Test_Item( 'Oat biscuits · 12 pack', new Test_Product( 'variation', 'Oat biscuits - 12', 'Oat biscuits' ) );
	$simple    = new Test_Item( 'Cloth - large', new Test_Product( 'simple', 'Cloth', 'Cloth' ) );
	$gone      = new Test_Item( 'Old line - Red', false );
	$lensed    = new Test_Item( 'Harbour - Gold, S', $variation, array( 'Options' => 'Reading · Thin' ), 7 );

	ok( 'Northbank Harbour' === sgs_account_order_summary( new Test_Order( array( $varied ) ) ), 'the summary names the product, not the variation' );
	ok( 'Harbour' === sgs_account_order_item_names( new Test_Order( array( $varied ) ) ), 'the orders table names the product, not the variation' );
	ok( 'Oat biscuits · 12 pack, Cloth - large, Old line - Red' === sgs_account_order_summary( new Test_Order( array( $worded, $simple, $gone ) ) ), 'a name the shop worded, a simple product and a deleted product keep the line\'s name' );
	ok( 'Northbank Harbour' === sgs_account_order_summary( new Test_Order( array( $lensed ) ) ), 'no ending worded: nothing is added' );

	$GLOBALS['wording'] = array( 'orderEndingWithAddons' => ', with fitted lenses' );
	ok( 'Cloth - large, Northbank Harbour, with fitted lenses' === sgs_account_order_summary( new Test_Order( array( $simple, $lensed ) ) ), 'an order holding an item with add-ons ends with the shop\'s words, once' );
	ok( 'Harbour, with fitted lenses' === sgs_account_order_item_names( new Test_Order( array( $lensed ) ) ), 'the orders table ends the same way' );
	ok( 'Northbank Harbour' === sgs_account_order_summary( new Test_Order( array( $varied ) ) ), 'an order without add-ons has no ending' );
	ok( ' with fitted lenses' === \SGS\Blocks\sgs_cart_line_summary_wording_normalise( array( 'orderEndingWithAddons' => ' <b>with</b> fitted lenses' ) )['orderEndingWithAddons'], 'the ending is stored without tags and keeps its leading space' );

	// The opened order and the thank-you page's item list.
	$chosen  = array( 'Colour' => 'Black', 'Size' => 'M' );
	$opened  = static fn( $item ) => preg_match( '/od-item-name">([^<]*)</', sgs_account_order_items_html( new Test_Order( array( $item ) ) ), $m ) ? $m[1] : '';
	$listed  = static fn( $item ) => sgs_order_items_data( new Test_Order( array( $item ) ) )['lines'][0];
	$shades  = static fn( $line ) => implode( ', ', array_map( static fn( $row ) => $row['value'], $line['meta'] ) );
	$holbrook = new Test_Item( 'Holbrook - Black, M', new Test_Product( 'variation', 'Holbrook - Black, M', 'Holbrook' ), $chosen );
	$zookies  = new Test_Item( 'Zookies', new Test_Product( 'variation', 'Zookies - 12', 'Oat Zookies' ), array( 'Pack size' => '12' ) );
	$taster   = new Test_Item( 'Taster Trio', new Test_Product( 'simple', 'Taster Trio', 'Taster Trio' ) );
	// Nobody has built this one: a three-choice product whose title itself holds a dash, and one with no choices recorded.
	$print    = new Test_Item( 'Print - Dusk - A3, Oak', new Test_Product( 'variation', 'Print - Dusk - A3, Oak', 'Print - Dusk' ), array( 'Paper' => 'A3', 'Frame' => 'Oak' ) );

	ok( 'Holbrook' === $opened( $holbrook ), 'the opened order names the product' );
	ok( 'Holbrook' === $listed( $holbrook )['name'], 'the item list names the product' );
	ok( 'Black, M' === $shades( $listed( $holbrook ) ), 'the item list still says which colour and size, in the rows beneath' );
	ok( 'Zookies' === $opened( $zookies ) && 'Zookies' === $listed( $zookies )['name'], 'a name the shop worded stays in both' );
	ok( '12' === $shades( $listed( $zookies ) ), 'a worded line keeps the rows it had' );
	ok( 'Taster Trio' === $opened( $taster ) && 'Taster Trio' === $listed( $taster )['name'] && array() === $listed( $taster )['meta'], 'a product with no choices is as it was' );
	ok( 'Print - Dusk' === $opened( $print ) && 'Print - Dusk' === $listed( $print )['name'] && 'A3, Oak' === $shades( $listed( $print ) ), 'a title holding a dash keeps it' );

	echo $failures ? "\n{$failures} FAILED\n" : "\nALL PASSED\n";
	exit( $failures ? 1 : 0 );
}
