<?php
/**
 * Standalone test: the sgs/post block binding (the post a block shows: the loop's post through the `postId` context or
 * a running loop, else a single post's own; its title, dates, author, category, reading time, links and share links,
 * with token formats and the fallback to the typed text everywhere else).
 *
 * Run: php plugins/sgs-blocks/tests/php/run-post-binding-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );

class WP_Post {
	public $ID           = 0;
	public $post_content = '';
	public $post_author  = 0;
	public $post_title   = '';
	public $post_status  = 'publish';
	public $password     = '';
}
class WP_Term {
	public $name = '';
	public $slug = '';
}
class WP_Query {
	public $in_the_loop = false;
}

$GLOBALS['t'] = array(
	'posts'    => array(),
	'singular' => false,
	'queried'  => 0,
	'the_id'   => 0,
	'can_read' => false,
	'cats'     => array(),
);
function get_the_ID() { return $GLOBALS['t']['the_id']; }
function is_singular() { return $GLOBALS['t']['singular']; }
function get_queried_object_id() { return $GLOBALS['t']['queried']; }
function get_post( $id ) { return $GLOBALS['t']['posts'][ (int) $id ] ?? null; }
function is_post_publicly_viewable( $p ) { return 'publish' === $p->post_status; }
function current_user_can( $cap, $id ) { return $GLOBALS['t']['can_read']; }
function post_password_required( $p ) { return '' !== $p->password; }
function wp_strip_all_tags( $s ) { return trim( strip_tags( (string) $s ) ); }
function strip_shortcodes( $s ) { return preg_replace( '/\[[^\]]*\]/', '', (string) $s ); }
function get_the_title( $p ) { return $p->post_title; }
function get_permalink( $p ) { return 'https://example.test/blog/p' . $p->ID . '/'; }
function get_the_excerpt( $p ) { return 'Excerpt of ' . $p->ID; }
function get_the_date( $f, $p ) { return '' === $f ? '18 November 2026' : ( 'j M Y' === $f ? '18 Nov 2026' : 'F' ); }
function get_the_modified_date( $f, $p ) { return '' === $f ? '1 December 2026' : '1 Dec 2026'; }
function get_the_author_meta( $field, $id ) { return 'display_name' === $field ? 'Zainab' : 'Founder & baker.'; }
function get_the_category( $id ) { return $GLOBALS['t']['cats'][ $id ] ?? array(); }
function get_author_posts_url( $id ) { return 'https://example.test/blog/author/zainab/'; }
function get_term_link( $term ) { return 'https://example.test/blog/category/' . $term->slug . '/'; }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function wp_kses( $s, $allowed ) { return strip_tags( (string) $s, '<' . implode( '><', array_keys( $allowed ) ) . '>' ); }
function get_user_meta( $id, $key, $single ) { return 'sgs_job_title' === $key ? ( $GLOBALS['t']['job'] ?? '' ) : ''; }
function get_post_meta( $id, $key, $single ) { return $GLOBALS['t']['meta'][ $id ][ $key ] ?? ''; }
function wp_date( $f, $ts ) { return 'j M Y' === $f ? gmdate( 'j M Y', $ts ) : gmdate( 'j F Y', $ts ); }
function get_option( $k ) { return 'j F Y'; }
function esc_url( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function has_blocks( $c ) { return false !== strpos( (string) $c, '<!-- wp:' ); }
function parse_blocks( $c ) { return $GLOBALS['t']['parsed'][ $c ] ?? array(); }
class WP_Block_Type {
	public $attributes = array();
}
class WP_Block_Type_Registry {
	public static function get_instance() { return new self(); }
	public function get_registered( $name ) {
		$types = array(
			'sgs/text'    => array( 'text' => array( 'type' => 'string', 'role' => 'content' ), 'className' => array( 'type' => 'string' ) ),
			'sgs/button'  => array( 'label' => array( 'type' => 'string', 'role' => 'content' ), 'url' => array( 'type' => 'string', 'role' => 'content' ) ),
			'sgs/heading' => array( 'content' => array( 'type' => 'string', 'role' => 'content' ) ),
		);
		if ( ! isset( $types[ $name ] ) ) {
			return null;
		}
		$t             = new WP_Block_Type();
		$t->attributes = $types[ $name ];
		return $t;
	}
}
require dirname( __DIR__, 2 ) . '/includes/helpers-link-source.php';
require dirname( __DIR__, 2 ) . '/includes/class-post-binding.php';

use SGS\Blocks\Post_Binding as PB;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
function make_post( int $id, string $title, int $words = 50 ): WP_Post {
	$p               = new WP_Post();
	$p->ID           = $id;
	$p->post_title   = $title;
	$p->post_author  = 6;
	$p->post_content = '<p>' . trim( str_repeat( 'word ', $words ) ) . '</p>[gallery ids="1,2"]';
	$GLOBALS['t']['posts'][ $id ] = $p;
	return $p;
}
function block_with( int $post_id ) {
	return (object) array( 'context' => $post_id > 0 ? array( 'postId' => $post_id ) : array() );
}
$cat       = new WP_Term();
$cat->name = 'Ingredients';
$cat->slug = 'ingredients';

$a = make_post( 10, 'What’s actually in a lactation cookie?', 1150 );
$b = make_post( 11, 'Is fenugreek OK? <em>Yes</em>', 10 );
$GLOBALS['t']['cats'][10] = array( $cat );

// Which post.
ok( null === PB::get_value( array( 'key' => 'title' ), block_with( 0 ) ), 'no post here (a listing page outside its list): null, the typed text stays' );
ok( 'What’s actually in a lactation cookie?' === PB::get_value( array( 'key' => 'title' ), block_with( 10 ) ), 'postId context: that post' );
$GLOBALS['t']['singular'] = true;
$GLOBALS['t']['queried']  = 11;
ok( 'Is fenugreek OK? Yes' === PB::get_value( array( 'key' => 'title' ), block_with( 0 ) ), 'single post page: the post read, markup stripped' );
ok( 'What’s actually in a lactation cookie?' === PB::get_value( array( 'key' => 'title' ), block_with( 10 ) ), 'the context wins over the page (a related-posts list on a single post)' );
$GLOBALS['t']['singular'] = false;
$q              = new WP_Query();
$q->in_the_loop = true;
PB::record_loop( $a, $q );
$GLOBALS['t']['the_id'] = 10;
ok( 10 === PB::current_post_id( null ), 'a running loop (no context, e.g. a link filter): the loop post' );
$q->in_the_loop = false;
ok( 0 === PB::current_post_id( null ), 'after the loop ends on a listing page: no post (never the first listed post)' );
PB::record_loop( $a, null );
ok( 0 === PB::current_post_id( null ), 'a the_post call without a query object is not a loop' );

// Who may see it.
$b->post_status = 'draft';
ok( null === PB::get_value( array( 'key' => 'title' ), block_with( 11 ) ), 'a draft is not shown to a visitor' );
$GLOBALS['t']['can_read'] = true;
ok( 'Is fenugreek OK? Yes' === PB::get_value( array( 'key' => 'title' ), block_with( 11 ) ), 'a draft is shown to a reader who may read it (a preview)' );
$GLOBALS['t']['can_read'] = false;
$b->post_status           = 'publish';
$b->password              = 'secret';
ok( null === PB::get_value( array( 'key' => 'excerpt' ), block_with( 11 ) ), 'a password-protected post shows nothing' );
$b->password = '';
ok( null === PB::get_value( array( 'key' => 'title' ), block_with( 99 ) ), 'a post that does not exist: null' );

// Text keys.
ok( 'Excerpt of 10' === PB::get_value( array( 'key' => 'excerpt' ), block_with( 10 ) ), 'excerpt' );
ok( '18 November 2026' === PB::get_value( array( 'key' => 'date' ), block_with( 10 ) ), 'date in the site format' );
ok( '18 Nov 2026' === PB::get_value( array( 'key' => 'date', 'dateFormat' => 'j M Y' ), block_with( 10 ) ), 'date in a chosen format' );
ok( '1 Dec 2026' === PB::get_value( array( 'key' => 'modified', 'dateFormat' => 'j M Y' ), block_with( 10 ) ), 'modified date' );
ok( 'Zainab' === PB::get_value( array( 'key' => 'author' ), block_with( 10 ) ), 'author display name' );
ok( 'Founder &amp; baker.' === PB::get_value( array( 'key' => 'authorDescription' ), block_with( 10 ) ), 'author bio, escaped once' );
ok( 'Ingredients' === PB::get_value( array( 'key' => 'category' ), block_with( 10 ) ), 'first category' );
ok( null === PB::get_value( array( 'key' => 'category' ), block_with( 11 ) ), 'no category: null' );
ok( '6' === PB::get_value( array( 'key' => 'readingTime' ), block_with( 10 ) ), 'reading time: 1150 words at 200 a minute is 6 minutes (shortcodes and markup not counted)' );
ok( '1' === PB::get_value( array( 'key' => 'readingTime' ), block_with( 11 ) ), 'reading time is at least 1 minute' );
// A post of dynamic blocks keeps its words in block settings, not in markup.
$c                 = make_post( 12, 'Blocks post', 0 );
$c->post_content   = '<!-- wp:sgs/container --><!-- wp:sgs/text /--><!-- /wp:sgs/container -->';
$words             = trim( str_repeat( 'word ', 196 ) );
$GLOBALS['t']['parsed'][ $c->post_content ] = array(
	array(
		'blockName'   => 'sgs/container',
		'attrs'       => array(),
		'innerHTML'   => '',
		'innerBlocks' => array(
			array( 'blockName' => 'sgs/heading', 'attrs' => array( 'content' => 'Two <em>words</em>' ), 'innerHTML' => '', 'innerBlocks' => array() ),
			array( 'blockName' => 'sgs/text', 'attrs' => array( 'text' => $words, 'className' => 'one two three four five six seven eight nine ten' ), 'innerHTML' => '', 'innerBlocks' => array() ),
			array( 'blockName' => 'sgs/button', 'attrs' => array( 'label' => 'Shop now', 'url' => '/shop/ and more words that are an address' ), 'innerHTML' => '', 'innerBlocks' => array() ),
			array( 'blockName' => 'core/paragraph', 'attrs' => array(), 'innerHTML' => '<p>' . trim( str_repeat( 'more ', 200 ) ) . '</p>', 'innerBlocks' => array() ),
		),
	),
);
ok( '2' === PB::get_value( array( 'key' => 'readingTime' ), block_with( 12 ) ), 'reading time of a block post: 2 + 196 + 2 setting words and 200 markup words make exactly 400, 2 minutes (one class name or address word more would make 3)' );
$GLOBALS['t']['parsed'][ $c->post_content ][0]['innerBlocks'][1]['attrs']['text'] = 'short';
ok( '2' === PB::get_value( array( 'key' => 'readingTime' ), block_with( 12 ) ), 'the markup still counts beside the settings: 2 + 1 + 2 + 200 = 205 words is 2 minutes' );
$GLOBALS['t']['parsed'][ $c->post_content ][0]['innerBlocks'][3]['innerHTML'] = '';
ok( '1' === PB::get_value( array( 'key' => 'readingTime' ), block_with( 12 ) ), 'and the settings alone: 5 words is 1 minute' );

// Formats.
ok( '6 min read' === PB::get_value( array( 'key' => 'readingTime', 'format' => '%s min read' ), block_with( 10 ) ), 'format with %s' );
ok( 'By Zainab · 18 Nov 2026 · 6 min read' === PB::get_value( array( 'key' => 'line', 'format' => 'By {author} · {date} · {readingTime} min read', 'dateFormat' => 'j M Y' ), block_with( 10 ) ), 'a line of tokens' );
ok( 'By <a href="https://example.test/blog/author/zainab/">Zainab</a>, founder' === PB::get_value( array( 'key' => 'line', 'format' => 'By {authorLink}, founder' ), block_with( 10 ) ), '{authorLink}: the name linked to the author page' );
ok( '{nope} &amp; Zainab' === PB::get_value( array( 'key' => 'line', 'format' => '{nope} & {author}' ), block_with( 10 ) ), 'an unknown token stays as typed text and the format is escaped' );
ok( 'alert(1) Zainab' === PB::get_value( array( 'key' => 'line', 'format' => '<script>alert(1)</script> {author}' ), block_with( 10 ) ), 'markup in a format never reaches the page' );
ok( null === PB::get_value( array( 'key' => 'category', 'format' => 'In %s' ), block_with( 11 ) ), 'a format around an empty value: null' );

// Links.
ok( 'https://example.test/blog/p10/' === PB::get_value( array( 'key' => 'link' ), block_with( 10 ) ), 'link: the permalink' );
ok( 'https://example.test/blog/author/zainab/' === PB::get_value( array( 'key' => 'authorUrl' ), block_with( 10 ) ), 'authorUrl' );
ok( 'https://example.test/blog/category/ingredients/' === PB::get_value( array( 'key' => 'categoryUrl' ), block_with( 10 ) ), 'categoryUrl' );
ok( null === PB::get_value( array( 'key' => 'categoryUrl' ), block_with( 11 ) ), 'categoryUrl with no category: null' );
ok( 'https://wa.me/?text=What%E2%80%99s%20actually%20in%20a%20lactation%20cookie%3F%20https%3A%2F%2Fexample.test%2Fblog%2Fp10%2F' === PB::get_value( array( 'key' => 'shareWhatsapp' ), block_with( 10 ) ), 'shareWhatsapp: the title and link as the message' );
ok( 'mailto:?subject=Is%20fenugreek%20OK%3F%20Yes&body=https%3A%2F%2Fexample.test%2Fblog%2Fp11%2F' === PB::get_value( array( 'key' => 'shareEmail' ), block_with( 11 ) ), 'shareEmail: the title as subject (markup stripped), the link as body' );
ok( '' === PB::share_url( 'twitter', $a ), 'share_url: an unknown network gives no link' );

// Reviewer and job title (Blog_Schema's review fields, Author_Job_Title's profile field).
$GLOBALS['t']['job'] = 'Founder & baker';
ok( 'Founder &amp; baker' === PB::get_value( array( 'key' => 'authorJobTitle' ), block_with( 10 ) ), 'authorJobTitle from the author profile' );
ok( null === PB::get_value( array( 'key' => 'reviewer' ), block_with( 10 ) ), 'no reviewer: null' );
ok( null === PB::get_value( array( 'key' => 'line', 'format' => '<strong>Checked by:</strong> {reviewer}' ), block_with( 10 ) ), 'a line whose only token is empty: null (the empty saved text then prints nothing)' );
$GLOBALS['t']['meta'][10] = array( '_sgs_reviewer_name' => 'Amina Khan', '_sgs_reviewer_role' => 'IBCLC', '_sgs_reviewed_date' => '2026-12-01' );
ok( 'Amina Khan, IBCLC' === PB::get_value( array( 'key' => 'reviewer' ), block_with( 10 ) ), 'reviewer: name and role' );
ok( '<strong>Checked by:</strong> Amina Khan, IBCLC on 1 Dec 2026' === PB::get_value( array( 'key' => 'line', 'format' => '<strong>Checked by:</strong> {reviewer} on {reviewedDate}', 'dateFormat' => 'j M Y' ), block_with( 10 ) ), 'a format keeps <strong> and fills the review date' );
ok( '1 December 2026' === PB::get_value( array( 'key' => 'reviewedDate' ), block_with( 10 ) ), 'reviewedDate in the site format' );
$GLOBALS['t']['meta'][10] = array( '_sgs_reviewer_name' => 'Amina Khan' );
ok( 'Amina Khan' === PB::get_value( array( 'key' => 'reviewer' ), block_with( 10 ) ), 'reviewer without a role: the name' );
ok( '<b>x</b> Zainab' !== PB::get_value( array( 'key' => 'line', 'format' => '<b>x</b> {author}' ), block_with( 10 ) ), 'other tags in a format are not kept' );

// Keys.
ok( null === PB::get_value( array( 'key' => 'content' ), block_with( 10 ) ) && null === PB::get_value( array(), block_with( 10 ) ) && null === PB::get_value( 'x', block_with( 10 ) ), 'an unknown or missing key: null' );

echo $failures ? "\n{$failures} FAILED\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
