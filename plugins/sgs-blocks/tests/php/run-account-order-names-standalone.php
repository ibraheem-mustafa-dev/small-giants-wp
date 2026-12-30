<?php
/**
 * Standalone test: an order summary names the product, not the variation, keeps a name the shop's wording set, and ends
 * with the shop's words for an order holding an item with add-ons
 * (includes/account/helpers-account-orders-list.php::sgs_account_order_summary,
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

	class Test_Product {
		public function __construct( private string $type, private string $name, private string $title ) {}
		public function is_type( $t ) { return $t === $this->type; }
		public function get_name() { return $this->name; }
		public function get_title() { return $this->title; }
	}
	class Test_Item {
		public function __construct( private string $name, private $product, private array $meta = array(), private int $id = 0 ) {}
		public function get_name() { return $this->name; }
		public function get_product() { return $this->product; }
		public function get_product_id() { return $this->id; }
		public function get_meta( $k ) { return $this->meta[ $k ] ?? ''; }
	}
	class Test_Order {
		public function __construct( private array $items ) {}
		public function get_items() { return $this->items; }
	}

	$root = dirname( __DIR__, 2 ) . '/includes';
	require $root . '/cart-line-summary/wording.php';
	require $root . '/account/helpers-account-order-detail.php';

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

	echo $failures ? "\n{$failures} FAILED\n" : "\nALL PASSED\n";
	exit( $failures ? 1 : 0 );
}
