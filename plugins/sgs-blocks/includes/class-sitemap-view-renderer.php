<?php
/**
 * Core's sitemap renderer plus one stylesheet line.
 *
 * Loaded by {@see Sitemap_View::swap_renderer()} only after core's `WP_Sitemaps_Renderer` exists. It prints exactly the
 * XML core prints (WordPress 7.1 and 7.2), with `<?xml-stylesheet type="text/css" href="...">` after the XML declaration.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Class Sitemap_View_Renderer
 */
final class Sitemap_View_Renderer extends \WP_Sitemaps_Renderer {

	/**
	 * Resolves the stylesheet address when a sitemap is printed.
	 *
	 * @var callable
	 */
	private $href;

	/**
	 * Take the address resolver. The parent constructor is not run: on WordPress 7.1 it builds the XSL line this class replaces.
	 *
	 * @param callable $href Returns the stylesheet address, or '' for no stylesheet.
	 */
	public function __construct( callable $href ) {
		$this->href = $href;
	}

	/**
	 * Sitemap index XML with the stylesheet line.
	 *
	 * @param array $sitemaps Array of sitemap URLs.
	 * @return string|false
	 */
	public function get_sitemap_index_xml( $sitemaps ) {
		return Sitemap_View::with_stylesheet( parent::get_sitemap_index_xml( $sitemaps ), (string) \call_user_func( $this->href ) );
	}

	/**
	 * Sitemap XML with the stylesheet line.
	 *
	 * @param array $url_list Array of URLs for a sitemap.
	 * @return string|false
	 */
	public function get_sitemap_xml( $url_list ) {
		return Sitemap_View::with_stylesheet( parent::get_sitemap_xml( $url_list ), (string) \call_user_func( $this->href ) );
	}
}
