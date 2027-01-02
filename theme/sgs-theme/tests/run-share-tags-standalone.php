<?php
/**
 * Standalone runner: the sharing tags (og:* and the X card) of theme/sgs-theme/inc/share-tags.php and share-picture.php,
 * and their hand-over with the product configurator's tags (plugins/sgs-blocks/includes/configurator-head.php), so a page
 * never carries two sets.
 *
 * Run: php theme/sgs-theme/tests/run-share-tags-standalone.php
 *
 * @package SGS\Theme
 */

// CLI test harness (not shipped code).
// phpcs:disable

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t'] = array();

	function t( $key, $default = false ) {
		return $GLOBALS['t'][ $key ] ?? $default;
	}
	function add_action( ...$a ) {}
	function add_filter( ...$a ) {}
	function has_action( $hook, $callback = false ) {
		return in_array( $callback, t( 'hooked', array() ), true ) ? 10 : false;
	}
	function do_action( $hook ) {
		$GLOBALS['t']['done'][ $hook ] = 1;
	}
	function did_action( $hook ) {
		return t( 'done', array() )[ $hook ] ?? 0;
	}
	function apply_filters( $hook, $value ) {
		return t( 'filters', array() )[ $hook ] ?? $value;
	}
	function get_option( $key, $default = false ) {
		return t( 'options', array() )[ $key ] ?? $default;
	}
	function get_theme_mod( $key, $default = false ) {
		return t( 'mods', array() )[ $key ] ?? $default;
	}
	function is_front_page() { return (bool) t( 'front' ); }
	function is_home() { return (bool) t( 'home' ); }
	function is_singular( $type = '' ) {
		return (bool) t( 'singular' ) && ( '' === $type || $type === t( 'type', 'page' ) );
	}
	function is_archive() { return (bool) t( 'category' ); }
	function is_category() { return (bool) t( 'category' ); }
	function is_tag() { return false; }
	function is_tax() { return false; }
	function is_post_type_archive() { return false; }
	function is_author() { return false; }
	function is_404() { return (bool) t( 'e404' ); }
	function is_search() { return (bool) t( 'search' ); }
	function is_shop() { return false; }
	function is_product() { return (bool) t( 'singular' ) && 'product' === t( 'type' ); }
	function get_bloginfo( $key ) {
		return 'name' === $key ? 'Acme &amp; Sons' : 'Site tagline';
	}
	function get_locale() { return t( 'locale', 'en_GB' ); }
	function home_url( $path = '' ) { return 'https://example.test' . $path; }
	function get_permalink( $id ) { return 'https://example.test/p' . $id . '/'; }
	function get_term_link( $term ) { return 'https://example.test/category/news/'; }
	function get_queried_object_id() { return t( 'queried', 0 ); }
	function get_queried_object() {
		$post = get_post( get_queried_object_id() );
		return $post ? new \WP_Post( $post ) : null;
	}
	function single_term_title( $prefix = '', $display = true ) { return 'News'; }
	function get_the_archive_description() { return '<p>All the news</p>'; }
	function get_post( $id = null ) {
		$id = null === $id ? t( 'queried', 0 ) : ( is_object( $id ) ? $id->ID : $id );
		return t( 'posts', array() )[ $id ] ?? null;
	}
	function get_the_title( $id ) {
		$post = get_post( $id );
		if ( $post ) {
			// WordPress texturises a title into entities.
			return str_replace( '&', '&#038;', $post->post_title );
		}
		return t( 'media', array() )[ $id ]['title'] ?? '';
	}
	function post_password_required( $post = null ) { return ! empty( $post->post_password ); }
	function get_post_thumbnail_id( $id ) { return t( 'thumbs', array() )[ $id ] ?? 0; }
	function wp_attachment_is_image( $id ) { return isset( t( 'media', array() )[ $id ] ); }
	function get_post_mime_type( $id ) { return t( 'media', array() )[ $id ]['mime'] ?? ''; }
	function wp_get_attachment_metadata( $id ) {
		$m = t( 'media', array() )[ $id ] ?? null;
		return $m ? array( 'filesize' => $m['bytes'], 'sizes' => $m['sizes'] ) : false;
	}
	function wp_get_attachment_image_src( $id, $size = 'full' ) {
		$m = t( 'media', array() )[ $id ] ?? null;
		if ( ! $m ) {
			return false;
		}
		$s = 'full' === $size ? $m : $m['sizes'][ $size ];
		return array( 'https://example.test/up/' . $s['file'], $s['width'], $s['height'] );
	}
	function get_attached_file( $id ) { return '/up/' . ( t( 'media', array() )[ $id ]['file'] ?? '' ); }
	function get_post_meta( $id, $key, $single = false ) { return t( 'media', array() )[ $id ]['alt'] ?? ''; }
	function wp_basename( $p ) { return basename( $p ); }
	function parse_blocks( $content ) { return t( 'blocks', array() )[ $content ] ?? array(); }
	function has_block( $name, $post ) { return (bool) t( 'blocks', array() ); }
	function wp_strip_all_tags( $s ) {
		return trim( strip_tags( preg_replace( '/<!--.*?-->/s', '', (string) $s ) ) );
	}
	function wp_trim_words( $text, $n, $more ) {
		$w = preg_split( '/\s+/', trim( $text ), -1, PREG_SPLIT_NO_EMPTY );
		return count( $w ) > $n ? implode( ' ', array_slice( $w, 0, $n ) ) . $more : implode( ' ', $w );
	}
	function esc_attr( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8', false ); }
	function esc_html( $s ) { return esc_attr( $s ); }
	function esc_url( $s ) { return (string) $s; }
	function esc_url_raw( $s ) { return (string) $s; }
	function absint( $n ) { return abs( (int) $n ); }

	// The configurator's WooCommerce side: every product is variable, and its manifest is already cached.
	class WP_Post {
		public function __construct( $post ) {
			foreach ( (array) $post as $k => $v ) {
				$this->$k = $v;
			}
		}
	}
	function get_post_status( $id ) { return 'publish'; }
	function wc_get_product( $id ) {
		return new class( $id ) {
			public function __construct( private int $id ) {}
			public function is_type( $type ) { return 'variable' === $type; }
			public function is_visible() { return true; }
			public function get_name() { return 'Product ' . $this->id; }
			public function get_short_description() { return 'Short words'; }
		};
	}
	function get_woocommerce_currency() { return 'GBP'; }
	function get_transient( $key ) {
		return array(
			'generatedAt' => PHP_INT_MAX,
			'decimals'    => 2,
			'defaultKey'  => 'a',
			'combos'      => array( 'a' => array( 'incMinor' => 500, 'imageFull' => 'https://example.test/up/product.jpg', 'inStock' => true ) ),
		);
	}
	$GLOBALS['wpdb'] = new class() {
		public $posts = 'posts';
		public function prepare( $q, ...$a ) { return $q; }
		public function get_var( $q ) { return '2026-01-01 00:00:00'; }
	};
}

