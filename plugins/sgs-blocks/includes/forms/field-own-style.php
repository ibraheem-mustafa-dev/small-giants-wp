<?php
/**
 * A single form field's own input styling (fill, border, corner radius, shadow), for a field that sits outside
 * an sgs/form (a search box) and so has no form-level `field*` group to inherit.
 *
 * The attribute names are the form's own (`fieldBackground`, `fieldBorderWidth`, `fieldBorderStyle`,
 * `fieldBorderColour`, `fieldBorderRadius`, `fieldShadow`, `fieldShadowColour`), so a field carries the same
 * vocabulary wherever it sits. The rules are scoped to the field's uid class; the resting border colour travels as
 * `--sgs-field-edge-colour`, which style.css's base rule reads, so the focus ring and the error border still win.
 * The hover colour (`fieldBorderColourHover`) is painted by the assembler as a hover rule. A caller whose stylesheet does not
 * read the custom property passes `$paint_colour` and the resting colour is painted by the assembler too (a plain
 * `border-color`). An unset attribute prints nothing.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/render-helpers.php';
require_once __DIR__ . '/field-edge-colour.php';

/**
 * The attributes of a field that this helper reads: the form's own `field*` names (without the field's name) and the
 * `leadingIcon*` set. Used to tell whether a field carries any look of its own.
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @return array<string, mixed> The set ones.
 */
function field_own_style_set_attrs( array $attributes ): array {
	$own = array();
	foreach ( $attributes as $name => $value ) {
		if ( ! is_string( $name ) || 'fieldName' === $name || 0 === preg_match( '/^(field|leadingIcon)/', $name ) ) {
			continue;
		}
		if ( '' === $value || array() === $value || null === $value ) {
			continue;
		}
		$own[ $name ] = $value;
	}
	return $own;
}

/**
 * Scoped CSS for one field's own input styling.
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @param string               $uid        The field's uid class, no leading dot.
 * @param string $field_selector Full field selector, already scoped; empty keeps the field's own input.
 * @param bool   $paint_colour   True to paint the resting colour as a `border-color` declaration through the assembler instead
 *                               of the `--sgs-field-edge-colour` custom property.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function field_own_style_css( array $attributes, string $uid, string $field_selector = '', bool $paint_colour = false ): string {
	if ( '' === $uid ) {
		return '';
	}
	$field_sel = '' !== $field_selector ? $field_selector : '.' . $uid . ' .sgs-form-field__input';
	$fill      = sgs_fill_decls(
		$attributes,
		array(
			'base'  => 'fieldBackground',
			'hover' => 'fieldBackgroundHover',
		)
	);
	$decls     = $fill['normal'];
	// The resting colour is the assembler's only when the caller's stylesheet does not read --sgs-field-edge-colour.
	$border    = sgs_border_element_decls(
		$paint_colour ? $attributes : without_field_edge_colour( $attributes ),
		'field',
		$field_sel,
		array(
			'colour' => array(
				'base'  => 'fieldBorderColour',
				'hover' => 'fieldBorderColourHover',
			),
		)
	);
	$decls     = array_merge( $decls, $border['base'] );
	$shadow    = sgs_shadow_decls(
		$attributes,
		array(
			'base'   => 'fieldShadow',
			'colour' => 'fieldShadowColour',
		),
		'sgs/form-field-text'
	);
	// The resting shadow is also handed to the focus system (--sgs-focus-under) and to the form's focus ring
	// (--sgs-field-shadow, layered under the ring in field_focus_css), so a focused field keeps it.
	$shadow_normal = sgs_focus_under_decls( $shadow['normal'] );
	foreach ( $shadow_normal as $shadow_decl ) {
		if ( str_starts_with( (string) $shadow_decl, '--sgs-focus-under:' ) ) {
			$shadow_normal[] = '--sgs-field-shadow:' . substr( (string) $shadow_decl, strlen( '--sgs-focus-under:' ) );
		}
	}
	$decls = array_merge( $decls, $shadow_normal );

	$css = '';
	if ( array() !== $decls ) {
		$css .= $field_sel . '{' . implode( ';', $decls ) . ';}';
	}
	if ( $border['tablet'] ) {
		$css .= sgs_emit_tier_decls( $field_sel, array( 'tablet' => $border['tablet'] ) );
	}
	if ( $border['mobile'] ) {
		$css .= sgs_emit_tier_decls( $field_sel, array( 'mobile' => $border['mobile'] ) );
	}
	$css .= implode( '', $border['rules'] );

	$hover = array_merge( $fill['hover'], $border['hover'] );
	if ( $hover ) {
		$css .= sgs_hover_state_rules( $field_sel, implode( ';', $hover ), ':focus-visible' );
	}

	$edge = field_edge_colour( $paint_colour ? array() : $attributes );
	$vars = $edge['desktop'];
	$icon_size = sgs_css_single_length_value( (string) ( $attributes['leadingIconSize'] ?? '' ) );
	if ( '' !== $icon_size ) {
		$vars[] = '--sgs-field-icon-size:' . $icon_size;
	}
	if ( array() !== $vars ) {
		$css .= '.' . $uid . '{' . implode( ';', $vars ) . ';}';
	}
	$css .= sgs_emit_tier_decls( '.' . $uid, array_diff_key( $edge, array( 'desktop' => 1 ) ) );
	$icon_colour = sgs_colour_value( (string) ( $attributes['leadingIconColour'] ?? '' ) );
	if ( '' !== $icon_colour ) {
		$css .= '.' . $uid . ' .sgs-form-field__leading-icon{color:' . $icon_colour . ';}';
	}
	return $css;
}

/**
 * The box fill of a text-like field that carries no other box setting: prints the scoped `<style>` and returns the uid
 * class for the field wrapper. Prints nothing and returns '' when neither fill setting is set. The selector outranks a
 * host layout's own input fill (a choice flow's), and leaves a form's error tint on an invalid field.
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @return string The uid class, no leading dot, or ''.
 */
function field_fill_only_style( array $attributes ): string {
	$own = array_filter(
		array_intersect_key(
			$attributes,
			array(
				'fieldBackground'      => 1,
				'fieldBackgroundHover' => 1,
			)
		),
		static fn( $value ): bool => is_string( $value ) && '' !== $value
	);
	if ( array() === $own ) {
		return '';
	}
	$uid = 'sgs-fo-' . substr( md5( wp_json_encode( $own ) ), 0, 8 );
	$css = field_own_style_css( $own, $uid, '.' . $uid . ' .sgs-form-field__input:not(.sgs-form--error-tint [aria-invalid="true"])' );
	if ( '' === $css ) {
		return '';
	}
	echo '<style>' . wp_strip_all_tags( $css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- scoped CSS built from sanitised values.
	return $uid;
}
