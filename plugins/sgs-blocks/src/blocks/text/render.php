<?php
/**
 * Server-side render for sgs/text.
 *
 * Single-element body-text block. Box-object interface contract
 * (.claude/plans/2026-07-09-box-object-interface-contract.md), mirroring
 * sgs/button: base padding/margin/border-radius route to WP-native
 * style.spacing.* / style.border.radius (skipSerialization — never
 * auto-inlined); border-width is an SGS custom object attr `borderWidth`
 * (base only, no tiers). NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * Tablet/mobile margin/padding overrides stay flat per-side attrs for this block (contract exception: base only migrates
 * to the object model; the tiers were not merged).
 *
 * Responsive per-viewport overrides are emitted as a scoped <style> block
 * using the block anchor id (or a generated unique id) so multiple instances
 * on the same page never collide.
 *
 * The block registers no WordPress block styles (Spec 32 and Spec 35A Part G reject them); look and feel come from its own inspector controls.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — block is leaf-level).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// [D-tier-object-render-fix 2026-09-06]
// Group 1 folded padding/margin into owned tier-object attrs
// {desktop,tablet,mobile}, but this block's own scoped CSS below still
// reads the pre-migration flat shape (a plain box for the base value,
// plus four separate flat attrs for the tablet/mobile overrides --
// block.json no longer declares any of those four). Normalise once,
// into fresh locals only -- every literal reference below has been
// redirected to these instead of writing back into $attributes.
// Fixed 2026-09-06: sgs_responsive_normalise_object() lives in
// helpers-responsive.php, which this file's own render-helpers.php
// require below WOULD load -- but too late, since these two calls run
// before that require executes. A block whose render.php is the first
// SGS block PHP to run in a request (nav-menu in the site header, on
// every page) fatals with "Call to undefined function" before any
// other block's render.php has had a chance to load it. Requiring the
// defining file directly, here, removes the load-order dependency.
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-shared-rules.php';

// ---------------------------------------------------------------------------
// 1. Extract attributes with safe defaults.
// ---------------------------------------------------------------------------

$text = isset( $attributes['text'] ) ? (string) $attributes['text'] : '';
// sgs/text always renders a <p>; the converter never emits an HTML-tag
// chooser attr for this block.
$tag_name    = 'p';
$text_colour = $attributes['textColour'] ?? '';
// D636 — sibling-attribute shape, mirrors sgs/container's shipped
// backgroundOverlayColour/overlayGradient.
$text_colour_gradient = $attributes['textColourGradient'] ?? '';
// fontSize / lineHeight / letterSpacing / fontWeight / fontStyle /
// textDecoration / textTransform / fontFamily / textAlign are all emitted via
// the shared sgs_typography_css_rule() helper below (step 6, D971/D972
// full-replacement track) — no local variables needed for them any more.

// Box-object interface contract §B (100% box-group): base padding/margin route
// to WP-native style.spacing (read in step 6). Tablet/mobile tiers are the SGS
// OBJECT attrs paddingTablet/paddingMobile/marginTablet/marginMobile
// { top, right, bottom, left } (a missing key = that side unset). The unit is
// carried inline in each value string, so no {family}Unit companion exists.
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

$drop_cap            = ! empty( $attributes['dropCap'] );
$first_letter_colour = $attributes['firstLetterColour'] ?? '';
// D636 — sibling-attribute shape, see $text_colour_gradient above.
$first_letter_colour_gradient = $attributes['firstLetterColourGradient'] ?? '';
$first_letter_font_size       = isset( $attributes['firstLetterFontSize'] ) ? $attributes['firstLetterFontSize'] : null;
$first_letter_font_size_unit  = $attributes['firstLetterFontSizeUnit'] ?? 'em';
$first_letter_font_weight     = sgs_font_weight_value( $attributes['firstLetterFontWeight'] ?? '' );

// --- New peer-parity attrs ---

// Background.
$background_colour          = $attributes['backgroundColour'] ?? '';
$background_colour_gradient = $attributes['backgroundColourGradient'] ?? '';

// Box-object interface contract §1/§2: a CSS-length sanitiser for object-attr
// side/corner values — strips everything except digits, dot, %, and unit
// letters so a value can never break out of its declaration. Mirrors
// sgs/button/sgs/container's wrapper sanitiser.
// CSS keyword sanitiser — for free-text attrs concatenated into raw CSS
// declarations (border-style / font-style / text-transform / text-decoration).
// Strips everything except letters + hyphen, so ;{}():digits can never break
// out of the declaration into a new CSS rule.
// Box shadow — preset slug, or a raw shape built by ShadowControl (offset/
// blur/spread). sgs_shadow_decls() (Wave A1 ShadowControl redesign,
// 2026-09-07) composes shape+colour for BOTH states into declaration arrays,
// so a client-built custom shadow shape renders correctly instead of being
// mangled by sanitize_html_class() into a broken CSS custom-property reference.
$box_shadow_decls = sgs_shadow_decls(
	$attributes,
	array(
		'base'         => 'boxShadow',
		'colour'       => 'boxShadowColour',
		'hover'        => 'boxShadowHover',
		'hover_colour' => 'boxShadowColourHover',
	),
	$block->name ?? ''
);

// Hover state.
$hover_colour = $attributes['textColourHover'] ?? '';
// D636 — sibling-attribute shape, see $text_colour_gradient above.
$hover_colour_gradient     = $attributes['textColourHoverGradient'] ?? '';
$hover_background          = $attributes['backgroundColourHover'] ?? '';
$hover_background_gradient = $attributes['backgroundColourHoverGradient'] ?? '';

// Inherit-style escape hatch.
$inherit_style = ! empty( $attributes['inheritStyle'] );

// Colour hover transition: fixed timing. Scale, opacity and timed hover motion belong to the sgsMotion hover state.
$transition_duration = 300;
$transition_easing   = 'ease';

// ---------------------------------------------------------------------------
// 2. Soft-fail: nothing to render if the text holds no words and no picture or icon.
// ---------------------------------------------------------------------------

if ( ! sgs_rich_text_has_content( $text ) ) {
	return;
}

// ---------------------------------------------------------------------------
// 4. NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// When inheritStyle is true, suppress
// all block-default styles and emit only the wrapper element — the theme/
// parent cascade takes over.
// ---------------------------------------------------------------------------

// Early-return path for inheritStyle — emit a bare element with class only.
if ( $inherit_style ) {
	$anchor = $attributes['anchor'] ?? '';
	// Hash-based id (stable across fragment-cached renders).
	$uid          = $anchor ? esc_attr( $anchor ) : 'sgs-text-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
	$wrapper_args = array( 'class' => 'wp-block-sgs-text' );
	if ( $anchor ) {
		$wrapper_args['id'] = $uid;
	}
	$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );
	printf(
		'<%1$s %2$s>%3$s</%1$s>',
		tag_escape( $tag_name ),
		$wrapper_attrs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		sgs_rich_text_kses( $text, true, 'body' )
	);
	return;
}

// Auto-centring ancestor gate (2026-09-10 fix — see the maxWidth block below
// for the full defect writeup). Wrapped in function_exists() because
// render.php runs once PER sgs/text INSTANCE on a page — a bare top-level
// `function` declaration fatals with "cannot redeclare" the second time this
// file is included (the exact class of bug this codebase already tracks: no
// top-level function in a per-render render.php).
if ( ! function_exists( 'sgs_text_nearest_ancestor_establishes_own_alignment' ) ) {
	/**
	 * True when the nearest ancestor WP_Block already controls its children's
	 * horizontal position via its own flex/grid/stack layout (the same
	 * 'layout' attribute contract shared by sgs/container, sgs/hero,
	 * sgs/multi-button, sgs/feature-grid, sgs/card-grid —
	 * D152's composite wrapper rule) — i.e. pairing a maxWidth child with
	 * margin-inline:auto there would FIGHT that machinery rather than
	 * respect it. False (including "no ancestor found") means the ancestor
	 * is plain block-flow, where the traditional auto-centring pairing is
	 * correct.
	 *
	 * Sgs/text has no ancestor providing block context for this (sgs/container
	 * only provides gridItem* keys; sgs/hero provides none at all — wiring a
	 * new context channel would mean editing those blocks' own block.json,
	 * out of this fix's scope), so the ancestor is read off the PHP call
	 * stack instead: WP_Block::render() (wp-includes/class-wp-block.php)
	 * calls `$inner_block->render()` directly from within its OWN render()
	 * method, so every ancestor's WP_Block instance is a real, present frame
	 * at the moment this file runs. The first WP_Block::render() frame found
	 * is this block's own (sgs/text); the next one is the immediate parent.
	 *
	 * @return bool
	 */
	function sgs_text_nearest_ancestor_establishes_own_alignment() {
		if ( ! function_exists( 'debug_backtrace' ) ) {
			return false;
		}
		$trace           = debug_backtrace( DEBUG_BACKTRACE_PROVIDE_OBJECT, 40 ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_debug_backtrace -- reading the WP_Block ancestor chain already on the stack, not a debugging leftover.
		$self_frame_seen = false;
		foreach ( $trace as $frame ) {
			if ( ! isset( $frame['class'], $frame['function'], $frame['object'] ) ) {
				continue;
			}
			if ( 'WP_Block' !== $frame['class'] || 'render' !== $frame['function'] ) {
				continue;
			}
			if ( ! $self_frame_seen ) {
				$self_frame_seen = true;
				continue;
			}
			$ancestor = $frame['object'];
			// sgs/hero's content column (.sgs-hero__content) is a flex column
			// whatever its `layout` attribute says (default ''), so it always
			// positions its children itself.
			if ( isset( $ancestor->name ) && 'sgs/hero' === $ancestor->name ) {
				return true;
			}
			$ancestor_layout = isset( $ancestor->attributes['layout'] ) ? (string) $ancestor->attributes['layout'] : '';
			return in_array( $ancestor_layout, array( 'flex', 'grid', 'stack' ), true );
		}
		return false;
	}
}