namespace SGS\Blocks {
	class Sgs_Site_Info {
		public static function get( $key, $fallback = '' ) { return t( 'site_info', array() )[ $key ] ?? $fallback; }
	}
	class Sgs_Site_Info_Logo {
		public static function get_id(): int { return (int) ( t( 'site_info', array() )['logo'] ?? 0 ); }
	}
}

namespace SGS\Theme {
	require dirname( __DIR__ ) . '/inc/meta-description.php';
	require dirname( __DIR__ ) . '/inc/share-picture.php';
	require dirname( __DIR__ ) . '/inc/share-tags.php';
	require dirname( __DIR__, 3 ) . '/plugins/sgs-blocks/includes/configurator-head.php';

	function t_post( $id, $title, $content = '', $extra = array() ) {
		return (object) ( $extra + array( 'ID' => $id, 'post_title' => $title, 'post_excerpt' => '', 'post_content' => $content, 'post_password' => '', 'post_status' => 'publish' ) );
	}
	function t_media( $file, $w, $h, $extra = array() ) {
		return $extra + array( 'file' => $file, 'width' => $w, 'height' => $h, 'mime' => 'image/jpeg', 'bytes' => 100000, 'sizes' => array(), 'alt' => '', 'title' => '' );
	}
	function t_setting( $id, $url = 'x' ) {
		return array( 'desktop' => array( 'kind' => 'image', 'id' => $id, 'url' => $url ) );
	}
	function t_block( $name, $attrs = array(), $inner = array() ) {
		return array( 'blockName' => $name, 'attrs' => $attrs, 'innerBlocks' => $inner, 'innerHTML' => '' );
	}

