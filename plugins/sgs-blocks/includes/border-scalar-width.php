<?php
/**
 * Border widths saved as one length ("2px") before the box shape: the shape sgs_border_element_decls() reads.
 *
 * The assembler reads a width as a box `{top,right,bottom,left}` or a tier object of boxes. A block whose width was a
 * bare length string (the commerce and form blocks' pill, tile and divider widths) still has that value saved; this
 * helper turns it into the same width on every side so the assembler paints what the old hand-built rule painted.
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
