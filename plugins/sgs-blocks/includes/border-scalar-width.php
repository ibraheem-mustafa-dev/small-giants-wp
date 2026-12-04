<?php
/**
 * Border attribute helpers for blocks that paint one group's border on two selectors (a resting rule and a state rule).
 *
 * sgs_border_boxed_widths(): border widths saved as one length ("2px") before the box shape: the shape sgs_border_element_decls() reads.
 *
 * The assembler reads a width as a box `{top,right,bottom,left}` or a tier object of boxes. A block whose width was a
 * bare length string (the commerce and form blocks' pill, tile and divider widths) still has that value saved; this
 * helper turns it into the same width on every side so the assembler paints what the old hand-built rule painted.
 *
 * sgs_border_attrs_without_box(): the attributes without a prefix's width, style and corner radius, so a second assembler call
 * for the same group paints only its colour (the first call, on the element itself, paints the width, style and corners).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_border_boxed_widths' ) ) {
	/**
	 * The attributes with each named width attribute that holds a bare length turned into a four-side box.
	 *
	 * A box, a tier object and an empty value pass through unchanged. Only the named attributes are touched.
	 *
	 * @param array<string,mixed> $attributes The block's attributes.
	 * @param string[]            $names      Width attribute names (for example 'pillBorderWidth').
	 * @return array<string,mixed> The attributes, widths boxed.
	 */
	function sgs_border_boxed_widths( array $attributes, array $names ): array {
		foreach ( $names as $name ) {
			$value = $attributes[ $name ] ?? null;
			if ( is_int( $value ) || is_float( $value ) ) {
				$value = (string) $value;
			}
			if ( ! is_string( $value ) || '' === trim( $value ) ) {
				continue;
			}
			$length              = trim( $value );
			$attributes[ $name ] = array(
				'top'    => $length,
				'right'  => $length,
				'bottom' => $length,
				'left'   => $length,
			);
		}
		return $attributes;
	}
}

if ( ! function_exists( 'sgs_border_attrs_without_box' ) ) {
	/**
	 * The attributes without one prefix's border width, style and corner radius.
	 *
	 * @param array<string,mixed> $attributes The block's attributes.
	 * @param string              $prefix     The group's prefix ('' for borderWidth, 'card' for cardBorderWidth).
	 * @return array<string,mixed> The attributes the colour of that group is read from, without its box.
	 */
	function sgs_border_attrs_without_box( array $attributes, string $prefix ): array {
		foreach ( array( 'BorderWidth', 'BorderStyle', 'BorderRadius' ) as $part ) {
			unset( $attributes[ sgs_typography_attr( $prefix, $part ) ] );
		}
		return $attributes;
	}
}
