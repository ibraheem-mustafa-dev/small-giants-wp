<?php
/**
 * Renders sgs/breadcrumbs on a shop or blog with a category tree: the term functions the block calls, answered from the
 * case in SGS_QA_TERM_CASE, then the ordinary render harness. Run by BreadcrumbsTermTrailTest.
 *
 * The case: `view` (`term` or `singular`), `term` (the term page's term id), `post` (the single post's type), `assigned`
 * (taxonomy => term ids of that post).
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

$GLOBALS['sgs_term_case'] = json_decode( (string) getenv( 'SGS_QA_TERM_CASE' ), true );

const SGS_TEST_TREE = array(
	// id => taxonomy, name, parent.
	10 => array( 'product_cat', 'Frames', 0 ),
	11 => array( 'product_cat', 'Round frames', 10 ),
	20 => array( 'category', 'News', 0 ),
	21 => array( 'category', 'Company news', 20 ),
	30 => array( 'product_brand', 'Acme', 0 ),
);

function sgs_test_term( int $id ): object {
	list( $taxonomy, $name, $parent ) = SGS_TEST_TREE[ $id ];
	return (object) array( 'term_id' => $id, 'taxonomy' => $taxonomy, 'name' => $name, 'parent' => $parent );
}
function sgs_test_case( string $key, $default = null ) { return $GLOBALS['sgs_term_case'][ $key ] ?? $default; }

function is_singular( $post_types = '' ) { return 'singular' === sgs_test_case( 'view' ); }
function is_home() { return false; }
function is_archive() { return 'term' === sgs_test_case( 'view' ); }
function is_search() { return false; }
function is_category() { return is_archive() && 'category' === sgs_test_term( sgs_test_case( 'term' ) )->taxonomy; }
function is_tag() { return false; }
function is_tax() { return is_archive() && ! is_category(); }
function get_queried_object() {
	return is_archive() ? sgs_test_term( sgs_test_case( 'term' ) ) : (object) array( 'ID' => 500, 'post_type' => sgs_test_case( 'post' ), 'post_parent' => 0 );
}
function get_the_archive_title() { return sgs_test_term( sgs_test_case( 'term' ) )->name; }
function get_taxonomy( $taxonomy ) { return (object) array( 'name' => $taxonomy, 'object_type' => array( 'category' === $taxonomy ? 'post' : 'product' ) ); }
function taxonomy_exists( $taxonomy ) { return true; }
function is_taxonomy_hierarchical( $taxonomy ) { return true; }
function get_term( $id, $taxonomy = '' ) { return sgs_test_term( (int) $id ); }
function get_ancestors( $id, $taxonomy, $type = '' ) {
	$out = array();
	for ( $parent = SGS_TEST_TREE[ $id ][2]; $parent; $parent = SGS_TEST_TREE[ $parent ][2] ) {
		$out[] = $parent;
	}
	return $out;
}
function get_term_link( $term, $taxonomy = '' ) { return 'https://shop.test/term/' . $term->term_id . '/'; }
function get_the_terms( $post_id, $taxonomy ) { return array_map( 'sgs_test_term', sgs_test_case( 'assigned', array() )[ $taxonomy ] ?? array() ); }
function get_the_category( $post = 0 ) { return get_the_terms( 500, 'category' ); }
function wc_get_page_id( $page ) { return 'shop' === $page ? 6 : -1; }
function get_post_status( $post = null ) { return 'publish'; }
function get_the_title( $post = null ) { return array( 6 => 'Shop', 8 => 'Journal', 500 => 'The thing' )[ (int) $post ] ?? ''; }
function get_permalink( $post = null ) { return 'https://shop.test/page/' . (int) $post . '/'; }
function get_post_type_object( $type ) { return (object) array( 'name' => $type, 'public' => true, 'has_archive' => 'product' === $type, 'labels' => (object) array( 'name' => 'Products', 'singular_name' => 'Product' ) ); }
function get_post_type_archive_link( $type ) { return 'https://shop.test/archive/' . $type . '/'; }

require dirname( __DIR__, 3 ) . '/scripts/qa/lib/render-css-harness.php';
