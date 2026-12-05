<?php
/**
 * Shop settings: the block's value first, the Customizer value second.
 *
 * The shop settings that used to sit in the Customizer are attributes of the shop template's blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/settings.json). `shop_block_setting()` is what every theme reader of such a setting calls:
 * the saved attribute of the block that owns it when the template carries one, else the setting's saved Customizer value, else
 * the default. A site whose template carries none of these attributes reads exactly what it read before.
 *
 * The Customizer fallback stays until the one-time copy (`wp sgs shop-settings-migrate`) has moved a site's saved values onto
 * the blocks; the release that ships the copy deletes this fallback with the Customizer registrations (shop plan Task 3).
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * A shop setting's value: the owner block's attribute, else the theme mod, else the default.
 *
 * @param string $id      Customizer setting id (`sgs_shop_clear_label`).
 * @param mixed  $default Value when neither the block nor the theme mod holds one.
 * @return mixed
 */
function shop_block_setting( string $id, $default = false ) {
	if ( function_exists( '\SGS\Blocks\sgs_shop_setting' ) ) {
		$value = \SGS\Blocks\sgs_shop_setting( $id );
		if ( null !== $value ) {
			return $value;
		}
	}
	return get_theme_mod( $id, $default );
}
