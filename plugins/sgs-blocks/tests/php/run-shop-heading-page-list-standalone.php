<?php
/**
 * A page that holds its own filtered product list is a listing for the Shop heading settings
 * (includes/woocommerce/shop-settings/heading.php): the count is that list's, built from the collection's own settings.
 *
 * Run with: php tests/php/run-shop-heading-page-list-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

define( 'ABSPATH', __DIR__ );

$GLOBALS['case']    = array(
	'singular' => true,
	'content'  => '',
	'blocks'   => array(),
);
$GLOBALS['queries'] = array();

function is_shop() {
	return false;
}
function is_product_taxonomy() {
	return false;
}
function is_singular() {
	return $GLOBALS['case']['singular'];
}
function get_queried_object() {
	return (object) array( 'post_content' => $GLOBALS['case']['content'] );
}
function has_block( $name, $content ) {
	return false !== strpos( $content, $name );
}
function parse_blocks( $content ) {
	return $GLOBALS['case']['blocks'];
}
function wp_json_encode( $data ) {
	return json_encode( $data );
}
class WP_Block {
	public $context;
	public function __construct( $block, $context ) {
		$this->context = $context;
	}
}
function build_query_vars_from_query_block( $block, $page ) {
	return array(
		'post_type'      => 'product',
		'posts_per_page' => 3,
		'per'            => $block->context['query']['perPage'],
	);
}
class WP_Query {
	public $found_posts;
	public function __construct( $args ) {
		$this->found_posts = $GLOBALS['found'] ?? 2;
		$GLOBALS['queries'][] = $args;
	}
}

require dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/heading.php';

$failed = 0;
function check( $label, $ok ) {
	global $failed;
	echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	$failed += $ok ? 0 : 1;
}

$collection = array(
	'blockName'   => 'woocommerce/product-collection',
	'attrs'       => array( 'query' => array( 'perPage' => 9 ) ),
	'innerBlocks' => array(),
);
$tree       = array(
	array(
		'blockName'   => 'sgs/container',
		'attrs'       => array(),
		'innerBlocks' => array( $collection ),
	),
);

$GLOBALS['case'] = array(
	'singular' => true,
	'content'  => 'woocommerce/product-collection only',
	'blocks'   => $tree,
);
check( 'a list with no filters is no listing', false === \SGS\Blocks\sgs_shop_heading_listing() );
check( 'its {count} is left alone', null === \SGS\Blocks\sgs_shop_heading_counted( 'Show {count} gifts' ) );

$GLOBALS['case']['content'] = 'woocommerce/product-filters and woocommerce/product-collection';
check( 'a page with its own filtered list is a listing', true === \SGS\Blocks\sgs_shop_heading_listing() );
check( 'the count is the list\'s', 'Show 2 gifts' === \SGS\Blocks\sgs_shop_heading_counted( 'Show {count} gifts' ) );
check( 'the list is run with its own settings, counting every result', 9 === $GLOBALS['queries'][0]['per'] && false === $GLOBALS['queries'][0]['no_found_rows'] );
\SGS\Blocks\sgs_shop_heading_counted( '{count}' );
check( 'one query serves every counter', 1 === count( $GLOBALS['queries'] ) );
check( 'words without {count} are not counted', null === \SGS\Blocks\sgs_shop_heading_counted( 'Gifts' ) );
check( '{s} is the plural beside two results', 'Show 2 gifts' === \SGS\Blocks\sgs_shop_heading_counted( 'Show {count} gift{s}' ) );
$GLOBALS['found']           = 1;
$GLOBALS['case']['blocks']  = array( array_merge( $collection, array( 'attrs' => array( 'query' => array( 'perPage' => 4 ) ) ) ) );
$GLOBALS['case']['content'] = 'woocommerce/product-filters and woocommerce/product-collection, one result';
check( '{s} is left off for one result', 'Show 1 gift' === \SGS\Blocks\sgs_shop_heading_counted( 'Show {count} gift{s}' ) );

$GLOBALS['case']['singular'] = false;
check( 'a page that is not one post is no listing', false === \SGS\Blocks\sgs_shop_heading_listing() );

exit( $failed ? 1 : 0 );