	/** A singular page (ID 30) whose content holds: a logo, a link, a strip, then photo 5. */
	function t_state( array $over = array() ): array {
		return $over + array(
			'singular' => true,
			'queried'  => 30,
			'posts'    => array( 30 => t_post( 30, 'Terms & Conditions', 'BODY' ) ),
			'media'    => array(
				1 => t_media( 'featured.jpg', 1600, 900, array( 'alt' => 'A "quoted" view' ) ),
				2 => t_media( 'site.jpg', 1200, 630 ),
				3 => t_media( 'SanamLogo.png', 2000, 1200, array( 'mime' => 'image/png' ) ),
				4 => t_media( 'strip.jpg', 2500, 340 ),
				5 => t_media( 'warehouse.jpg', 1600, 1067 ),
				6 => t_media( 'icon.png', 512, 512, array( 'mime' => 'image/png' ) ),
			),
			'blocks'   => array(
				'BODY' => array(
					t_block( 'sgs/responsive-logo', array( 'logoSource' => t_setting( 5 ) ) ),
					t_block(
						'sgs/container',
						array( 'link' => array( 'id' => 5, 'url' => '/x', 'kind' => 'post-type' ) ),
						array(
							t_block( 'sgs/media', array( 'source' => t_setting( 3 ) ) ),
							t_block( 'sgs/media', array( 'source' => t_setting( 4 ) ) ),
							t_block( 'sgs/hero', array( 'backgroundSource' => t_setting( 5 ) ) ),
						)
					),
				),
			),
			'options'  => array( 'site_icon' => 6 ),
		);
	}

	function t_run( array $state, bool $configurator = false ): array {
		$GLOBALS['t'] = $state;
		ob_start();
		if ( $configurator ) {
			\SGS\Blocks\sgs_configurator_emit_head();
		}
		share_tags();
		$html = (string) ob_get_clean();
		preg_match_all( '/<meta (?:property|name)="([^"]+)" content="([^"]*)"/', $html, $found, PREG_SET_ORDER );
		$tags = array( '_html' => $html );
		foreach ( $found as $m ) {
			$tags[ $m[1] ]             = $m[2];
			$tags['_count'][ $m[1] ] = ( $tags['_count'][ $m[1] ] ?? 0 ) + 1;
		}
		return $tags;
	}

	$fail = 0;
	function check( string $name, $got, $want ) {
		global $fail;
		$ok    = $got === $want;
		$fail += $ok ? 0 : 1;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $name . ( $ok ? '' : ' => ' . var_export( $got, true ) ) . "\n";
	}
	$up = 'https://example.test/up/';

