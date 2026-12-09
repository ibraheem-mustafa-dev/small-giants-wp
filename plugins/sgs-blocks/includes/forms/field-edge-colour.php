<?php
/**
 * A field's resting border colour as a custom property.
 *
 * The form, account, buybox and WooCommerce field stylesheets draw the field's border from `--sgs-field-edge-colour`, so the
 * focus ring and the error border (rules of their own) still win over it. A caller on one of those stylesheets gets the colour
 * through `field_edge_colour()`; the assembler is handed the attributes without it (`without_field_edge_colour()`) so it paints
 * the field's width, style, radius and hover and leaves the resting colour to the property. A caller whose stylesheet does not
 * read the property lets the assembler paint the colour (field_own_style_css()'s `$paint_colour`).
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * The field's resting border colour as the custom property's declarations per device.
 *
 * The property holds a `border-color` value: one colour, or one per side (a side with none keeps the stylesheets' own colour).
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @param string               $prefix     The setting's prefix: `{prefix}BorderColour`.
 * @return array{desktop:string[],tablet:string[],mobile:string[]} What sgs_emit_tier_decls() prints; a device that sets no colour has none.
 */
function field_edge_colour( array $attributes, string $prefix = 'field' ): array {
	return sgs_tier_property_decls(
		array( '--sgs-field-edge-colour' => sgs_border_colour_values( $attributes[ $prefix . 'BorderColour' ] ?? null, 'var(--wp--preset--color--border, #ccc)' ) )
	);
}

/**
 * The attributes without the field's resting border colour.
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @return array<string, mixed>
 */
function without_field_edge_colour( array $attributes ): array {
	unset( $attributes['fieldBorderColour'] );
	return $attributes;
}
