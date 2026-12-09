<?php
/**
 * A border setting as one CSS value per device, for a stylesheet that reads it from a custom property.
 *
 * The shared assembler, sgs_border_element_decls(), paints a border as declarations on its element. Where a stylesheet
 * draws the border from a custom property instead (so its hover, focus or chosen rules keep winning), the setting travels as
 * the value of `border-color`, `border-style` or `border-radius`: one value, or one per side or corner.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_border_side_values' ) ) {
	/**
	 * A border colour or style setting as the shorthand value each device sets.
	 *
	 * The setting has the border control's shape (sgs_border_value_tiers()). A box is the four-side value; a side it leaves out
	 * takes the wider device's, then `$unset`.
	 *
	 * @param mixed    $raw   The stored value: a string, a box, or a `{desktop,tablet,mobile}` object of either.
	 * @param callable $clean Makes one stored value a CSS value, '' when it is none.
	 * @param string   $unset The CSS value of a side no device sets.
	 * @return array{desktop:string,tablet:string,mobile:string} A shorthand value per device, '' where the device sets none.
	 */
	function sgs_border_side_values( $raw, callable $clean, string $unset ): array {
		$out   = array();
		$sides = array_fill_keys( sgs_border_sides(), $unset );
		foreach ( sgs_border_value_tiers( $raw ) as $tier => $value ) {
			$own   = null === $value ? array() : ( is_array( $value ) ? $value : array_fill_keys( sgs_border_sides(), $value ) );
			$set   = array_filter( array_map( $clean, $own ), 'strlen' );
			$sides = array_merge( $sides, $set );

			$out[ $tier ] = ! $set ? '' : ( 1 === count( array_unique( $sides ) ) ? reset( $sides ) : implode( ' ', $sides ) );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_border_colour_values' ) ) {
	/**
	 * A border colour setting as the `border-color` value each device sets (sgs_border_side_values()).
	 *
	 * @param mixed  $raw   The stored colour.
	 * @param string $unset The CSS colour of a side no device sets.
	 * @return array{desktop:string,tablet:string,mobile:string}
	 */
	function sgs_border_colour_values( $raw, string $unset = 'currentColor' ): array {
		return sgs_border_side_values( $raw, 'sgs_colour_value', $unset );
	}
}

if ( ! function_exists( 'sgs_border_style_values' ) ) {
	/**
	 * A border style setting as the `border-style` value each device sets (sgs_border_side_values()); a side with no style is solid.
	 *
	 * @param mixed $raw The stored style.
	 * @return array{desktop:string,tablet:string,mobile:string}
	 */
	function sgs_border_style_values( $raw ): array {
		return sgs_border_side_values( $raw, 'sgs_border_style_keyword', 'solid' );
	}
}

if ( ! function_exists( 'sgs_border_colour_first' ) ) {
	/**
	 * A border colour setting as one colour per device, for paint that takes a single colour (an SVG stroke, a `color-mix()`).
	 *
	 * @param mixed  $raw  The stored colour.
	 * @param string $side The side whose colour is wanted; '' takes the first side that has one.
	 * @return array{desktop:string,tablet:string,mobile:string} A colour per device, '' where the device sets none.
	 */
	function sgs_border_colour_first( $raw, string $side = '' ): array {
		return array_map(
			static function ( $value ) use ( $side ): string {
				if ( is_array( $value ) ) {
					$value = '' !== $side ? ( $value[ $side ] ?? '' ) : reset( $value );
				}
				return sgs_colour_value( (string) $value );
			},
			sgs_border_value_tiers( $raw )
		);
	}
}

if ( ! function_exists( 'sgs_border_radius_values' ) ) {
	/**
	 * A corner radius setting as the `border-radius` value each device sets.
	 *
	 * @param mixed  $raw   The stored radius: a length, a corner object, or a `{desktop,tablet,mobile}` object of either.
	 * @param string $unset The length of a corner no device sets.
	 * @return array{desktop:string,tablet:string,mobile:string} A value per device, '' where the device sets none.
	 */
	function sgs_border_radius_values( $raw, string $unset = '0' ): array {
		$out     = array();
		$corners = array_fill_keys( array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ), $unset );
		$tiers   = sgs_border_radius_tiers( array( 'borderRadius' => $raw ) );
		foreach ( array( 'base', 'tablet', 'mobile' ) as $key ) {
			$tier    = 'base' === $key ? 'desktop' : $key;
			$own     = is_string( $tiers[ $key ] ) ? array_fill_keys( array_keys( $corners ), $tiers[ $key ] ) : (array) $tiers[ $key ];
			$set     = array_filter( array_map( 'sgs_css_length_value', array_intersect_key( $own, $corners ) ), 'strlen' );
			$corners = array_merge( $corners, $set );

			$out[ $tier ] = ! $set ? '' : ( 1 === count( array_unique( $corners ) ) ? reset( $corners ) : implode( ' ', $corners ) );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_tier_property_decls' ) ) {
	/**
	 * Values per device as the declaration lists sgs_emit_tier_decls() prints.
	 *
	 * @param array<string, array<string,string>> $properties Property name => its value per device; an empty value prints nothing.
	 * @return array{desktop:string[],tablet:string[],mobile:string[]} Declarations without trailing semicolons.
	 */
	function sgs_tier_property_decls( array $properties ): array {
		$out = array(
			'desktop' => array(),
			'tablet'  => array(),
			'mobile'  => array(),
		);
		foreach ( $properties as $property => $values ) {
			foreach ( array_keys( $out ) as $tier ) {
				if ( '' !== ( $values[ $tier ] ?? '' ) ) {
					$out[ $tier ][] = $property . ':' . $values[ $tier ];
				}
			}
		}
		return $out;
	}
}