// Non-responsive base declarations — id-scoped external CSS (step 6), NOT
// inline (Spec 32 FR-32-1). font-size / line-height / letter-spacing are
// handled separately below (they have tablet/mobile tiers — Pattern A).
$base_decls = array();

// D636 — sibling gradient attribute wins when set+valid.
$text_colour_effective = sgs_resolve_text_colour_or_gradient( $text_colour, $text_colour_gradient );
if ( '' !== $text_colour_effective ) {
	$text_colour_decl = sgs_text_colour_decl( $text_colour_effective );
	if ( '' !== $text_colour_decl ) {
		$base_decls[] = $text_colour_decl;
	}
}

// Block-background paint is NOT joined into $base_decls (the root element) —
// a text gradient on this same element (sgs_text_colour_decl() above) uses
// background-clip:text, which would overwrite (same background-image
// property) or clip (same box) a background painted directly on the root.
// It is emitted on a `::after` pseudo-element layer instead, in step 6b
// below — see sgs_block_background_layer_css() in helpers-tokens.php.

// font-weight/font-style/text-decoration/text-transform/font-family/
// text-align now emitted via sgs_typography_css_rule() below (step 6,
// D971/D972 full-replacement track), not here.

// Max width prints per device through the shared responsive emitter in step 6;
// the auto-centring pair follows any device holding a safe max width.
$has_max_width = false;
// Where the width-capped box sits per device: left (0 auto), centre (auto), right (auto 0).
$max_width_align_tiers = sgs_responsive_normalise_object( $attributes['maxWidthAlign'] ?? null );
$max_width_align_map   = array(
	'left'   => '0 auto',
	'centre' => 'auto',
	'right'  => 'auto 0',
);
$max_width_align_desktop = ( is_string( $max_width_align_tiers['desktop'] ?? null ) && isset( $max_width_align_map[ $max_width_align_tiers['desktop'] ] ) ) ? $max_width_align_tiers['desktop'] : '';
foreach ( sgs_responsive_normalise_object( $attributes['maxWidth'] ?? null ) as $max_width_value ) {
	if ( null !== $max_width_value && '' !== sgs_css_length_value( (string) $max_width_value ) ) {
		$has_max_width = true;
	}
}
if ( $has_max_width ) {
	// Pair with auto-centring (2026-09-08 fix) — mirrors sgs/quote's identical
	// maxWidth pattern (render.php ~line 414-415) and every other block that
	// emits a bare max-width in this codebase (before-after, option-picker,
	// testimonial all pair it the same way; a repo-wide grep confirmed
	// sgs/text was the one outlier). text-align alone centres the TEXT inside
	// the box; it does not move the box itself within its parent — without
	// this, a maxWidth-constrained text block sits flush left in any wider
	// parent, exactly the "text is centred, the block isn't" defect this fix
	// closes.
	//
	// 2026-09-10 regression fix: that blanket pairing assumed every parent is
	// plain block-flow (true for quote/testimonial/before-after/option-picker,
	// each a standalone top-level composite). sgs/text is a generic leaf used
	// EVERYWHERE, including inside a flex/grid ancestor that already controls
	// its children's horizontal position (e.g. sgs/hero's split content
	// column — display:flex, flex-direction:column, align-items:stretch under
	// its LEFT-aligned variant). There, margin-inline:auto FIGHTS the
	// ancestor's own alignment instead of respecting it: the hero's
	// sub-headline was pulled centre when the draft's own CSS never declared
	// a centring margin for it at all, and sat flush left. Gate the pairing on
	// whether the nearest ancestor already establishes flex/grid/stack for its
	// children — skip auto-centring there; keep it for a plain block-flow
	// ancestor (or none at all), which is exactly the quote/testimonial/
	// before-after/option-picker shape this pairing was built for.
	// An explicit desktop `maxWidthAlign` prints through the responsive emitter below; the
	// auto-centring default stands only where no desktop position is chosen.
	if ( '' === $max_width_align_desktop && ! sgs_text_nearest_ancestor_establishes_own_alignment() ) {
		$base_decls[] = 'margin-inline:auto';
	}
}