	// Picture order.
	$site  = array( 'site_info' => array( 'share_image' => 2 ) );
	$tags  = t_run( t_state( $site + array( 'thumbs' => array( 30 => 1 ) ) ) );
	check( 'featured image first', $tags['og:image'], $up . 'featured.jpg' );
	check( 'its width, height and alt', array( $tags['og:image:width'], $tags['og:image:height'], $tags['og:image:alt'] ), array( '1600', '900', 'A &quot;quoted&quot; view' ) );
	check( 'wide card for a photo', $tags['twitter:card'], 'summary_large_image' );
	$tags = t_run( t_state( $site ) );
	check( 'then the first suitable photo, ahead of the site-wide picture: logo block, logo file, link value and strip passed over', $tags['og:image'], $up . 'warehouse.jpg' );
	check( 'alt falls back to the title', $tags['og:image:alt'], 'Terms &amp; Conditions' );
	check( 'then the site-wide picture', t_run( t_state( $site + array( 'blocks' => array() ) ) )['og:image'], $up . 'site.jpg' );
	$tags = t_run( t_state( array( 'blocks' => array() ) ) );
	check( 'then the site icon', $tags['og:image'], $up . 'icon.png' );
	check( 'icon takes the small card', $tags['twitter:card'], 'summary' );
	$tags = t_run( t_state( array( 'blocks' => array(), 'options' => array() ) ) );
	check( 'nothing to offer: no picture tags, the rest still print', array( isset( $tags['og:image'] ), $tags['og:title'] ), array( false, 'Terms &amp; Conditions' ) );

	// Formats and weight.
	$avif = t_state( array( 'thumbs' => array( 30 => 7 ) ) );
	$avif['media'][7] = t_media( 'new.avif', 1600, 900, array( 'mime' => 'image/avif' ) );
	check( 'AVIF with no safe copy is passed over', t_run( $avif )['og:image'], $up . 'warehouse.jpg' );
	$heavy = t_state( array( 'thumbs' => array( 30 => 7 ) ) );
	$heavy['media'][7] = t_media( 'heavy.png', 1600, 900, array( 'mime' => 'image/png', 'bytes' => 900000, 'sizes' => array( 'large' => array( 'file' => 'heavy-1024.png', 'width' => 1024, 'height' => 576, 'filesize' => 300000, 'mime-type' => 'image/png' ) ) ) );
	check( 'over 600 KB: the lighter safe copy', t_run( $heavy )['og:image'], $up . 'heavy-1024.png' );
	$heavy['media'][7]['sizes']['large']['mime-type'] = 'image/avif';
	check( 'over 600 KB with only AVIF copies: the original still', t_run( $heavy )['og:image'], $up . 'heavy.png' );
	$order = t_state();
	$order['media'][8] = t_media( 'tall.jpg', 1600, 2400, array( 'bytes' => 900000 ) );
	$order['blocks']['BODY'] = array( t_block( 'core/image', array( 'id' => 8 ) ), t_block( 'sgs/media', array( 'source' => t_setting( 5 ) ) ) );
	check( 'a light landscape photo beats an earlier heavy portrait', t_run( $order )['og:image'], $up . 'warehouse.jpg' );
	unset( $order['blocks']['BODY'][1] );
	check( 'the heavy portrait when it is the only one', t_run( $order )['og:image'], $up . 'tall.jpg' );

	// Words.
	$tags = t_run( t_state() );
	check( 'title encoded once', $tags['og:title'], 'Terms &amp; Conditions' );
	check( 'site name encoded once', $tags['og:site_name'], 'Acme &amp; Sons' );
	check( 'type, url, locale', array( $tags['og:type'], $tags['og:url'], $tags['og:locale'] ), array( 'website', 'https://example.test/p30/', 'en_GB' ) );
	ob_start();
	meta_description();
	preg_match( '/content="([^"]*)"/', (string) ob_get_clean(), $meta );
	check( 'same description as the meta description', $tags['og:description'] ?? '', $meta[1] ?? '' );
	check( 'a post is an article', t_run( t_state( array( 'type' => 'post' ) ) )['og:type'], 'article' );

	$front = t_run( t_state( array( 'front' => true ) ) );
	check( 'front page: site name and home address', array( $front['og:title'], $front['og:url'] ), array( 'Acme &amp; Sons', 'https://example.test/' ) );
	check( 'front page: its own photo', $front['og:image'], $up . 'warehouse.jpg' );
	$latest = t_run( t_state( array( 'front' => true, 'home' => true, 'singular' => false ) ) );
	check( 'latest-posts front page: no post photo, the icon', $latest['og:image'], $up . 'icon.png' );

