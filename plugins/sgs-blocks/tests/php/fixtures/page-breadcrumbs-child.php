<?php
/**
 * Renders one page through SGS\Blocks\Page_Breadcrumbs in a process of its own, with the few WordPress functions the
 * class calls answered from the case (JSON on stdin), and prints the page's markup as JSON.
 *
 * The case: `option` (saved site setting), `meta` (saved page setting), `view` (`singular`, `home`, `archive`, `search`,
 * `front`, `404`, `admin`, `feed`), `postType`, `template` (blocks), `content` (blocks of the page), `parts` (slug =>
 * markup), `settle` (attributes to pass through settle()). A block is {n: name, a: attributes, b: child blocks}; the page's content stands
 * where the template holds `core/post-content`.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// phpcs:disable

define( 'ABSPATH', __DIR__ . '/' );
$GLOBALS['case'] = json_decode( (string) stream_get_contents( STDIN ), true );

function sgs_case( string $key, $default = '' ) { return $GLOBALS['case'][ $key ] ?? $default; }
function is_admin() { return 'admin' === sgs_case( 'view' ); }
function is_feed() { return 'feed' === sgs_case( 'view' ); }
function is_singular() { return 'singular' === sgs_case( 'view', 'singular' ); }
function is_home() { return 'home' === sgs_case( 'view' ); }
function is_archive() { return 'archive' === sgs_case( 'view' ); }
function is_search() { return 'search' === sgs_case( 'view' ); }
function is_front_page() { return 'front' === sgs_case( 'view' ); }
function is_404() { return '404' === sgs_case( 'view' ); }
function get_queried_object_id() { return 7; }
function get_post_type() { return sgs_case( 'postType', 'page' ); }
function get_option( $name, $default = false ) { return 'page_for_posts' === $name ? 7 : ( sgs_case( 'option', null ) ?? $default ); }
function get_post_meta() { return sgs_case( 'meta', '' ); }
function get_stylesheet() { return 'sgs-theme'; }
function sanitize_key( $v ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $v ) ); }
function sanitize_text_field( $v ) { return trim( strip_tags( (string) $v ) ); }
function sanitize_html_class( $v ) { return preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $v ); }
function esc_url_raw( $v ) { return preg_match( '#^(https?:|/|\#)#', (string) $v ) ? (string) $v : ''; }
function markup( array $blocks ): string {
	$out = '';
	foreach ( $blocks as $b ) {
		$name = preg_replace( '#^core/#', '', $b['n'] );
		$out .= "<!-- wp:$name" . ( empty( $b['a'] ) ? '' : ' ' . json_encode( $b['a'] ) );
		$out .= empty( $b['b'] ) ? ' /-->' : ' -->' . markup( $b['b'] ) . "<!-- /wp:$name -->";
	}
	return $out;
}
function get_post_field() { return markup( sgs_case( 'content', array() ) ); }
function has_block( $name, $markup ) { return false !== strpos( $markup, '<!-- wp:' . preg_replace( '#^core/#', '', $name ) . ' ' ); }
function get_block_template( $id ) {
	$slug  = substr( strrchr( $id, '/' ), 1 );
	$parts = sgs_case( 'parts', array() );
	return isset( $parts[ $slug ] ) ? (object) array( 'content' => $parts[ $slug ] ) : null;
}
function parse_blocks( $markup ) {
	return preg_match( '#<!-- wp:sgs/breadcrumbs (\{.*?\}) /-->#', $markup, $m )
		? array( array( 'blockName' => 'sgs/breadcrumbs', 'attrs' => json_decode( $m[1], true ), 'innerBlocks' => array() ) )
		: array();
}
function render_block( array $parsed ) { return '<trail ' . json_encode( $parsed['attrs'] ) . '>'; }
// A hook table, run in priority then registration order, as WordPress runs one.
function hook_id( $callback ) { return is_object( $callback ) ? spl_object_id( $callback ) : implode( '::', (array) $callback ); }
function add_filter( $tag, $callback, $priority = 10, $args = 1 ) { $GLOBALS['hooks'][ $tag ][ $priority ][ hook_id( $callback ) ] = $callback; }
function remove_filter( $tag, $callback, $priority = 10 ) { unset( $GLOBALS['hooks'][ $tag ][ $priority ][ hook_id( $callback ) ] ); }
function apply_filters( $tag, $value, ...$args ) {
	$table = $GLOBALS['hooks'][ $tag ] ?? array();
	ksort( $table );
	foreach ( $table as $callbacks ) {
		foreach ( $callbacks as $callback ) {
			$value = $callback( $value, ...$args );
		}
	}
	return $value;
}

require dirname( __DIR__, 3 ) . '/includes/class-page-breadcrumbs.php';
use SGS\Blocks\Page_Breadcrumbs;

function parsed( array $b ): array {
	return array(
		'blockName'   => $b['n'],
		'attrs'       => $b['a'] ?? array(),
		'innerBlocks' => array_map( 'parsed', $b['b'] ?? array() ),
		'innerHTML'   => '',
	);
}

// Stands for the listeners that write on a block's first tag: the case's `stamp` priority, on `render_block`.
if ( isset( $GLOBALS['case']['stamp'] ) ) {
	add_filter( 'render_block', static fn( $html ) => preg_replace( '/^<([a-z]+)/', '<$1 stamped', $html ), PHP_INT_MAX );
}

// As WP_Block::render() does: the data filter on the way in, the children, then `render_block` and `render_block_<name>`.
function render( array $parsed ): string {
	$parsed   = Page_Breadcrumbs::find_section( $parsed );
	$children = 'core/post-content' === $parsed['blockName'] ? array_map( 'parsed', sgs_case( 'content', array() ) ) : $parsed['innerBlocks'];
	$name     = substr( strrchr( $parsed['blockName'], '/' ), 1 );
	$html     = "<$name>" . Page_Breadcrumbs::trail_for( (object) array( 'parsed_block' => $parsed ) );
	if ( 'sgs/breadcrumbs' === $parsed['blockName'] ) {
		$html .= json_encode( $parsed['attrs'] );
	}
	foreach ( $children as $child ) {
		$html .= render( $child );
	}
	$html = apply_filters( 'render_block', Page_Breadcrumbs::after_block( $html . "</$name>", $parsed ), $parsed );
	return (string) apply_filters( 'render_block_' . $parsed['blockName'], $html, $parsed );
}

$template = sgs_case( 'template', array( array( 'n' => 'core/group', 'a' => array( 'tagName' => 'main' ), 'b' => array( array( 'n' => 'core/post-content' ) ) ) ) );
$GLOBALS['_wp_current_template_content'] = markup( $template );

$out = array( 'site' => Page_Breadcrumbs::site() );
if ( isset( $GLOBALS['case']['settle'] ) ) {
	$out['settled'] = Page_Breadcrumbs::settle( $GLOBALS['case']['settle'] );
} else {
	$out['html'] = implode( '', array_map( static fn( $b ) => render( parsed( $b ) ), $template ) );
}
echo json_encode( $out );
