<?php
/**
 * Builds the choice flow's summary panel and variation seed for one product and prints them as JSON, with the WordPress and
 * WooCommerce functions they read stubbed. Used by ChoiceFlowPlaceholderPhotoTest.
 *
 * Arguments: product photo file name ('' = the product has no image).
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

namespace {
	// The manifest of a product with one variation, whose image is the product's.
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['sgs_photo'] = (string) ( $argv[1] ?? '' );
	function absint( $v ) { return abs( (int) $v ); }
	function get_option( $name, $default = false ) { return 'woocommerce_placeholder_image' === $name ? 3 : $default; }
	function get_attached_file( $id ) { return '/uploads/photo-to-come.avif'; }
	function wp_basename( $p ) { return basename( $p ); }
	function wp_parse_url( $u, $c = -1 ) { return parse_url( $u, $c ); }
	function wp_get_attachment_image_url( $id, $size ) { return 'https://example.test/uploads/' . $GLOBALS['sgs_photo']; }
	function wc_get_product( $id ) {
		return new class() {
			public function get_name() { return 'Aviator'; }
			public function get_image_id() { return '' === $GLOBALS['sgs_photo'] ? 0 : 9; }
		};
	}
	function sgs_choice_flow_product_details( $id ) { return array( 'brand' => 'Acme', 'axes' => array() ); }
	function esc_attr( $v ) { return htmlspecialchars( (string) $v, ENT_QUOTES ); }
	function esc_html( $v ) { return htmlspecialchars( (string) $v, ENT_QUOTES ); }
	function esc_url( $v ) { return (string) $v; }
	function __( $v ) { return $v; }
	function esc_html__( $v ) { return $v; }
	function sanitize_text_field( $v ) { return trim( (string) $v ); }
	function sgs_rich_text_kses( $v ) { return (string) $v; }
	function wp_json_encode( $v ) { return json_encode( $v ); }
	function taxonomy_exists() { return false; }
	function sgs_configurator_context_cap_bytes() { return 100000; }
	function sgs_choice_flow_product_attribute_mode() { return 'variation'; }

	require dirname( __DIR__, 3 ) . '/includes/choice-flow-summary.php';
	// The seed loads the real manifest class; this stand-in takes its place.
	eval( 'namespace SGS\\Blocks; class Product_Manifest { public static function build( $id ) { return array( "combos" => array( "red" => array( "variationId" => 5, "priceMinor" => 100, "inStock" => true, "imageId" => "" === $GLOBALS["sgs_photo"] ? 0 : 9, "imageUrl" => "" ) ) ); } }' );
	$includes = str_replace( '\\', '/', dirname( __DIR__, 3 ) . '/includes' );
	$source   = (string) file_get_contents( $includes . '/choice-flow-variation-seed.php' );
	$source   = preg_replace( "#require_once [^;]*class-product-manifest\.php';#", '', $source );
	eval( '?>' . str_replace( '__DIR__', "'" . $includes . "'", $source ) );

	$step = array( array( 'blockName' => 'sgs/choice-flow-question', 'attrs' => array( 'productAttribute' => 'pa_colour' ), 'innerBlocks' => array() ) );
	echo json_encode( array(
		'panel' => sgs_choice_flow_summary_panel_html( array(), 1 ),
		'seed'  => sgs_choice_flow_variation_seed_attr( $step, 1 ),
	) );
}
