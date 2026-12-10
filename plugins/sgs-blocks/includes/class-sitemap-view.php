<?php
/**
 * A readable, branded view of the core sitemap (`/wp-sitemap.xml` and every sub-sitemap) for a person who opens it.
 *
 * Why this exists. WordPress core styled its sitemaps with an XSLT stylesheet. Chrome 158 (17 November 2026)
 * removed XSLT, so the sitemap showed as raw XML under a "uses XSLT" warning, and WordPress 7.2 (8 December 2026)
 * removed the stylesheet line entirely. Search engines are unaffected; this is only how the page looks to a person.
 *
 * How it attaches, from the core source of both versions (downloaded from downloads.wordpress.org and read):
 * - WordPress 7.1, `WP_Sitemaps_Renderer::__construct()` builds `<?xml-stylesheet type="text/xsl" href="...">` from the
 *   `wp_sitemaps_stylesheet_url` / `wp_sitemaps_stylesheet_index_url` filters and `get_sitemap_xml()` /
 *   `get_sitemap_index_xml()` print it after the XML declaration. The type is fixed to `text/xsl`, so the filters cannot
 *   point it at a CSS file.
 * - WordPress 7.2, those filters are deprecated and their result is ignored ("Stylesheets are no longer supported"), the
 *   renderer prints no stylesheet line, `WP_Sitemaps_Stylesheet::render_stylesheet()` answers 410, and no filter sees the
 *   finished XML. There is no supported hook that adds a stylesheet line.
 * - Both versions keep the renderer in the public, documented property `WP_Sitemaps::$renderer` and print the XML
 *   from the two overridable methods `get_sitemap_xml()` and `get_sitemap_index_xml()`. So the one mechanism that works on
 *   both is {@see Sitemap_View_Renderer}, a subclass that takes core's XML and puts one `<?xml-stylesheet type="text/css">`
 *   line after the declaration (replacing 7.1's XSL line). {@see self::swap_renderer()} installs it only while the renderer
 *   is still core's own class, so another plugin's custom renderer is never replaced. The sitemap's `<urlset>` /
 *   `<sitemapindex>` content, the response headers and the rewrite rules are untouched.
 *
 * The CSS comes from this plugin at `/?sgs-sitemap-css=<version>`: `assets/css/sitemap-view.css` with the site's own
 * design tokens (colours and fonts from the merged global styles, so a client's theme-snapshot is honoured) prepended
 * as custom properties. Every colour is checked for WCAG AA against the page and the striped row, and a missing token
 * falls back to a neutral value. The response is cached in a transient and sent with `Content-Type: text/css`,
 * an ETag and a long `Cache-Control` (the version in the URL changes with the CSS).
 *
 * What CSS cannot do: it cannot turn an address into a link or reformat a date. Addresses stay plain, selectable
 * text, and the date shows its first ten characters (YYYY-MM-DD).
 *
 * On for every site. `add_filter( 'sgs_sitemap_view_enabled', '__return_false' )` turns it off and core's own output
 * is left exactly as it is.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-colour-wcag.php';
require_once __DIR__ . '/helpers-css-safety.php';

/**
 * Class Sitemap_View
 */
final class Sitemap_View {

	/** Query variable that selects the stylesheet response; its value is the stylesheet version. */
	public const QUERY_VAR = 'sgs-sitemap-css';

	/** Transient holding the generated stylesheet. */
	private const TRANSIENT = 'sgs_sitemap_view_css';

	/** Neutral values used when the site's global styles give no usable token. */
	private const FALLBACKS = array(
		'bg'   => '#ffffff',
		'text' => '#1a1a1a',
		'link' => '#0b5cad',
	);

	/** WCAG AA contrast for normal text. */
	private const AA = 4.5;

	/**
	 * Register the hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'install_renderer' ), 11 );
		\add_action( 'init', array( __CLASS__, 'maybe_serve_css' ), 20 );
		\add_action( 'switch_theme', array( __CLASS__, 'bust' ) );
		\add_action( 'save_post_wp_global_styles', array( __CLASS__, 'bust' ) );
	}

	/**
	 * Whether the styled view is on.
	 *
	 * @return bool
	 */
	public static function enabled(): bool {
		return (bool) \apply_filters( 'sgs_sitemap_view_enabled', true );
	}

