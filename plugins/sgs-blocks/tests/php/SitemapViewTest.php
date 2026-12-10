<?php
/**
 * Tests: the readable view of the core sitemap (Sitemap_View, Sitemap_View_Renderer, sitemap-view.css).
 *
 * Covers the stylesheet line on the XML WordPress 7.1 prints (with its XSL line) and the XML 7.2 prints (none), the
 * renderer swap, the stylesheet response, the token resolution with its AA contrast guarantee and neutral fallbacks,
 * and the wiring. The pure methods take their inputs as arguments, so no WordPress function is stubbed here.
 *
 * Run with: vendor/bin/phpunit --filter SitemapViewTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;
use SGS\Blocks\Sitemap_View;

if ( ! class_exists( 'WP_Sitemaps_Renderer' ) ) {
	/**
	 * The slice of core's renderer this feature depends on: the two methods that print the XML. Their output has
	 * the shape core 7.2 prints (declaration, root element, one entry); a 7.1 renderer adds an XSL line after the declaration.
	 */
	class WP_Sitemaps_Renderer { // phpcs:ignore
		/**
		 * Whether to print the 7.1 style XSL line.
		 *
		 * @var bool
		 */
		public $xsl = false;

		public function __construct() {
			// Core 7.1 builds its XSL line here; the subclass must not run this.
			$GLOBALS['sgs_test_core_renderer_constructed'] = ( $GLOBALS['sgs_test_core_renderer_constructed'] ?? 0 ) + 1;
		}

		public function get_sitemap_index_xml( $sitemaps ) {
			return $this->xml( 'sitemapindex', 'sitemap', $sitemaps );
		}

		public function get_sitemap_xml( $url_list ) {
			return $this->xml( 'urlset', 'url', $url_list );
		}

		private function xml( string $root, string $entry, array $items ) {
			$out = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . ( $this->xsl ? '<?xml-stylesheet type="text/xsl" href="https://example.test/?sitemap-stylesheet=sitemap" ?>' : '' )
				. '<' . $root . ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
			foreach ( $items as $item ) {
				$out .= '<' . $entry . '><loc>' . $item['loc'] . '</loc><lastmod>' . $item['lastmod'] . '</lastmod></' . $entry . '>';
			}
			return $out . '</' . $root . '>' . "\n";
		}
	}
}

require_once __DIR__ . '/../../includes/class-sitemap-view.php';

/**
 * Class SitemapViewTest
 */
#[\PHPUnit\Framework\Attributes\CoversClass( \SGS\Blocks\Sitemap_View::class )]
class SitemapViewTest extends TestCase {

	private const HREF = '/?sgs-sitemap-css=abc123def0';

	private const ITEMS = array(
		array(
			'loc'     => 'https://example.test/about/',
			'lastmod' => '2026-12-10T12:00:00+00:00',
		),
		array(
			'loc'     => 'https://example.test/contact/?a=1&amp;b=2',
			'lastmod' => '2026-11-02T08:30:00+00:00',
		),
	);

	/**
	 * The `<loc>` values of a sitemap document.
	 *
	 * @param string $xml Sitemap XML.
	 * @return string[]
	 */
	private function locs( string $xml ): array {
		$doc = new SimpleXMLElement( $xml );
		$doc->registerXPathNamespace( 's', 'http://www.sitemaps.org/schemas/sitemap/0.9' );
		return array_map( 'strval', $doc->xpath( '//s:loc' ) );
	}

	/**
	 * Core 7.2 prints no stylesheet line: ours is added after the declaration and the rest is byte-identical.
	 */
	public function test_adds_the_css_line_to_72_output(): void {
		$core   = ( new WP_Sitemaps_Renderer() )->get_sitemap_xml( self::ITEMS );
		$styled = Sitemap_View::with_stylesheet( $core, self::HREF );

		$this->assertStringStartsWith( '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<?xml-stylesheet type="text/css" href="' . self::HREF . '"?>' . "\n" . '<urlset', $styled );
		$this->assertSame( 1, substr_count( $styled, '<?xml-stylesheet' ) );
		$this->assertSame( $this->locs( $core ), $this->locs( $styled ), 'The addresses crawlers read must not change.' );
		$this->assertSame(
			substr( $core, strpos( $core, '<urlset' ) ),
			substr( $styled, strpos( $styled, '<urlset' ) ),
			'Everything from the root element on is core\'s own output.'
		);
	}