// Box shadow — preset slug OR a raw ShadowControl-built shape, composed with
// its sibling colour attr. sanitize_html_class() previously mangled a raw
// custom shape (e.g. "0px 4px 12px 0px") into a broken preset-var reference —
// sgs_shadow_value_composed() (helpers-tokens.php) handles both cases
// correctly, mirroring sgs/quote's render.php.
if ( $box_shadow_decls['normal'] ) {
	$base_decls = array_merge( $base_decls, $box_shadow_decls['normal'] );
}

// ---------------------------------------------------------------------------
// 5. Unique id for scoped CSS.
// ---------------------------------------------------------------------------

$anchor = $attributes['anchor'] ?? '';
if ( ! $anchor ) {
	// Content-derived hash —
	// stable across fragment-cached renders. Same attrs → same id on every request.
	$anchor = 'sgs-text-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
}
// D303: scope per-instance CSS at CLASS level (`.wp-block-sgs-text.{anchor}` = 0,2,0),
// never an ID, so the sgsCustomCss residual (0,2,0, appended last) can override it by
// source order. The anchor token is also added as a CLASS on the wrapper (below) so
// this selector matches; the id="…" is kept for operator anchors / linking.
$scope = '.wp-block-sgs-text.' . esc_attr( $anchor );

// Border (width, style, colour, hover, gradient ring, radius at three tiers)
// through the shared assembler. A width with no colour paints currentColor; a
// gradient ring with no width is 2px.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$scope,
	array(
		'colour'         => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
		'colour_default' => 'currentColor',
		'ring_width'     => '2px',
	)
);
$base_decls = array_merge( $base_decls, $border['base'] );