	/**
	 * Install the renderer that adds the stylesheet line.
	 *
	 * @return void
	 */
	public static function install_renderer(): void {
		if ( ! self::enabled() || ! \function_exists( 'wp_sitemaps_get_server' ) || ! \class_exists( '\WP_Sitemaps_Renderer' ) ) {
			return;
		}
		self::swap_renderer( \wp_sitemaps_get_server() );
	}

	/**
	 * Replace core's renderer with ours, only while it is core's own class.
	 *
	 * @param object|null $server The `WP_Sitemaps` instance.
	 * @return bool True when the renderer was replaced.
	 */
	public static function swap_renderer( $server ): bool {
		if ( ! \is_object( $server ) || ! isset( $server->renderer ) || ! \is_object( $server->renderer ) ) {
			return false;
		}
		if ( 'WP_Sitemaps_Renderer' !== \get_class( $server->renderer ) ) {
			return false;
		}
		require_once __DIR__ . '/class-sitemap-view-renderer.php';
		$server->renderer = new Sitemap_View_Renderer( array( __CLASS__, 'href' ) );
		return true;
	}

	/**
	 * Put the stylesheet line after the XML declaration, replacing any stylesheet line core printed.
	 *
	 * Nothing else in the document changes. An empty `$href`, or text that is not an XML document, returns the input.
	 *
	 * @param mixed  $xml  Core's sitemap XML.
	 * @param string $href The stylesheet address (no `&`: a processing instruction does not decode entities).
	 * @return mixed
	 */
	public static function with_stylesheet( $xml, string $href ) {
		if ( ! \is_string( $xml ) || '' === $href || 0 !== \strpos( $xml, '<?xml' ) || false !== \strpos( $href, '?>' ) ) {
			return $xml;
		}
		$line   = '<?xml-stylesheet type="text/css" href="' . \htmlspecialchars( $href, ENT_QUOTES, 'UTF-8' ) . '"?>' . "\n";
		$result = \preg_replace_callback(
			'/^(<\?xml[^>]*\?>\s*)(?:<\?xml-stylesheet[^>]*\?>\s*)*/',
			static function ( array $m ) use ( $line ): string {
				return $m[1] . $line;
			},
			$xml,
			1
		);
		return \is_string( $result ) ? $result : $xml;
	}

	/**
	 * The stylesheet address for the sitemap documents: same-origin and relative to the site root.
	 *
	 * @return string The address, or '' when the view is off.
	 */
	public static function href(): string {
		if ( ! self::enabled() ) {
			return '';
		}
		$data = self::generated();
		$path = (string) \wp_parse_url( \home_url( '/' ), PHP_URL_PATH );
		return ( '' === $path ? '/' : $path ) . '?' . self::QUERY_VAR . '=' . $data['ver'];
	}

	/**
	 * Answer a request for the stylesheet.
	 *
	 * @return void
	 */
	public static function maybe_serve_css(): void {
		// Public, read-only stylesheet: no nonce applies and nothing is written.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( ! isset( $_GET[ self::QUERY_VAR ] ) || ! self::enabled() ) {
			return;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$ver  = \sanitize_key( \wp_unslash( (string) $_GET[ self::QUERY_VAR ] ) );
		$none = isset( $_SERVER['HTTP_IF_NONE_MATCH'] ) ? \sanitize_text_field( \wp_unslash( (string) $_SERVER['HTTP_IF_NONE_MATCH'] ) ) : '';
		$resp = self::respond( self::generated(), $ver, $none );
		\status_header( $resp['status'] );
		foreach ( $resp['headers'] as $name => $value ) {
			\header( $name . ': ' . $value );
		}
		echo $resp['body']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS built from sanitised tokens, served as text/css.
		exit;
	}

