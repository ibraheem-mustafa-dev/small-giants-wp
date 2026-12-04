<?php
/**
 * The option pill's border width and corner radius as the custom properties its stylesheet reads.
 *
 * The stylesheet (style.css) draws the pill border from `--sgs-op-border-width` and `--sgs-op-pill-radius`, and the chosen pill's corners from
 * `--sgs-op-sel-pill-radius`, in every pill look and state, and sgs/buybox hands the same properties to the pickers it prints.
 * That is why the pill's border is not one `sgs_border_element_decls()` rule on the pill: a rule on the pill would outrank the
 * hover, chosen and tile rules that read the properties. The settings themselves have the border control's shape: a width is a
 * length written once for every side (the shape saved before boxes), a box `{top,right,bottom,left}` or a `{desktop,tablet,mobile}`
 * object of boxes; a radius is a length, a corner object or a `{desktop,tablet,mobile}` object of corner objects. Each device
 * that sets a value gets the property in its own media query; a device that sets nothing inherits the one above.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_op_pill_width_values' ) ) {
	/**
	 * The `border-width` value each device sets, for a pill width setting.
	 *
	 * @param mixed $raw The stored width: a length, a box, or a `{desktop,tablet,mobile}` object of boxes or lengths.
	 * @return array{desktop:string,tablet:string,mobile:string} A `border-width` value per device, '' where the device sets none. A uniform width is the one length.
	 */
	function sgs_op_pill_width_values( $raw ): array {
		$out    = array(
			'desktop' => '',
			'tablet'  => '',
			'mobile'  => '',
		);
		$tiered = is_array( $raw ) && ( isset( $raw['desktop'] ) || isset( $raw['tablet'] ) || isset( $raw['mobile'] ) );
		foreach ( array_keys( $out ) as $tier ) {
			$part = $tiered ? ( $raw[ $tier ] ?? null ) : ( 'desktop' === $tier ? $raw : null );
			if ( is_int( $part ) || is_float( $part ) ) {
				$part = (string) $part;
			}
			if ( is_string( $part ) ) {
				$out[ $tier ] = sgs_css_length_value( $part );
				continue;
			}
			if ( ! is_array( $part ) ) {
				continue;
			}
			$sides = array();
			$any   = false;
			foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
				$value   = is_scalar( $part[ $side ] ?? null ) ? sgs_css_length_value( $part[ $side ] ) : '';
				$any     = $any || '' !== $value;
				$sides[] = '' !== $value ? $value : '0';
			}
			if ( $any ) {
				$out[ $tier ] = 1 === count( array_unique( $sides ) ) ? $sides[0] : implode( ' ', $sides );
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_op_pill_radius_corners' ) ) {
	/**
	 * The corners each device sets, for a pill radius setting.
	 *
	 * @param mixed $raw The stored radius: a length, a corner object, or a `{desktop,tablet,mobile}` object of either.
	 * @return array{desktop:string|array<string,string>,tablet:array<string,string>,mobile:array<string,string>} Desktop is a length or the set corners; tablet and mobile are the set corners.
	 */
	function sgs_op_pill_radius_corners( $raw ): array {
		$tiers = sgs_border_radius_tiers( array( 'borderRadius' => $raw ) );
		$clean = static function ( $corners ): array {
			$out = array();
			foreach ( is_array( $corners ) ? $corners : array() as $corner => $value ) {
				$length = is_scalar( $value ) ? sgs_css_length_value( $value ) : '';
				if ( in_array( $corner, array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ), true ) && '' !== $length ) {
					$out[ $corner ] = $length;
				}
			}
			return $out;
		};
		return array(
			'desktop' => is_array( $tiers['base'] ) ? $clean( $tiers['base'] ) : (string) ( $tiers['base'] ?? '' ),
			'tablet'  => $clean( $tiers['tablet'] ),
			'mobile'  => $clean( $tiers['mobile'] ),
		);
	}
}

if ( ! function_exists( 'sgs_op_pill_radius_effective' ) ) {
	/**
	 * The four corners each device paints, for a pill radius setting.
	 *
	 * A corner a device leaves unset keeps the one the device above sets (a length set on desktop is every corner), and a corner no
	 * device sets takes `$under`'s at that device (the resting pill's, for the chosen pill), then the stylesheet's own default.
	 *
	 * @param mixed                                    $raw   The stored radius.
	 * @param array<string, array<string,string>>|null $under The corners the radius beneath paints per device (this function's own result for it), or null at the bottom.
	 * @return array<string, array<string,string>|null> Device => the four corners, null for a device that sets nothing of its own and has nothing new beneath.
	 */
	function sgs_op_pill_radius_effective( $raw, ?array $under = null ): array {
		$default = 'var(--wp--custom--border-radius--medium, 6px)';
		$set     = sgs_op_pill_radius_corners( $raw );
		$own     = array();
		$out     = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$here = $set[ $tier ];
			if ( is_string( $here ) ) {
				$here = '' === $here ? array() : array_fill_keys( array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ), $here );
			}
			$own = array_merge( $own, $here );
			// A device prints a value when it sets corners itself, or when this radius sits on one that does.
			if ( array() === $own || ( array() === $here && null === ( $under[ $tier ] ?? null ) ) ) {
				$out[ $tier ] = null;
				continue;
			}
			$base         = $under[ $tier ] ?? array_fill_keys( array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ), $default );
			$out[ $tier ] = array_merge( $base, $own );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_op_pill_radius_values' ) ) {
	/**
	 * The `border-radius` value each device paints, for a pill radius setting.
	 *
	 * @param array<string, array<string,string>|null> $effective The result of sgs_op_pill_radius_effective().
	 * @return array{desktop:string,tablet:string,mobile:string} A value per device ('' where it sets nothing); four equal corners are the one length.
	 */
	function sgs_op_pill_radius_values( array $effective ): array {
		$out = array(
			'desktop' => '',
			'tablet'  => '',
			'mobile'  => '',
		);
		foreach ( array_keys( $out ) as $tier ) {
			$c = $effective[ $tier ] ?? null;
			if ( null === $c ) {
				continue;
			}
			$corners      = array( $c['topLeft'], $c['topRight'], $c['bottomRight'], $c['bottomLeft'] );
			$out[ $tier ] = 1 === count( array_unique( $corners ) ) ? $corners[0] : implode( ' ', $corners );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_op_pill_radius_var_rules' ) ) {
	/**
	 * The `--sgs-op-pill-radius` custom property for a pill radius setting, as scoped rules per device.
	 *
	 * For a caller that sets the resting pill's corners from outside the picker (sgs/buybox's priced pills): the picker's chosen pill
	 * reads the property, and a device that sets nothing prints nothing.
	 *
	 * @param mixed  $raw      The stored radius: a length, a corner object, or a `{desktop,tablet,mobile}` object of either.
	 * @param string $selector The scoped selector of the picker.
	 * @return string[] CSS rules.
	 */
	function sgs_op_pill_radius_var_rules( $raw, string $selector ): array {
		$values = sgs_op_pill_radius_values( sgs_op_pill_radius_effective( $raw ) );
		$tiers  = array();
		foreach ( $values as $tier => $value ) {
			if ( '' !== $value ) {
				$tiers[ $tier ] = array( '--sgs-op-pill-radius:' . $value );
			}
		}
		return $tiers ? array( sgs_emit_tier_decls( $selector, $tiers ) ) : array();
	}
}