// ---------------------------------------------------------------------------
// 6. Responsive scoped <style> block.
// Uses block anchor or a generated unique id to scope overrides so multiple
// instances on the same page never collide.
// ---------------------------------------------------------------------------

// Typography — root prefix '', shared TypographyControls/sgs_typography_css_rule()
// mechanism (D971/D972 full-replacement track). Covers fontSize (numeric
// tiered OR a theme preset-slug string in the desktop tier — the helper's
// font-size transform resolves a slug via sgs_font_size_value() exactly as
// the old hand-rolled preset-slug branch here did, closing the D569/D570/
// D574 bug class the same way) + lineHeight/letterSpacing (tiered) plus
// fontWeight/fontStyle/textDecoration/textTransform/fontFamily/textAlign
// (base-only, moved here from step 4's $base_decls above).
// The 4th argument is the ADJACENT-SIBLING selector that `textIndent` alone is
// emitted against, mirroring core/paragraph's own
// `selectors.typography.textIndent` = ".wp-block-paragraph + .wp-block-paragraph"
// (indent every paragraph AFTER the first — the typographic convention).
//
// LEFT side is the block's SHARED class, RIGHT side is this instance's scope.
// It cannot be "{$scope} + {$scope}": $scope carries this instance's uid, and
// two sibling blocks always have different uids, so that compound would match
// nothing at all. `.wp-block-sgs-text + .wp-block-sgs-text.{uid}` reads as
// "this instance, when it directly follows another sgs/text" — which is the
// semantic core implements, kept instance-scoped.
$css_base_and_tiers = sgs_typography_css_rule(
	$attributes,
	'',
	$scope,
	'.wp-block-sgs-text + ' . $scope,
	false,
	false,
	sgs_object_attr_keys( $block )
);

