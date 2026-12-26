<?php
/**
 * Server-side render for sgs/process-steps.
 *
 * Converts the block from static to dynamic so the converter pipeline's
 * self-closing block comments (`<!-- wp:sgs/process-steps {attrs} /-->`) produce
 * the expected DOM. Without this file the static save.js HTML never gets
 * rendered for cv2-emitted instances, so the `sgs-process-steps` root class
 * never reaches the deployed page — breaking pixel-diff selectors.
 *
 * Render is a faithful PHP port of save.js. Existing static instances on
 * already-published posts continue to round-trip via their stored save
 * HTML; only new (cv2-emitted) instances flow through this renderer.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * Hover COLOUR is emitted as a real scoped declaration by the shared
 * `sgs_emit_state_colour_css()`. The remaining custom properties here
 * (transition timing, hover scale/shadow) are still scoped values — a
 * `--var: value` is a value, not a declaration.
 *
 * BLOCK-PRIVATE, COMPOSITE-KEEPS-WRAPPER (contract §B3): this block never used
 * `SGS_Container_Wrapper` — it hand-rolls its own root `<div>` — and genuinely
 * wraps an ARRAY of step children (`supports.sgs.arrayContentLift`), so the
 * wrapper div is load-bearing and stays.
 *
 * BOX-GROUP (contract §B): root `padding`/`margin` → WP-native
 * `style.spacing.*` object (skip-serialised, emitted scoped) + SGS tier
 * object attrs `paddingTablet`/`paddingMobile`/`marginTablet`/`marginMobile`.
 * `borderRadius` stays WP-native `style.border.radius` (skip-serialised,
 * base only — this block never had a per-corner design, matches sgs/heading
 * + sgs/quote). `borderWidth` is a new SGS custom object attr `{top,right,
 * bottom,left}` (base only, no WP-native width support — matches
 * sgs/heading/sgs/quote exactly); `borderStyle`/`borderColour` are new SGS
 * scalar attrs. Per-step number/title/description colours stay scalar
 * (single-value families, contract §C) but move from inline `style="…"` to
 * scoped descendant rules.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused).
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
require_once dirname( __DIR__, 3 ) . '/includes/helpers-connector-line.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';

// ---------------------------------------------------------------------------
// 1. Security sanitisers (contract §D) — mirrors sgs/heading + sgs/quote.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 2. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$steps = isset( $attributes['steps'] ) && is_array( $attributes['steps'] ) ? $attributes['steps'] : array();
// Step-title heading level — an out-of-enum stored value is otherwise
// silently coerced to the block.json default (blockjson-enum-coerces-
// invalid-to-default), so it is validated here too (mirrors sgs/icon-list).
$allowed_heading_levels  = array( 'h2', 'h3', 'h4', 'h5', 'h6', 'p' );
$heading_level           = in_array( $attributes['headingLevel'] ?? '', $allowed_heading_levels, true )
	? $attributes['headingLevel']
	: 'h3';
// Layout — an out-of-enum stored value is otherwise silently coerced to the
// block.json default (blockjson-enum-coerces-invalid-to-default), so it is
// validated here too (mirrors headingLevel/borderStyle above/below).
$allowed_layouts = array( 'row', 'list' );
$layout           = in_array( $attributes['layout'] ?? '', $allowed_layouts, true )
	? $attributes['layout']
	: 'row';
$connector_style         = $attributes['connectorStyle'] ?? 'line';
$connector_line_style    = sgs_connector_line_style( $attributes['connectorLineStyle'] ?? '' );
$number_style            = $attributes['numberStyle'] ?? 'circle';
$number_colour           = $attributes['numberColour'] ?? '';
$number_background       = $attributes['numberBackground'] ?? '';
$number_background_gradient = sgs_css_gradient_value( $attributes['numberBackgroundGradient'] ?? '' );
$title_colour            = $attributes['titleColour'] ?? '';
$title_colour_gradient   = $attributes['titleColourGradient'] ?? '';
$description_colour      = $attributes['descriptionColour'] ?? '';
$description_colour_gradient = $attributes['descriptionColourGradient'] ?? '';
// backgroundColourHover/textColourHover are read directly from $attributes
// further down (sgs_resolve_text_colour_or_gradient()/sgs_fill_decls()), not
// pre-extracted here — they no longer feed the flat $hover_decls bucket.
$transition_duration     = $attributes['transitionDuration'] ?? '';
$transition_easing       = $attributes['transitionEasing'] ?? '';

// Base padding/margin — WP-native style.spacing.* objects (skip-serialised).
$base_padding_obj = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_padding_obj[ $spacing_side ] = $spacing_value;
		}
	}
}
$base_margin_obj = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_margin_obj[ $spacing_side ] = $spacing_value;
		}
	}
}

// Responsive spacing tiers — SGS object attrs { top, right, bottom, left }.
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// WP `shadow` support value (skip-serialised in block.json → NOT
// auto-inlined). Passed wholesale to the style engine below — the engine
// safely ignores any sub-key it doesn't recognise.
//
// D-pending (QC-council-validated, 2026-09-04): wrapper text/background
// colour used to be bundled into a `color` sub-key here and fed wholesale
// into the SAME style-engine call as typography/shadow. Removed — that path
// only ever emits a bare `color:`/`background-color:` declaration, which
// silently drops a gradient string as invalid CSS. Text/background now emit
// separately below via the shared gradient-aware primitives (see
// .claude/rules/colour-emission.md "Colour EMISSION helpers" — sgs_resolve_text_colour_or_gradient() /
// sgs_text_colour_decl() / sgs_text_colour_gradient_fallback_rule() for
// text; sgs_fill_decls() / sgs_block_background_layer_css() for background).
//
// Typography (icon, number, title and description elements) is emitted by
// the shared `sgs_typography_css_rule()` helper in section 4, not by this
// wholesale native-support call.
$style_shadow = isset( $attributes['style']['shadow'] ) ? (string) $attributes['style']['shadow'] : '';
$preset_text_slug      = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug        = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

// ---------------------------------------------------------------------------
// 3. uid + root selector. uid is a CLASS (contract §B3 — this block declares
// `supports.anchor`, so the root `id` must stay free for the ToC anchor).
// ---------------------------------------------------------------------------

// The number's border and shadow settings stay out of the scope hash while unset (empty, or the default solid style),
// so a block that sets none has the same scope class as one saved without them.
$sgs_ps_hash_attrs = $attributes;
foreach ( array_keys( $sgs_ps_hash_attrs ) as $sgs_ps_hash_key ) {
	if ( ( 0 === strpos( (string) $sgs_ps_hash_key, 'numberBorder' ) || 0 === strpos( (string) $sgs_ps_hash_key, 'numberShadow' ) || 0 === strpos( (string) $sgs_ps_hash_key, 'stepConnector' ) ) && ( empty( $sgs_ps_hash_attrs[ $sgs_ps_hash_key ] ) || 'solid' === $sgs_ps_hash_attrs[ $sgs_ps_hash_key ] ) ) {
		unset( $sgs_ps_hash_attrs[ $sgs_ps_hash_key ] );
	}
}
$uid      = 'sgs-proc-' . substr( md5( wp_json_encode( $sgs_ps_hash_attrs ) ), 0, 8 );
$root_sel = '.' . $uid . '.sgs-process-steps';

// Wrapper class array (parity with save.js className).
$wrapper_classes   = array( 'sgs-process-steps', $uid );
$wrapper_classes[] = 'sgs-process-steps--connector-' . esc_attr( $connector_style );
$wrapper_classes[] = 'sgs-process-steps--line-' . $connector_line_style;
$wrapper_classes[] = 'sgs-process-steps--number-' . esc_attr( $number_style );
// Only emitted for the non-default value (default 'row').
if ( 'list' === $layout ) {
	$wrapper_classes[] = 'sgs-process-steps--layout-list';
}
// One continuous connector line as a real element (the `connector` part); the list layout has no connector.
$connector_line = ! empty( $attributes['connectorLine'] ) && 'list' !== $layout;
if ( $connector_line ) {
	$wrapper_classes[] = 'sgs-process-steps--connector-rail';
}
if ( '' !== $preset_text_slug ) {
	$wrapper_classes[] = 'has-text-color';
	$wrapper_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$wrapper_classes[] = 'has-background';
	$wrapper_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

// Wrapper CSS custom-property VALUES (parity with save.js wrapperStyle) — a
// `--var: value` is a value, not a declaration (contract §A), so this stays
// inline. Every real property declaration below moves to the scoped <style>.
$wrapper_style_parts = array();
if ( '' !== $transition_duration && null !== $transition_duration ) {
	$wrapper_style_parts[] = '--sgs-transition-duration:' . intval( $transition_duration ) . 'ms';
}
if ( $transition_easing ) {
	$wrapper_style_parts[] = '--sgs-transition-easing:' . esc_attr( $transition_easing );
}
// NO-INLINE: this block emits zero inline style property declarations.
// Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// $wrapper_style_parts holds custom-property VALUES — also forbidden inline
// (FR-32-4/D345) — emitted into the block's scoped rule below instead (see
// section 4).
$wrapper_args  = array(
	'class' => implode( ' ', $wrapper_classes ),
);
$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

// ---------------------------------------------------------------------------
// 4. Scoped CSS assembly — root box/border/colour/typography/shadow +
// responsive tiers + per-step number/title/description colours.
// ---------------------------------------------------------------------------

$scoped_css = array();

// Per-instance custom-property VALUES (hover colours, transition duration and
// easing), scoped rather than inline — see the FR-32-4/D345 note above.
if ( $wrapper_style_parts ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $wrapper_style_parts ) . ';}';
}

// --- Border (width, style, colour, gradient ring, none override, radius at
// three tiers) through the shared assembler. ---
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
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
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );

// Hover border colour declaration — emitted as a scoped .uid{…}:hover rule
// via the shared helper. No fallback values (matches the info-box pattern).
// Wrapper text/background hover colour moved OUT of this bucket
// (QC-council-validated, 2026-09-04) — they now emit via the gradient-aware
// primitives below (sgs_resolve_text_colour_or_gradient()/sgs_fill_decls()),
// which building them here too would duplicate on the same selector.
$hover_decls = array();
$hover_decls = array_merge( $hover_decls, $border['hover'] );
// NOTE: `numberBackgroundHover` is deliberately NOT in this bucket — it paints
// the number BADGE, a descendant, not the block root. It is emitted as an
// ancestor-hover rule beside its resting sibling `numberBackground` below.
if ( $hover_decls ) {
	$scoped_css[] = sgs_emit_state_colour_css( $root_sel, array(), $hover_decls );
}

// --- Wrapper TEXT colour (flat-or-gradient, base + hover) — block-private
// replacement for the retired native supports.color.text/gradients (an earlier change
// pattern, mirrors sgs/info-box's `box` element). Both states land on the
// SAME root selector as the background paint below, which is why that
// background is moved onto a `::after` layer rather than painting the root
// directly — background-clip:text (used when a gradient resolves here)
// clips the WHOLE background painting area of this element to the glyph
// shapes, so a same-selector background-color would vanish. ---
$sgs_ps_text_normal_resolved = sgs_resolve_text_colour_or_gradient(
	$attributes['textColour'] ?? '',
	(string) ( $attributes['textColourGradient'] ?? '' )
);
$sgs_ps_text_hover_resolved  = sgs_resolve_text_colour_or_gradient(
	isset( $attributes['textColourHover'] ) ? (string) $attributes['textColourHover'] : '',
	(string) ( $attributes['textColourHoverGradient'] ?? '' )
);
$sgs_ps_text_normal_decl     = sgs_text_colour_decl( $sgs_ps_text_normal_resolved );
$sgs_ps_text_hover_decl      = sgs_text_colour_decl( $sgs_ps_text_hover_resolved );
if ( '' !== $sgs_ps_text_normal_decl || '' !== $sgs_ps_text_hover_decl ) {
	$scoped_css[] = sgs_emit_state_colour_css(
		$root_sel,
		'' !== $sgs_ps_text_normal_decl ? array( $sgs_ps_text_normal_decl ) : array(),
		'' !== $sgs_ps_text_hover_decl ? array( $sgs_ps_text_hover_decl ) : array()
	);
}
// Gradient companion rule — MUST accompany sgs_text_colour_decl(): its
// gradient branch has no `@supports` fallback of its own for a browser that
// doesn't support background-clip:text. A no-op for a flat colour, safe to
// call unconditionally.
$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $root_sel, $sgs_ps_text_normal_resolved );
if ( '' !== $sgs_ps_text_hover_resolved && $sgs_ps_text_hover_resolved !== $sgs_ps_text_normal_resolved ) {
	$scoped_css[] = sgs_hover_media_wrap(
		sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $root_sel . ':hover', $sgs_ps_text_hover_resolved )
	) . sgs_text_colour_gradient_fallback_rule( $root_sel . ':focus-visible', $sgs_ps_text_hover_resolved );
}

// --- Wrapper BACKGROUND colour (flat-or-gradient, base + hover) — painted on
// a `::after` layer, never the root itself, so the text colour/gradient
// above (background-clip:text on the SAME $root_sel) cannot clip or
// overwrite it (both use background-image). Mirrors sgs/info-box/
// sgs/product-card. ---
$sgs_ps_bg_decls = sgs_fill_decls(
	$attributes,
	array(
		'base'           => 'backgroundColour',
		'hover'          => 'backgroundColourHover',
		'gradient'       => 'backgroundColourGradient',
		'hover_gradient' => 'backgroundColourHoverGradient',
	)
);
$scoped_css[]     = sgs_block_background_layer_css(
	$root_sel,
	$sgs_ps_bg_decls['normal'][0] ?? '',
	$sgs_ps_bg_decls['hover'][0] ?? ''
);

// --- Base spacing (padding/margin), border-radius, WP colour + typography +
// shadow supports — skip-serialised, emitted scoped via the stable core style
// engine (exactly how WP core outputs `layout` support). ---

$base_style_engine_args = array();

$base_spacing = array();
if ( ! empty( $base_padding_obj ) ) {
	$base_spacing['padding'] = $base_padding_obj;
}
if ( ! empty( $base_margin_obj ) ) {
	$base_spacing['margin'] = $base_margin_obj;
}
if ( ! empty( $base_spacing ) ) {
	$base_style_engine_args['spacing'] = $base_spacing;
}

if ( '' !== $style_shadow ) {
	$base_style_engine_args['shadow'] = $style_shadow;
}

if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$base_native_css_out = $base_scoped_styles['css'];
		// D5: the native supports.shadow value renders as box-shadow, which forced
		// colours (Windows High Contrast) removes entirely. Append the shared
		// CanvasText outline fallback to this SAME scoped rule, mirroring how
		// sgs_shadow_box_decls() joins it for the framework's own composed shadows.
		if ( '' !== $style_shadow && 'none' !== $style_shadow && str_ends_with( $base_native_css_out, '}' ) ) {
			$base_native_css_out = substr( $base_native_css_out, 0, -1 ) . sgs_shadow_forced_colours_decl() . '}';
		}
		$scoped_css[] = $base_native_css_out;
	}
	// AUTOMATIC LIFT (design H4) — supports.shadow has no hover attribute of its own, so this
	// is the automatic lift ONLY (no explicit-hover branch to prefer, unlike sgs_shadow_decls()).
	if ( '' !== $style_shadow && 'none' !== $style_shadow ) {
		$scoped_css[] = sgs_shadow_hover_rules(
			$root_sel,
			sgs_shadow_style_engine_shape( $style_shadow ),
			'',
			$attributes,
			( $block instanceof \WP_Block ) ? (string) $block->name : ''
		);
	}
}

// --- Responsive padding/margin tiers — box objects, hand-built shorthand,
// scoped @media on the SAME root selector (contract §B2: tablet
// max-width:1023.98px, mobile max-width:767.98px). ---
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

$tablet_box_decls = array();
if ( null !== $padding_tab_val ) {
	$tablet_box_decls[] = "{$padding_tab_val}";
}
if ( null !== $margin_tab_val ) {
	$tablet_box_decls[] = "{$margin_tab_val}";
}
$tablet_box_decls = array_merge( $tablet_box_decls, $border['tablet'] );
if ( $tablet_box_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $tablet_box_decls ) );
}

$mobile_box_decls = array();
if ( null !== $padding_mob_val ) {
	$mobile_box_decls[] = "{$padding_mob_val}";
}
if ( null !== $margin_mob_val ) {
	$mobile_box_decls[] = "{$margin_mob_val}";
}
$mobile_box_decls = array_merge( $mobile_box_decls, $border['mobile'] );
if ( $mobile_box_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mobile_box_decls ) );
}

// --- Per-step number/title/description colours — SGS scalar attrs, single
// declaration each, now scoped descendant rules instead of inline style="…"
// on every repeated step element (contract §A). ---
$num_scope   = $root_sel . ' .sgs-process-steps__number';
$title_scope = $root_sel . ' .sgs-process-steps__title';
$desc_scope  = $root_sel . ' .sgs-process-steps__description';

// Per-element typography — shared TypographyControls/sgs_typography_css_rule()
// mechanism (full-replacement track), one call per prefix
// (icon, number, title, description), each matching that element's own
// attrMap prefix. Only set properties are emitted; unset, style.css's own
// `:where()` defaults paint. Every selector is a descendant of the uid-scoped
// root (0,3,0), which out-ranks style.css's bare step-class rules (0,1,0). The
// selector is built inline in each call so the hardcoded-render-defaults gate
// can read the prefix and the selector fragment together.
$scoped_css[] = sgs_typography_css_rule( $attributes, 'icon', '.' . $uid . '.sgs-process-steps .sgs-process-steps__icon', '', false, false, sgs_object_attr_keys( $block ) );
$scoped_css[] = sgs_typography_css_rule( $attributes, 'number', '.' . $uid . '.sgs-process-steps .sgs-process-steps__number', '', false, false, sgs_object_attr_keys( $block ) );
$scoped_css[] = sgs_typography_css_rule( $attributes, 'title', '.' . $uid . '.sgs-process-steps .sgs-process-steps__title', '', false, false, sgs_object_attr_keys( $block ) );
$scoped_css[] = sgs_typography_css_rule( $attributes, 'description', '.' . $uid . '.sgs-process-steps .sgs-process-steps__description', '', false, false, sgs_object_attr_keys( $block ) );

// Connector line: its style (solid, dashed, dotted) through the shared emitter. The continuous line (connectorLine)
// also takes colour and thickness; the per-step segments keep style.css's colour and thickness. Unset values keep
// style.css's `:where()` defaults.
if ( $connector_line ) {
	$connector_decls = sgs_connector_line_decls(
		$connector_line_style,
		'horizontal',
		'' !== (string) ( $attributes['connectorColour'] ?? '' ) ? sgs_colour_value( (string) $attributes['connectorColour'] ) : '',
		sgs_css_gradient_value( (string) ( $attributes['connectorColourGradient'] ?? '' ) ),
		sgs_css_length_value( (string) ( $attributes['connectorThickness'] ?? '' ) )
	);
	$connector_offset = sgs_css_length_value( (string) ( $attributes['connectorOffset'] ?? '' ) );
	if ( '' !== $connector_offset ) {
		$connector_decls[] = 'margin-top:' . $connector_offset;
	}
	$connector_width = sgs_css_length_value( (string) ( $attributes['connectorWidth'] ?? '' ) );
	if ( '' !== $connector_width ) {
		$connector_decls[] = 'left:0';
		$connector_decls[] = 'width:' . $connector_width;
	}
	if ( $connector_decls ) {
		$scoped_css[] = $root_sel . ' .sgs-process-steps__connector{' . implode( ';', $connector_decls ) . ';}';
	}
} elseif ( 'line' === $connector_style && 'solid' !== $connector_line_style ) {
	$scoped_css[] = $root_sel . ' .sgs-process-steps__step:not(:last-child)::after{'
		. implode( ';', sgs_connector_line_decls( $connector_line_style, 'horizontal', '', '', '' ) ) . ';}';
}

// Per-step connector colour (segments, arrows or dots), painted in whichever property the connector style draws with.
// Hover follows the step. The continuous line has its own connectorColour.
if ( ! $connector_line && 'list' !== $layout ) {
	$sgs_ps_step_prop = 'color';
	if ( 'line' === $connector_style ) {
		$sgs_ps_step_prop = 'solid' === $connector_line_style ? 'background-color' : 'border-color';
	}
	$sgs_ps_step_colour = sgs_colour_value( (string) ( $attributes['stepConnectorColour'] ?? '' ) );
	if ( '' !== $sgs_ps_step_colour ) {
		$scoped_css[] = $root_sel . ' .sgs-process-steps__step:not(:last-child)::after{' . $sgs_ps_step_prop . ':' . $sgs_ps_step_colour . ';}';
	}
	$sgs_ps_step_colour_hover = sgs_colour_value( (string) ( $attributes['stepConnectorColourHover'] ?? '' ) );
	if ( '' !== $sgs_ps_step_colour_hover ) {
		$scoped_css[] = sgs_hover_state_rules( $root_sel . ' .sgs-process-steps__step', $sgs_ps_step_prop . ':' . $sgs_ps_step_colour_hover, ':focus-visible', ':not(:last-child)::after' );
	}
}

// Connector hidden per device (connectorHidden): the continuous line when it is on, else the per-step segments.
$sgs_connector_hidden = $attributes['connectorHidden'] ?? null;
if ( is_array( $sgs_connector_hidden ) && array() !== $sgs_connector_hidden && 'list' !== $layout ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$connector_line
			? $root_sel . ' .sgs-process-steps__connector'
			: $root_sel . ' .sgs-process-steps__step:not(:last-child)::after',
		array(
			array(
				'value'     => $sgs_connector_hidden,
				'css'       => 'display',
				'transform' => static fn( $raw ): string => is_bool( $raw ) || is_numeric( $raw ) ? ( $raw ? 'none' : '' ) : '',
			),
		)
	);
}

// Step count: the continuous connector's default inset (first to last step centre) reads it.
$scoped_css[] = $root_sel . '{--sgs-step-count:' . count( $steps ) . ';}';

// Space between the steps (stepGap); unset keeps style.css's gap. --sgs-step-gap carries the same value to the connector maths.
// A `{desktop, tablet, mobile}` object: desktop is the plain rule, tablet and mobile print where they differ.
$sgs_step_gap_tiers = sgs_responsive_normalise_object( $attributes['stepGap'] ?? null );
$sgs_gap_transform  = static fn( $raw ): string => ( is_string( $raw ) || is_numeric( $raw ) ) ? sgs_css_length_value( (string) $raw ) : '';
$scoped_css[]       = sgs_emit_responsive_css(
	$root_sel,
	array(
		array(
			'value'     => $sgs_step_gap_tiers,
			'css'       => '--sgs-step-gap',
			'transform' => $sgs_gap_transform,
		),
		array(
			'value'     => $sgs_step_gap_tiers,
			'css'       => 'gap',
			'transform' => $sgs_gap_transform,
		),
	)
);

// Per-device badge size (numberSize): sets the size custom property that the
// connector-line maths reads, and the badge's real width/height. Row gap
// (stepRowGap) follows stepGap so it wins over the shorthand.
$sgs_num_size_tiers = sgs_responsive_normalise_object( $attributes['numberSize'] ?? null );
$scoped_css[]       = sgs_emit_responsive_css(
	$root_sel,
	array(
		array(
			'value'        => $sgs_num_size_tiers,
			'css'          => '--sgs-step-number-size',
			'unit_default' => 'px',
		),
	)
);
$scoped_css[]       = sgs_emit_responsive_css(
	$root_sel . ' .sgs-process-steps__number',
	array(
		array(
			'value'        => $sgs_num_size_tiers,
			'css'          => 'width',
			'unit_default' => 'px',
		),
		array(
			'value'        => $sgs_num_size_tiers,
			'css'          => 'height',
			'unit_default' => 'px',
		),
	)
);
$scoped_css[]       = sgs_emit_responsive_css(
	$root_sel,
	array(
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['stepRowGap'] ?? null ),
			'css'          => 'row-gap',
			'unit_default' => 'px',
		),
	)
);

// Per-device spacing and shape of a step's parts, all unset by default (an unset side or value keeps style.css): the
// margin boxes of the number, title and description, the description's maximum width, and the step's own alignment of
// its stacked parts. Scoped to the uid, so they out-rank style.css's bare class rules and the list layout's.
foreach (
	array(
		'numberMargin'      => '.sgs-process-steps__number',
		'titleMargin'       => '.sgs-process-steps__title',
		'descriptionMargin' => '.sgs-process-steps__description',
	) as $sgs_ps_margin_attr => $sgs_ps_margin_target
) {
	if ( empty( $attributes[ $sgs_ps_margin_attr ] ) || ! is_array( $attributes[ $sgs_ps_margin_attr ] ) ) {
		continue;
	}
	$scoped_css[] = sgs_emit_responsive_css(
		$root_sel . ' ' . $sgs_ps_margin_target,
		array(
			array(
				'value'        => $attributes[ $sgs_ps_margin_attr ],
				'css'          => 'margin',
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
}
if ( ! empty( $attributes['descriptionMaxWidth'] ) && is_array( $attributes['descriptionMaxWidth'] ) ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$root_sel . ' .sgs-process-steps__description',
		array(
			array(
				'value'        => $attributes['descriptionMaxWidth'],
				'css'          => 'max-width',
				'unit_default' => 'px',
			),
		)
	);
}
if ( ! empty( $attributes['stepAlignItems'] ) && is_array( $attributes['stepAlignItems'] ) ) {
	$sgs_ps_align_allowed = array( 'flex-start', 'center', 'flex-end', 'stretch' );
	$scoped_css[]         = sgs_emit_responsive_css(
		$root_sel . ' .sgs-process-steps__step',
		array(
			array(
				'value'     => $attributes['stepAlignItems'],
				'css'       => 'align-items',
				'transform' => static function ( $raw ) use ( $sgs_ps_align_allowed ) {
					return in_array( $raw, $sgs_ps_align_allowed, true ) ? $raw : '';
				},
			),
		)
	);
}

$sgs_flex_wrap = (string) ( $attributes['flexWrap'] ?? '' );
if ( in_array( $sgs_flex_wrap, array( 'nowrap', 'wrap' ), true ) ) {
	$scoped_css[] = $root_sel . '{flex-wrap:' . $sgs_flex_wrap . ';}';
}

// Space between the number and its text (numberGap), wherever the number sits beside it: the list layout at every
// width, and the row layout on phones (style.css). Unset keeps style.css's column-gap. Scoped with the uid so it
// out-ranks style.css. A `{desktop, tablet, mobile}` object: desktop is the plain rule, tablet and mobile print
// where they differ.
$scoped_css[] = sgs_emit_responsive_css(
	$root_sel . ( 'list' === $layout ? '.sgs-process-steps--layout-list' : '' ) . ' .sgs-process-steps__step',
	array(
		array(
			'value'     => sgs_responsive_normalise_object( $attributes['numberGap'] ?? null ),
			'css'       => 'column-gap',
			'transform' => $sgs_gap_transform,
		),
	)
);

// 'list' layout paints no badge fill (no circle/square box behind the
// number) — only numberColour (the text colour) still applies, matching the
// brief's "number keeps using the block's existing number colour/font
// settings" while dropping the badge.
$num_decls = array();
if ( $number_colour ) {
	$num_decls[] = 'color:' . sgs_colour_value( $number_colour );
}
if ( $number_background && 'list' !== $layout ) {
	$num_decls[] = sgs_background_paint_decl( $number_background, $number_background_gradient );
}

// The number's own border and shadow (numberBorder*, numberShadow*), in every layout: width, style and flat or gradient
// colour through the shared border assembler, the shadow through the shared shadow composer. The number has no radius
// setting (numberStyle's stylesheet rule shapes it), so the assembler reads none; a gradient ring inherits that shape.
// style.css keeps the border inside the number's size (box-sizing).
$sgs_ps_number_border = sgs_border_element_decls(
	$attributes,
	'number',
	$num_scope,
	array(
		'colour'     => array(
			'base'           => 'numberBorderColour',
			'gradient'       => 'numberBorderColourGradient',
			'hover'          => 'numberBorderColourHover',
			'hover_gradient' => 'numberBorderColourHoverGradient',
		),
		'ring_width' => '1px',
		'radius'     => false,
	)
);
$sgs_ps_number_shadow = sgs_shadow_decls(
	$attributes,
	array(
		'base'   => 'numberShadow',
		'colour' => 'numberShadowColour',
	),
	( $block instanceof \WP_Block ) ? (string) $block->name : ''
);
$num_decls            = array_merge( $num_decls, $sgs_ps_number_border['base'], $sgs_ps_number_shadow['normal'] );
if ( $num_decls ) {
	$scoped_css[] = "{$num_scope}{" . implode( ';', $num_decls ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $sgs_ps_number_border['rules'] );
if ( $sgs_ps_number_border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $num_scope, implode( ';', $sgs_ps_number_border['hover'] ), ':focus-within' );
}
if ( $sgs_ps_number_border['tablet'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $num_scope, array( 'tablet' => $sgs_ps_number_border['tablet'] ) );
}
if ( $sgs_ps_number_border['mobile'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $num_scope, array( 'mobile' => $sgs_ps_number_border['mobile'] ) );
}

// A step's own number colours (steps[].numberBackground / numberColour) beat the block-wide pair for that step only.
// The steps are the only <div> children of the root (the connector is a <span>), so :nth-of-type(N) is a step's own
// position. A step that sets a background also clears the block-wide gradient, which would paint over a flat colour.
// Printed before the hover rules below, which are as specific and so still win while a step is hovered.
$sgs_ps_step_position = 0;
foreach ( $steps as $sgs_ps_step ) {
	++$sgs_ps_step_position;
	if ( ! is_array( $sgs_ps_step ) ) {
		continue;
	}
	$sgs_ps_step_decls = array();
	$sgs_ps_step_bg    = 'list' !== $layout ? sgs_background_paint_decl( (string) ( $sgs_ps_step['numberBackground'] ?? '' ), '' ) : '';
	if ( '' !== $sgs_ps_step_bg ) {
		$sgs_ps_step_decls[] = $sgs_ps_step_bg;
		if ( '' !== $number_background_gradient ) {
			$sgs_ps_step_decls[] = 'background-image:none';
		}
	}
	$sgs_ps_step_colour = sgs_colour_value( (string) ( $sgs_ps_step['numberColour'] ?? '' ) );
	if ( '' !== $sgs_ps_step_colour ) {
		$sgs_ps_step_decls[] = 'color:' . $sgs_ps_step_colour;
	}
	if ( $sgs_ps_step_decls ) {
		$scoped_css[] = $root_sel . ' .sgs-process-steps__step:nth-of-type(' . $sgs_ps_step_position . ') .sgs-process-steps__number{' . implode( ';', $sgs_ps_step_decls ) . ';}';
	}
}

// Hover badge background — an ANCESTOR-hover rule: hovering the STEP repaints
// the number badge. Hand-built because sgs_emit_state_colour_css() appends
// `:hover` directly onto the selector it is given, so it can only express "this
// element's own hover" (sgs/post-grid documents the same constraint at
// render.php:551).
//
// The trigger is `.sgs-process-steps__step`, matching the hover trigger this
// block's own style.css already uses for its lift/scale/glow effects
// (style.css:169) — so the badge colour changes in step with the effect the
// operator has already chosen, not on a second, different target.
//
// `numberHoverTrigger` 'number' moves the trigger onto the badge itself: the badge's own hover repaints it and the
// rest of the step does not. 'step' (default) keeps the whole-step trigger.
$number_hover_own = 'number' === ( $attributes['numberHoverTrigger'] ?? 'step' );
$number_background_hover = (string) ( $attributes['numberBackgroundHover'] ?? '' );
if ( '' !== $number_background_hover && 'list' !== $layout ) {
	$number_background_hover_decl = 'background-color:' . sgs_colour_value( $number_background_hover );
	$scoped_css[]                 = $number_hover_own
		? sgs_hover_state_rules( $num_scope, $number_background_hover_decl )
		: sgs_hover_state_rules( $root_sel . ' .sgs-process-steps__step', $number_background_hover_decl, ':focus-within', ' .sgs-process-steps__number' );
}

// Hover number colour — same ancestor-hover shape as numberBackgroundHover
// above (hovering the STEP repaints the badge's descendant number colour).
// Flat-or-gradient ("text" builder, known-precedent registry row 2) —
// sgs_resolve_text_colour_or_gradient() picks numberColourHoverGradient when
// set + valid, leaving the flat numberColourHover value untouched.
// sgs_text_colour_decl() emits a plain `color:` declaration for a flat
// colour, or the background-clip:text trio for a gradient.
// sgs_text_colour_gradient_fallback_rule() is the MANDATORY companion
// @supports fallback (a no-op for a flat colour) — this is the ancestor-hover
// shape lifted verbatim from sgs/post-grid's textColourHover pattern
// (post-grid/render.php:670-689), substituting the step/number selectors.
$number_colour_hover_raw          = (string) ( $attributes['numberColourHover'] ?? '' );
$number_colour_hover_gradient_raw = (string) ( $attributes['numberColourHoverGradient'] ?? '' );
$number_colour_hover_effective    = sgs_resolve_text_colour_or_gradient( $number_colour_hover_raw, $number_colour_hover_gradient_raw );
$number_colour_hover_decl         = sgs_text_colour_decl( $number_colour_hover_effective );
if ( '' !== $number_colour_hover_decl ) {
	$step_sel     = $root_sel . ' .sgs-process-steps__step';
	$num_el       = ' .sgs-process-steps__number';
	$scoped_css[] = $number_hover_own
		? sgs_hover_state_rules( $num_scope, $number_colour_hover_decl )
		: sgs_hover_state_rules( $step_sel, $number_colour_hover_decl, ':focus-within', $num_el );

	// Companion rule — matches sgs_hover_state_rules() above (a comma-joined
	// selector list here is safe: unlike sgs_hover_state_rules(),
	// sgs_text_colour_gradient_fallback_rule() takes $selector as an opaque
	// string and never appends a pseudo-class to it).
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule(
		$number_hover_own
			? $num_scope . ':hover,' . $num_scope . ':focus-visible'
			: $step_sel . ':hover' . $num_el . ',' . $step_sel . ':has(:focus-visible)' . $num_el,
		$number_colour_hover_effective
	);
}

// sibling gradient attribute wins when set+valid (text-colour gradient
// rollout, mirrors sgs/counter's numberColour/labelColour pattern).
$title_colour_effective = sgs_resolve_text_colour_or_gradient( $title_colour, $title_colour_gradient );
if ( '' !== $title_colour_effective ) {
	$title_colour_decl = sgs_text_colour_decl( $title_colour_effective );
	if ( '' !== $title_colour_decl ) {
		$scoped_css[] = "{$title_scope}{{$title_colour_decl};}";
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $title_scope, $title_colour_effective );
}

// Hover title colour — same ancestor-hover shape as numberBackgroundHover/
// numberColourHover above (hovering the STEP repaints the descendant title
// colour). Gradient is deliberately untouched here (titleColour's gradient
// dimension stays normal-state-only).
$title_colour_hover = (string) ( $attributes['titleColourHover'] ?? '' );
if ( '' !== $title_colour_hover ) {
	$step_sel     = $root_sel . ' .sgs-process-steps__step';
	$title_el     = ' .sgs-process-steps__title';
	$scoped_css[] = sgs_hover_state_rules( $step_sel, 'color:' . sgs_colour_value( $title_colour_hover ), ':focus-within', $title_el );
}

$description_colour_effective = sgs_resolve_text_colour_or_gradient( $description_colour, $description_colour_gradient );
if ( '' !== $description_colour_effective ) {
	$description_colour_decl = sgs_text_colour_decl( $description_colour_effective );
	if ( '' !== $description_colour_decl ) {
		$scoped_css[] = "{$desc_scope}{{$description_colour_decl};}";
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $desc_scope, $description_colour_effective );
}

// Hover description colour — same ancestor-hover shape as above. Gradient
// deliberately untouched (descriptionColour's gradient dimension stays
// normal-state-only).
$description_colour_hover = (string) ( $attributes['descriptionColourHover'] ?? '' );
if ( '' !== $description_colour_hover ) {
	$step_sel     = $root_sel . ' .sgs-process-steps__step';
	$desc_el      = ' .sgs-process-steps__description';
	$scoped_css[] = sgs_hover_state_rules( $step_sel, 'color:' . sgs_colour_value( $description_colour_hover ), ':focus-within', $desc_el );
}

// ---------------------------------------------------------------------------
// 5. Render.
// ---------------------------------------------------------------------------

// Item-array stagger (Spec 38A FR-38A-26): the steps come from the `steps` attribute, so the container's stored
// `sgsMotion.stagger` settings become one scoped delay rule per step, found by its `data-sgs-loop-i` index. Null (no
// stagger) leaves the steps untagged; the string is only non-empty where the collector never flushes (the editor preview).
$sgs_ps_loop_style = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/process-steps', $uid, $attributes, count( $steps ), '.sgs-process-steps__step' );
$sgs_ps_loop_i     = 0;

?>
<?php echo (string) $sgs_ps_loop_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from integers and a sanitised class by Sgs_Motion_Loop_Delays. ?>
<?php if ( $scoped_css ) : ?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> ?></style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php if ( $connector_line ) : ?>
		<span class="sgs-process-steps__connector" aria-hidden="true"></span>
	<?php endif; ?>
	<?php
	foreach ( $steps as $index => $step ) :
		$step        = is_array( $step ) ? $step : array();
		// The step icon is a Lucide slug (role icon-slug); an unknown slug draws no icon element.
		$icon_svg    = isset( $step['icon'] ) ? sgs_get_lucide_icon( preg_replace( '/[^a-z0-9-]/', '', strtolower( (string) $step['icon'] ) ) ) : '';
		$number      = isset( $step['number'] ) ? (string) $step['number'] : (string) ( $index + 1 );
		$step_title  = isset( $step['title'] ) ? (string) $step['title'] : '';
		$description = isset( $step['description'] ) ? (string) $step['description'] : '';
		?>
		<div class="sgs-process-steps__step"<?php echo null !== $sgs_ps_loop_style ? \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_attr( $sgs_ps_loop_i++ ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- ` data-sgs-loop-i="<int>"`. ?>>
			<?php if ( '' !== $icon_svg ) : ?>
				<span class="sgs-process-steps__icon" aria-hidden="true"><?php echo $icon_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns a bundled SVG. ?></span>
			<?php endif; ?>
			<?php if ( 'none' !== $number_style ) : ?>
				<span class="sgs-process-steps__number" aria-hidden="true"><?php echo esc_html( $number ); ?></span>
			<?php endif; ?>
			<<?php echo esc_attr( $heading_level ); ?> class="sgs-process-steps__title"><?php echo esc_html( $step_title ); ?></<?php echo esc_attr( $heading_level ); ?>>
			<?php if ( $description ) : ?>
				<p class="sgs-process-steps__description"><?php echo esc_html( $description ); ?></p>
			<?php endif; ?>
		</div>
	<?php endforeach; ?>
</div>
