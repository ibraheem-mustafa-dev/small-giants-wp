<?php
/**
 * The page's own current menu item (the "Mark the page's own item" setting of sgs/nav-bar-menu and sgs/nav-drawer-menu).
 *
 * A menu marks its current link from the page's URL (current-page.js), which cannot say that a product page belongs to the
 * Shop item or a gift page to Gifts: that is the page's own choice. A page, post or product therefore carries the identifier of
 * the menu item it belongs to in the `sgs_nav_current_item` post meta (the identifier scheme of featuredItemIds: `id:<id>`, or
 * `label:<text>` for a custom link). A menu with the setting on prints that identifier on its root
 * (`data-sgs-nav-current-key`) and each top-level link prints its own (`data-sgs-nav-key`); the view script marks the link
 * whose key matches, ahead of a link that only names the page's address, unless a link names the page by its own query or a link
 * inside the chosen item names it. Off by default; a menu without the setting prints neither attribute.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_nav_current_item_meta_key' ) ) {
	/**
	 * The post meta key that holds a page's own current menu item.
	 *
	 * @return string The meta key.
	 */
	function sgs_nav_current_item_meta_key(): string {
		return 'sgs_nav_current_item';
	}
}

if ( ! function_exists( 'sgs_nav_current_item_post_types' ) ) {
	/**
	 * The post types that can carry a current menu item: pages, posts and shop products.
	 *
	 * @return string[] Registered post type slugs.
	 */
	function sgs_nav_current_item_post_types(): array {
		return array_values( array_filter( array( 'page', 'post', 'product' ), 'post_type_exists' ) );
	}
}

if ( ! function_exists( 'sgs_nav_current_item_register_meta' ) ) {
	/**
	 * Register the meta on each post type (REST-visible, so the editor's document panel and the clone pipeline write it).
	 *
	 * @return void
	 */
	function sgs_nav_current_item_register_meta(): void {
		foreach ( sgs_nav_current_item_post_types() as $post_type ) {
			register_post_meta(
				$post_type,
				sgs_nav_current_item_meta_key(),
				array(
					'type'              => 'string',
					'single'            => true,
					'default'           => '',
					'show_in_rest'      => true,
					'sanitize_callback' => 'sanitize_text_field',
					'auth_callback'     => static function ( $allowed, $meta_key, $post_id ) {
						return current_user_can( 'edit_post', (int) $post_id );
					},
				)
			);
		}
	}
}

if ( ! function_exists( 'sgs_nav_current_item_key' ) ) {
	/**
	 * The current menu item identifier the viewed page carries ('' when it names none).
	 *
	 * @return string The identifier, e.g. `id:42` or `label:Shop`.
	 */
	function sgs_nav_current_item_key(): string {
		$post_id = function_exists( 'get_queried_object_id' ) ? (int) get_queried_object_id() : 0;
		if ( $post_id <= 0 ) {
			return '';
		}
		return trim( (string) get_post_meta( $post_id, sgs_nav_current_item_meta_key(), true ) );
	}
}

if ( ! function_exists( 'sgs_nav_keyed_items_html' ) ) {
	/**
	 * Render the menu's items one at a time and stamp each top-level link with its item's identifier
	 * (`data-sgs-nav-key`), the value the root's `data-sgs-nav-current-key` is matched against. An item with no top-level link
	 * of its own (a button that only opens a panel) is left as rendered: it can never be a page's current item.
	 *
	 * @param array<int, array<string, mixed>> $items       Flattened items (each with an `identifier`).
	 * @param callable                         $render_one  Renders the markup of the one-item list it is given.
	 * @param string                           $link_class  The top-level link's class, e.g. `sgs-nav-bar-menu__link`.
	 * @return string The items' markup.
	 */
	function sgs_nav_keyed_items_html( array $items, callable $render_one, string $link_class ): string {
		$html = '';
		foreach ( $items as $item ) {
			$chunk      = (string) $render_one( array( $item ) );
			$identifier = (string) ( $item['identifier'] ?? '' );
			if ( '' !== $identifier ) {
				$chunk = (string) preg_replace(
					'/<a class="' . preg_quote( $link_class, '/' ) . '(?=[ "])/',
					'<a data-sgs-nav-key="' . esc_attr( $identifier ) . '" class="' . $link_class,
					$chunk,
					1
				);
			}
			$html .= $chunk;
		}
		return $html;
	}
}

if ( ! function_exists( 'sgs_nav_current_key_root_attrs' ) ) {
	/**
	 * The root attributes a menu with "Mark the page's own item" on prints: the viewed page's own item identifier.
	 *
	 * @param array<string, mixed> $attributes The block's attributes.
	 * @return array<string, string> Attribute name => value, empty when the setting is off or the page names no item.
	 */
	function sgs_nav_current_key_root_attrs( array $attributes ): array {
		if ( empty( $attributes['markPageOwnItem'] ) ) {
			return array();
		}
		$key = sgs_nav_current_item_key();
		return '' === $key ? array() : array( 'data-sgs-nav-current-key' => $key );
	}
}
