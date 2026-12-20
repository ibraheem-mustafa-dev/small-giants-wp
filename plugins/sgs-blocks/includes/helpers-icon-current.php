<?php
/**
 * The icon's current-page look (`backgroundColourCurrent`): the shape paints that background while the icon's link names
 * the page being viewed.
 *
 * The page being viewed is told in the browser, never in the HTML: a cached page is one document for every visitor, so the
 * link carries its own path (`data-sgs-nav-path`) and the icon's view module sets `aria-current="page"` on the link whose
 * path and query match the address, the way sgs/icon-list and the nav menus do (src/shared/nav-interactivity/current-page.js).
 * Nothing set: no attribute, no class and no script.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_icon_current_wanted' ) ) {
	/**
	 * Whether this icon paints a current-page look on a link of this site.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $link_url   The link the icon prints ('' for none).
	 * @return bool
	 */
	function sgs_icon_current_wanted( array $attributes, string $link_url ): bool {
		return '' !== trim( (string) ( $attributes['backgroundColourCurrent'] ?? '' ) ) && '' !== sgs_icon_current_path( $link_url );
	}
}

if ( ! function_exists( 'sgs_icon_current_path' ) ) {
	/**
	 * The path a link names on this site: '' for a link to another site, a tel:, mailto: or fragment-only link.
	 *
	 * @param string $link_url The link address.
	 * @return string The path ('/' for the home page), or ''.
	 */
	function sgs_icon_current_path( string $link_url ): string {
		$link_url = trim( $link_url );
		if ( '' === $link_url || '#' === $link_url[0] || preg_match( '/^(?:tel|mailto|sms):/i', $link_url ) ) {
			return '';
		}
		$host = wp_parse_url( $link_url, PHP_URL_HOST );
		if ( is_string( $host ) && '' !== $host ) {
			$own = wp_parse_url( home_url(), PHP_URL_HOST );
			if ( ! is_string( $own ) || strtolower( $host ) !== strtolower( $own ) ) {
				return '';
			}
		}
		$path = wp_parse_url( $link_url, PHP_URL_PATH );
		return is_string( $path ) && '' !== $path ? $path : '/';
	}
}

if ( ! function_exists( 'sgs_icon_current_link_attrs' ) ) {
	/**
	 * The attribute the view module reads on the icon's link.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $link_url   The link the icon prints.
	 * @return string ` data-sgs-nav-path="..."`, or ''.
	 */
	function sgs_icon_current_link_attrs( array $attributes, string $link_url ): string {
		return sgs_icon_current_wanted( $attributes, $link_url ) ? ' data-sgs-nav-path="' . esc_attr( sgs_icon_current_path( $link_url ) ) . '"' : '';
	}
}

if ( ! function_exists( 'sgs_icon_current_view_module' ) ) {
	/**
	 * Keep the icon's view module on the page only when an icon on it needs it. WordPress enqueues a block's view module after
	 * its render callback returns, so an instance can only record that it needs the module; the `render_block_sgs/icon` filter
	 * (which runs after that enqueue) withdraws it while no icon on the page has asked for it, and one icon that needs it
	 * keeps it for all.
	 *
	 * @param bool $needed Whether the icon being rendered needs the module.
	 * @return void
	 */
	function sgs_icon_current_view_module( bool $needed ): void {
		static $wanted = false;
		static $hooked = false;
		if ( $needed ) {
			$wanted = true;
		}
		if ( $hooked ) {
			return;
		}
		$hooked = true;
		add_filter(
			'render_block_sgs/icon',
			static function ( $block_content, $parsed_block = array(), $instance = null ) use ( &$wanted ) {
				if ( ! $wanted && function_exists( 'wp_dequeue_script_module' ) && isset( $instance->block_type->view_script_module_ids ) ) {
					foreach ( (array) $instance->block_type->view_script_module_ids as $id ) {
						wp_dequeue_script_module( $id );
					}
				}
				return $block_content;
			},
			20,
			3
		);
	}
}
