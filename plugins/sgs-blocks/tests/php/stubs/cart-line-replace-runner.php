<?php
/**
 * Test scaffolding: runs `Cart_Proxy::handle()` in a fresh process against a recording basket and prints what the basket
 * holds as JSON. State: the SGS_T_STATE environment variable (JSON: `bag` lines, `request` params, `stock` per variation,
 * `separate` the own-line switch). SGS_T_INCLUDES names another includes/ folder to run (the replaced code). Nothing here is
 * shipped.
 *
 * The basket keeps WooCommerce's rules the replacement depends on: a line's key is a hash of its product, options and data, an
 * identical add raises the quantity, a managed stock counts every line of the variation, a filter that throws refuses the add,
 * and only set_session() stores.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

namespace SGS\Blocks {
	function sgs_addon_resolve( $pairs ) {
		$lines = array();
		$total = 0;
		foreach ( $pairs as $pair ) {
			if ( 'nope' === $pair['group'] ) {
				return new \WP_Error( 'sgs_addon', 'Unknown add-on group: nope' );
			}
			$lines[] = array( 'group_label' => $pair['group'], 'label' => $pair['key'], 'price' => 10 );
			$total  += 10;
		}
		return array( 'lines' => $lines, 'total' => $total );
	}
	// The groups of the product on the line, as the test's state gives them; the pick rules themselves are the real ones.
	class Configurator_Groups {
		public static function for_product( $product_id ) {
			return $GLOBALS['sgs_t']['groups'] ?? array();
		}
	}
	class Configurator_Picks {
		const RAW_KEY = 'sgs_picks_raw';
		const KEY     = 'sgs_picks';
		public static function add_cart_item_data( $data ) {
			if ( isset( $data[ self::RAW_KEY ] ) ) {
				$picks = array();
				foreach ( $data[ self::RAW_KEY ] as $group => $list ) {
					foreach ( $list as $entry ) {
						$picks[ $group ][ $entry['slug'] ] = $entry['count'];
					}
				}
				unset( $data[ self::RAW_KEY ] );
				$data[ self::KEY ] = $picks;
			}
			return $data;
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	$GLOBALS['sgs_t']       = json_decode( (string) getenv( 'SGS_T_STATE' ), true ) ?: array();
	$GLOBALS['sgs_t']      += array( 'bag' => array(), 'request' => array(), 'stock' => array(), 'separate' => false );
	$GLOBALS['sgs_filters'] = array();
	$GLOBALS['sgs_notices'] = array();

	class WP_Error {
		public function __construct( public string $code = '', public string $message = '', public $data = array() ) {}
		public function get_error_message() { return $this->message; }
	}
	class WP_REST_Request {
		public function __construct( private array $p ) {}
		public function get_param( $k ) { return $this->p[ $k ] ?? null; }
		public function get_header( $k ) { return 'X-WP-Nonce' === $k ? ( $this->p['_nonce'] ?? 'good' ) : ''; }
	}
	class WP_REST_Response { public function __construct( public $data = null, public $status = 200 ) {} }
	class WC_Product {
		public function __construct( public int $id, public int $parent = 0 ) {}
		public function get_parent_id() { return $this->parent; }
		public function get_stock_quantity() { return $GLOBALS['sgs_t']['stock'][ $this->id ] ?? null; }
		public function is_purchasable() { return true; }
		public function is_in_stock() { return true; }
		public function is_sold_individually() { return false; }
		public function get_attributes() { return array(); }
	}
	class WC_Product_Variable extends WC_Product {}

	function add_filter( $tag, $cb, $priority = 10, $args = 1 ) { $GLOBALS['sgs_filters'][ $tag ][ $priority ][] = $cb; return true; }
	function remove_filter( $tag, $cb, $priority = 10 ) {
		foreach ( $GLOBALS['sgs_filters'][ $tag ][ $priority ] ?? array() as $i => $have ) {
			if ( $have === $cb ) { unset( $GLOBALS['sgs_filters'][ $tag ][ $priority ][ $i ] ); }
		}
		return true;
	}
	function apply_filters( $tag, $value, ...$rest ) {
		$by = $GLOBALS['sgs_filters'][ $tag ] ?? array();
		ksort( $by );
		foreach ( $by as $callbacks ) {
			foreach ( $callbacks as $cb ) { $value = call_user_func( $cb, $value, ...$rest ); }
		}
		return $value;
	}
	function add_action() { return true; }
	function wp_verify_nonce( $n ) { return 'good' === $n; }
	function absint( $v ) { return abs( (int) $v ); }
	function __( $t ) { return $t; }
	function esc_html( $t ) { return $t; }
	function sanitize_text_field( $t ) { return trim( (string) $t ); }
	function sanitize_title( $t ) { return strtolower( trim( (string) $t ) ); }
	function sanitize_key( $t ) { return strtolower( trim( (string) $t ) ); }
	function wp_unslash( $v ) { return $v; }
	function wp_strip_all_tags( $t ) { return strip_tags( (string) $t ); }
	function is_wp_error( $v ) { return $v instanceof \WP_Error; }
	function get_transient() { return false; }
	function set_transient() { return true; }
	function get_option( $name, $default = false ) { return 'sgs_shop_separate_bag_lines' === $name ? $GLOBALS['sgs_t']['separate'] : $default; }
	function wp_generate_uuid4() { static $n = 0; return 'uuid-' . ( ++$n ); }
	function wc_get_price_to_display() { return 100; }
	function get_post_status() { return 'publish'; }
	// Products 100 and 200 are variable; 101/102 are 100's variations, 201 is 200's.
	function get_post_type( $id ) { return in_array( (int) $id, array( 101, 102, 201 ), true ) ? 'product_variation' : 'product'; }
	function wc_get_product( $id ) {
		$id = (int) $id;
		if ( in_array( $id, array( 101, 102, 201 ), true ) ) { return new WC_Product( $id, 201 === $id ? 200 : 100 ); }
		return new WC_Product_Variable( $id );
	}
	function wc_get_notices() { return $GLOBALS['sgs_notices']; }
	function wc_clear_notices() { $GLOBALS['sgs_notices'] = array(); }

	class Sgs_T_Cart {
		public array $contents = array();
		public array $stored   = array();
		public array $heard    = array();
		public function get_cart() { return $this->contents; }
		public function get_cart_contents() { return $this->contents; }
		public function set_cart_contents( $c ) { $this->contents = $c; }
		public function set_session() { $this->stored = $this->contents; }
		public function get_cart_contents_count() { return array_sum( array_column( $this->contents, 'quantity' ) ); }
		public function get_cart_total() { return (string) $this->get_cart_contents_count(); }
		public function add_to_cart( $product_id, $quantity = 1, $variation_id = 0, $variation = array(), $data = array() ) {
			try {
				$data  = apply_filters( 'woocommerce_add_cart_item_data', $data, $product_id, $variation_id, $quantity );
				$stock = $GLOBALS['sgs_t']['stock'][ $variation_id ] ?? null;
				$held  = 0;
				foreach ( $this->contents as $line ) {
					if ( $line['variation_id'] === $variation_id ) { $held += $line['quantity']; }
				}
				if ( null !== $stock && $held + $quantity > $stock ) {
					throw new \Exception( 'Not enough stock' );
				}
			} catch ( \Exception $e ) {
				$GLOBALS['sgs_notices'][] = array( 'notice' => $e->getMessage() );
				return false;
			}
			$key = md5( json_encode( array( $product_id, $variation_id, $variation, $data ) ) );
			if ( isset( $this->contents[ $key ] ) ) {
				$this->contents[ $key ]['quantity'] += $quantity;
			} else {
				$this->contents[ $key ] = array_merge( $data, compact( 'key', 'product_id', 'variation_id', 'variation', 'quantity' ) );
			}
			$this->set_session();
			return $key;
		}
		public function set_quantity( $key, $quantity ) {
			$this->contents[ $key ]['quantity'] = $quantity;
			$this->heard[] = 'set_quantity ' . $quantity;
			$this->set_session();
		}
		public function remove_cart_item( $key ) {
			unset( $this->contents[ $key ] );
			$this->heard[] = 'removed';
			$this->set_session();
		}
	}
	function WC() {
		static $wc = null;
		if ( null === $wc ) { $wc = (object) array( 'cart' => new Sgs_T_Cart(), 'session' => null ); }
		return $wc;
	}

	$includes = getenv( 'SGS_T_INCLUDES' ) ?: dirname( __DIR__, 3 ) . '/includes';
	require dirname( __DIR__, 3 ) . '/includes/configurator-picks/functions.php';
	require $includes . '/class-cart-proxy.php';
	require $includes . '/addon-price-list/class-addon-price-list-cart.php';
	require $includes . '/flow-fields/class-flow-fields-cart.php';
	require $includes . '/flow-fields/functions.php';
	require $includes . '/class-shop-settings-admin.php';

	add_filter( 'woocommerce_add_cart_item_data', array( \SGS\Blocks\Addon_Price_List_Cart::class, 'add_cart_item_data' ), 10, 3 );
	add_filter( 'woocommerce_add_cart_item_data', array( \SGS\Blocks\Flow_Fields_Cart::class, 'add_cart_item_data' ), 11, 3 );
	add_filter( 'woocommerce_add_cart_item_data', array( \SGS\Blocks\Configurator_Picks::class, 'add_cart_item_data' ), 12, 1 );
	add_filter( 'woocommerce_add_cart_item_data', array( \SGS\Blocks\Shop_Settings_Admin::class, 'separate_added_line' ), 20, 3 );

	// The bag as given: each line's key is the one its name gets in the output.
	$names = array();
	foreach ( $GLOBALS['sgs_t']['bag'] as $line ) {
		$key           = md5( $line['name'] );
		$names[ $key ] = $line['name'];
		$data          = $line['data'] ?? array();
		WC()->cart->contents[ $key ] = array_merge( $data, array( 'key' => $key, 'product_id' => $line['product'], 'variation_id' => $line['variation'], 'variation' => array(), 'quantity' => $line['qty'] ) );
	}
	WC()->cart->set_session();

	$params = $GLOBALS['sgs_t']['request'];
	if ( isset( $params['replaces'] ) && 0 !== strpos( $params['replaces'], '!' ) ) {
		$params['replaces'] = md5( $params['replaces'] );
	}
	$result = \SGS\Blocks\Cart_Proxy::handle( new WP_REST_Request( $params ) );

	$rows = static function ( array $contents ) use ( $names ): array {
		$out = array();
		foreach ( $contents as $key => $line ) {
			$out[] = array(
				'line'      => $names[ $key ] ?? 'new',
				'variation' => $line['variation_id'],
				'qty'       => $line['quantity'],
				'addons'    => array_column( $line['sgs_addons'] ?? array(), 'label' ),
				'answers'   => array_map( static fn( $r ) => $r['label'] . '=' . $r['value'], $line['sgs_flow_fields'] ?? array() ),
				'picks'     => $line['sgs_picks'] ?? null,
				'own'       => isset( $line['sgs_separate_line'] ),
			);
		}
		return $out;
	};
	echo json_encode(
		array(
			'error'  => $result instanceof WP_Error ? array( $result->code, $result->message, $result->data['status'] ?? null ) : null,
			'data'   => $result instanceof WP_REST_Response ? $result->data : null,
			'bag'    => $rows( WC()->cart->contents ),
			'stored' => $rows( WC()->cart->stored ),
			'heard'  => WC()->cart->heard,
		)
	);
}