	/**
	 * Core 7.1 prints an XSL line (type text/xsl): ours replaces it, so a browser that still supports XSLT does not apply both.
	 */
	public function test_replaces_the_71_xsl_line(): void {
		$renderer      = new WP_Sitemaps_Renderer();
		$renderer->xsl = true;
		$core          = $renderer->get_sitemap_index_xml( self::ITEMS );
		$this->assertStringContainsString( 'text/xsl', $core );

		$styled = Sitemap_View::with_stylesheet( $core, self::HREF );
		$this->assertStringNotContainsString( 'text/xsl', $styled );
		$this->assertSame( 1, substr_count( $styled, '<?xml-stylesheet' ) );
		$this->assertStringContainsString( 'type="text/css"', $styled );
		$this->assertSame( $this->locs( $core ), $this->locs( $styled ) );
		new SimpleXMLElement( $styled );
		$this->addToAssertionCount( 1 );
	}

	/**
	 * An empty address, a non-XML string and an unusable address leave the input as it is.
	 */
	public function test_leaves_other_input_alone(): void {
		$core = ( new WP_Sitemaps_Renderer() )->get_sitemap_xml( self::ITEMS );
		$this->assertSame( $core, Sitemap_View::with_stylesheet( $core, '' ) );
		$this->assertFalse( Sitemap_View::with_stylesheet( false, self::HREF ) );
		$this->assertSame( 'plain', Sitemap_View::with_stylesheet( 'plain', self::HREF ) );
		$this->assertSame( $core, Sitemap_View::with_stylesheet( $core, '/x?>' ), 'An address that would close the instruction is refused.' );
	}

	/**
	 * The renderer prints core's XML for both documents with the line added, never runs the parent constructor, and a
	 * switched-off view (an empty address) prints core's XML unchanged.
	 */
	public function test_renderer_prints_both_documents_styled(): void {
		require_once __DIR__ . '/../../includes/class-sitemap-view-renderer.php';
		$GLOBALS['sgs_test_core_renderer_constructed'] = 0;
		$renderer                                      = new \SGS\Blocks\Sitemap_View_Renderer( static fn(): string => self::HREF );
		$plain = new \SGS\Blocks\Sitemap_View_Renderer( static fn(): string => '' );

		$this->assertSame( 0, $GLOBALS['sgs_test_core_renderer_constructed'] );
		$this->assertStringContainsString( '<?xml-stylesheet type="text/css"', $renderer->get_sitemap_index_xml( self::ITEMS ) );
		$this->assertStringContainsString( '<?xml-stylesheet type="text/css"', $renderer->get_sitemap_xml( self::ITEMS ) );
		$this->assertSame( ( new WP_Sitemaps_Renderer() )->get_sitemap_xml( self::ITEMS ), $plain->get_sitemap_xml( self::ITEMS ) );
	}

	/**
	 * Only core's own renderer is replaced: another plugin's renderer is left alone.
	 */
	public function test_swap_replaces_only_core_renderer(): void {
		$server           = new stdClass();
		$server->renderer = new WP_Sitemaps_Renderer();
		$this->assertTrue( Sitemap_View::swap_renderer( $server ) );
		$this->assertInstanceOf( \SGS\Blocks\Sitemap_View_Renderer::class, $server->renderer );

		$custom          = new class() extends WP_Sitemaps_Renderer {};
		$other           = new stdClass();
		$other->renderer = $custom;
		$this->assertFalse( Sitemap_View::swap_renderer( $other ) );
		$this->assertSame( $custom, $other->renderer );
		$this->assertFalse( Sitemap_View::swap_renderer( null ) );
		$this->assertFalse( Sitemap_View::swap_renderer( new stdClass() ) );
	}

	/**
	 * The response: text/css, nosniff, a week's cache for the current version, a short one for an old version, 304 on a match.
	 */
	public function test_stylesheet_response(): void {
		$data = array(
			'css' => 'urlset{}',
			'ver' => 'abc123def0',
		);

		$ok = Sitemap_View::respond( $data, 'abc123def0', '' );
		$this->assertSame( 200, $ok['status'] );
		$this->assertSame( 'urlset{}', $ok['body'] );
		$this->assertSame( 'text/css; charset=UTF-8', $ok['headers']['Content-Type'] );
		$this->assertSame( 'nosniff', $ok['headers']['X-Content-Type-Options'] );
		$this->assertSame( 'public, max-age=604800', $ok['headers']['Cache-Control'] );

		$old = Sitemap_View::respond( $data, 'zzz', '' );
		$this->assertSame( 'public, max-age=300', $old['headers']['Cache-Control'] );
		$this->assertSame( 200, $old['status'] );

		$same = Sitemap_View::respond( $data, 'abc123def0', $ok['headers']['ETag'] );
		$this->assertSame( 304, $same['status'] );
		$this->assertSame( '', $same['body'] );
	}