	/**
	 * The HTTP answer for a stylesheet request.
	 *
	 * @param array{css:string,ver:string} $data          The generated stylesheet and its version.
	 * @param string                       $requested_ver The version the request named.
	 * @param string                       $if_none_match The `If-None-Match` request header.
	 * @return array{status:int,headers:array<string,string>,body:string}
	 */
	public static function respond( array $data, string $requested_ver, string $if_none_match ): array {
		$etag    = '"sgs-sm-' . $data['ver'] . '"';
		$current = $requested_ver === $data['ver'];
		$headers = array(
			'Content-Type'           => 'text/css; charset=UTF-8',
			'X-Content-Type-Options' => 'nosniff',
			// The version is in the URL, so a current request is cached for a week; an old address gets the new CSS briefly.
			'Cache-Control'          => $current ? 'public, max-age=604800' : 'public, max-age=300',
			'ETag'                   => $etag,
		);
		if ( '' !== $if_none_match && $if_none_match === $etag ) {
			return array(
				'status'  => 304,
				'headers' => $headers,
				'body'    => '',
			);
		}
		return array(
			'status'  => 200,
			'headers' => $headers,
			'body'    => $data['css'],
		);
	}

	/**
	 * Drop the cached stylesheet (theme switch, global styles save).
	 *
	 * @return void
	 */
	public static function bust(): void {
		\delete_transient( self::TRANSIENT );
	}

	/**
	 * The stylesheet and its version, from the transient or built from the site's tokens.
	 *
	 * @return array{css:string,ver:string}
	 */
	public static function generated(): array {
		$key    = ( \defined( 'SGS_BLOCKS_VERSION' ) ? SGS_BLOCKS_VERSION : '0' ) . '|' . \get_stylesheet() . '|' . \get_bloginfo( 'name' );
		$cached = \get_transient( self::TRANSIENT );
		if ( \is_array( $cached ) && isset( $cached['css'], $cached['ver'], $cached['key'] ) && $cached['key'] === $key ) {
			return array(
				'css' => (string) $cached['css'],
				'ver' => (string) $cached['ver'],
			);
		}
		$data = self::build();
		\set_transient( self::TRANSIENT, $data + array( 'key' => $key ), DAY_IN_SECONDS );
		return $data;
	}

