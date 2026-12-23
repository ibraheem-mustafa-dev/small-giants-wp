<?php
/**
 * A shop with a Standard-class product, read the way WordPress reads it, and WooCommerce's cached list of tax classes
 * read the way WooCommerce below 11.3.0 reads it (a `string` parameter for each). Run by PriceFilterTaxClassesTest.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:ignoreFile -- stand-ins for WordPress and WooCommerce.

declare( strict_types=1 );

define( 'ABSPATH', __DIR__ );
define( 'WC_VERSION', $argv[1] );

$GLOBALS['cache']   = array();
$GLOBALS['filters'] = array();
$GLOBALS['reads']   = 0;

function add_filter( $hook, $callback, $priority = 10, $args = 1 ) { $GLOBALS['filters'][ $hook ][ $priority ][] = $callback; }
function wp_cache_get( $key ) { return $GLOBALS['cache'][ $key ] ?? false; }
function wp_cache_set( $key, $value ) { $GLOBALS['cache'][ $key ] = $value; }
class WC_Cache_Helper { public static function get_cache_prefix( $group ) { return $group . '_'; } }
class WP_Query {
	public function __construct( private array $vars ) {}
	public function get( $key ) { return $this->vars[ $key ] ?? ''; }
}
// `wpdb::get_var()` returns null for an empty string, and `get_col()` is built from it.
$wpdb = new class() {
	public string $wc_product_meta_lookup = 'wp_wc_product_meta_lookup';
	public function get_col( $sql ) { ++$GLOBALS['reads']; return array( null, 'parent' ); }
};

require dirname( __DIR__, 3 ) . '/includes/woocommerce/price-filter-tax-classes.php';

function woocommerce_reads_the_list(): void {
	$adjust  = function ( string $tax_class ): void {};
	$classes = wp_cache_get( 'filter_clauses_tax_classes' );
	if ( ! $classes ) {
		global $wpdb;
		$classes = $wpdb->get_col( '' );
		wp_cache_set( 'filter_clauses_tax_classes', $classes );
	}
	foreach ( $classes as $tax_class ) {
		$adjust( $tax_class );
	}
}

$callback = $GLOBALS['filters']['posts_clauses'][9][0];

$out = array();
foreach ( array(
	'no price in the query' => new WP_Query( array() ),
	'a price filter'        => new WP_Query( array( 'max_price' => '100' ) ),
) as $name => $query ) {
	$GLOBALS['cache'] = array();
	$GLOBALS['reads'] = 0;
	$clauses          = $callback( array( 'where' => 'x' ), $query );
	$primed           = wp_cache_get( 'filter_clauses_tax_classes' );
	try {
		woocommerce_reads_the_list();
		$fails = false;
	} catch ( TypeError $e ) {
		$fails = true;
	}
	$out[ $name ] = array( 'primed' => $primed, 'fails' => $fails, 'clauses' => $clauses );
}

// A persistent cache that already holds the null is repaired.
$GLOBALS['cache'] = array( 'filter_clauses_tax_classes' => array( null, 'parent' ) );
$callback( array(), new WP_Query( array( 'min_price' => '5' ) ) );
$out['a stale cached list'] = array( 'primed' => wp_cache_get( 'filter_clauses_tax_classes' ) );

echo json_encode( $out );