	/**
	 * Tokens come from the merged global styles; each colour reaches AA on the page and the striped row.
	 */
	public function test_tokens_follow_the_site_and_meet_aa(): void {
		$map    = array(
			'base'   => '#faf6ef',
			'ink'    => '#2b2118',
			'brand'  => '#8a3b12',
			'pastel' => '#f2c9b8',
		);
		$to_hex = static fn( string $v ): string => $map[ $v ] ?? ( preg_match( '/^#[0-9a-f]{3,6}$/i', $v ) ? $v : '' );
		$styles = array(
			'color'      => array(
				'background' => 'var:preset|color|base',
				'text'       => 'var:preset|color|ink',
			),
			'typography' => array( 'fontFamily' => 'var:preset|font-family|body' ),
			'elements'   => array(
				'link'    => array( 'color' => array( 'text' => 'var:preset|color|brand' ) ),
				'heading' => array(
					'color'      => array( 'text' => 'var:preset|color|pastel' ),
					'typography' => array( 'fontFamily' => 'var(--wp--preset--font-family--display)' ),
				),
			),
		);
		$fams   = array(
			'theme' => array(
				array(
					'slug'       => 'body',
					'fontFamily' => "'Work Sans', sans-serif",
				),
				array(
					'slug'       => 'display',
					'fontFamily' => '"Fraunces", serif',
				),
			),
		);

		$t = Sitemap_View::tokens_from( $styles, $fams, $to_hex );

		$this->assertSame( '#faf6ef', $t['bg'] );
		$this->assertSame( '#2b2118', $t['text'] );
		$this->assertSame( '#8a3b12', $t['link'] );
		$this->assertSame( "'Work Sans', sans-serif", $t['font'] );
		$this->assertSame( '"Fraunces", serif', $t['heading_font'] );
		$this->assertSame( array( 'body', 'display' ), $t['slugs'] );
		foreach ( array( 'text', 'link', 'muted' ) as $name ) {
			foreach ( array( 'bg', 'panel' ) as $surface ) {
				$this->assertGreaterThanOrEqual( 4.5, sgs_wcag_contrast_ratio( $t[ $name ], $t[ $surface ] ), "$name on $surface" );
			}
		}
		$this->assertGreaterThanOrEqual( 4.5, sgs_wcag_contrast_ratio( $t['heading'], $t['bg'] ), 'A heading colour that fails AA is replaced.' );
		$this->assertNotSame( '#f2c9b8', $t['heading'] );
	}

	/**
	 * A site with no usable tokens gets the neutral set, which reaches AA.
	 */
	public function test_neutral_fallback_when_tokens_are_missing(): void {
		$t = Sitemap_View::tokens_from( array(), array(), static fn( string $v ): string => '' );

		$this->assertSame( '#ffffff', $t['bg'] );
		$this->assertSame( '#1a1a1a', $t['text'] );
		$this->assertSame( '', $t['font'] );
		$this->assertSame( array(), $t['slugs'] );
		foreach ( array( 'text', 'link', 'heading', 'muted' ) as $name ) {
			$this->assertGreaterThanOrEqual( 4.5, sgs_wcag_contrast_ratio( $t[ $name ], $t['bg'] ), $name );
		}
	}

	/**
	 * A dark site stays readable: light text on a dark page, with the muted and link colours checked too.
	 */
	public function test_dark_site_reaches_aa(): void {
		$styles = array(
			'color'    => array(
				'background' => '#101820',
				'text'       => '#f1f1f1',
			),
			'elements' => array( 'link' => array( 'color' => array( 'text' => '#1b3b6f' ) ) ),
		);
		$t      = Sitemap_View::tokens_from( $styles, array(), static fn( string $v ): string => $v );
		foreach ( array( 'text', 'link', 'muted' ) as $name ) {
			$this->assertGreaterThanOrEqual( 4.5, sgs_wcag_contrast_ratio( $t[ $name ], $t['bg'] ), $name );
			$this->assertGreaterThanOrEqual( 4.5, sgs_wcag_contrast_ratio( $t[ $name ], $t['panel'] ), $name . ' on panel' );
		}
	}

	/**
	 * The assembled CSS: token custom properties, the base file, the site's heading; a hostile name cannot break out of its string.
	 */
	public function test_css_assembly_and_title_escaping(): void {
		$t   = Sitemap_View::tokens_from( array(), array(), static fn( string $v ): string => '' );
		$css = Sitemap_View::css_for( $t, 'Acme "Bakery" </style>\\', array( '@font-face{}' ), 'loc{color:red}' );

		$this->assertStringStartsWith( '@font-face{}', $css );
		$this->assertStringContainsString( '--sgs-sm-bg:#ffffff;', $css );
		$this->assertStringContainsString( 'loc{color:red}', $css );
		$this->assertMatchesRegularExpression( '/urlset::before\{content:"[^"\\\\]*"\}\n$/', $css, 'The heading string holds no quote or backslash.' );
		$this->assertStringNotContainsString( '</style>', $css );
		$this->assertStringContainsString( 'content:"Sitemap"', Sitemap_View::css_for( $t, '  ', array(), '' ) );
	}

