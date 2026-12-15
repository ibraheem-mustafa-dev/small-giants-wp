<?php
/**
 * Standalone runner: the theme's meta description (no SEO plugin) names the page being shown. On the posts page it is
 * the posts page's excerpt, never the loop's first post; on a post whose words live in block settings (so the stripped
 * content is empty) it is the post's excerpt; otherwise the opening words, as before.
 *
 * Run: php theme/sgs-theme/tests/run-meta-description-standalone.php
 *
 * @package SGS\Theme
 */

// CLI test harness (not shipped code).
// phpcs:disable

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t'] = array();
	function add_action( ...$a ) {}
	function apply_filters( $hook, $value ) {
		return $value;
	}
	function get_option( $key, $default = false ) {
		return $GLOBALS['t']['options'][ $key ] ?? $default;
	}
	function is_front_page() {
		return ! empty( $GLOBALS['t']['front'] );
	}
	function is_home() {
		return ! empty( $GLOBALS['t']['home'] );
	}
	function is_singular() {
		return ! empty( $GLOBALS['t']['singular'] );
	}
	function is_archive() {
		return false;
	}
	function get_bloginfo( $key ) {
		return 'Site tagline';
	}
	function get_queried_object_id() {
		return $GLOBALS['t']['queried'] ?? 0;
	}
	function get_post( $id = null ) {
		$id = null === $id ? ( $GLOBALS['t']['global'] ?? 0 ) : $id;
		return $GLOBALS['t']['posts'][ $id ] ?? null;
	}
	function wp_strip_all_tags( $s ) {
		return trim( strip_tags( preg_replace( '/<!--.*?-->/s', '', (string) $s ) ) );
	}
	function wp_trim_words( $text, $n, $more ) {
		$w = preg_split( '/\s+/', trim( $text ), -1, PREG_SPLIT_NO_EMPTY );
		return count( $w ) > $n ? implode( ' ', array_slice( $w, 0, $n ) ) . $more : implode( ' ', $w );
	}
	function esc_attr( $s ) {
		return htmlspecialchars( (string) $s, ENT_QUOTES );
	}
}

namespace SGS\Theme {
	require dirname( __DIR__ ) . '/inc/meta-description.php';

	function t_post( $id, $excerpt, $content ) {
		return (object) array( 'ID' => $id, 'post_excerpt' => $excerpt, 'post_content' => $content );
	}

	function t_run( array $state ): string {
		$GLOBALS['t'] = $state + array(
			'posts' => array(
				10 => t_post( 10, 'The blog page’s own words', '' ),
				20 => t_post( 20, 'First post excerpt', '<!-- wp:sgs/text {"text":"Words in a setting"} /-->' ),
				30 => t_post( 30, 'Page excerpt', '<p>Plain opening words of a page</p>' ),
			),
		);
		ob_start();
		meta_description();
		return (string) ob_get_clean();
	}

	$cases = array(
		array( 'posts page: its own excerpt, not the first post', array( 'home' => true, 'options' => array( 'page_for_posts' => 10 ), 'global' => 20 ), 'The blog page’s own words' ),
		array( 'posts page without one: the tagline', array( 'home' => true, 'options' => array( 'page_for_posts' => 0 ), 'global' => 20 ), 'Site tagline' ),
		array( 'post built from dynamic blocks: its excerpt', array( 'singular' => true, 'global' => 20 ), 'First post excerpt' ),
		array( 'page with plain words: the opening words, as before', array( 'singular' => true, 'global' => 30 ), 'Plain opening words of a page' ),
		array( 'static front page: its own excerpt', array( 'front' => true, 'singular' => true, 'queried' => 30, 'global' => 30 ), 'Page excerpt' ),
	);
	$fail = 0;
	foreach ( $cases as $c ) {
		$out  = t_run( $c[1] );
		$want = '<meta name="description" content="' . esc_attr( $c[2] ) . '">';
		$ok   = trim( $out ) === $want;
		$fail += $ok ? 0 : 1;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $c[0] . ( $ok ? '' : ' => ' . trim( $out ) ) . "\n";
	}
	exit( $fail ? 1 : 0 );
}
