<?php
/**
 * Server-side render for Tiles Field block.
 *
 * WS-4: the tile grid container (previously a bare <div style="grid-template-columns">)
 * now delegates to SGS_Container_Wrapper (kind='layout') so it mirrors sgs/container's
 * grid/flex + align/maxWidth + gap controls.
 *
 * The outer form-field wrapper (field_open/field_close) is preserved — it carries
 * conditional-logic data-attrs and the sgs-form-field BEM classes essential to the
 * forms system.
 *
 * FP-14: discriminators are EXPLICIT attributes. NEVER branch on empty($content).
 *
 * Renders a grid of clickable tile cards backed by hidden radio/checkbox inputs.
 * selectedStyle controls the visual selected state: border | background | checkmark.
 *
 * @var array    $attributes Block attributes (sanitised by block.json defaults).
 * @var string   $content    Inner block content (unused — dynamic block).
 * @var \WP_Block $block     Block instance (passed to SGS_Container_Wrapper for uid derivation).
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * field_open() (shared helper, used by every other form-field-* block) now
 * DOES call get_block_wrapper_attributes() (2026-08-30 border-roundtrip fix,
 * commits 81036c832/ca1f14789), giving the outer div WordPress's own identity
 * class. That call still does not auto-inline this block's own border/spacing
 * supports as CSS — WP's block-supports serialiser only emits an inline
 * `style=` attr for supports this block does NOT declare via `supports.color`/
 * `supports.spacing`/`supports.border` in block.json, and per Spec 32 no SGS
 * block declares those. So these values are still wired the same way as
 * before this fix: extracted from $attributes['style'] here and emitted into
 * a block-private scoped `<style>` (mirrors sgs/container), scoped to a uid
 * CLASS appended via field_open()'s existing `$extra_class` string parameter.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

use function SGS\Blocks\Forms\field_open;
use function SGS\Blocks\Forms\field_label;
use function SGS\Blocks\Forms\field_help;
use function SGS\Blocks\Forms\field_error;
use function SGS\Blocks\Forms\field_close;
use function SGS\Blocks\Forms\field_id;
use function SGS\Blocks\Forms\field_submission_name;
use function SGS\Blocks\Forms\field_required_mark;
use function SGS\Blocks\Forms\field_optional_tag;
use function SGS\Blocks\Forms\field_message_attrs;

require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';
require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-border-style.php';

// CSS-keyword sanitiser — letters + hyphen only (border-style).
// ---------------------------------------------------------------------------
// Block-private scoped color/border supports (no-inline contract §A). Mirrors
// sgs/container's render.php pattern exactly: extract $attributes['style'],
// build a wp_style_engine_get_styles() rule scoped to a content-hash uid CLASS,
// re-add the has-*-color / has-*-background-color / has-*-gradient-background
// preset classes that skip-serialisation suppresses.
// ---------------------------------------------------------------------------
$sgs_ft_supports_css     = '';
$sgs_ft_supports_classes = array();

// SGS flat colour attrs (pattern — native color.text/color.background
// supports are off; the SgsColourPanel writes here instead). Background
// (colour + gradient, resting + hover) is owned by the shared fill emitter
// below, NOT by the style engine and NOT by supports.color.gradients.
//
// sibling gradient attribute wins when set+valid. Text colour goes
// through sgs_text_colour_decl() because a gradient needs the
// background-clip:text mechanism, not a plain `color` declaration.
$sgs_ft_text_colour           = isset( $attributes['textColour'] ) ? (string) $attributes['textColour'] : '';
$sgs_ft_text_colour_gradient  = isset( $attributes['textColourGradient'] ) ? (string) $attributes['textColourGradient'] : '';
$sgs_ft_text_colour_effective = sgs_resolve_text_colour_or_gradient( $sgs_ft_text_colour, $sgs_ft_text_colour_gradient );
// uid/selector are computed unconditionally — the emitters below always need
// a scoped selector.
//
// The uid class itself is pushed onto $sgs_ft_supports_classes HERE,
// unconditionally, mirroring sgs/counter's `$wrapper_classes = array(
// 'sgs-counter', $uid )` — the reference pattern for this migration wave.
// Before this fix it was only pushed inside the colour/fill branches below,
// so a border-only instance (no text/background colour set) rendered a
// scoped <style> rule targeting `.{uid}.sgs-form-field--tiles` on a DOM
// element that never carried the uid class — the border CSS existed but
// matched nothing. Root-caused live via check-border-roundtrip.js
// (2026-08-30): observed 0px none where 4px solid was expected.
$sgs_ft_uid                = 'sgs-ft-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$sgs_ft_sel                = '.' . $sgs_ft_uid . '.sgs-form-field--tiles';
$sgs_ft_supports_classes[] = $sgs_ft_uid;

// sibling gradient attribute wins when set+valid.
if ( '' !== $sgs_ft_text_colour_effective ) {
	$sgs_ft_text_colour_decl = sgs_text_colour_decl( $sgs_ft_text_colour_effective );
	if ( '' !== $sgs_ft_text_colour_decl ) {
		$sgs_ft_supports_css .= "{$sgs_ft_sel}{{$sgs_ft_text_colour_decl};}";
	}
	// MANDATORY companion, not optional: a gradient reaches the browser as
	// background-clip:text, and without this @supports fallback a browser
	// lacking that support gets a bare `color:` holding a gradient string,
	// which it drops silently. No-op for a flat colour.
	$sgs_ft_supports_css .= sgs_text_colour_gradient_fallback_rule( $sgs_ft_sel, $sgs_ft_text_colour_effective );
}

// Hover — colour-conformance (2026-09-07). textColour and backgroundColour
// share $sgs_ft_sel (below), so a gradient hover value needs the background
// moved onto its own ::after layer FIRST — see the fill emitter below.
$sgs_ft_text_colour_hover           = isset( $attributes['textColourHover'] ) ? (string) $attributes['textColourHover'] : '';
$sgs_ft_text_colour_hover_gradient  = isset( $attributes['textColourHoverGradient'] ) ? (string) $attributes['textColourHoverGradient'] : '';
$sgs_ft_text_colour_hover_effective = sgs_resolve_text_colour_or_gradient( $sgs_ft_text_colour_hover, $sgs_ft_text_colour_hover_gradient );
$sgs_ft_text_colour_hover_decl      = sgs_text_colour_decl( $sgs_ft_text_colour_hover_effective );
if ( '' !== $sgs_ft_text_colour_hover_decl ) {
	$sgs_ft_supports_css .= sgs_hover_state_rules( $sgs_ft_sel, $sgs_ft_text_colour_hover_decl );
	$sgs_ft_supports_css .= sgs_text_colour_gradient_fallback_rule( $sgs_ft_sel . ':hover', $sgs_ft_text_colour_hover_effective );
}

// Background (colour + gradient, resting + hover) is owned by the shared fill
// emitter, NOT by the style engine and NOT by supports.color.gradients.
//
// The gradient control is the block-private backgroundColourGradient exposed
// through fillRow().
$sgs_ft_fill_map = array(
	'base'           => 'backgroundColour',
	'hover'          => 'backgroundColourHover',
	'gradient'       => 'backgroundColourGradient',
	'hover_gradient' => 'backgroundColourHoverGradient',
);
if ( str_contains( $sgs_ft_text_colour_hover_decl, 'background-clip:text' ) ) {
	// The text hover value resolved to a GRADIENT — background-clip:text
	// would clip $sgs_ft_sel's own background too, so move the background
	// onto its own ::after layer first (CLAUDE.md "Precondition" section /
	// colour-conformance, 2026-09-07).
	$sgs_ft_fill_decls = sgs_fill_decls( $attributes, $sgs_ft_fill_map );
	$sgs_ft_fill_css   = sgs_block_background_layer_css(
		$sgs_ft_sel,
		implode( ';', $sgs_ft_fill_decls['normal'] ),
		implode( ';', $sgs_ft_fill_decls['hover'] )
	);
} else {
	$sgs_ft_fill_css = sgs_fill_states_css( $sgs_ft_sel, $attributes, $sgs_ft_fill_map );
}
if ( '' !== $sgs_ft_fill_css ) {
	$sgs_ft_supports_css .= $sgs_ft_fill_css;
	if ( ! in_array( $sgs_ft_uid, $sgs_ft_supports_classes, true ) ) {
		$sgs_ft_supports_classes[] = $sgs_ft_uid;
	}
}

$sgs_ft_preset_text = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$sgs_ft_preset_bg   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $sgs_ft_preset_text ) {
	$sgs_ft_supports_classes[] = 'has-text-color';
	$sgs_ft_supports_classes[] = 'has-' . $sgs_ft_preset_text . '-color';
}
if ( '' !== $sgs_ft_preset_bg ) {
	$sgs_ft_supports_classes[] = 'has-background';
	$sgs_ft_supports_classes[] = 'has-' . $sgs_ft_preset_bg . '-background-color';
}

$fid            = field_id( $attributes['fieldName'] ?? 'unnamed' );
$tiles          = $attributes['tiles'] ?? array();
$multi          = $attributes['multiSelect'] ?? false;
// columns is read directly by SGS_Container_Wrapper::render() from
// $attributes['columns'] — no local variable needed here (dead-assignment
// cleanup).
$name           = field_submission_name( $fid, $attributes );
$required       = ! empty( $attributes['required'] );
$help_text      = $attributes['helpText'] ?? '';
$selected_style = $attributes['selectedStyle'] ?? 'checkmark'; // border | background | checkmark.
$input_type     = $multi ? 'checkbox' : 'radio';
$input_name     = $multi ? $name . '[]' : $name;
$msg_attrs      = field_message_attrs( $attributes );

// Sanitise selectedStyle to avoid unexpected CSS classes.
$allowed_styles = array( 'border', 'background', 'checkmark' );
$selected_style = in_array( $selected_style, $allowed_styles, true ) ? $selected_style : 'checkmark';

// Build aria-describedby: always reference the error span; add help ID when present.
$described_by = array( $fid . '-error' );
if ( ! empty( $help_text ) ) {
	$described_by[] = $fid . '-help';
}
$described_by_attr = 'aria-describedby="' . esc_attr( implode( ' ', $described_by ) ) . '"';

// No-inline contract (§A): the color/border scoped <style> is prepended before
// the field wrapper; the uid + preset classes ride into field_open()'s existing
// $extra_class string param (space-joined — a single array entry containing
// multiple whitespace-separated class tokens renders identically to separate
// tokens in the final class="" attribute).

// ── Border (width, style, colour, gradient ring, none override, radius at
// three tiers) through the shared assembler. The base rule prints before the
// tier rules so a tablet or mobile radius (same specificity) wins in its query.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$sgs_ft_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$sgs_ft_supports_css .= $sgs_ft_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['tablet'] ) {
	$sgs_ft_supports_css .= sgs_emit_tier_decls( $sgs_ft_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$sgs_ft_supports_css .= sgs_emit_tier_decls( $sgs_ft_sel, array( 'mobile' => $border['mobile'] ) );
}
$sgs_ft_supports_css .= implode( '', $border['rules'] );
if ( $border['hover'] ) {
	$sgs_ft_supports_css .= sgs_hover_state_rules( $sgs_ft_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// ── Each tile's own surface: background, border, radius, padding, inner gap and alignment. ──
// A selected tile (checked, or the --selected class) keeps the selected style's border colour and width: the
// width and colour rules exclude it. The hover colour stays the stylesheet's, so the colour rule also excludes
// :hover. Background, radius, padding, gap and alignment apply to every state.
$sgs_ft_tile_sel      = '.' . $sgs_ft_uid . ' .sgs-form-tile';
$sgs_ft_tile_rest_sel = $sgs_ft_tile_sel . ':not(.sgs-form-tile--selected):not(:has(input:checked))';

$sgs_ft_tile_background = sgs_colour_value( (string) ( $attributes['tileBackgroundColour'] ?? '' ) );
if ( '' !== $sgs_ft_tile_background ) {
	$sgs_ft_supports_css .= $sgs_ft_tile_sel . '{background-color:' . $sgs_ft_tile_background . ';}';
}

$sgs_ft_tile_border = sgs_border_element_decls(
	$attributes,
	'tile',
	$sgs_ft_tile_rest_sel,
	array(
		'colour' => array(
			'base'           => 'tileBorderColour',
			'hover'          => 'tileBorderColourHover',
			'gradient'       => 'tileBorderColourGradient',
			'hover_gradient' => 'tileBorderColourHoverGradient',
		),
		'radius' => 'tileRadius',
	)
);
$sgs_ft_tile_buckets = array(
	'width'  => array(),
	'colour' => array(),
	'radius' => array(),
);
foreach ( array( 'base', 'tablet', 'mobile' ) as $sgs_ft_tier ) {
	$sgs_ft_tile_buckets['width'][ $sgs_ft_tier ]  = array();
	$sgs_ft_tile_buckets['colour'][ $sgs_ft_tier ] = array();
	$sgs_ft_tile_buckets['radius'][ $sgs_ft_tier ] = array();
	foreach ( $sgs_ft_tile_border[ $sgs_ft_tier ] as $sgs_ft_decl_group ) {
		foreach ( array_filter( explode( ';', (string) $sgs_ft_decl_group ) ) as $sgs_ft_decl ) {
			if ( str_starts_with( $sgs_ft_decl, 'border-style:' ) || str_starts_with( $sgs_ft_decl, 'border-width:' ) ) {
				$sgs_ft_tile_buckets['width'][ $sgs_ft_tier ][] = $sgs_ft_decl;
			} elseif ( str_starts_with( $sgs_ft_decl, 'border-color:' ) ) {
				$sgs_ft_tile_buckets['colour'][ $sgs_ft_tier ][] = $sgs_ft_decl;
			} else {
				$sgs_ft_tile_buckets['radius'][ $sgs_ft_tier ][] = $sgs_ft_decl;
			}
		}
	}
}
$sgs_ft_tile_targets = array(
	'width'  => $sgs_ft_tile_rest_sel,
	'colour' => $sgs_ft_tile_rest_sel . ':not(:hover)',
	'radius' => $sgs_ft_tile_sel,
);
foreach ( $sgs_ft_tile_targets as $sgs_ft_bucket => $sgs_ft_target ) {
	$sgs_ft_tiers = $sgs_ft_tile_buckets[ $sgs_ft_bucket ];
	if ( $sgs_ft_tiers['base'] ) {
		$sgs_ft_supports_css .= $sgs_ft_target . '{' . implode( ';', $sgs_ft_tiers['base'] ) . ';}';
	}
	$sgs_ft_supports_css .= sgs_emit_tier_decls(
		$sgs_ft_target,
		array(
			'tablet' => $sgs_ft_tiers['tablet'],
			'mobile' => $sgs_ft_tiers['mobile'],
		)
	);
}
$sgs_ft_supports_css .= implode( '', $sgs_ft_tile_border['rules'] );
if ( $sgs_ft_tile_border['hover'] ) {
	// A resting tile only: a chosen tile keeps the chosen look's colour.
	$sgs_ft_supports_css .= sgs_hover_state_rules( $sgs_ft_tile_rest_sel, implode( ';', $sgs_ft_tile_border['hover'] ), ':has(input:focus-visible)' );
}

$sgs_ft_align_allowed = array( 'start', 'center', 'end', 'stretch' );
$sgs_ft_tile_align    = sgs_responsive_normalise_object( $attributes['tileAlign'] ?? null );
foreach ( $sgs_ft_tile_align as $sgs_ft_tier => $sgs_ft_align_value ) {
	if ( ! is_string( $sgs_ft_align_value ) || ! in_array( $sgs_ft_align_value, $sgs_ft_align_allowed, true ) ) {
		$sgs_ft_tile_align[ $sgs_ft_tier ] = null;
	}
}
$sgs_ft_supports_css .= sgs_emit_responsive_css(
	$sgs_ft_tile_sel,
	array(
		array(
			'value'        => $attributes['tilePadding'] ?? null,
			'css'          => 'padding',
			'box'          => true,
			'unit_default' => 'px',
		),
		array(
			'value'        => $attributes['tileInnerGap'] ?? null,
			'css'          => 'gap',
			'unit_default' => 'px',
		),
		array(
			'value' => $sgs_ft_tile_align,
			'css'   => 'align-items',
		),
	)
);

// ── Tile text: the label and the description line each take their typography and colour from the panel. ──
$sgs_ft_supports_css .= sgs_typography_css_rule( $attributes, 'tileLabel', '.' . $sgs_ft_uid . ' .sgs-form-tile__label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_ft_label_colour  = sgs_colour_value( (string) ( $attributes['tileLabelColour'] ?? '' ) );
if ( '' !== $sgs_ft_label_colour ) {
	$sgs_ft_supports_css .= '.' . $sgs_ft_uid . ' .sgs-form-tile__label{color:' . $sgs_ft_label_colour . ';}';
}
$sgs_ft_supports_css .= sgs_typography_css_rule( $attributes, 'tileDescription', '.' . $sgs_ft_uid . ' .sgs-form-tile__description', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_ft_description_colour = sgs_colour_value( (string) ( $attributes['tileDescriptionColour'] ?? '' ) );
if ( '' !== $sgs_ft_description_colour ) {
	$sgs_ft_supports_css .= '.' . $sgs_ft_uid . ' .sgs-form-tile__description{color:' . $sgs_ft_description_colour . ';}';
}

// ── The chosen tile's fill, border colour and shadow (the resting tile surface is painted above). The chosen-tile rule
// lists both the `.sgs-form-tile--selected` class (set by view.js) and `:has(input:checked)` (set by the browser), and
// prints after the stylesheet's selectedStyle rules at the same specificity, so a set value outranks them and an unset
// one changes nothing.
$sgs_ft_selected_decls = array();
$sgs_ft_selected_fill  = sgs_colour_value( (string) ( $attributes['tileSelectedBackgroundColour'] ?? '' ) );
if ( '' !== $sgs_ft_selected_fill ) {
	$sgs_ft_selected_decls[] = 'background-color:' . $sgs_ft_selected_fill;
}
$sgs_ft_selected_border = sgs_colour_value( (string) ( $attributes['tileSelectedBorderColour'] ?? '' ) );
if ( '' !== $sgs_ft_selected_border ) {
	$sgs_ft_selected_decls[] = 'border-color:' . $sgs_ft_selected_border;
}
// The chosen tile's border width (empty keeps the stylesheet's 3px of the checkmark and border styles) and its offset: the
// tile moves by the x and y lengths, which may be negative (up and to the left), as a draft's lifted chosen chip does. It
// prints as the `translate` property, so a hover that also moves tiles sets the chosen tile's move instead of adding to it.
// The chosen tile's text colour: the tile's own colour (the icon follows it) and, past any label or description colour
// the tile text controls set, the label and the description themselves.
$sgs_ft_selected_text = sgs_colour_value( (string) ( $attributes['tileSelectedLabelColour'] ?? '' ) );
if ( '' !== $sgs_ft_selected_text ) {
	$sgs_ft_selected_decls[] = 'color:' . $sgs_ft_selected_text;
	$sgs_ft_supports_css    .= '.' . $sgs_ft_uid . ' .sgs-form-tile--selected .sgs-form-tile__label,.' . $sgs_ft_uid . ' .sgs-form-tile--selected .sgs-form-tile__description,.' . $sgs_ft_uid . ' .sgs-form-tile:has(input:checked) .sgs-form-tile__label,.' . $sgs_ft_uid . ' .sgs-form-tile:has(input:checked) .sgs-form-tile__description{color:' . $sgs_ft_selected_text . ';}';
}
// The chosen tile's width is a box or a tier object like any border width; saved as one length it reads as that length on every side.
// Only the width is the chosen tile's: its style stays the resting tile's, so the assembler's `border-style` is dropped.
$sgs_ft_selected_sel         = '.' . $sgs_ft_uid . ' .sgs-form-tile--selected,.' . $sgs_ft_uid . ' .sgs-form-tile:has(input:checked)';
$sgs_ft_selected_width_decls = sgs_border_element_decls(
	$attributes,
	'tileSelected',
	$sgs_ft_selected_sel,
	array( 'radius' => false )
);
$sgs_ft_selected_width_tiers = array();
foreach ( array( 'base', 'tablet', 'mobile' ) as $sgs_ft_tier ) {
	$sgs_ft_selected_width_tiers[ $sgs_ft_tier ] = array_values(
		array_filter(
			$sgs_ft_selected_width_decls[ $sgs_ft_tier ],
			static fn( $decl ): bool => ! str_starts_with( (string) $decl, 'border-style:' )
		)
	);
}
$sgs_ft_selected_decls = array_merge( $sgs_ft_selected_decls, $sgs_ft_selected_width_tiers['base'] );
$sgs_ft_selected_offset = is_array( $attributes['tileSelectedOffset'] ?? null ) ? $attributes['tileSelectedOffset'] : array();
$sgs_ft_offset_x = sgs_css_single_length_value( $sgs_ft_selected_offset['x'] ?? '', true );
$sgs_ft_offset_y = sgs_css_single_length_value( $sgs_ft_selected_offset['y'] ?? '', true );
if ( '' !== $sgs_ft_offset_x || '' !== $sgs_ft_offset_y ) {
	$sgs_ft_selected_decls[] = 'translate:' . ( '' !== $sgs_ft_offset_x ? $sgs_ft_offset_x : '0' ) . ' ' . ( '' !== $sgs_ft_offset_y ? $sgs_ft_offset_y : '0' );
}
$sgs_ft_selected_shadow = sgs_shadow_decls(
	$attributes,
	array(
		'base'   => 'tileSelectedShadow',
		'colour' => 'tileSelectedShadowColour',
	),
	'sgs/form-field-tiles'
);
$sgs_ft_selected_decls  = array_merge( $sgs_ft_selected_decls, $sgs_ft_selected_shadow['normal'] );
if ( array() !== $sgs_ft_selected_decls ) {
	$sgs_ft_supports_css .= $sgs_ft_selected_sel . '{' . implode( ';', $sgs_ft_selected_decls ) . ';}';
}
$sgs_ft_supports_css .= sgs_emit_tier_decls(
	$sgs_ft_selected_sel,
	array(
		'tablet' => $sgs_ft_selected_width_tiers['tablet'],
		'mobile' => $sgs_ft_selected_width_tiers['mobile'],
	)
);

// ── The tile's hover and keyboard-focus shadow, through the shared hover pair (touch-guarded hover plus :focus-visible).
// The motion hover state's shadow timing rides on the tile's motion transition list; an unset shadow prints nothing.
// Where the chosen tile has a shadow of its own, only tiles that are not chosen take this one, so it keeps its own under
// the pointer and the keyboard.
$sgs_ft_hover_shadow = sgs_shadow_decls(
	$attributes,
	array(
		'base'         => 'tileHoverShadow',
		'colour'       => 'tileHoverShadowColour',
		'hover'        => 'tileHoverShadow',
		'hover_colour' => 'tileHoverShadowColour',
	),
	'sgs/form-field-tiles'
);
if ( array() !== $sgs_ft_hover_shadow['hover'] ) {
	$sgs_ft_supports_css .= sgs_hover_state_rules( array() !== $sgs_ft_selected_shadow['normal'] ? $sgs_ft_tile_rest_sel : $sgs_ft_tile_sel, implode( ';', $sgs_ft_hover_shadow['hover'] ) . ';', ':has(input:focus-visible)' );
}

// ── The chosen tile's tick: colour, circle fill, size and (corner badge) distance from the top and end edges. The
// stylesheet draws the tick from the element's colour and size, so one rule on the check element is the whole look. ──
$sgs_ft_check_position = in_array( $attributes['selectedCheckPosition'] ?? '', array( 'inline-start', 'corner' ), true ) ? $attributes['selectedCheckPosition'] : '';
$sgs_ft_check_decls    = array();
$sgs_ft_check_colour   = sgs_colour_value( (string) ( $attributes['tileCheckColour'] ?? '' ) );
if ( '' !== $sgs_ft_check_colour ) {
	$sgs_ft_check_decls[] = 'color:' . $sgs_ft_check_colour;
}
$sgs_ft_check_fill = sgs_colour_value( (string) ( $attributes['tileCheckBackgroundColour'] ?? '' ) );
if ( '' !== $sgs_ft_check_fill ) {
	$sgs_ft_check_decls[] = 'background-color:' . $sgs_ft_check_fill;
}
$sgs_ft_check_size = sgs_css_single_length_value( (string) ( $attributes['tileCheckSize'] ?? '' ) );
if ( '' !== $sgs_ft_check_size ) {
	$sgs_ft_check_decls[] = '--sgs-tile-check-size:' . $sgs_ft_check_size;
	$sgs_ft_check_decls[] = 'width:' . $sgs_ft_check_size;
	$sgs_ft_check_decls[] = 'height:' . $sgs_ft_check_size;
}
// The inline tick is part of the tile's row, so only the corner badge has an inset.
$sgs_ft_check_inset = sgs_css_single_length_value( (string) ( $attributes['tileCheckInset'] ?? '' ) );
if ( '' !== $sgs_ft_check_inset && 'inline-start' !== $sgs_ft_check_position ) {
	$sgs_ft_check_decls[] = 'top:' . $sgs_ft_check_inset;
	$sgs_ft_check_decls[] = 'inset-inline-end:' . $sgs_ft_check_inset;
}
if ( array() !== $sgs_ft_check_decls ) {
	$sgs_ft_supports_css .= '.' . $sgs_ft_uid . ' .sgs-form-tile__check{' . implode( ';', $sgs_ft_check_decls ) . ';}';
}

// Where the question sits, per device: above the choices, or on one line with them (field sheet: --question-beside).
$sgs_ft_placement = sgs_keyword_tiers( (array) ( $attributes['questionPlacement'] ?? array() ), array( 'above', 'beside' ), 'above' );
$sgs_ft_beside    = in_array( 'beside', $sgs_ft_placement, true );
if ( $sgs_ft_beside ) {
	$sgs_ft_basis = array();
	foreach ( array_filter( $sgs_ft_placement ) as $sgs_ft_tier => $sgs_ft_at ) {
		$sgs_ft_basis[ $sgs_ft_tier ] = array( 'flex-basis:' . ( 'beside' === $sgs_ft_at ? 'auto' : '100%' ) );
	}
	$sgs_ft_supports_css .= sgs_emit_tier_decls( '.' . $sgs_ft_uid . ' .sgs-form-field__group > .sgs-form-field__label', $sgs_ft_basis );
	$sgs_ft_question_gap  = sgs_css_single_length_value( $attributes['questionGap'] ?? '' );
	if ( '' !== $sgs_ft_question_gap ) {
		$sgs_ft_supports_css .= '.' . $sgs_ft_uid . '.sgs-form-field--question-beside{column-gap:' . $sgs_ft_question_gap . ';}';
	}
}

if ( '' !== $sgs_ft_supports_css ) {
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving
	// CSS combinators intact — $sgs_ft_supports_css is entirely style-engine-
	// generated, so nothing un-sanitised survives here.
	echo '<style>' . wp_strip_all_tags( $sgs_ft_supports_css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
}

// Default selection: `defaultValue` holds the value of the tile to start chosen (a comma-separated list on a multi-select
// field). A value that matches no tile selects nothing.
$sgs_ft_default_values = array_values( array_filter( array_map( 'trim', explode( ',', (string) ( $attributes['defaultValue'] ?? '' ) ) ), 'strlen' ) );
if ( ! $multi ) {
	$sgs_ft_default_values = array_slice( $sgs_ft_default_values, 0, 1 );
}

$sgs_ft_extra_class = trim( 'sgs-form-field--tiles-style-' . esc_attr( $selected_style ) . ( '' !== $sgs_ft_check_position ? ' sgs-form-field--tiles-check-' . $sgs_ft_check_position : '' ) . ' ' . implode( ' ', $sgs_ft_supports_classes ) . ( $sgs_ft_beside ? ' sgs-form-field--question-beside' : '' ) );

// ── Outer form-field wrapper (field_open/field_close — preserved for forms system) ──
echo field_open( $attributes, 'tiles', $sgs_ft_extra_class ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — field_open() returns safe markup.

// Tile groups use fieldset + legend for correct accessibility grouping.
// A multi-select group is "at least one" (src/shared/field-errors.js::syncGroupRequired); a radio group keeps native required.
echo '<fieldset class="sgs-form-field__group"' . ( $required && $multi ? ' data-sgs-group-required' : '' ) . '>';

if ( ! empty( $attributes['label'] ?? '' ) ) {
	echo '<legend class="sgs-form-field__label">';
	echo sgs_rich_text_kses( (string) $attributes['label'], false );
	echo $required ? field_required_mark() : field_optional_tag( $attributes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- both helpers return escaped markup.
	echo '</legend>';
}

// ── Build per-tile labels HTML ────────────────────────────────────────────────
// The tiles' pictures: block-level rules (Fit, Width, Shape) print once; each tile's own source, alt and fit under its
// own scope class. Both go into the field's scoped <style> below.
require_once dirname( __DIR__, 3 ) . '/includes/media/render-item-slot.php';
$sgs_ft_media_css    = '';
$sgs_ft_render_image = sgs_media_item_renderer(
	// The tile paints its own padding (`tilePadding`), so the picture inside takes none (edit.js's twin: TILE_FRAME_OWNS).
	array_merge( sgs_media_item_slot_for( $block, 'tile' ), array( 'frame' => array( 'Padding' ) ) ),
	$attributes,
	'sgs/form-field-tiles',
	$sgs_ft_uid . '-media',
	array(
		'desktop' => 0,
		'tablet'  => 0,
		'mobile'  => 0,
	),
	$sgs_ft_media_css
);
ob_start();
foreach ( $tiles as $i => $tile ) {
	$tile_id = $fid . '-tile-' . $i;

	// Use value if set; fall back to label (slugified) so the input always has a meaningful value.
	$tile_value   = ! empty( $tile['value'] ) ? $tile['value'] : sanitize_title( $tile['label'] ?? '' );
	$tile_checked = in_array( (string) $tile_value, $sgs_ft_default_values, true );
	echo '<label class="sgs-form-tile sgs-focus-card' . ( $tile_checked ? ' sgs-form-tile--selected' : '' ) . '" for="' . esc_attr( $tile_id ) . '" data-wp-on--change="actions.syncTiles">';
	echo '<input type="' . esc_attr( $input_type ) . '" id="' . esc_attr( $tile_id ) . '" name="' . esc_attr( $input_name ) . '" value="' . esc_attr( $tile_value ) . '" class="sgs-form-tile__input sgs-focus-source"' . ( $tile_checked ? ' checked' : '' );
	if ( $required ) {
		echo ( $multi ? '' : ' required' ) . ' aria-required="true"';
	}
	// First tile carries aria-describedby for the whole group.
	if ( 0 === $i ) {
		echo ' ' . $described_by_attr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — $described_by_attr built with esc_attr above.
	}
	if ( $msg_attrs ) {
		echo ' ' . implode( ' ', $msg_attrs ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- field_message_attrs() returns escaped attribute strings.
	}
	echo ' />';

	if ( ! empty( $tile['icon'] ) ) {
		$tile_icon_source = $tile['iconSource'] ?? '';
		require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
		if ( 'lucide' === $tile_icon_source ) {
			// Explicit lucide source — resolve to SVG.
			$tile_svg = sgs_get_lucide_icon( $tile['icon'] );
			if ( '' !== $tile_svg ) {
				echo '<span class="sgs-form-tile__icon" aria-hidden="true">';
				echo $tile_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns pre-sanitised SVG markup.
				echo '</span>';
			} else {
				// Unknown slug — fall back to raw value.
				echo '<span class="sgs-form-tile__icon" aria-hidden="true">' . esc_html( $tile['icon'] ) . '</span>';
			}
		} elseif ( '' === $tile_icon_source ) {
			// Legacy value: no source stored. Try lucide first (pre-migration bare
			// slugs), then fall back to echoing the raw string (emoji/text).
			$tile_svg = sgs_get_lucide_icon( $tile['icon'] );
			if ( '' !== $tile_svg ) {
				echo '<span class="sgs-form-tile__icon" aria-hidden="true">';
				echo $tile_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns pre-sanitised SVG markup.
				echo '</span>';
			} else {
				echo '<span class="sgs-form-tile__icon" aria-hidden="true">' . esc_html( $tile['icon'] ) . '</span>';
			}
		} else {
			// Explicit non-lucide source (emoji, dashicon, wp-icon) — echo raw.
			echo '<span class="sgs-form-tile__icon" aria-hidden="true">' . esc_html( $tile['icon'] ) . '</span>';
		}
	}

	// The tile's picture: the shared media renderer prints it (Spec 49 §8.3), one item of the block's `tile` slot.
	echo $sgs_ft_render_image( (array) $tile, (int) $i ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by SGS_Media_Element::render() with per-attribute escaping.

	echo '<span class="sgs-form-tile__label">' . esc_html( $tile['label'] ?? '' ) . '</span>';
	// The description sits inside the label (part of the tile's accessible name, WCAG 2.5.3), cut to 140 characters.
	$tile_description = mb_substr( (string) ( $tile['description'] ?? '' ), 0, 140 );
	if ( '' !== $tile_description ) {
		echo '<span class="sgs-form-tile__description">' . esc_html( $tile_description ) . '</span>';
	}
	echo '<span class="sgs-form-tile__check" aria-hidden="true"></span>';
	echo '</label>';
}
$tiles_inner_html = ob_get_clean();
if ( '' !== $sgs_ft_media_css ) {
	// The picture's group is a span: it is a block so the block's Width sizes it, ahead of the atoms' own rules.
	$sgs_ft_media_css = '.' . $sgs_ft_uid . '-media{display:block;}' . $sgs_ft_media_css;
	echo '<style>' . wp_strip_all_tags( $sgs_ft_media_css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the media atoms' own scoped rules; tags stripped.
}

// Tile stagger (Spec 38A FR-38A-26): the tiles are array data, so the field's stored `sgsMotion.stagger` becomes one
// scoped delay rule per tile, found by its `data-sgs-loop-i` index. Null (no stagger) leaves the tiles untagged; the
// string is only non-empty where the collector never flushes (the editor preview).
$sgs_ft_loop_tagged = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::tag_by_class( $tiles_inner_html, 'sgs-form-tile' );
$sgs_ft_loop_style  = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/form-field-tiles', $sgs_ft_uid, $attributes, $sgs_ft_loop_tagged['count'], '.sgs-form-tile' );
if ( null !== $sgs_ft_loop_style ) {
	$tiles_inner_html = $sgs_ft_loop_tagged['html'];
	echo $sgs_ft_loop_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rules built by the collector.
}

// ── WS-4: tile grid via shared wrapper helper (kind='layout') ─────────────────
// extra_classes carries 'sgs-form-tiles' so existing CSS selectors are unchanged.
// The helper provides grid-template-columns / align/maxWidth / gap controls.
// No extra_attrs needed — data-* are on the individual tile <label> elements above.
// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — SGS_Container_Wrapper::render() output is pre-sanitised.
echo SGS_Container_Wrapper::render(
	$attributes,
	$block,
	$tiles_inner_html,
	'layout',
	array(
		'tag'           => 'div',
		'extra_classes' => array( 'sgs-form-tiles' ),
		'extra_styles'  => array(),
		'extra_attrs'   => array(),
	)
);

echo '</fieldset>';

echo field_error( $fid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — field_error() returns safe markup.
echo field_help( $fid, $attributes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — field_help() returns safe markup.
echo field_close(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — field_close() returns safe markup.
