<?php
// Reads a shop template tree (stdin: JSON, WordPress's parse_blocks shape) back through the front end's own reader, includes/woocommerce/shop-settings/read.php
// (and css.php's tier, gap and column readers), and prints what each Customizer id would answer: the proof that the clone's writer
// (lib/site-build-shop-blocks.mjs) is the inverse of the reader. WordPress itself is not loaded; the few functions the two files call at load are stubbed.
define( 'ABSPATH', 'stub' );
$GLOBALS['tree'] = json_decode( (string) file_get_contents( 'php://stdin' ), true );
function add_filter() {}
function add_action() {}
function apply_filters( $tag, $value ) { return $value; }
function __( $text ) { return $text; }
function parse_blocks( $content ) { return $GLOBALS['tree']; }
$dir = dirname( __DIR__, 5 ) . '/plugins/sgs-blocks/includes/woocommerce/shop-settings';
require $dir . '/css.php';
require $dir . '/read.php';
$tree  = $GLOBALS['tree'];
$table = SGS\Blocks\sgs_shop_settings_table();
$out   = array( 'setting' => array(), 'tiers' => array(), 'columns' => null, 'gaps' => array() );
foreach ( $table['settings'] as $row ) {
	foreach ( array_keys( $row['ids'] ) as $id ) {
		$out['setting'][ $id ] = SGS\Blocks\sgs_shop_setting( $id, null, 'x' );
	}
	if ( 'object' === $row['type'] ) {
		$value = SGS\Blocks\sgs_shop_find_block_attr( $tree, $row['blocks'][0], $row['attr'], (string) ( $row['match'] ?? '' ) );
		if ( 'sgsShopGridColumns' === $row['attr'] ) {
			$out['columns'] = SGS\Blocks\sgs_shop_set_columns( $value );
		} elseif ( 'sgsShopGridGap' === $row['attr'] ) {
			foreach ( SGS\Blocks\sgs_shop_set_tiers( $value ) as $tier => $raw ) {
				$out['gaps'][ $tier ] = SGS\Blocks\sgs_shop_set_gap_pair( $raw );
			}
		} else {
			$out['tiers'][ $row['attr'] ] = SGS\Blocks\sgs_shop_set_tiers( $value );
		}
	}
}
// The container bridge: what css.php prints for the layout container and the filter aside (the filter column's width, the gap beside it, the sticky gap).
$out['bridge'] = array();
foreach ( array( 'sgs-shop-layout', 'sgs-shop-filters' ) as $class ) {
	$node = null;
	$find = function ( $blocks ) use ( &$find, &$node, $class ) {
		foreach ( $blocks as $b ) {
			if ( null === $node && 'sgs/container' === $b['blockName'] && false !== strpos( ' ' . ( $b['attrs']['className'] ?? '' ) . ' ', ' ' . $class . ' ' ) ) {
				$node = $b;
			}
			$find( $b['innerBlocks'] ?? array() );
		}
	};
	$find( $tree );
	$out['bridge'][ $class ] = $node ? SGS\Blocks\sgs_shop_set_container_css( $node['attrs'], 'x' ) : null;
}
echo json_encode( $out );
