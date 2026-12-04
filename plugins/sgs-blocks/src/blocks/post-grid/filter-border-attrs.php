<?php
/**
 * The filter chips' border attributes for the shared border assembler.
 *
 * @package SGS\Blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'sgs_post_grid_filter_border_attrs' ) ) {
	/**
	 * The attributes the filter chips' assembler calls read.
	 *
	 * A chip's width was one length for every side ("2px"); the assembler reads a box of four sides, so a one-length width
	 * becomes that width on every side.
	 *
	 * @param array $attributes The block's attributes.
	 * @return array The attributes with a one-length chip width as a box.
	 */
	function sgs_post_grid_filter_border_attrs( array $attributes ): array {
		$out = $attributes;
		foreach ( array( 'filterBorderWidth', 'filterActiveBorderWidth' ) as $key ) {
			$width = $attributes[ $key ] ?? null;
			if ( ( is_string( $width ) || is_int( $width ) ) && '' !== (string) $width ) {
				$out[ $key ] = array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), (string) $width );
			}
		}
		return $out;
	}
}
