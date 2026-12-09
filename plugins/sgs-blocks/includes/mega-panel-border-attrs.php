<?php
/**
 * The sgs/mega-panel root border's defaults, read away from the render file that assembles the border.
 *
 * The panel always draws a hairline ring: a side with no width of its own is 1px and an unset radius is 20px. The render
 * file hands the result to sgs_border_element_decls(), which is the only place that paints it. These readers live here
 * because scripts/migrate-border-element.py allows a block's border attributes to be read only through the assembler
 * call in the file that makes it.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_mega_panel_border_attrs' ) ) {
	/**
	 * The attributes the root border is assembled from: the block's own, with the hairline defaults filled in.
	 *
	 * @param array $attributes Block attributes.
	 * @return array Attributes with every side's width and the radius set.
	 */
	function sgs_mega_panel_border_attrs( array $attributes ): array {
		$width   = is_array( $attributes['borderWidth'] ?? null ) ? $attributes['borderWidth'] : array();
		$tiered  = isset( $width['desktop'] ) || isset( $width['tablet'] ) || isset( $width['mobile'] );
		$desktop = sgs_border_width_boxes( $width )['desktop'] ?? array();
		foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
			$own              = is_scalar( $desktop[ $side ] ?? null ) ? sgs_css_length_value( $desktop[ $side ] ) : '';
			$desktop[ $side ] = '' !== $own ? $own : '1px';
		}
		$attributes['borderWidth'] = $tiered ? array_merge( $width, array( 'desktop' => $desktop ) ) : $desktop;
		$radius                    = $attributes['borderRadius'] ?? '';
		if ( '' === $radius || null === $radius || array() === $radius ) {
			$attributes['borderRadius'] = '20px';
		}
		return $attributes;
	}
}
if ( ! function_exists( 'sgs_mega_panel_border_colour_tiers' ) ) {
	/**
	 * The border colour as the `--sgs-mm-panel-border` custom property reads it: one colour per device. A device with a
	 * colour per side is painted by the border assembler and leaves the property to the wider device's, then its default.
	 *
	 * @param array $attributes Block attributes.
	 * @return array{desktop:string,tablet:string,mobile:string} A CSS colour per device, '' where it sets no single one.
	 */
	function sgs_mega_panel_border_colour_tiers( array $attributes ): array {
		return array_map(
			static fn( $value ): string => is_string( $value ) ? sgs_colour_value( $value ) : '',
			sgs_border_value_tiers( $attributes['borderColour'] ?? null )
		);
	}
}