	/**
	 * Build the stylesheet from the site's merged global styles.
	 *
	 * @return array{css:string,ver:string}
	 */
	private static function build(): array {
		$styles   = \function_exists( 'wp_get_global_styles' ) ? (array) \wp_get_global_styles() : array();
		$families = \function_exists( 'wp_get_global_settings' ) ? (array) \wp_get_global_settings( array( 'typography', 'fontFamilies' ) ) : array();
		$tokens   = self::tokens_from( $styles, $families, 'sgs_colour_hex_for_contrast' );
		$path     = \defined( 'SGS_BLOCKS_PATH' ) ? SGS_BLOCKS_PATH : \dirname( __DIR__ ) . '/';
		$base     = (string) \file_get_contents( $path . 'assets/css/sitemap-view.css' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a file in this plugin.
		$faces    = self::font_faces( $families, $tokens['slugs'], array( __CLASS__, 'font_url' ) );
		$css      = self::css_for( $tokens, \wp_specialchars_decode( (string) \get_bloginfo( 'name' ), ENT_QUOTES ), $faces, $base );
		return array(
			'css' => $css,
			'ver' => \substr( \md5( $css ), 0, 10 ),
		);
	}

	/**
	 * Resolve a theme font file reference (`file:./assets/fonts/x.woff2` or an address) to an address.
	 *
	 * @param string $src The `src` entry of a font face.
	 * @return string The address, or ''.
	 */
	public static function font_url( string $src ): string {
		$src = \trim( $src );
		if ( 0 === \strpos( $src, 'file:' ) ) {
			return \esc_url_raw( \get_theme_file_uri( \ltrim( \substr( $src, 5 ), './' ) ) );
		}
		return 1 === \preg_match( '#^https?://#i', $src ) ? \esc_url_raw( $src ) : '';
	}

	/**
	 * Turn the merged global styles into the sitemap's tokens, every colour checked for AA contrast.
	 *
	 * @param array<string,mixed> $styles   Merged global styles (`wp_get_global_styles()`).
	 * @param array<mixed>        $families Font family presets (`typography.fontFamilies`, by origin or flat).
	 * @param callable            $to_hex   Turns a colour value (palette reference, any CSS colour) into `#rrggbb` or ''.
	 * @return array{bg:string,text:string,link:string,heading:string,muted:string,rule:string,panel:string,font:string,heading_font:string,slugs:string[]}
	 */
	public static function tokens_from( array $styles, array $families, callable $to_hex ): array {
		$pick = static function ( $value ) use ( $to_hex ): string {
			if ( ! \is_string( $value ) || '' === \trim( $value ) ) {
				return '';
			}
			$value = \preg_replace( '/^var:preset\|color\|([a-z0-9-]+)$/', '$1', \trim( $value ) );
			return self::norm_hex( (string) $to_hex( (string) $value ) );
		};

		$bg        = $pick( $styles['color']['background'] ?? '' );
		$bg        = '' !== $bg ? $bg : self::FALLBACKS['bg'];
		$text_raw  = $pick( $styles['color']['text'] ?? '' );
		$text_raw  = '' !== $text_raw ? $text_raw : self::FALLBACKS['text'];
		$link_raw  = $pick( $styles['elements']['link']['color']['text'] ?? '' );
		$head_raw  = $pick( $styles['elements']['heading']['color']['text'] ?? '' );
		$panel     = self::mix( $text_raw, $bg, 0.04 );
		$surfaces  = array( $bg, $panel );
		$text      = self::readable( array( $text_raw ), $surfaces );
		$text      = '' !== $text ? $text : ( '#000' === \sgs_wcag_text_colour_for_bg( $bg ) ? '#000000' : '#ffffff' );
		$link      = self::readable( array( $link_raw, $head_raw, self::FALLBACKS['link'] ), $surfaces );
		$heading   = self::readable( array( $head_raw, $link_raw ), array( $bg ) );
		$muted     = self::readable( array( self::mix( $text, $bg, 0.72 ), self::mix( $text, $bg, 0.85 ) ), $surfaces );
		$body_font = self::family( $styles['typography']['fontFamily'] ?? '', $families );
		$head_font = self::family( $styles['elements']['heading']['typography']['fontFamily'] ?? '', $families );

		$slugs = array_values( array_unique( array_filter( array( $body_font['slug'], $head_font['slug'] ) ) ) );
		return array(
			'bg'           => $bg,
			'text'         => $text,
			'link'         => '' !== $link ? $link : $text,
			'heading'      => '' !== $heading ? $heading : $text,
			'muted'        => '' !== $muted ? $muted : $text,
			'rule'         => self::mix( $text, $bg, 0.18 ),
			'panel'        => $panel,
			'font'         => $body_font['stack'],
			'heading_font' => $head_font['stack'],
			'slugs'        => $slugs,
		);
	}

	/**
	 * Assemble the stylesheet: font faces, the token custom properties, the base CSS, then the site's heading.
	 *
	 * @param array<string,mixed> $tokens    Output of {@see self::tokens_from()}.
	 * @param string              $site_name The site's name.
	 * @param string[]            $faces     `@font-face` rules.
	 * @param string              $base      The static stylesheet.
	 * @return string
	 */
	public static function css_for( array $tokens, string $site_name, array $faces, string $base ): string {
		$vars = array(
			'--sgs-sm-bg'      => $tokens['bg'],
			'--sgs-sm-text'    => $tokens['text'],
			'--sgs-sm-link'    => $tokens['link'],
			'--sgs-sm-heading' => $tokens['heading'],
			'--sgs-sm-muted'   => $tokens['muted'],
			'--sgs-sm-rule'    => $tokens['rule'],
			'--sgs-sm-panel'   => $tokens['panel'],
		);
		if ( '' !== $tokens['font'] ) {
			$vars['--sgs-sm-font'] = self::with_generic( $tokens['font'] );
		}
		if ( '' !== $tokens['heading_font'] ) {
			$vars['--sgs-sm-heading-font'] = self::with_generic( $tokens['heading_font'] );
		}
		$decls = '';
		foreach ( $vars as $name => $value ) {
			$decls .= $name . ':' . $value . ';';
		}
		$title = self::css_string( '' !== \trim( $site_name ) ? \trim( $site_name ) . ' sitemap' : 'Sitemap' );

		return \implode( "\n", $faces ) . ( $faces ? "\n" : '' )
			. 'sitemapindex,urlset{' . $decls . "}\n"
			. $base . "\n"
			. 'sitemapindex::before,urlset::before{content:"' . $title . "\"}\n";
	}

	/**
	 * A font stack with a generic family at the end when it has none.
	 *
	 * @param string $stack Cleaned font stack.
	 * @return string
	 */
	private static function with_generic( string $stack ): string {
		return 1 === \preg_match( '/(?:^|,)\s*(?:sans-serif|serif|monospace|system-ui|cursive|fantasy)\s*(?:,|$)/i', $stack ) ? $stack : $stack . ', system-ui, sans-serif';
	}

	/**
	 * A string safe inside a double-quoted CSS string: letters, numbers and a few marks only.
	 *
	 * @param string $value Raw text.
	 * @return string
	 */
	public static function css_string( string $value ): string {
		$clean = (string) \preg_replace( '/[^\p{L}\p{N} .,&\'()!-]/u', '', $value );
		$clean = \function_exists( 'mb_substr' ) ? \mb_substr( $clean, 0, 80 ) : \substr( $clean, 0, 80 );
		return \addcslashes( $clean, '"\\' );
	}

	/**
	 * `@font-face` rules for the families the sitemap uses.
	 *
	 * @param array<mixed>  $families  Font family presets (by origin or flat).
	 * @param string[]      $slugs     Slugs of the families in use.
	 * @param callable|null $resolve   Turns a face `src` into an address ('' to skip it).
	 * @return string[]
	 */
	public static function font_faces( array $families, array $slugs, $resolve ): array {
		$rules = array();
		foreach ( self::flatten_families( $families ) as $family ) {
			if ( ! \in_array( (string) ( $family['slug'] ?? '' ), $slugs, true ) || empty( $family['fontFace'] ) || ! \is_array( $family['fontFace'] ) || ! \is_callable( $resolve ) ) {
				continue;
			}
			foreach ( $family['fontFace'] as $face ) {
				if ( \count( $rules ) >= 6 || ! \is_array( $face ) ) {
					break 2;
				}
				$name = \trim( (string) \preg_replace( '/[^a-zA-Z0-9 \-]/', '', (string) ( $face['fontFamily'] ?? $family['name'] ?? '' ) ) );
				$srcs = array();
				foreach ( (array) ( $face['src'] ?? array() ) as $src ) {
					$url = (string) \call_user_func( $resolve, (string) $src );
					if ( '' === $url || 1 === \preg_match( '/["\'\\\\()\s]/', $url ) ) {
						continue;
					}
					// phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- pure helper, no WordPress needed.
					$path   = (string) \parse_url( $url, PHP_URL_PATH );
					$ext    = \strtolower( (string) \pathinfo( $path, PATHINFO_EXTENSION ) );
					$format = array(
						'woff2' => 'woff2',
						'woff'  => 'woff',
						'ttf'   => 'truetype',
						'otf'   => 'opentype',
					)[ $ext ] ?? '';
					$srcs[] = 'url("' . $url . '")' . ( '' !== $format ? ' format("' . $format . '")' : '' );
				}
				if ( '' === $name || ! $srcs ) {
					continue;
				}
				// A variable font's range ("400 700") is two allowlisted weights.
				$parts   = \preg_split( '/\s+/', \trim( (string) ( $face['fontWeight'] ?? '400' ) ) );
				$w_low   = \sgs_font_weight_value( $parts[0] ?? '' );
				$w_low   = '' !== $w_low ? $w_low : '400';
				$w_high  = isset( $parts[1] ) ? \sgs_font_weight_value( $parts[1] ) : '';
				$style   = 'italic' === ( $face['fontStyle'] ?? '' ) ? 'italic' : 'normal';
				$rules[] = '@font-face{font-family:"' . $name . '";font-style:' . $style . ';font-weight:' . \sgs_font_weight_value( $w_low ) . ( '' !== $w_high ? ' ' . \sgs_font_weight_value( $w_high ) : '' ) . ';font-display:swap;src:' . \implode( ',', $srcs ) . ';}';
			}
		}
		return $rules;
	}

	/**
	 * Resolve a font-family reference to its stack and slug.
	 *
	 * @param mixed        $value    `var:preset|font-family|x`, `var(--wp--preset--font-family--x)` or a font stack.
	 * @param array<mixed> $families Font family presets.
	 * @return array{stack:string,slug:string}
	 */
	private static function family( $value, array $families ): array {
		$none = array(
			'stack' => '',
			'slug'  => '',
		);
		if ( ! \is_string( $value ) || '' === \trim( $value ) ) {
			return $none;
		}
		$value = \trim( $value );
		$slug  = '';
		if ( 1 === \preg_match( '/^var:preset\|font-family\|([a-z0-9-]+)$/', $value, $m ) || 1 === \preg_match( '/^var\(\s*--wp--preset--font-family--([a-z0-9-]+)\s*\)$/', $value, $m ) ) {
			$slug = $m[1];
		}
		if ( '' !== $slug ) {
			foreach ( self::flatten_families( $families ) as $family ) {
				if ( ( $family['slug'] ?? '' ) === $slug && ! empty( $family['fontFamily'] ) ) {
					return array(
						'stack' => self::clean_stack( (string) $family['fontFamily'] ),
						'slug'  => $slug,
					);
				}
			}
			return $none;
		}
		return array(
			'stack' => self::clean_stack( $value ),
			'slug'  => '',
		);
	}

	/**
	 * Keep only the characters a font stack needs.
	 *
	 * @param string $stack Raw font stack.
	 * @return string
	 */
	private static function clean_stack( string $stack ): string {
		return \trim( (string) \preg_replace( '/[^a-zA-Z0-9 ,"\'\-]/', '', $stack ), ' ,' );
	}

	/**
	 * Font family presets as one flat list (one entry per slug, the first origin wins), whether keyed by origin or already flat.
	 *
	 * @param array<mixed> $families Presets.
	 * @return array<int,array<string,mixed>>
	 */
	private static function flatten_families( array $families ): array {
		$flat = array();
		foreach ( $families as $entry ) {
			if ( ! \is_array( $entry ) ) {
				continue;
			}
			if ( isset( $entry['slug'] ) ) {
				if ( ! isset( $flat[ (string) $entry['slug'] ] ) ) {
					$flat[ (string) $entry['slug'] ] = $entry;
				}
				continue;
			}
			foreach ( $entry as $inner ) {
				if ( \is_array( $inner ) && isset( $inner['slug'] ) && ! isset( $flat[ (string) $inner['slug'] ] ) ) {
					$flat[ (string) $inner['slug'] ] = $inner;
				}
			}
		}
		return \array_values( $flat );
	}

	/**
	 * The first candidate that reaches AA on every surface, or '' when none does.
	 *
	 * @param string[] $candidates Colours to try, in order ('' skipped).
	 * @param string[] $surfaces   Backgrounds the colour sits on.
	 * @return string
	 */
	private static function readable( array $candidates, array $surfaces ): string {
		foreach ( $candidates as $candidate ) {
			if ( '' === $candidate ) {
				continue;
			}
			$ok = true;
			foreach ( $surfaces as $surface ) {
				if ( \sgs_wcag_contrast_ratio( $candidate, $surface ) < self::AA ) {
					$ok = false;
					break;
				}
			}
			if ( $ok ) {
				return $candidate;
			}
		}
		return '';
	}

	/**
	 * Normalise a colour to `#rrggbb`.
	 *
	 * @param string $hex Colour.
	 * @return string The normalised hex, or ''.
	 */
	private static function norm_hex( string $hex ): string {
		$hex = \ltrim( \trim( $hex ), '#' );
		if ( 3 === \strlen( $hex ) && \ctype_xdigit( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		return ( 6 === \strlen( $hex ) && \ctype_xdigit( $hex ) ) ? '#' . \strtolower( $hex ) : '';
	}

	/**
	 * Mix two hex colours.
	 *
	 * @param string $a        First colour.
	 * @param string $b        Second colour.
	 * @param float  $weight_a Share of the first colour, 0 to 1.
	 * @return string
	 */
	private static function mix( string $a, string $b, float $weight_a ): string {
		$out = '#';
		for ( $i = 1; $i < 7; $i += 2 ) {
			$out .= \sprintf( '%02x', (int) \round( \hexdec( \substr( $a, $i, 2 ) ) * $weight_a + \hexdec( \substr( $b, $i, 2 ) ) * ( 1 - $weight_a ) ) );
		}
		return $out;
	}
}
