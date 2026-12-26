<?php
/**
 * Server-side render for sgs/label.
 *
 * Converts the block from static to dynamic so the converter pipeline's
 * self-closing block comments (`<!-- wp:sgs/label {attrs} /-->`) produce the
 * expected DOM. Without this file the static save.js HTML never gets
 * rendered for cv2-emitted instances, so the `sgs-section-heading__label`
 * className (and the label text) never reach the deployed page.
 *
 * Render is a faithful PHP port of save.js. Existing static instances on
 * already-published posts continue to round-trip via their stored save
 * HTML; only new (cv2-emitted) instances flow through this renderer.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 *
 * BOX-GROUP (contract §B): `padding` is a SGS custom object attr (this block
 * has no WP-native `spacing.padding` support — padding is pill-gated, so it
 * cannot be a plain WP style.spacing.padding value). Tiers = paddingTablet /
 * paddingMobile object attrs (scoped @media 1023/767), pill-gated identically
 * to the base. `margin` is a single block-owned TIER-of-BOXES envelope attr
 * {desktop,tablet,mobile} (folded 2026-09-11 from the wrong 3-sibling shape
 * margin/marginTablet/marginMobile), scoped via wp_style_engine_get_styles();
 * NOT pill-gated.
 * `borderRadius` is the shared border panel's radius: a length (every corner) or a tier object of corner boxes,
 * painted by the shared border assembler with the border, scoped, never inline.
 *
 * @since 2026-05-16  P-PHASE8-2 render.php audit
 * @since 2026-07-10  No-inline migration (padding object + scoped output).
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';

// ---------------------------------------------------------------------------
// 1. Security sanitisers (contract §D) — a CSS-keyword sanitiser for free-text
// properties (mirrors sgs/heading + sgs/container). Box/side CSS-length values
// are sanitised inside the shared sgs_label_box_css_rule() helper
// (sgs_css_length_sanitise), so no local length closure is needed here.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 2. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$text = $attributes['text'] ?? '';
// sgs/label always renders a <span> — there is no HTML-tag chooser; the
// converter never emits one.
$tag_name    = 'span';
$text_colour = $attributes['textColour'] ?? '';
// shape — sibling gradient attribute, wins over $text_colour when set+
// valid (mirrors sgs/heading/sgs/text; added here 2026-08-22 alongside the
// text/background pseudo-element split).
$text_colour_gradient = $attributes['textColourGradient'] ?? '';
$background_colour    = $attributes['backgroundColour'] ?? '';
// fontSize/fontWeight/fontStyle/lineHeight/letterSpacing/textTransform/
// textDecoration/fontFamily/textAlign are all emitted via the shared
// sgs_typography_css_rule() helper below (step 4, full-replacement
// track) — no local variables needed for them any more.

// End shapes: each end of the label may be cut into a shape from the shape-divider
// library (includes/helpers-end-shape.php). A shape outside the allowed list is Straight.
$end_depth = sgs_end_shape_depth( $attributes['endDepth'] ?? 45 );
$end_ends  = array();
foreach ( array(
	'left'  => 'endShapeLeft',
	'right' => 'endShapeRight',
) as $end_side => $end_attr ) {
	$end_shape = sgs_end_shape_normalise( $attributes[ $end_attr ] ?? '' );
	if ( '' !== $end_shape ) {
		$end_ends[ $end_side ] = array( $end_shape, $end_depth );
	}
}
$has_end_shape = array() !== $end_ends;

// Style-variant detection. Padding / background / radius paint on VALUE-
// PRESENCE: the pill block-styles are one-click convenience presets that SET
// those values, not a gate on whether they render. The only thing still keyed
// on a variant is the DISPLAY model — when an is-style-* class is present the
// variant's own CSS owns display, so render.php emits none.
$extra_classes     = isset( $attributes['className'] ) ? $attributes['className'] : '';
$has_style_variant = ( false !== strpos( $extra_classes, 'is-style-' ) );
$full_width        = ! empty( $attributes['fullWidth'] );

// Padding — SGS custom TIER-OF-BOXES object attr {desktop,tablet,mobile}, each
// tier a { top, right, bottom, left } box (Spec 35 box-tier migration,
// 2026-08-11 — the paddingTablet/paddingMobile sibling attrs no longer exist
// in this block's schema). sgs_responsive_normalise_object() is the canonical
// reader (helpers-responsive.php:273), box=true so an unset/legacy value never
// mis-resolves as a flat side (defence). Ungated 2026-07-12
// (value-presence): padding paints whenever a value is set, emitted via the
// shared sgs_label_box_css_rule() helper below.
$padding_tiers      = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$padding_obj        = is_array( $padding_tiers['desktop'] ) ? $padding_tiers['desktop'] : array();
$padding_tablet_obj = is_array( $padding_tiers['tablet'] ) ? $padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $padding_tiers['mobile'] ) ? $padding_tiers['mobile'] : array();

// Margin — `margin` is a single block-owned TIER-of-BOXES envelope attr
// {desktop,tablet,mobile} (folded 2026-09-11 from the wrong 3-sibling shape
// margin/marginTablet/marginMobile), read once via
// sgs_responsive_normalise_object() — same reader as `padding` immediately
// above, and the same envelope sgs/star-rating's already-shipped margin
// migration uses — emitted scoped via the style engine below, NOT
// pill-gated.
$margin_tiers    = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$base_margin_obj = array();
$margin_raw      = is_array( $margin_tiers['desktop'] ?? null ) ? $margin_tiers['desktop'] : array();
if ( ! empty( $margin_raw ) ) {
	foreach ( $margin_raw as $margin_side => $margin_value ) {
		if ( is_string( $margin_value ) && '' !== $margin_value ) {
			$base_margin_obj[ $margin_side ] = $margin_value;
		}
	}
}
$margin_tablet_obj = is_array( $margin_tiers['tablet'] ?? null ) ? $margin_tiers['tablet'] : array();
$margin_mobile_obj = is_array( $margin_tiers['mobile'] ?? null ) ? $margin_tiers['mobile'] : array();

// WP `color` support values (skip-serialised in block.json → NOT auto-inlined).
$style_color_text = isset( $attributes['style']['color']['text'] ) ? (string) $attributes['style']['color']['text'] : '';
$style_color_bg   = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
// `color.background` support is declared FALSE in block.json, so WP never
// registers/writes a `backgroundColor` attr through the editor — but PHP
// does not drop an undeclared attr written by hand-authored pattern/theme
// content. Fold a hand-authored preset slug into the SAME
// background-paint path as the custom backgroundColour attr (used by the
// `::after` background layer below) rather than adding WP's native
// `has-{slug}-background-color` class: that class paints `!important`
// directly on the root, which is exactly the text-gradient clip conflict
// this file's `::after` background layer exists to avoid.
$preset_bg_slug = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' === $background_colour && '' !== $preset_bg_slug ) {
	$background_colour = $preset_bg_slug;
}

// ---------------------------------------------------------------------------
// 3. Build the root element's declarations (scoped, NOT inline).
// ---------------------------------------------------------------------------

$root_decls = array();

// shape — sibling gradient attribute wins when set+valid; the gradient
// path paints through the glyphs via background-clip:text (sgs_text_colour_
// decl()), which is why the block's own background paint (below) is moved
// off this same root element onto a `::after` layer instead.
$text_colour_effective = sgs_resolve_text_colour_or_gradient( $text_colour, $text_colour_gradient );
if ( '' !== $text_colour_effective ) {
	$text_colour_decl = sgs_text_colour_decl( $text_colour_effective );
	if ( '' !== $text_colour_decl ) {
		$root_decls[] = $text_colour_decl;
	}
}
// Background, border-radius, padding + the display model are BOX properties.
// Border-radius/padding/display are emitted below via the shared
// sgs_label_box_css_rule() helper (the SAME renderer the product-card trial
// tag uses); background paint is NOT passed into that helper any more — it
// is emitted on a `::after` pseudo-element layer instead (step 4b), so the
// text-gradient clip above cannot reach it.
// fontWeight/lineHeight/letterSpacing/textTransform/textDecoration/
// fontFamily/fontStyle/textAlign now emitted via sgs_typography_css_rule()
// below (step 4, full-replacement track) — not here.

// ---------------------------------------------------------------------------
// 4. Scoped CSS assembly. uid is a CLASS (this block has no anchor support,
// but the class pattern mirrors sgs/heading/sgs/container so every scoped
// rule targets `.{uid}.wp-block-sgs-label`).
// ---------------------------------------------------------------------------

$uid      = 'sgs-lbl-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-label';

$scoped_css = array();

if ( $root_decls ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $root_decls ) . ';}';
}
// old-browser fallback for a gradient textColour; a no-op (returns
// '') when $text_colour was a flat colour.
$text_colour_fallback_rule = sgs_text_colour_gradient_fallback_rule( $root_sel, $text_colour_effective );
if ( '' !== $text_colour_fallback_rule ) {
	$scoped_css[] = $text_colour_fallback_rule;
}

$text_colour_hover           = $attributes['textColourHover'] ?? '';
$text_colour_gradient_hover  = $attributes['textColourHoverGradient'] ?? '';
$text_colour_effective_hover = sgs_resolve_text_colour_or_gradient( $text_colour_hover, $text_colour_gradient_hover );
if ( '' !== $text_colour_effective_hover ) {
	$text_colour_effective_hover_decl = sgs_text_colour_decl( $text_colour_effective_hover );
	if ( '' !== $text_colour_effective_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( $root_sel, $text_colour_effective_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $root_sel . ':hover', $text_colour_effective_hover );
}

// Typography — root prefix '', shared TypographyControls/sgs_typography_css_rule()
// mechanism (full-replacement track). Covers fontSize (base +
// tablet + mobile tiers, same cascade-order Pattern A as before) plus
// fontWeight/fontStyle/lineHeight/letterSpacing/textTransform/textDecoration/
// fontFamily/textAlign (moved here from step 3's $root_decls above).
// ⚠ Previously cast fontSize to 'int' — the shared helper's tiered path
// defaults to 'float' (the objectively correct CSS behaviour: a client's
// decimal UnitControl input is no longer silently rounded). This is a
// deliberate, reasoned change, not a byte-identical swap —
// helper-widening follow-up for the analysis.
$font_size_css = sgs_typography_css_rule( $attributes, '', $root_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $font_size_css ) {
	$scoped_css[] = $font_size_css;
}
// How a link inside the label is underlined.
$link_underline_css = sgs_link_underline_css( $attributes, '', $root_sel );
if ( '' !== $link_underline_css ) {
	$scoped_css[] = $link_underline_css;
}

// --- Base margin (WP-native style.spacing.margin, skip-serialised) emitted
// scoped via the stable core style engine. ---
if ( ! empty( $base_margin_obj ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		array( 'spacing' => array( 'margin' => $base_margin_obj ) ),
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css[] = $base_scoped_styles['css'];
	}
}

// --- Border and end shapes. ---
// No end shape: an ordinary border on the root through the shared border assembler.
// With an end shape the root keeps its border widths for layout with a transparent
// colour, and the `::after` layer, inset outwards by each side's width so it covers the
// root's border box, carries the fill and the real border together; the cut mask on that
// layer removes both along the cut. The label itself is never masked, so its text, dot
// and focus ring stay.
$border_parts = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour'          => array(
			'base'           => 'borderColour',
			'gradient'       => 'borderColourGradient',
			'hover'          => 'borderColourHover',
			'hover_gradient' => 'borderColourHoverGradient',
		),
		'colour_as_paint' => $has_end_shape,
		'facts'           => true,
	)
);

// The radius rounds the label itself, shaped or not, so it prints on the root apart from the border's width, style and
// colour (an end shape moves those onto its layer, which takes the root's radius by inheritance). A zero base radius
// prints nothing, as before.
$border_radius_decls = array(
	'base'   => array(),
	'tablet' => array(),
	'mobile' => array(),
);
foreach ( array_keys( $border_radius_decls ) as $radius_tier ) {
	foreach ( $border_parts[ $radius_tier ] as $border_decl ) {
		if ( 1 === preg_match( '/^border(-[a-z]+)*-radius:/', (string) $border_decl ) ) {
			$border_radius_decls[ $radius_tier ][] = $border_decl;
		}
	}
	$border_parts[ $radius_tier ] = array_values( array_diff( $border_parts[ $radius_tier ], $border_radius_decls[ $radius_tier ] ) );
}
// A meaningful radius is a non-zero corner: a stored 0 is "no rounding" and prints nothing (regression guard: a bare
// eyebrow stays box-free). floatval, not intval: floatval('0.5rem') is 0.5, so a sub-1 rem/em radius still counts.
$has_radius = false;
foreach ( $border_radius_decls['base'] as $radius_decl ) {
	$has_radius = $has_radius || 0.0 !== floatval( substr( (string) $radius_decl, (int) strpos( (string) $radius_decl, ':' ) + 1 ) );
}
if ( ! $has_radius ) {
	$border_radius_decls['base'] = array();
}
if ( array() !== $border_radius_decls['base'] ) {
	$scoped_css[] = $root_sel . '{' . implode( ';', $border_radius_decls['base'] ) . ';}';
}

// --- BOX (padding base + tiers, radius, background) + DISPLAY model — emitted
// through the shared sgs_label_box_css_rule() helper: the SAME renderer the
// product-card trial tag uses, so label + product-card produce byte-identical
// box CSS (Bean's composite wrapper requirement, FP-9). Padding + background +
// radius paint on VALUE-PRESENCE (ungated 2026-07-12). ---
// Box-present = either background channel (native style.color.background OR the
// custom backgroundColour attr), a base padding with at least one valid side
// (sgs_box_object_longhand_list() lists only the set sides), or a meaningful
// border-radius, or an end shape (the shape cuts a box, so the label hugs its
// text instead of spanning the row). Drives the display model.
$box_present = ( '' !== $style_color_bg )
	|| ( '' !== $background_colour )
	|| ( array() !== sgs_box_object_longhand_list( $padding_obj, 'padding' ) )
	|| $has_radius
	|| $has_end_shape;

// Display model (contract §C): a bare eyebrow renders display:block (so its
// margin-bottom paints); a boxed label hugs at inline-block; a full-width label
// spans the row (block + width:100%). Suppressed entirely when an is-style-*
// variant class is present — that variant's own CSS owns display.
$label_display   = '';
$label_fullwidth = false;
if ( ! $has_style_variant ) {
	if ( $full_width ) {
		$label_fullwidth = true;
	} elseif ( $box_present ) {
		$label_display = 'inline-block';
	} else {
		$label_display = 'block';
	}
}

// NOTE: 'background' is deliberately NOT passed to this shared helper any
// more — sgs_label_box_css_rule() paints it onto $root_sel directly, which
// the text-gradient clip above (background-clip:text) would overwrite/clip.
// Background paint is emitted separately below on a `::after` layer instead.
$box_css = sgs_label_box_css_rule(
	array(
		'padding'       => $padding_obj,
		'paddingTablet' => $padding_tablet_obj,
		'paddingMobile' => $padding_mobile_obj,
		'radius'        => '',
		'display'       => $label_display,
		'fullWidth'     => $label_fullwidth,
	),
	$root_sel
);
if ( '' !== $box_css ) {
	$scoped_css[] = $box_css;
}

// --- Block background — painted on a `::after` layer, never the root
// itself (this block has no hover state). See sgs_block_background_layer_css().
// backgroundColourGradient (colour-conformance FILL closeout, 2026-09-06) —
// the mechanism already supported a gradient arg; only the attribute was
// missing. ---
$background_layer_css = sgs_block_background_layer_css(
	$root_sel,
	sgs_background_paint_decl( $background_colour, (string) ( $attributes['backgroundColourGradient'] ?? '' ) )
);
if ( '' !== $background_layer_css ) {
	$scoped_css[] = $background_layer_css;
}

// --- Leading dot — a decorative `::before` on the root (an empty `content`, so it
// adds nothing to the label's accessible text). It sits inline before the text,
// centred on the line box (half the line height minus its own), whatever the face or
// the display model above.
// The dot's own background is not clipped by a text gradient's `background-clip:text`
// on the root, and the block background stays on the `::after` layer. Size and gap
// read through sgs_css_length_value() (a bare number is a spacing preset slug); an
// empty value falls back to the block.json defaults (7px, 8px). An
// unset colour follows the text colour. ---
if ( ! empty( $attributes['dot'] ) ) {
	$dot_gap   = sgs_css_length_value( (string) ( $attributes['dotGap'] ?? '' ) );
	$dot_paint = sgs_background_paint_decl(
		(string) ( $attributes['dotColour'] ?? '' ),
		(string) ( $attributes['dotColourGradient'] ?? '' )
	);
	$dot_gap   = '' !== $dot_gap ? $dot_gap : '8px';
	$dot_paint = '' !== $dot_paint ? $dot_paint : 'background-color:currentColor';
	if ( 'line' === ( $attributes['markerShape'] ?? 'dot' ) ) {
		$line_length    = sgs_css_length_value( (string) ( $attributes['lineLength'] ?? '' ) );
		$line_thickness = sgs_css_length_value( (string) ( $attributes['lineThickness'] ?? '' ) );
		$line_length    = '' !== $line_length ? $line_length : '28px';
		$line_thickness = '' !== $line_thickness ? $line_thickness : '2px';
		// The line's corners go through the shared border assembler (a radius only: the line has no border). Unset prints a
		// square line, as before; a tier object rounds it per corner and per device.
		$line_corners     = sgs_border_element_decls(
			$attributes,
			'line',
			$root_sel . '::before',
			array( 'radius' => 'lineRadius' )
		);
		$line_radius_base = array() !== $line_corners['base'] ? $line_corners['base'] : array( 'border-radius:0' );
		$marker_width     = $line_length;
		$scoped_css[]     = "{$root_sel}::before{content:\"\";display:inline-block;flex-shrink:0;width:{$line_length};height:{$line_thickness};" . implode( ';', $line_radius_base ) . ";vertical-align:top;margin-block-start:calc((1lh - {$line_thickness}) / 2);margin-inline-end:{$dot_gap};{$dot_paint};}";
		$scoped_css[]     = sgs_emit_tier_decls(
			$root_sel . '::before',
			array(
				'tablet' => $line_corners['tablet'],
				'mobile' => $line_corners['mobile'],
			)
		);
	} else {
		$dot_size = sgs_css_length_value( (string) ( $attributes['dotSize'] ?? '' ) );
		// markerShape icon: the Lucide icon is a mask on the same `::before` box, so the dot paint
		// (colour, gradient or the text colour) shows through the icon's strokes. An unknown or
		// empty slug keeps the round dot.
		$marker_icon_svg = '';
		if ( 'icon' === ( $attributes['markerShape'] ?? 'dot' ) ) {
			require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
			$marker_icon_svg = sgs_get_lucide_icon( sanitize_key( (string) ( $attributes['markerIcon'] ?? '' ) ) );
		}
		if ( '' !== $marker_icon_svg ) {
			$marker_icon_svg = (string) preg_replace( '/<!--.*?-->/s', '', $marker_icon_svg );
			$marker_icon_svg = str_replace( 'stroke="currentColor"', 'stroke="black"', $marker_icon_svg );
			$marker_icon_svg = (string) preg_replace( '/>\s+</', '><', trim( $marker_icon_svg ) );
			$marker_mask     = 'url("data:image/svg+xml,' . rawurlencode( $marker_icon_svg ) . '") center/contain no-repeat';
			$dot_size        = '' !== $dot_size ? $dot_size : '16px';
			$marker_width    = $dot_size;
			$scoped_css[]    = "{$root_sel}::before{content:\"\";display:inline-block;flex-shrink:0;width:{$dot_size};height:{$dot_size};vertical-align:top;margin-block-start:calc((1lh - {$dot_size}) / 2);margin-inline-end:{$dot_gap};{$dot_paint};-webkit-mask:{$marker_mask};mask:{$marker_mask};}";
		} else {
			$dot_size     = '' !== $dot_size ? $dot_size : '7px';
			$marker_width = $dot_size;
			$scoped_css[] = "{$root_sel}::before{content:\"\";display:inline-block;flex-shrink:0;width:{$dot_size};height:{$dot_size};border-radius:50%;vertical-align:top;margin-block-start:calc((1lh - {$dot_size}) / 2);margin-inline-end:{$dot_gap};{$dot_paint};}";
		}
	}
	// The words' box takes what the marker and its gap leave, so wrapped lines start level with the first. The half
	// pixel keeps sub-pixel rounding from wrapping words that fit on one line.
	$scoped_css[] = "{$root_sel}>.sgs-label__words{max-width:calc(100% - {$marker_width} - {$dot_gap} + 0.5px);}";
}

$border_base = $border_parts['base'];
if ( $has_end_shape ) {
	if ( array() !== $border_base ) {
		$border_base[] = 'border-color:transparent';
	}
	$shape_root = array( 'background-color:transparent', 'position:relative', 'isolation:isolate' );
	if ( $has_style_variant && false === strpos( $extra_classes, 'is-style-pill-fill' ) && false === strpos( $extra_classes, 'is-style-pill-wrap' ) ) {
		$shape_root[] = 'display:inline-block';
	}
	$border_base = array_merge( $shape_root, $border_base );
}
if ( array() !== $border_base ) {
	$scoped_css[] = $root_sel . '{' . implode( ';', $border_base ) . ';}';
}
if ( array() !== array_merge( $border_parts['tablet'], $border_radius_decls['tablet'] ) ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => array_merge( $border_parts['tablet'], $border_radius_decls['tablet'] ) ) );
}
if ( array() !== array_merge( $border_parts['mobile'], $border_radius_decls['mobile'] ) ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => array_merge( $border_parts['mobile'], $border_radius_decls['mobile'] ) ) );
}
foreach ( $border_parts['rules'] as $border_rule ) {
	$scoped_css[] = $border_rule;
}
if ( $border_parts['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border_parts['hover'] ), ':focus-within' );
}

// The shaped layer: the root's border (width and style from the assembler, colour from its
// resolved paint) and the cut. The tablet and mobile widths move the layer with the root.
if ( $has_end_shape ) {
	$scoped_css[] = "{$root_sel}::after{" . sgs_end_shape_layer_decls( $end_ends, $border_parts['base'], $border_parts['facts']['paint'] ) . '}';
	foreach ( array( 'tablet', 'mobile' ) as $layer_tier ) {
		if ( array() !== $border_parts[ $layer_tier ] ) {
			$scoped_css[] = SGS_Breakpoints::media( $layer_tier ) . "{{$root_sel}::after{" . sgs_end_shape_border_box_decls( $end_ends, $border_parts[ $layer_tier ], '' ) . '}}';
		}
	}
}

// --- Responsive MARGIN tiers — box objects, scoped @media on the SAME selector
// (contract §B2: tablet max-width:1023.98px, mobile max-width:767.98px). Margin tiers
// are never gated. (Padding tiers are handled inside the box helper above.) ---
$margin_tab_val = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );
if ( null !== $margin_tab_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'tablet' ) . '{' . "{$root_sel}{{$margin_tab_val};}}";
}
if ( null !== $margin_mob_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'mobile' ) . '{' . "{$root_sel}{{$margin_mob_val};}}";
}

// --- WP colour support (skip-serialised) — custom hex/rgb emitted scoped via
// the style engine; preset SLUGS get the standard has-* classes re-added
// manually in step 5. ---

$color_args = array();
if ( '' !== $style_color_text ) {
	$color_args['text'] = $style_color_text;
}
if ( '' !== $style_color_bg ) {
	$color_args['background'] = $style_color_bg;
}
if ( ! empty( $color_args ) ) {
	$color_scoped_styles = wp_style_engine_get_styles(
		array( 'color' => $color_args ),
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $color_scoped_styles['css'] ) ) {
		$scoped_css[] = $color_scoped_styles['css'];
	}
}

// ---------------------------------------------------------------------------
// 5. Build the root element's classes + attributes.
//
// uid is a CLASS (not an id) — matches the sgs/heading/sgs/container scoped
// pattern. is-style-* / align* classes are merged in automatically by
// get_block_wrapper_attributes() via the block's className attribute. NO
// 'style' key is passed — the root carries ZERO inline property declarations
// (contract §A); every declaration lives in the scoped <style> above.
// ---------------------------------------------------------------------------

$root_classes = array( 'wp-block-sgs-label', $uid );
if ( $has_end_shape ) {
	$root_classes[] = 'has-end-shape';
}

// Preset TEXT colour slug re-adds the standard has-* class (it sets colour
// from the theme palette). The background preset slug does NOT get its
// native class here — it was folded into $background_colour above and
// paints through the `::after` background layer instead (see that fold's
// comment).
if ( '' !== $preset_text_slug ) {
	$root_classes[] = 'has-text-color';
	$root_classes[] = 'has-' . $preset_text_slug . '-color';
}

$wrapper_args = array( 'class' => implode( ' ', $root_classes ) );

// The shop's line beside its heading (Shop heading settings): on a shop listing it shows the words saved for the chosen
// filter, and is a router region so a filter that navigates without a reload replaces it.
if ( ! empty( $attributes['sgsShopLineFilters'] ) ) {
	require_once dirname( __DIR__, 3 ) . '/includes/woocommerce/shop-settings/heading.php';
	$sgs_shop_line_words = \SGS\Blocks\sgs_shop_line( $attributes );
	if ( null !== $sgs_shop_line_words ) {
		$wrapper_args['data-wp-interactive']   = 'sgs/shop-heading';
		$wrapper_args['data-wp-router-region'] = 'sgs-shop-line-' . $uid;
		$text                                  = '' === $sgs_shop_line_words ? $text : esc_html( $sgs_shop_line_words );
	}
}

$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

// A marked label holds its words in one element beside the marker.
$words = sgs_rich_text_kses( $text );
if ( ! empty( $attributes['dot'] ) && '' !== $words ) {
	$words = '<span class="sgs-label__words">' . $words . '</span>';
}

if ( $scoped_css ) :
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving
	// CSS combinators like `>` intact (contract §D). Every value reaching
	// $scoped_css is pre-sanitised (the box helper's length/keyword sanitisers / sgs_css_keyword_sanitise() /
	// allowlists / floatval / wp_style_engine_get_styles / sgs_colour_value),
	// so no un-sanitised value survives here.
	?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> ?></style>
<?php endif; ?>
<?php
printf(
	'<%1$s %2$s>%3$s</%1$s>',
	tag_escape( $tag_name ),
	$wrapper_attrs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$words // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- kses'd rich text in a fixed span.
);
