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
 * The field's resting border colour as a CSS colour value, or ''.
 *
 * @param array<string, mixed> $attributes Block attributes.
 */
function field_edge_colour( array $attributes ): string {
	return sgs_colour_value( (string) ( $attributes['fieldBorderColour'] ?? '' ) );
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