	/**
	 * Font faces: theme file references resolve through the callback, a bad address is dropped, a family not in use is skipped.
	 */
	public function test_font_faces(): void {
		$fams    = array(
			array(
				'slug'     => 'body',
				'fontFace' => array(
					array(
						'fontFamily' => 'Work Sans',
						'fontWeight' => '300 800',
						'src'        => array( 'file:./assets/fonts/work.woff2' ),
					),
					array(
						'fontFamily' => 'Work Sans',
						'fontWeight' => '700',
						'src'        => array( 'file:./a" onload=".woff2' ),
					),
				),
			),
			array(
				'slug'     => 'unused',
				'fontFace' => array(
					array(
						'fontFamily' => 'Other',
						'src'        => array( 'file:./o.woff2' ),
					),
				),
			),
		);
		$resolve = static fn( string $src ): string => 'https://example.test/theme/' . substr( $src, 7 );
		$faces   = Sitemap_View::font_faces( $fams, array( 'body' ), $resolve );

		$this->assertCount( 1, $faces );
		$this->assertStringContainsString( 'font-family:"Work Sans"', $faces[0] );
		$this->assertStringContainsString( 'url("https://example.test/theme/assets/fonts/work.woff2") format("woff2")', $faces[0] );
		$this->assertStringContainsString( 'font-display:swap', $faces[0] );
		$this->assertStringContainsString( 'font-weight:300 800;', $faces[0], 'A variable font range prints as two weights.' );

		$hostile = Sitemap_View::font_faces(
			array(
				array(
					'slug'     => 'body',
					'fontFace' => array(
						array(
							'fontFamily' => 'Work Sans',
							'fontWeight' => '700;color:red',
							'src'        => array( 'file:./w.woff2' ),
						),
					),
				),
			),
			array( 'body' ),
			$resolve
		);
		$this->assertStringContainsString( 'font-weight:400;', $hostile[0], 'A weight that is not a number prints the default.' );
		$this->assertStringNotContainsString( 'color:red', $hostile[0] );
	}

	/**
	 * A family defined in two origins gives one set of font faces, and a stack that lacks a generic family gets one.
	 */
	public function test_a_family_in_two_origins_prints_once(): void {
		$entry = array(
			'slug'       => 'body',
			'fontFamily' => 'Karla',
			'fontFace'   => array(
				array(
					'fontFamily' => 'Karla',
					'src'        => array( 'file:./k.woff2' ),
				),
			),
		);
		$fams  = array(
			'theme'  => array( $entry ),
			'custom' => array( $entry ),
		);
		$faces = Sitemap_View::font_faces( $fams, array( 'body' ), static fn( string $s ): string => 'https://example.test/' . substr( $s, 7 ) );
		$this->assertCount( 1, $faces );

		$tokens = Sitemap_View::tokens_from( array( 'typography' => array( 'fontFamily' => 'var:preset|font-family|body' ) ), $fams, static fn( string $v ): string => '' );
		$css    = Sitemap_View::css_for( $tokens, 'X', array(), '' );
		$this->assertStringContainsString( '--sgs-sm-font:Karla, system-ui, sans-serif;', $css );
	}

	/**
	 * The static stylesheet: small, no client name, no import or remote address, a fallback on every token, a phone layout.
	 */
	public function test_static_stylesheet_is_clean(): void {
		$css = (string) file_get_contents( __DIR__ . '/../../assets/css/sitemap-view.css' );

		$this->assertLessThan( 6144, strlen( $css ) );
		$this->assertDoesNotMatchRegularExpression( '/@import|url\(|https?:/i', $css );
		$this->assertDoesNotMatchRegularExpression( '/indus|eye.?care|mama|palestine/i', $css );
		preg_match_all( '/var\(--sgs-sm-[a-z-]+\s*([,)])/', $css, $m );
		$this->assertNotContains( ')', $m[1], 'Every token read carries a neutral fallback.' );
		$this->assertStringContainsString( '@media (max-width: 40rem)', $css );
	}

	/**
	 * Wiring: registered from the plugin file, and never through the stylesheet filters WordPress 7.2 deprecates.
	 */
	public function test_wiring(): void {
		$plugin = (string) file_get_contents( __DIR__ . '/../../sgs-blocks.php' );
		$this->assertStringContainsString( 'Sitemap_View::register();', $plugin );

		$code = (string) file_get_contents( __DIR__ . '/../../includes/class-sitemap-view.php' ) . (string) file_get_contents( __DIR__ . '/../../includes/class-sitemap-view-renderer.php' );
		$code = (string) preg_replace( '#/\*.*?\*/#s', '', $code );
		$this->assertDoesNotMatchRegularExpression( '/add_filter\(\s*\'wp_sitemaps_stylesheet/', $code );
		$this->assertStringContainsString( "'sgs_sitemap_view_enabled'", $code );
	}
}
