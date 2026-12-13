<?php
/**
 * The image fallback: a block with no picture of its own can show a neutral coloured tile in the picture's place, off by default.
 *
 * Two settings carry it on every block that offers it: `imageFallback` (the switch) and `imageFallbackColour` (the tile's fill;
 * unset keeps the block's stylesheet default, the theme's surface-alt token). One reader of both and one writer of the fill
 * declaration, so sgs/card-grid (a card with no photo) and sgs/testimonial (a card with no author photo) do not each carry a copy.
 * The editor side is `src/components/ImageFallbackControls.js`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_image_fallback_on' ) ) {
	/**
	 * Whether the block draws the fallback tile where a picture is missing.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @return bool
	 */
	function sgs_image_fallback_on( array $attributes ): bool {
		return ! empty( $attributes['imageFallback'] );
	}
}

if ( ! function_exists( 'sgs_image_fallback_colour' ) ) {
	/**
	 * The tile's fill as set (a palette slug or any CSS colour), '' when unset.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @return string
	 */
	function sgs_image_fallback_colour( array $attributes ): string {
		return (string) ( $attributes['imageFallbackColour'] ?? '' );
	}
}

if ( ! function_exists( 'sgs_image_fallback_fill_decl' ) ) {
	/**
	 * The one declaration that carries the tile's fill, '' when no fill is set (the stylesheet default governs).
	 *
	 * @param string $property The property to set: `background-color` on a tile element, or a block's own custom property.
	 * @param string $colour   The fill as set (`sgs_image_fallback_colour()`).
	 * @return string `property:value;` or ''.
	 */
	function sgs_image_fallback_fill_decl( string $property, string $colour ): string {
		return '' === $colour ? '' : $property . ':' . sgs_colour_value( $colour ) . ';';
	}
}