// Two-state link colour (Task 3, 2026-09-07) — the body RichText permits
// `core/link`, so a linked selection needs its own colour.
$css_base_and_tiers .= sgs_link_colour_css( $attributes, '', $scope );
$css_base_and_tiers .= sgs_link_underline_css( $attributes, '', $scope );
$css_base_and_tiers .= sgs_link_weight_css( $attributes, 'linkFontWeight', $scope );

// All other non-responsive declarations (colour, font, border, box-shadow,
// width) — one scoped rule, never inline (Spec 32 FR-32-1 / step 4).
$css_base_decls = $base_decls ? $scope . '{' . implode( ';', $base_decls ) . ';}' : '';
// D636 — old-browser fallback for a gradient textColour; a no-op
// (returns '') when $text_colour was a flat colour.
$css_base_decls .= sgs_text_colour_gradient_fallback_rule( $scope, $text_colour_effective );

// Border rules: the gradient ring and the explicit `none` override.
$css_base_decls .= implode( '', $border['rules'] );

// Block background — painted on a `::after` layer, never the root itself. A
// text gradient on this same element (sgs_text_colour_decl() above) uses
// background-clip:text, which would overwrite/clip a background painted
// directly on the root. See sgs_block_background_layer_css().
$background_layer_hover_decl = sgs_background_paint_decl( $hover_background, $hover_background_gradient );
$background_layer_css        = sgs_block_background_layer_css(
	$scope,
	sgs_background_paint_decl( $background_colour, $background_colour_gradient ),
	$background_layer_hover_decl
);
if ( '' !== $background_layer_css ) {
	$css_base_decls .= $background_layer_css;
	// Keep the ::after layer's own background transition in step with the
	// root's hover transition (built further below) when a hover BACKGROUND
	// is actually set — $has_hover itself is computed later in this file, so
	// checked directly here rather than relying on it out of order.
	if ( '' !== $background_layer_hover_decl ) {
		$css_base_decls .= $scope . '::after{transition:background-color ' . $transition_duration . 'ms ' . $transition_easing . ',background-image ' . $transition_duration . 'ms ' . $transition_easing . ';}';
	}
}

