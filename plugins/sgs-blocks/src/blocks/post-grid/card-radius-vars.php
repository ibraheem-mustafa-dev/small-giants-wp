<?php
/**
 * The card corner radius as custom properties, per device and per corner.
 *
 * Every card, card image and list-card corner in style.css reads the radius through `--sgs-card-radius` (one length for
 * all four corners, 8px by default) and, for a corner set on its own, `--sgs-card-radius-top-left`, `-top-right`,
 * `-bottom-right` and `-bottom-left` (each falls back to `--sgs-card-radius` on the block root). The custom properties
 * stay (a card image takes only the top corners, a list card only the left ones), so the radius is not one border-radius
 * declaration on the card.
 *
 * @package SGS\Blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'sgs_post_grid_card_radius_vars' ) ) {
	/**
	 * The `cardRadius` setting as custom-property declarations for each device.
	 *
	 * A saved length (a string or a bare number of pixels) is one `--sgs-card-radius` on the desktop, the value it always
	 * printed. A tier object `{desktop,tablet,mobile}` holds, per device, a length (every corner) or a corner box
	 * (`topLeft`, `topRight`, `bottomRight`, `bottomLeft`); a corner box prints a property for each corner it sets. A
	 * device after the desktop that holds one length sets `--sgs-card-radius` and every corner property, so it also
	 * overrides a corner an earlier device set on its own. A flat corner box (no device key) is the desktop.
	 *
	 * @param mixed $raw The stored `cardRadius`.
	 * @return array{desktop: string[], tablet: string[], mobile: string[]} Declarations without trailing semicolons.
	 */
	function sgs_post_grid_card_radius_vars( $raw ): array {
		$out     = array(
			'desktop' => array(),
			'tablet'  => array(),
			'mobile'  => array(),
		);
		$has_tier = is_array( $raw ) && ( array_key_exists( 'desktop', $raw ) || array_key_exists( 'tablet', $raw ) || array_key_exists( 'mobile', $raw ) );
		$tiers   = $has_tier ? $raw : array( 'desktop' => $raw );
		foreach ( array_keys( $out ) as $tier ) {
			$value = $tiers[ $tier ] ?? null;
			if ( is_array( $value ) ) {
				$out[ $tier ] = sgs_corner_object_property_list( $value, '--sgs-card-radius-' );
				continue;
			}
			if ( ! is_scalar( $value ) ) {
				continue;
			}
			$length = sgs_css_length_value( $value );
			if ( '' === $length ) {
				continue;
			}
			$out[ $tier ][] = '--sgs-card-radius:' . $length;
			if ( 'desktop' !== $tier ) {
				foreach ( array( 'top-left', 'top-right', 'bottom-right', 'bottom-left' ) as $corner ) {
					$out[ $tier ][] = '--sgs-card-radius-' . $corner . ':' . $length;
				}
			}
		}
		return $out;
	}
}
