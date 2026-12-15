<?php
/**
 * Standalone test: the sgs/archive block binding (a category or tag archive's name and description, with a format and a
 * fallback to the typed text everywhere else).
 *
 * Run: php plugins/sgs-blocks/tests/php/run-archive-binding-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
if ( ! class_exists( 'WP_Term' ) ) {
	class WP_Term {
		public $name        = '';
		public $description = '';
	}
}
if ( ! class_exists( 'WP_User' ) ) {
	class WP_User {
		public $ID           = 0;
		public $display_name = '';
	}
}
$GLOBALS['sgs_arch'] = array( 'tax' => false, 'cat' => false, 'tag' => false, 'obj' => null );
$GLOBALS['sgs_arch_more'] = array( 'author' => false, 'search' => false, 'archive' => false, 'home' => false, 'q' => '', 'bio' => array() );
$GLOBALS['wp_query'] = (object) array( 'found_posts' => 0 );
function is_author() { return $GLOBALS['sgs_arch_more']['author']; }
function is_search() { return $GLOBALS['sgs_arch_more']['search']; }
function is_archive() { return $GLOBALS['sgs_arch_more']['archive'] || $GLOBALS['sgs_arch']['tax'] || $GLOBALS['sgs_arch']['cat'] || $GLOBALS['sgs_arch']['tag']; }
function is_home() { return $GLOBALS['sgs_arch_more']['home']; }
function get_search_query( $escaped = true ) { return $GLOBALS['sgs_arch_more']['q']; }
function get_user_meta( $id, $key, $single ) { return 'sgs_job_title' === $key && 6 === $id ? 'Founder & baker' : ''; }
function get_the_author_meta( $field, $id ) { return 'description' === $field ? ( $GLOBALS['sgs_arch_more']['bio'][ $id ] ?? '' ) : ''; }
function is_tax() { return $GLOBALS['sgs_arch']['tax']; }
function is_category() { return $GLOBALS['sgs_arch']['cat']; }
function is_tag() { return $GLOBALS['sgs_arch']['tag']; }
function get_queried_object() { return $GLOBALS['sgs_arch']['obj']; }
function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function wp_strip_all_tags( $s ) { return trim( strip_tags( (string) $s ) ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
require dirname( __DIR__, 2 ) . '/includes/class-archive-binding.php';

use SGS\Blocks\Archive_Binding as AB;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
function term( string $name, string $description = '' ): WP_Term {
	$t              = new WP_Term();
	$t->name        = $name;
	$t->description = $description;
	return $t;
}

ok( null === AB::get_value( array( 'key' => 'title' ) ), 'not an archive (the shop page): null, so the heading keeps "The shop"' );
$GLOBALS['sgs_arch'] = array( 'tax' => false, 'cat' => false, 'tag' => false, 'obj' => term( 'Gifts' ) );
ok( null === AB::get_value( array( 'key' => 'title' ) ), 'a queried term on a page that is not a term archive: null' );

$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => term( 'Gifts', 'Boxes for a new mum.' ) );
ok( 'Gifts' === AB::get_value( array( 'key' => 'title' ) ), 'product category archive: the category name' );
ok( 'Boxes for a new mum.' === AB::get_value( array( 'key' => 'description' ) ), 'description: the term description' );
ok( 'Shop Gifts' === AB::get_value( array( 'key' => 'title', 'format' => 'Shop %s' ) ), 'format: %s becomes the name' );
ok( 'Gifts' === AB::get_value( array( 'key' => 'title', 'format' => 'Shop' ) ), 'a format without %s is ignored' );

$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => term( 'Gifts' ) );
ok( null === AB::get_value( array( 'key' => 'description' ) ), 'an empty description: null, never an empty heading' );

$GLOBALS['sgs_arch'] = array( 'tax' => false, 'cat' => true, 'tag' => false, 'obj' => term( 'News' ) );
ok( 'News' === AB::get_value( array( 'key' => 'title' ) ), 'post category archive: the category name' );
$GLOBALS['sgs_arch'] = array( 'tax' => false, 'cat' => false, 'tag' => true, 'obj' => term( 'Recipes' ) );
ok( 'Recipes' === AB::get_value( array( 'key' => 'title' ) ), 'tag archive: the tag name' );

$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => term( 'Tea &amp; <b>biscuits</b>' ) );
ok( 'Tea &amp; biscuits' === AB::get_value( array( 'key' => 'title' ) ), 'markup stripped and the ampersand escaped once for rich text' );
$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => term( '<script>x</script>' ) );
ok( 'x' === AB::get_value( array( 'key' => 'title' ) ), 'a script tag in a term name never reaches the heading' );

$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => (object) array( 'name' => 'Not a term' ) );
ok( null === AB::get_value( array( 'key' => 'title' ) ), 'a queried object that is not a term: null' );
$GLOBALS['sgs_arch'] = array( 'tax' => true, 'cat' => false, 'tag' => false, 'obj' => term( 'Gifts' ) );
ok( null === AB::get_value( array( 'key' => 'slug' ) ) && null === AB::get_value( array() ) && null === AB::get_value( 'x' ), 'an unknown or missing key resolves to null' );


// Author archive, search and count keys.
function sgs_arch_reset(): void {
	$GLOBALS['sgs_arch']      = array( 'tax' => false, 'cat' => false, 'tag' => false, 'obj' => null );
	$GLOBALS['sgs_arch_more'] = array( 'author' => false, 'search' => false, 'archive' => false, 'home' => false, 'q' => '', 'bio' => array() );
	$GLOBALS['wp_query']      = (object) array( 'found_posts' => 0 );
}
function user( int $id, string $name ): WP_User {
	$u               = new WP_User();
	$u->ID           = $id;
	$u->display_name = $name;
	return $u;
}
sgs_arch_reset();
ok( null === AB::get_value( array( 'key' => 'author' ) ), 'author: null on a page that is not an author archive' );
$GLOBALS['sgs_arch_more']['author']  = true;
$GLOBALS['sgs_arch_more']['archive'] = true;
$GLOBALS['sgs_arch_more']['bio']     = array( 6 => 'Founder & baker.' );
$GLOBALS['sgs_arch']['obj']          = user( 6, 'Zainab' );
ok( 'Zainab' === AB::get_value( array( 'key' => 'author' ) ), 'author archive: the display name' );
ok( 'Posts by Zainab' === AB::get_value( array( 'key' => 'author', 'format' => 'Posts by %s' ) ), 'author with a format' );
ok( 'Founder &amp; baker.' === AB::get_value( array( 'key' => 'authorDescription' ) ), 'authorDescription: the bio, escaped once' );
ok( null === AB::get_value( array( 'key' => 'title' ) ), 'title stays null on an author archive (term keys unchanged)' );
ok( 'Founder &amp; baker' === AB::get_value( array( 'key' => 'authorJobTitle' ) ), 'authorJobTitle: the job title on the profile' );
$GLOBALS['sgs_arch_more']['bio'] = array();
ok( null === AB::get_value( array( 'key' => 'authorDescription' ) ), 'an empty bio: null' );
$GLOBALS['sgs_arch']['obj'] = term( 'Not a user' );
ok( null === AB::get_value( array( 'key' => 'author' ) ), 'a queried object that is not a user: null' );

sgs_arch_reset();
ok( null === AB::get_value( array( 'key' => 'search' ) ), 'search: null when the page is not a search' );
$GLOBALS['sgs_arch_more']['search'] = true;
$GLOBALS['sgs_arch_more']['q']      = 'fenugreek <b>x</b>';
ok( 'Results for “fenugreek x”' === AB::get_value( array( 'key' => 'search', 'format' => 'Results for “%s”' ) ), 'search: the words searched for, markup stripped' );
$GLOBALS['sgs_arch_more']['q'] = '';
ok( null === AB::get_value( array( 'key' => 'search' ) ), 'an empty search: null' );

$GLOBALS['wp_query'] = (object) array( 'found_posts' => 2 );
ok( '2 posts found' === AB::get_value( array( 'key' => 'count', 'format' => '%s posts found', 'formatOne' => '%s post found' ) ), 'count on a search: every match across pages, plural format' );
$GLOBALS['wp_query'] = (object) array( 'found_posts' => 1 );
ok( '1 post found' === AB::get_value( array( 'key' => 'count', 'format' => '%s posts found', 'formatOne' => '%s post found' ) ), 'count of 1 takes formatOne' );
ok( '1 posts found' === AB::get_value( array( 'key' => 'count', 'format' => '%s posts found' ) ), 'without formatOne the format is used' );
$GLOBALS['wp_query'] = (object) array( 'found_posts' => 0 );
ok( '0 posts found' === AB::get_value( array( 'key' => 'count', 'format' => '%s posts found' ) ), 'a search with no results counts 0' );
sgs_arch_reset();
$GLOBALS['wp_query'] = (object) array( 'found_posts' => 7 );
ok( null === AB::get_value( array( 'key' => 'count' ) ), 'count: null on a single page' );

echo $failures ? "\n{$failures} FAILED\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