// Base padding/margin/border-radius — Box-object interface contract (b): the
// block declares __experimentalSkipSerialization on spacing + border.radius
// supports, so WP does NOT auto-inline these; $attributes['style'] is still
// populated, so emit as ONE scoped rule via wp_style_engine_get_styles() (the
// stable core API WP core itself uses for `layout` support) — mirrors
// sgs/button's/sgs/container's wrapper pattern exactly.
$css_base_spacing_radius = '';

$base_spacing_padding = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_spacing_padding[ $spacing_side ] = $spacing_value;
		}
	}
}
$base_spacing_margin = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_spacing_margin[ $spacing_side ] = $spacing_value;
		}
	}
}

$base_style_engine_args = array();
if ( ! empty( $base_spacing_padding ) || ! empty( $base_spacing_margin ) ) {
	$base_style_engine_args['spacing'] = array();
	if ( ! empty( $base_spacing_padding ) ) {
		$base_style_engine_args['spacing']['padding'] = $base_spacing_padding;
	}
	if ( ! empty( $base_spacing_margin ) ) {
		$base_style_engine_args['spacing']['margin'] = $base_spacing_margin;
	}
}
if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $scope )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$css_base_spacing_radius = $base_scoped_styles['css'];
	}
}

// Margin/padding/radius tablet+mobile overrides — Box-object interface contract §B:
// each tier is the SGS OBJECT attr ({ top, right, bottom, left } sides, or
// { topLeft, topRight, bottomRight, bottomLeft } corners; base is already
// handled by the Style Engine call above). Only the sides and corners set at a
// tier are printed, as longhands, in a scoped @media rule on the SAME #{uid}
// selector, so an unset one keeps the wider tier's value and plain source-order
// cascade lets the narrower device tier win. Device-tier breakpoints are 1023/767 (§B2 —
// the 768/1024 standard), NOT arbitrary visual breakpoints.
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );

$tablet_box_decls = array();
if ( null !== $margin_tab_val ) {
	$tablet_box_decls[] = "{$margin_tab_val}";
}
if ( null !== $padding_tab_val ) {
	$tablet_box_decls[] = "{$padding_tab_val}";
}
$tablet_box_decls = array_merge( $tablet_box_decls, $border['tablet'] );
$css_tablet_box = $tablet_box_decls
	? sgs_emit_tier_decls( $scope, array( 'tablet' => $tablet_box_decls ) )
	: '';

$mobile_box_decls = array();
if ( null !== $margin_mob_val ) {
	$mobile_box_decls[] = "{$margin_mob_val}";
}
if ( null !== $padding_mob_val ) {
	$mobile_box_decls[] = "{$padding_mob_val}";
}
$mobile_box_decls = array_merge( $mobile_box_decls, $border['mobile'] );
$css_mobile_box = $mobile_box_decls
	? sgs_emit_tier_decls( $scope, array( 'mobile' => $mobile_box_decls ) )
	: '';

// Drop-cap ::first-letter CSS (scoped to instance id).
$css_drop_cap = '';
if ( $drop_cap ) {
	$fl_decls = array(
		'float:left',
		'font-size:' . ( null !== $first_letter_font_size ? floatval( $first_letter_font_size ) . esc_attr( $first_letter_font_size_unit ) : '3em' ),
		'line-height:0.8',
		'margin-right:0.1em',
		'margin-top:0.05em',
	);
	if ( $first_letter_font_weight ) {
		$fl_decls[] = 'font-weight:' . $first_letter_font_weight;
	}
	// D636 — sibling gradient attribute wins when set+valid.
	$first_letter_colour_effective = sgs_resolve_text_colour_or_gradient( $first_letter_colour, $first_letter_colour_gradient );
	if ( '' !== $first_letter_colour_effective ) {
		$first_letter_colour_decl = sgs_text_colour_decl( $first_letter_colour_effective );
		if ( '' !== $first_letter_colour_decl ) {
			$fl_decls[] = $first_letter_colour_decl;
		}
	}
	$css_drop_cap  = $scope . '::first-letter{' . implode( ';', $fl_decls ) . '}';
	$css_drop_cap .= sgs_text_colour_gradient_fallback_rule( $scope . '::first-letter', $first_letter_colour_effective );
	// The drop cap's own family, line height, spacing and case; its size and weight are printed above.
	$css_drop_cap .= sgs_typography_css_rule( $attributes, 'firstLetter', $scope . '::first-letter', '', false, false, sgs_object_attr_keys( 'sgs/text' ), array(), array( 'FontFamily', 'LineHeight', 'LetterSpacing', 'TextTransform' ) );
}