	$blog = t_state( array( 'home' => true, 'singular' => false, 'queried' => 40, 'options' => array( 'page_for_posts' => 10, 'site_icon' => 6 ), 'thumbs' => array( 40 => 2, 10 => 1 ) ) );
	$blog['posts'][10] = t_post( 10, 'Blog' );
	$blog['posts'][40] = t_post( 40, 'First post' );
	$tags = t_run( $blog );
	check( 'posts page: its own title, address and picture, not the first post’s', array( $tags['og:title'], $tags['og:url'], $tags['og:image'] ), array( 'Blog', 'https://example.test/p10/', $up . 'featured.jpg' ) );

	$tags = t_run( t_state( array( 'singular' => false, 'category' => true ) ) );
	check( 'category archive', array( $tags['og:title'], $tags['og:url'], $tags['og:description'] ), array( 'News', 'https://example.test/category/news/', 'All the news' ) );

	$locked = t_state();
	$locked['posts'][30]->post_password = 'x';
	$tags = t_run( $locked );
	check( 'password page: no words or photo from behind it', array( isset( $tags['og:description'] ), $tags['og:image'] ), array( false, $up . 'icon.png' ) );

	check( '404 prints nothing', t_run( t_state( array( 'e404' => true ) ) )['_html'], '' );
	check( 'search prints nothing', t_run( t_state( array( 'search' => true ) ) )['_html'], '' );

	// The configurator's tags and the theme's never both print.
	$card = static function ( int $id ) {
		return t_block( 'sgs/product-card', array( 'sourceMode' => 'wc-product', 'productId' => $id ) );
	};
	$product = t_state( array( 'type' => 'product', 'blocks' => array( 'BODY' => array( $card( 30 ) ) ) ) );
	$tags    = t_run( $product, true );
	check( 'variable product page: one set, the configurator’s', array( $tags['_count']['og:title'], $tags['og:title'], $tags['_count']['twitter:card'] ), array( 1, 'Product 30', 1 ) );
	$many = t_state( array( 'blocks' => array( 'BODY' => array( $card( 11 ), $card( 12 ) ) ) ) );
	$tags = t_run( $many, true );
	check( 'page with two products: one set, the page’s', array( $tags['_count']['og:title'], $tags['og:title'] ), array( 1, 'Terms &amp; Conditions' ) );
	$cross = t_state( array( 'type' => 'product', 'blocks' => array( 'BODY' => array( $card( 11 ) ) ) ) );
	$tags  = t_run( $cross, true );
	check( 'product page showing another product’s card: its own set only', array( $tags['_count']['og:title'], $tags['og:title'] ), array( 1, 'Terms &amp; Conditions' ) );
	check( 'product page without a bound card: the theme’s set, type product', t_run( t_state( array( 'type' => 'product' ) ), true )['og:type'], 'product' );

	// SEO plugins.
	check( 'filter: a plugin prints them', t_run( t_state( array( 'filters' => array( 'sgs_seo_plugin_prints_share_tags' => true ) ) ) )['_html'], '' );
	check( 'Jetpack’s tags are hooked', t_run( t_state( array( 'hooked' => array( 'jetpack_og_tags' ) ) ) )['_html'], '' );
	define( 'SLIM_SEO_VER', '4' );
	check( 'Slim SEO with Open Graph on', t_run( t_state() )['_html'], '' );
	check( 'Slim SEO with Open Graph off', t_run( t_state( array( 'options' => array( 'slim_seo' => array( 'features' => array( 'meta_title' ) ) ) ) ) )['og:type'], 'website' );
	define( 'WPSEO_VERSION', '25' );
	check( 'Yoast active', t_run( t_state() )['_html'], '' );

	exit( $fail ? 1 : 0 );
}
