<?php
/**
 * Shop settings read from the shop template's blocks.
 *
 * The shop settings are attributes of the shop template's blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/settings.json). A setting the owner block paints itself (read "S" in that table) never
 * reaches the theme; a setting the theme needs before or outside the block's render (read "R": query hooks, body classes,
 * script data, the drawer's media queries, render filters) is read here. `shop_block_setting()` is what every such theme
 * reader calls: the saved attribute of the block that owns the setting when the shop template carries one, else the default.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * A shop setting's value: the owner block's saved attribute, else the default.
 *
 * @param string $id      Setting id (`sgs_shop_clear_label`).
 * @param mixed  $default Value when the owner block does not carry the setting (or the sgs-blocks plugin is inactive).
 * @return mixed
 */
function shop_block_setting( string $id, $default = false ) {
	if ( function_exists( '\SGS\Blocks\sgs_shop_setting' ) ) {
		$value = \SGS\Blocks\sgs_shop_setting( $id );
		if ( null !== $value ) {
			return $value;
		}
	}
	return $default;
}