// Hover state scoped CSS.
// Uses focus-visible alongside :hover to satisfy WCAG 2.2 AA
// keyboard-navigation parity (change is not colour-only — scale + shadow
// provide additional non-colour cue).
$css_hover = '';
// No hover look: no shared class and no shared rule.
$text_hover_shared = array(
	'class' => '',
	'css'   => '',
);
// D636 — sibling gradient attribute wins when set+valid; the OR'd
// gradient siblings here keep $has_hover true when only a gradient is set.
$hover_colour_effective    = sgs_resolve_text_colour_or_gradient( $hover_colour, $hover_colour_gradient );
$first_letter_colour_hover = (string) ( $attributes['firstLetterColourHover'] ?? '' );
$has_hover                 = ( '' !== $hover_colour_effective || $hover_background || $hover_background_gradient || $box_shadow_decls['hover'] || '' !== $first_letter_colour_hover || $border['hover'] );
if ( $has_hover ) {
	$hover_decls = array();

	if ( '' !== $hover_colour_effective ) {
		$hover_colour_decl = sgs_text_colour_decl( $hover_colour_effective );
		if ( '' !== $hover_colour_decl ) {
			$hover_decls[] = $hover_colour_decl;
		}
	}
	// Hover background paint is NOT joined into $hover_decls (the root element)
	// — it is emitted on the `::after` background layer instead, in step 6b.
	if ( $box_shadow_decls['hover'] ) {
		$hover_decls = array_merge( $hover_decls, $box_shadow_decls['hover'] );
	}
	$hover_decls = array_merge( $hover_decls, $border['hover'] );

	if ( $hover_decls || '' !== $first_letter_colour_hover ) {
		// The hover look (transition, hover and focus colour, drop cap hover, reduced motion) is the same text for every text
		// block with the same hover settings, so it prints once under a class they share (helpers-shared-rules.php) and the
		// block's own class keeps only what is its own.
		$text_hover_shared = sgs_shared_rules(
			'sgs-text-hover',
			static function ( string $shared_class ) use ( $hover_decls, $hover_colour_effective, $first_letter_colour_hover, $transition_duration, $transition_easing ): string {
				$hover_scope = '.wp-block-sgs-text.' . $shared_class;
				// Operator-supplied duration + easing replace the hardcoded 200ms/ease.
				$css = $hover_scope . '{transition:color ' . $transition_duration . 'ms ' . $transition_easing . ',background-color ' . $transition_duration . 'ms ' . $transition_easing . ',box-shadow ' . $transition_duration . 'ms ' . $transition_easing . ';}';
				if ( $hover_decls ) {
					$css .= sgs_hover_state_rules( $hover_scope, implode( ';', $hover_decls ), ':focus-visible' );
					$css .= sgs_hover_media_wrap(
						sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $hover_scope . ':hover', $hover_colour_effective )
					) . sgs_text_colour_gradient_fallback_rule( $hover_scope . ':focus-visible', $hover_colour_effective );
				}

				// The drop cap's hover colour paints ::first-letter, matching where the RESTING
				// drop cap is emitted ($scope . '::first-letter' above). Appending it to the root
				// hover rule instead recolours the whole paragraph.
				// Both selectors are written out in full: a pseudo-element appended to an imploded
				// selector list attaches to the LAST selector only.
				if ( '' !== $first_letter_colour_hover ) {
					$css .= sgs_hover_state_rules( $hover_scope, 'color:' . sgs_colour_value( $first_letter_colour_hover ), ':focus-visible', '::first-letter' );
				}

				// Respect reduced-motion preference.
				return $css . '@media (prefers-reduced-motion:reduce){' . $hover_scope . '{transition:none !important;transform:none !important;}}';
			}
		);
		$css_hover = $text_hover_shared['css'];
	}
}

$css_widths = sgs_emit_responsive_css(
	$scope,
	array(
		array(
			'value' => $attributes['maxWidth'] ?? null,
			'css'   => 'max-width',
			'unit_default' => 'px',
		),
		array(
			'value' => $attributes['customWidth'] ?? null,
			'css'   => 'width',
			'unit_default' => 'px',
		),
	)
);
if ( $has_max_width ) {
	$css_widths .= sgs_emit_responsive_css(
		$scope,
		array(
			array(
				'value'     => $max_width_align_tiers,
				'css'       => 'margin-inline',
				'transform' => static function ( $raw ) use ( $max_width_align_map ) {
					return ( is_string( $raw ) && isset( $max_width_align_map[ $raw ] ) ) ? $max_width_align_map[ $raw ] : '';
				},
			),
		)
	);
}

$responsive_css = trim( $css_base_decls . $css_widths . $css_base_spacing_radius . $css_base_and_tiers . $css_tablet_box . $css_mobile_box . $css_drop_cap . $css_hover );

// ---------------------------------------------------------------------------
// 7. Assemble wrapper attributes.
// get_block_wrapper_attributes() merges className + custom anchor so WP
// adds the block class, any editor-assigned custom class, and the anchor id.
// No 'style' key is passed — Box-object interface contract (b) / Spec 32:
// every declaration above is emitted in the scoped <style> block, never
// inline on the element.
// ---------------------------------------------------------------------------

// D303: the anchor token is added as a CLASS so the class-scoped per-instance CSS
// selector (`.wp-block-sgs-text.{anchor}`, $scope above) matches; the id="…" is still
// written below for operator anchors / linking.
$wrapper_args = array( 'class' => 'wp-block-sgs-text ' . esc_attr( $anchor ) . ( '' !== ( $text_hover_shared['class'] ?? '' ) ? ' ' . $text_hover_shared['class'] : '' ) );
// The anchor token doubles as the scoping token: it is added as a CLASS above so
// $scope (`.wp-block-sgs-text.{anchor}`, D303) matches, and written as id="…" here
// for operator anchors and in-page linking. The generated hash uid therefore
// attaches too, not only an operator-set anchor.
if ( $anchor ) {
	$wrapper_args['id'] = esc_attr( $anchor );
}

$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

// ---------------------------------------------------------------------------
// 8. Output.
//
//
// wpautop() is hooked to 'the_content' filter (priority 10). Block render output
// does NOT pass through 'the_content' — WordPress calls render_block() before the
// filter chain, and render_block output is stitched back into the already-filtered
// post content string after wpautop has already run on the surrounding text nodes.
// Ref: wp-includes/class-wp-block.php render() → wp-includes/blocks.php
// do_blocks() → called by the 'the_content' filter at priority 9 (before wpautop
// at priority 10). The render_block output is therefore never double-wrapped.
//
// The one edge case is manual calls to apply_filters('the_content', $html) on
// content that already contains rendered block HTML with <p> tags. That scenario
// is outside normal WP page rendering and would be a bug in whatever code calls it.
// No defensive action needed here; document for future regression awareness.
// ---------------------------------------------------------------------------

if ( $responsive_css ) {
	echo sgs_style_tags( wp_strip_all_tags( $responsive_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
}

printf(
	'<%1$s %2$s>%3$s</%1$s>',
	tag_escape( $tag_name ),
	$wrapper_attrs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	sgs_rich_text_kses( $text, true, 'body' )
);
