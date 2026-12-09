<?php
/**
 * SGS Trust Bar block — server-side render.
 *
 * Typed-only: curated items[] repeater (all 3 variants).
 * sourceMode attribute removed — typed is the only mode; the attribute was redundant.
 *
 * @since 0.2.0  Merged certification-bar + auto-scroll (D95).
 * @since 0.3.0  Dual-mode per Spec 24 FR-24-10.
 * @since 0.5.0  Typed-only — bound mode purged.
 * @since 0.5.1  sourceMode attribute removed (Rule 3 de-plumb).
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused (dynamic block, no InnerBlocks).
 * @var \WP_Block $block     Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-typography.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-media-element.php';
// Bare-icon variant, stroke width and item gap/padding
// live in their own files (this render.php is already over the file-length cap).
require_once dirname( __DIR__, 3 ) . '/includes/helpers-trust-bar-item.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-trust-bar-grid.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-motion-effect.php';

// --- Unique ID for scoped typography <style> ----------------------------------
$uid = wp_unique_id( 'sgs-tb-' );

// CSS-keyword sanitiser — free-text attrs (border-style etc.) concatenated into
// raw CSS declarations inside this block's scoped <style> tag. Letters + hyphen
// only. Mirrors sgs/hero's sgs_css_keyword_sanitise(no-inline migration contract §D).
// CSS length/unit sanitiser — for free-text length values (border-width etc.)
// concatenated into raw CSS declarations. Mirrors sgs/hero's sgs_css_length_value().
// --- Shared attributes --------------------------------------------------------
$badge_style = sanitize_html_class( $attributes['badgeStyle'] ?? 'icon-circle' );
$badge_size  = sanitize_html_class( $attributes['badgeSize'] ?? 'medium' );
$block_title = $attributes['title'] ?? '';

// --- icon-circle attributes ---------------------------------------------------
$icon_circle_size = absint( $attributes['iconCircleSize'] ?? 44 );
$icon_circle_bg   = $attributes['iconCircleBackground'] ?? 'surface';
// iconCircleBackgroundGradient (2026-09-06, colour-conformance closeout) —
// gradient sibling, resolved below alongside $circle_bg_value.
$icon_circle_bg_gradient = $attributes['iconCircleBackgroundGradient'] ?? '';
// Hover-state background (colour-conformance 2026-09-06 closeout) — sibling
// gradient. Both resolved alongside the resting values below.
$icon_circle_bg_hover          = $attributes['iconCircleBackgroundHover'] ?? '';
$icon_circle_bg_gradient_hover = $attributes['iconCircleBackgroundHoverGradient'] ?? '';
$icon_colour                   = $attributes['iconColour'] ?? 'primary-dark';
// D636/D644 icon/SVG gradient sibling — non-empty wins over iconColour above,
// but only paints the outline (default) badge's `stroke` — a 'filled' badge's
// `fill` paint is out of this mechanism's scope (css:fill territory, Builder 5).
// The actual CSS/defs resolution happens further down (after $uid_scope is
// defined) via sgs_icon_gradient_states_css() — both states in one call
// (2026-09-06 close-out; hover-gradient did not exist on this block before).
$icon_colour_gradient       = $attributes['iconColourGradient'] ?? '';
$icon_colour_hover_gradient = $attributes['iconColourHoverGradient'] ?? '';
$tb_stroke_grad_defs_used   = false;
$text_colour                = $attributes['textColour'] ?? 'text';
// The icon circle's border (iconCircleBorderWidth/Style/Colour/ColourHover/BorderRadius) prints through the shared
// assembler further down, on the circle itself. Left unset it prints nothing, so style.css's fallback (width 0, solid,
// rgba(0,0,0,.08), a full circle) paints no border.

// --- Root-element background/text colour (+ hover), D636-style gradient siblings.
// Mirrors sgs/testimonial-slider's `slider` wrapper element exactly (css:background-color
// -> backgroundColour, css:color -> textColour, states.hover -> the Hover pair).
$root_background_colour                = $attributes['backgroundColour'] ?? '';
$root_background_colour_gradient       = $attributes['backgroundColourGradient'] ?? '';
$root_background_colour_hover          = $attributes['backgroundColourHover'] ?? '';
$root_background_colour_hover_gradient = $attributes['backgroundColourHoverGradient'] ?? '';
$root_text_colour_gradient             = $attributes['textColourGradient'] ?? '';
$root_text_colour_hover                = $attributes['textColourHover'] ?? '';
$root_text_colour_hover_gradient       = $attributes['textColourHoverGradient'] ?? '';
$icon_circle_shadow                    = isset( $attributes['iconCircleShadow'] ) ? (string) $attributes['iconCircleShadow'] : 'whisper';
$icon_circle_shadow_colour             = isset( $attributes['iconCircleShadowColour'] ) ? (string) $attributes['iconCircleShadowColour'] : '';
$icon_circle_shadow_colour_hover       = isset( $attributes['iconCircleShadowColourHover'] ) ? (string) $attributes['iconCircleShadowColourHover'] : '';

// --- image-badge attributes (mirrors icon-circle's own control set) -----------
$badge_image_shadow              = isset( $attributes['badgeImageShadow'] ) ? (string) $attributes['badgeImageShadow'] : '';
$badge_image_shadow_colour       = isset( $attributes['badgeImageShadowColour'] ) ? (string) $attributes['badgeImageShadowColour'] : '';
$badge_image_shadow_colour_hover = isset( $attributes['badgeImageShadowColourHover'] ) ? (string) $attributes['badgeImageShadowColourHover'] : '';
// Grid columns are driven by the gridTemplateColumns attr via the shared wrapper helper.
// Gap is consumed by the shared wrapper helper directly from $attributes['gap'].

// --- Marquee ------------------------------------------------------------------
// The badges sit inside the marquee set (`.sgs-trust-bar__track`, `data-sgs-marquee-set`) whenever the root stores a
// marquee effect layer. The runtime is `src/shared/effects/fx-marquee.js`, loaded by the block's marquee motion effect.
$tb_marquee_track = sgs_motion_root_has_effect( $attributes, 'marquee' );

// The layer's range: a layer with no `belowBreakpoint` (or `always`) runs at every width.
// `overflow` also counts as every width: the runtime decides by measuring, so the drop mode stays off and no badge is hidden before the ticker can start.
$tb_marquee_always = false;
if ( $tb_marquee_track ) {
	foreach ( (array) ( $attributes['sgsMotion']['elements']['root']['effects'] ?? array() ) as $tb_layer ) {
		if ( is_array( $tb_layer ) && 'marquee' === ( $tb_layer['effect'] ?? null ) ) {
			$tb_below_value    = $tb_layer['values']['belowBreakpoint'] ?? 'always';
			$tb_marquee_always = ! in_array( $tb_below_value, array( 'mobile', 'tablet' ), true );
			break;
		}
	}
}

// --- Overflow mode ('ticker' default / 'wrap' / 'drop') -----------------------
// The ticker is the stored marquee layer above (the Overflow control's Ticker writes it with `belowBreakpoint:
// overflow`); a bar with no layer does not scroll, and 'ticker' and 'wrap' let the badges flow onto further lines.
// 'drop' keeps a single row and lets view.js hide whichever trailing badges do
// not fit (see overflow-drop.js). It coexists with the marquee when the layer is
// limited to a width range: the marquee runs inside the range (every badge in the
// scrolling track) and drop applies outside it. A marquee at every width never
// leaves a static row to drop from, so drop is not emitted there. Outside a
// layer's width range a 'ticker' bar wraps, like 'wrap'.
$tb_overflow_mode_raw = isset( $attributes['overflowMode'] ) ? sanitize_key( (string) $attributes['overflowMode'] ) : 'ticker';
$tb_overflow_mode     = in_array( $tb_overflow_mode_raw, array( 'ticker', 'wrap', 'drop' ), true ) ? $tb_overflow_mode_raw : 'ticker';
$tb_overflow_drop     = ( 'drop' === $tb_overflow_mode && ! $tb_marquee_always );

// Clamp circle size.
$icon_circle_size = max( 36, min( 64, $icon_circle_size ) );

// --- Resolve colour values ----------------------------------------------------
$circle_bg_value          = sgs_colour_value( $icon_circle_bg );
$circle_bg_gradient_value = sgs_css_gradient_value( $icon_circle_bg_gradient );
// Hover-state values (colour-conformance 2026-09-06).
$circle_bg_hover_value          = sgs_colour_value( $icon_circle_bg_hover );
$circle_bg_gradient_hover_value = sgs_css_gradient_value( $icon_circle_bg_gradient_hover );
$icon_colour_value              = sgs_colour_value( $icon_colour );
$text_colour_value              = sgs_colour_value( $text_colour );

// --- Wrapper CSS custom properties --------------------------------------------
// Gap is handled by the shared wrapper helper (WS-4 mirror), which reads the
// `gap` attr and emits `gap:var(--wp--preset--spacing--N)` as an inline style
// when layout="grid".
$styles = array();

if ( 'icon-circle' === $badge_style ) {
	// Circle size: only emit when it differs from the CSS default (44px) to keep
	// the inline style lean, but size change IS what shifts layout so the opt-out
	// is safe for the default case.
	if ( 44 !== $icon_circle_size ) {
		$styles[] = '--sgs-trust-badge-circle-size: ' . $icon_circle_size . 'px';
	}
	// Circle background: always emitted (even for default 'surface') so the CSS
	// custom property is explicitly defined on the wrapper and the var() chain
	// resolves to the correct token rather than silently falling back to a value
	// that may match the section/page background (making the disc invisible).
	// Falls back to surface-alt (#F1F0EC) in CSS — visually distinct from the
	// surface (#FAF9F6) page/section background.
	$styles[] = '--sgs-trust-badge-circle-bg: ' . ( $circle_bg_value ? $circle_bg_value : 'var(--wp--preset--color--surface-alt)' );
	// iconCircleBackgroundGradient (2026-09-06) — sibling wins over the flat
	// background above at paint time via style.css's background-image line;
	// only emitted when a valid gradient is set.
	if ( $circle_bg_gradient_value ) {
		$styles[] = '--sgs-trust-badge-circle-bg-gradient: ' . $circle_bg_gradient_value;
	}
	// Icon colour: always emit so the SVG stroke reliably uses the operator value.
	$styles[] = '--sgs-trust-badge-icon-colour: ' . ( $icon_colour_value ? $icon_colour_value : 'var(--wp--preset--color--primary-dark)' );
	// Label (text) colour: emit when resolved.
	if ( $text_colour_value ) {
		$styles[] = '--sgs-trust-badge-text-colour: ' . $text_colour_value;
	}
	// Shadow: only emit when non-empty (empty string = resets to CSS default).
	// sgs_shadow_value_composed() composes the SHAPE-only attr (D621/D622
	// colour-panel split) with the separate colour attr — a preset slug
	// (sm/md/lg/glow) is self-contained and the colour is ignored; a raw
	// shape string gets the colour appended.
	$safe_icon_circle_shadow = sgs_shadow_value_composed( $icon_circle_shadow, $icon_circle_shadow_colour );
	if ( '' !== $safe_icon_circle_shadow ) {
		$styles[] = '--sgs-trust-badge-circle-shadow: ' . $safe_icon_circle_shadow;
	}
}

// icon-bare / icon-circle: stroke width; icon-bare: icon size + icon/label colour vars.
$styles = array_merge( $styles, sgs_trust_bar_icon_style_vars( $attributes, $badge_style ) );

// --- Wrapper classes + data attributes (WS-4: passed to the shared helper) -----
// trust-bar mirrors sgs/container's wrapper (containerKind='section'); its OWN
// block classes + CSS vars + data-* attrs ride through the helper via opts.
$tb_extra_classes = array(
	'sgs-trust-bar',
	'sgs-trust-bar--' . $badge_style,
	'sgs-trust-bar--' . $badge_size,
	esc_attr( $uid ),
);

// --- Scoped uid selector (used for color/border/typography below) ------------
$uid_scope = '.' . esc_attr( $uid );
$root_sel  = $uid_scope . '.wp-block-sgs-trust-bar';

// --- No-inline contract (§A): WP-native color + border supports. -------------
// NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// Base spacing (padding/margin) is a SEPARATE mechanism the wrapper already handles scoped
// internally (reads $attributes['style']['spacing'] directly) — not duplicated
// here.
$tb_extra_scoped_css = '';

// HOVER-state shadow colours (Rule 31, 2026-08-22) — reuse the resting shadow
// SHAPE with the hover colour composed in, emitted as scoped :hover/:focus-within
// rules (a custom property can't carry pseudo-state on its own, unlike the
// resting shape above which is inline via $styles[]). Deferred to here because
// $uid_scope isn't defined at the icon-circle/$styles[] block above.
if ( 'icon-circle' === $badge_style && '' !== $icon_circle_shadow_colour_hover ) {
	$safe_icon_circle_shadow_hover = sgs_shadow_value_composed( $icon_circle_shadow, $icon_circle_shadow_colour_hover );
	if ( '' !== $safe_icon_circle_shadow_hover ) {
		// sgs-shadow-fallback: hover state only; the resting rule carries the forced-colours fallback
		$tb_extra_scoped_css .= sgs_hover_state_rules( $uid_scope . ' .sgs-trust-bar__circle', 'box-shadow:' . $safe_icon_circle_shadow_hover, ':focus-within' );
	}
} elseif ( 'icon-circle' === $badge_style && '' !== $icon_circle_shadow ) {
	// AUTOMATIC LIFT (design H4) — only when this instance has NO explicit hover colour.
	$tb_extra_scoped_css .= sgs_shadow_hover_rules(
		$uid_scope . ' .sgs-trust-bar__circle',
		$icon_circle_shadow,
		$icon_circle_shadow_colour,
		$attributes,
		( $block instanceof \WP_Block ) ? (string) $block->name : ''
	);
}

// HOVER-state background colours (colour-conformance 2026-09-06 closeout) —
// emit custom properties scoped to .sgs-trust-bar__circle:hover/:focus-visible.
// Both flat colour and gradient are emitted when set, allowing style.css to
// layer them (gradient wins via background-image order).
if ( 'icon-circle' === $badge_style && ( '' !== $circle_bg_hover_value || '' !== $circle_bg_gradient_hover_value ) ) {
	$hover_bg_decls = array();
	if ( '' !== $circle_bg_hover_value ) {
		$hover_bg_decls[] = '--sgs-trust-badge-circle-bg-hover:' . $circle_bg_hover_value;
	}
	if ( '' !== $circle_bg_gradient_hover_value ) {
		$hover_bg_decls[] = '--sgs-trust-badge-circle-bg-gradient-hover:' . $circle_bg_gradient_hover_value;
	}
	if ( $hover_bg_decls ) {
		$tb_extra_scoped_css .= $uid_scope . ' .sgs-trust-bar__circle:hover,' . $uid_scope . ' .sgs-trust-bar__circle:focus-visible{' . implode( ';', $hover_bg_decls ) . ';}';
	}
}

$tb_style_engine_args = array();


// --- Root-element background + text colour (+ hover), no-inline contract. ----
// supports.color is ALL-FALSE (native colour UI retired in favour of the
// SgsColourPanel rows below); this block paints background/text itself via
// scoped CSS, mirroring sgs/site-header-row's colour block + sgs/text's
// gradient-capable text-colour mechanism (D636 — the sibling `{attr}Gradient`
// wins over the flat value).
$tb_root_colour_decls = array();

$tb_bg_decl = sgs_background_paint_decl( $root_background_colour, $root_background_colour_gradient );
if ( '' !== $tb_bg_decl ) {
	$tb_root_colour_decls[] = $tb_bg_decl;
}

$tb_text_colour_effective = sgs_resolve_text_colour_or_gradient( $text_colour, $root_text_colour_gradient );
if ( '' !== $tb_text_colour_effective ) {
	$tb_text_colour_decl = sgs_text_colour_decl( $tb_text_colour_effective );
	if ( '' !== $tb_text_colour_decl ) {
		$tb_root_colour_decls[] = $tb_text_colour_decl;
	}
}

$tb_root_colour_hover_decls = array();

$tb_bg_hover_decl = sgs_background_paint_decl( $root_background_colour_hover, $root_background_colour_hover_gradient );
if ( '' !== $tb_bg_hover_decl ) {
	$tb_root_colour_hover_decls[] = $tb_bg_hover_decl;
}

$tb_text_colour_hover_effective = sgs_resolve_text_colour_or_gradient( $root_text_colour_hover, $root_text_colour_hover_gradient );
if ( '' !== $tb_text_colour_hover_effective ) {
	$tb_text_colour_hover_decl = sgs_text_colour_decl( $tb_text_colour_hover_effective );
	if ( '' !== $tb_text_colour_hover_decl ) {
		$tb_root_colour_hover_decls[] = $tb_text_colour_hover_decl;
	}
}

if ( $tb_root_colour_decls || $tb_root_colour_hover_decls ) {
	$tb_extra_scoped_css .= sgs_emit_state_colour_css( $root_sel, $tb_root_colour_decls, $tb_root_colour_hover_decls );
}

// Icon colour on hover: an item's icon reads --sgs-trust-badge-icon-colour (set from iconColour on the bar, in both
// icon styles), so the hover colour re-points that property on the item (`.sgs-trust-bar__badge`) while it is hovered
// or focused; the plain and circled icons both follow.
$tb_icon_colour_hover = '' !== ( $attributes['iconColourHover'] ?? '' ) ? sgs_colour_value( $attributes['iconColourHover'] ) : '';
if ( '' !== $tb_icon_colour_hover && in_array( $badge_style, array( 'icon-circle', 'icon-bare' ), true ) ) {
	$tb_extra_scoped_css .= sgs_emit_state_colour_css(
		$uid_scope . ' .sgs-trust-bar__badge',
		array(),
		array( '--sgs-trust-badge-icon-colour:' . $tb_icon_colour_hover )
	);
}

// `@supports not (background-clip: text)` fallback rules — no-op ('') for a
// flat colour, only emit real CSS when the effective value was a gradient.
$tb_extra_scoped_css .= sgs_text_colour_gradient_fallback_rule( $root_sel, $tb_text_colour_effective );
$tb_extra_scoped_css .= sgs_hover_media_wrap(
	sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $root_sel . ':hover', $tb_text_colour_hover_effective )
);
$tb_extra_scoped_css .= sgs_text_colour_gradient_fallback_rule( $root_sel . ':focus-visible', $tb_text_colour_hover_effective );

$tb_extra_attrs = array();

// data-columns removed: grid columns are now driven by gridTemplateColumns attr
// via the universal wrapper mechanism. No CSS selector overrides needed.

if ( $tb_overflow_drop ) {
	// view.js (overflow-drop.js) reads this to find blocks to measure; the
	// value is also the CSS hook if a future variant needs one.
	$tb_extra_attrs['data-overflow-mode'] = 'drop';
}

// Landmark name. A <section> is a region landmark only when it has a name, and a <nav> or <aside> is a landmark whatever
// its name, so:
// - the Landmark label setting names the bar on every tag (a <div>, <header> or <footer> gets role="region" so the name
// is valid on it);
// - with no label set, a <nav> or <aside> keeps the default "Trust signals" (a landmark should be told apart from its
// siblings), and every other tag stays unnamed, because a page with several trust bars would otherwise carry the same
// region name more than once (axe landmark-unique) and a decorative strip does not need a landmark of its own.
$tb_tag_name = isset( $attributes['tagName'] ) ? sanitize_key( $attributes['tagName'] ) : 'section';
$tb_label    = isset( $attributes['ariaLabel'] ) && is_string( $attributes['ariaLabel'] ) ? trim( sanitize_text_field( $attributes['ariaLabel'] ) ) : '';
if ( '' !== $tb_label ) {
	$tb_extra_attrs['aria-label'] = $tb_label;
	if ( in_array( $tb_tag_name, array( 'div', 'header', 'footer' ), true ) ) {
		$tb_extra_attrs['role'] = 'region';
	}
} elseif ( in_array( $tb_tag_name, array( 'nav', 'aside' ), true ) ) {
	$tb_extra_attrs['aria-label'] = __( 'Trust signals', 'sgs-blocks' );
}

// Wrapper opts — the helper owns the OUTER <div> wrapper + any mirrored
// container layers (bg/width/etc. when the operator sets them);
// trust-bar keeps its own interior (title + badges) as $inner_html.
$tb_wrapper_opts = array(
	'tag'           => isset( $attributes['tagName'] ) ? sanitize_key( $attributes['tagName'] ) : 'section',
	'extra_classes' => $tb_extra_classes,
	'extra_styles'  => $styles,
	'extra_attrs'   => $tb_extra_attrs,
);

// --- Title colour (no-inline contract: scoped rule, not inline style=) -------

// ── Border (width, style, colour, gradient ring, none override, radius at
// three tiers) through the shared assembler. The base rule prints before the
// tier rules so a tablet or mobile radius (same specificity) wins in its query.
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
	$tb_extra_scoped_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
$tb_extra_scoped_css .= implode( '', $border['rules'] );
if ( $border['hover'] ) {
	$tb_extra_scoped_css .= sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// The icon circle's own border (icon-circle badges only): width, style, colour, hover colour and radius through the
// assembler, printed on the circle. style.css's fallback (no width, a faint solid colour, a full circle) shows through
// whatever is left unset.
if ( 'icon-circle' === $badge_style ) {
	$tb_circle_sel    = $root_sel . ' .sgs-trust-bar__circle';
	$tb_circle_border = sgs_border_element_decls(
		$attributes,
		'iconCircle',
		$tb_circle_sel,
		array(
			'colour' => array(
				'base'  => 'iconCircleBorderColour',
				'hover' => 'iconCircleBorderColourHover',
			),
		)
	);
	if ( $tb_circle_border['base'] ) {
		$tb_extra_scoped_css .= $tb_circle_sel . '{' . implode( ';', $tb_circle_border['base'] ) . ';}';
	}
	$tb_extra_scoped_css .= implode( '', $tb_circle_border['rules'] );
	if ( $tb_circle_border['hover'] ) {
		$tb_extra_scoped_css .= sgs_hover_state_rules( $tb_circle_sel, implode( ';', $tb_circle_border['hover'] ) );
	}
	if ( $tb_circle_border['tablet'] ) {
		$tb_extra_scoped_css .= sgs_emit_tier_decls( $tb_circle_sel, array( 'tablet' => $tb_circle_border['tablet'] ) );
	}
	if ( $tb_circle_border['mobile'] ) {
		$tb_extra_scoped_css .= sgs_emit_tier_decls( $tb_circle_sel, array( 'mobile' => $tb_circle_border['mobile'] ) );
	}
}
if ( $border['tablet'] ) {
	$tb_extra_scoped_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$tb_extra_scoped_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

// Colour is emitted into $tb_extra_scoped_css below (keyed on $uid_scope); the
// element itself carries only its class — font-size/weight/style land via the
// existing sgs_typography_css_rule() helper further down.
// Hover state (colour-conformance bg-layer pass, 2026-09-07): the "title"
// element's block.json attrMap ONLY carries css:color (titleColour) and its
// own css:background-image gradient sibling (titleColourGradient) — no
// css:background-color exists on this element (that lives on the separate
// "wrapper" element, a different selector: $root_sel, not $tb_title_sel).
// No real background paint to collide with; sgs_text_states_css() is safe.
$tb_title_sel         = $uid_scope . ' .sgs-trust-bar__title';
$tb_extra_scoped_css .= sgs_text_states_css(
	$tb_title_sel,
	$attributes,
	array(
		'base'           => 'titleColour',
		'hover'          => 'titleColourHover',
		'gradient'       => 'titleColourGradient',
		'hover_gradient' => 'titleColourHoverGradient',
	)
);

// D636/D644 icon/SVG gradient — one rule paints every outline (default,
// non-'filled') badge's icon stroke; a 'filled' badge's `fill` paint is
// deliberately out of scope (css:fill territory). Both states resolved
// together via sgs_icon_gradient_states_css() (2026-09-06 close-out) —
// lucide-only badge glyphs, so the icon source is hardcoded here.
$tb_icon_grad_sel = $uid_scope . ( 'icon-bare' === $badge_style ? ' .sgs-trust-bar__icon svg' : ' .sgs-trust-bar__circle svg' );
$tb_stroke_grad   = sgs_icon_gradient_states_css( 'lucide', $icon_colour_gradient, $icon_colour_hover_gradient, $uid, $tb_icon_grad_sel );
if ( $tb_stroke_grad['css'] ) {
	$tb_extra_scoped_css .= implode( '', $tb_stroke_grad['css'] );
}

// Badge-item spacing (itemGap / itemPadding tier objects) and a non-default icon stroke width.
$tb_extra_scoped_css .= sgs_trust_bar_item_css( $attributes, $root_sel );
$tb_extra_scoped_css .= sgs_trust_bar_icon_stroke_force_css( $attributes, $badge_style, $uid_scope );

// Text-only badge look (fill, border, corner radius). The separator glyph is the same in every badge style: a row prints
// it as a sibling after each badge, a grid inside each badge (a grid gives every direct child a cell); its colour, and
// the grid's per-device rules (the end of each row, a centred last row), are scoped CSS.
// A text badge width saved by the old single-length control ("2px") is that width on every side: the assembler reads a box.
$tb_badge_attributes = $attributes;
if ( is_string( $tb_badge_attributes['textBadgeBorderWidth'] ?? null ) && '' !== trim( $tb_badge_attributes['textBadgeBorderWidth'] ) ) {
	$tb_badge_attributes['textBadgeBorderWidth'] = array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), trim( $tb_badge_attributes['textBadgeBorderWidth'] ) );
}
$tb_extra_scoped_css .= sgs_trust_bar_text_badge_css( $tb_badge_attributes, $badge_style, $root_sel );
$tb_sep_glyph         = sgs_trust_bar_separator_glyph( $attributes );
$tb_sep_cell          = 'grid' === ( $attributes['layout'] ?? '' );
$tb_separator_html    = $tb_sep_cell ? '' : sgs_trust_bar_separator_html( $tb_sep_glyph );
$tb_cell_separator    = $tb_sep_cell ? sgs_trust_bar_separator_html( $tb_sep_glyph, true ) : '';
$tb_extra_scoped_css .= sgs_trust_bar_separator_css( $attributes, $uid_scope );

// --- Optional title -----------------------------------------------------------
// Guard against whitespace-only or HTML-only values (e.g. an empty <br> saved
// by RichText) so an unset title never renders a visible element.
$title_html        = '';
$block_title_plain = trim( wp_strip_all_tags( $block_title ) );
if ( $block_title_plain ) {
	$title_html = sprintf(
		'<p class="sgs-trust-bar__title">%s</p>',
		sgs_rich_text_kses( $block_title, true, 'body' )
	);
}

// =============================================================================
// TYPED MODE — curated items[] render.
// =============================================================================
$items = $attributes['items'] ?? array();

// --- Label colour (no-inline contract: scoped rule, not inline style=) -------
// Applies to the text-only / image-badge badge-label element; the icon-circle
// variant's label colour is a separate mechanism (--sgs-trust-badge-text-colour
// CSS var, emitted above). Colour lands in $tb_extra_scoped_css below (keyed on
// $uid_scope); font-size/weight/style via sgs_typography_css_rule() further down.
// Hover state (colour-conformance bg-layer pass, 2026-09-07): the
// "badge-label" element's block.json attrMap ONLY carries css:color
// (labelColour) and its own css:background-image gradient sibling
// (labelColourGradient) — no css:background-color exists on this element
// (that lives on the separate "wrapper" element, a different selector).
// No real background paint to collide with; sgs_text_states_css() is safe.
// One Label colour paints the label whichever style prints it. A text-only or image-badge bar paints `__badge-label` with it
// always (the default is the theme text colour), exactly as before. An icon bar's label (`__label`) takes its colour from
// textColour through --sgs-trust-badge-text-colour, so the Label colour paints it only once the bar STORES a label colour
// other than the default, or a gradient, or a hover colour (a stored value was dead on an icon bar until now); an icon bar
// that stores none keeps what it draws today. "Stored" is what the post holds: the value WordPress fills in from the
// default is not stored.
$tb_label_map    = array(
	'base'           => 'labelColour',
	'hover'          => 'labelColourHover',
	'gradient'       => 'labelColourGradient',
	'hover_gradient' => 'labelColourHoverGradient',
);
$tb_stored_attrs = ( $block instanceof \WP_Block && is_array( $block->parsed_block['attrs'] ?? null ) ) ? $block->parsed_block['attrs'] : $attributes;
$tb_label_stored = false;
foreach ( $tb_label_map as $tb_label_key ) {
	$tb_label_value = trim( (string) ( $tb_stored_attrs[ $tb_label_key ] ?? '' ) );
	if ( '' !== $tb_label_value && ! ( 'labelColour' === $tb_label_key && 'text' === $tb_label_value ) ) {
		$tb_label_stored = true;
	}
}
$tb_extra_scoped_css .= sgs_text_states_css( $uid_scope . ' .sgs-trust-bar__badge-label', $attributes, $tb_label_map );
if ( $tb_label_stored && ( 'icon-circle' === $badge_style || 'icon-bare' === $badge_style ) ) {
	$tb_extra_scoped_css .= sgs_text_states_css( $uid_scope . ' .sgs-trust-bar__label', $attributes, $tb_label_map );
}

// --- image-badge appearance (no-inline contract: scoped rule, not inline style=) -----
// The badge pictures are the `badge` slot (Spec 49 §8.3): the shared media renderer prints each as a group that IS the
// badge's picture box (`.sgs-trust-bar__badge-img`). The block's Width (60px when unset), Fit (contain when unset:
// logos and certification marks are never cropped), Radius, Shape and Colour belong to the slot; the shadow stays the
// block's own and follows the picture's corners. Only emitted when the variant is active.
$tb_media_css    = '';
$tb_render_badge = static function ( array $item, int $index ): string {
	unset( $item, $index );
	return '';
};
if ( 'image-badge' === $badge_style ) {
	require_once dirname( __DIR__, 3 ) . '/includes/media/render-item-slot.php';
	$tb_media_attrs = $attributes;
	if ( array() === sgs_media_item_device_tiers( $tb_media_attrs['badgeFit'] ?? null ) ) {
		$tb_media_attrs['badgeFit'] = array( 'desktop' => 'contain' );
	}
	$tb_render_badge = sgs_media_item_renderer(
		sgs_media_item_slot_for( $block, 'badge' ),
		$tb_media_attrs,
		'sgs/trust-bar',
		$uid . '-media',
		array(
			'desktop' => 0,
			'tablet'  => 0,
			'mobile'  => 0,
		),
		$tb_media_css,
		'sgs-trust-bar__badge-img'
	);
}

if ( 'image-badge' === $badge_style ) {
	$img_sel = $uid_scope . ' .sgs-trust-bar__badge-img';

	// The box is 60px wide unless the client sets a Width (the atom's rule then sizes it).
	if ( array() === array_filter( sgs_media_device_values( $attributes['badgeWidth'] ?? null ), static fn( $v ): bool => null !== $v ) ) {
		$tb_extra_scoped_css .= $img_sel . '{width:60px}';
	}

	// The shadow sits on the picture itself, so it follows the Radius and Shape the slot gives it.
	// sgs_shadow_value_composed() composes the SHAPE-only attr (D621/D622
	// colour-panel split) with the separate colour attr; an empty/invalid
	// stored shape resolves to '' so no declaration is emitted.
	// The resting declaration carries the forced-colours outline fallback.
	$img_shadow_sel = $img_sel . ' .sgs-media-el';
	$img_decls      = sgs_shadow_box_decls( $badge_image_shadow, $badge_image_shadow_colour );
	if ( array() !== $img_decls ) {
		$tb_extra_scoped_css .= $img_shadow_sel . '{' . implode( ';', $img_decls ) . '}';
	}

	// HOVER-state shadow colour (Rule 31, 2026-08-22) — same shape as the
	// icon-circle hover rule above.
	if ( '' !== $badge_image_shadow_colour_hover ) {
		$safe_badge_image_shadow_hover = sgs_shadow_value_composed( $badge_image_shadow, $badge_image_shadow_colour_hover );
		if ( '' !== $safe_badge_image_shadow_hover ) {
			// sgs-shadow-fallback: hover state only; the resting rule carries the forced-colours fallback
			$tb_extra_scoped_css .= sgs_hover_state_rules( $img_shadow_sel, 'box-shadow:' . $safe_badge_image_shadow_hover, ':focus-within' );
		}
	} elseif ( '' !== $badge_image_shadow ) {
		// AUTOMATIC LIFT (design H4) — only when this instance has NO explicit hover colour.
		$tb_extra_scoped_css .= sgs_shadow_hover_rules(
			$img_shadow_sel,
			$badge_image_shadow,
			$badge_image_shadow_colour,
			$attributes,
			( $block instanceof \WP_Block ) ? (string) $block->name : ''
		);
	}
}

// --- Build badge items HTML ---------------------------------------------------
$items_html = '';

// Sibling offset for the per-badge `:nth-child(N)` scoped rules below.
//
// `:nth-child` counts EVERY element sibling, so N is only the badge's own
// 1-based position when the badges are the sole children of their parent.
// Two compositions exist, both decided further down (see the $badges_html
// ternary and the SGS_Container_Wrapper::render() call):
// * marquee layer stored  → badges are wrapped in `.sgs-trust-bar__track`, which
// therefore contains ONLY badges → offset 0.
// * no marquee layer → badges are passed to the wrapper as
// `$title_html . $badges_html`, so a rendered title is an element sibling
// immediately before badge 1 → offset 1.
// A block with no marquee layer is the common case, so the offset case is the DEFAULT
// rendering path, not an edge case.
//
// This is derived from the SAME two variables that compose the parent, so it
// cannot silently drift. ⚠ If another element is ever added as a sibling of the
// badges, extend this expression — do not add the element and leave this alone.
$tb_badge_offset = ( ! $tb_marquee_track && '' !== $title_html ) ? 1 : 0;
// A row prints a separator sibling after every badge, so badge N is child 2N-1 there.
$tb_badge_stride = '' !== $tb_separator_html ? 2 : 1;

// The grid's separators and centred last row need the device's column count and the same sibling offset.
$tb_columns_authored  = ( $block instanceof \WP_Block && is_array( $block->parsed_block['attrs']['columns'] ?? null ) ) ? $block->parsed_block['attrs']['columns'] : array();
$tb_extra_scoped_css .= sgs_trust_bar_grid_css( $attributes, $uid_scope, sgs_trust_bar_tier_columns( $attributes, $tb_columns_authored ), $tb_badge_offset, $tb_sep_glyph, '' !== $title_html );

foreach ( $items as $tb_item_index => $item ) {
	$item       = is_array( $item ) ? $item : array();
	$item_label = isset( $item['label'] ) ? sanitize_text_field( (string) $item['label'] ) : '';
	$item_url   = isset( $item['url'] ) ? (string) $item['url'] : '';
	// `linkSource`: the typed url ('') or a page / Site Info link / back to top
	// (includes/helpers-link-source.php), resolved before the link is built.
	$item_url_source = is_string( $item['linkSource'] ?? null ) ? $item['linkSource'] : '';
	$item_url        = sgs_link_source_href( $item_url_source, $item_url );
	// Task 2.1) resolved via sgs_link_attributes() — url/linkTarget/linkRel are
	// the existing per-item storage keys, mapped to the shared SgsLinkControl
	// object shape { url, opensInNewTab, rel } at render time. Existing items
	// with no stored linkTarget default to opensInNewTab=true + rel="noreferrer"
	// to preserve the block's prior hardcoded target="_blank" rel="noopener
	// noreferrer" behaviour.
	$item_link_attrs = sgs_link_attributes(
		array(
			'url'           => $item_url,
			'opensInNewTab' => isset( $item['linkTarget'] ) ? '_blank' === $item['linkTarget'] : true,
			'rel'           => isset( $item['linkRel'] ) && '' !== $item['linkRel'] ? $item['linkRel'] : 'noreferrer',
			'source'        => 'top' === $item_url_source ? 'top' : '',
		)
	);
	$item_attrs      = '';

	if ( ( 'icon-circle' === $badge_style || 'icon-bare' === $badge_style ) && 'none' === sanitize_key( (string) ( $item['icon'] ?? '' ) ) ) {
		// An item whose icon is `none` ("Show icon" off) is its words alone: no icon and no circle, so a row of plain claims
		// draws no box and no height floor (the text-only style's pill draws both).
		$items_html .= sprintf(
			'<div class="sgs-trust-bar__badge"%s><span class="sgs-trust-bar__label">%s</span>%s</div>',
			$item_attrs,
			esc_html( $item_label ),
			$tb_cell_separator
		);
		$items_html .= $tb_separator_html;

	} elseif ( 'icon-circle' === $badge_style || 'icon-bare' === $badge_style ) {
		// Determine which SVG to render inside the circle (icon-bare: on its own, no circle).
		// IconPicker stores the raw Lucide slug directly into item['icon'].
		// Priority: Lucide slug > raw_svg fallback from the cloning icon resolver.
		$icon_slug = isset( $item['icon'] ) ? sanitize_key( (string) $item['icon'] ) : '';
		$raw_svg   = isset( $item['iconSvg'] ) ? (string) $item['iconSvg'] : '';

		$tb_custom_svg = false;
		if ( '' !== $icon_slug ) {
			// IconPicker stores the slug directly — resolved, sanitised through the same
			// wp_kses allowlist as the raw-SVG branch, `check` for an unknown slug.
			$svg = sgs_trust_bar_library_icon_svg( $icon_slug );
		} elseif ( '' !== $raw_svg ) {
			// Resolver returned a raw SVG fallback (no confident slug match).
			// Sanitise with the existing sgs_svg_kses_allowed_tags() allowlist so
			// only safe SVG drawing elements and attributes are emitted.
			//
			// Strip inline `style="…"` FIRST (2026-09-08 qc-council-scoped fix):
			// a draft's raw SVG can carry its OWN inline colour declaration (e.g.
			// `style="fill: var(--primary-dark)"`), which — being inline — beats
			// this block's own CSS colour rule
			// (`.sgs-trust-bar__circle--filled svg{fill:var(--sgs-trust-badge-icon-fill,
			// currentColor)}`) purely on specificity, regardless of whether the
			// draft's own custom-property name even resolves on this page. Proven
			// live: an unresolved `--primary-dark` collapsed to the CSS initial
			// value (solid black) instead of the operator's chosen icon colour.
			// Scoped to THIS fallback only — `style` stays in the shared
			// `sgs_svg_kses_allowed_tags()` allowlist because responsive-logo's
			// own raw-SVG path (an uploaded brand logo, not an icon-resolver
			// fallback) genuinely needs to keep its own colouring. Strips the
			// ATTRIBUTE only, never `fill`/`stroke` themselves — those stay
			// intact so a deliberately `fill="none"` outline icon keeps its shape.
			$raw_svg = (string) preg_replace( '/\sstyle\s*=\s*(["\']).*?\1/is', '', $raw_svg );
			$svg     = wp_kses( $raw_svg, sgs_svg_kses_allowed_tags() );
			$tb_custom_svg = true;
		} else {
			// No icon set — show the generic check tick so the badge is never blank.
			$svg = sgs_get_lucide_icon( 'check' );
		}

		// D636/D644 icon/SVG gradient — the defs only need to exist ONCE in the
		// DOM (`url(#id)` resolves document-wide); injected into the first
		// rendered badge's SVG only, to avoid a duplicate #id across the loop.
		// Both base + hover defs share the one injection point/flag — a badge
		// icon that never renders (empty items array) means neither is needed.
		if ( ! $tb_stroke_grad_defs_used && ( '' !== $tb_stroke_grad['defs_base'] || '' !== $tb_stroke_grad['defs_hover'] ) ) {
			$svg                      = sgs_svg_inject_defs( $svg, $tb_stroke_grad['defs_base'] );
			$svg                      = sgs_svg_inject_defs( $svg, $tb_stroke_grad['defs_hover'] );
			$tb_stroke_grad_defs_used = true;
		}

		// Per-badge fill style: 'filled' paints a solid glyph (e.g. a filled star),
		// exempting it from the uniform outline default in style.css. An operator
		// can override the fill colour per badge via item.fillColour.
		$is_filled       = isset( $item['fillStyle'] ) && 'filled' === $item['fillStyle'];
		$icon_base_class = 'icon-bare' === $badge_style ? 'sgs-trust-bar__icon' : 'sgs-trust-bar__circle';
		$circle_class    = $icon_base_class . ( $is_filled ? ' ' . $icon_base_class . '--filled' : '' );
		if ( $is_filled && ! empty( $item['fillColour'] ) ) {
			// sgs_colour_value() resolves a token slug → CSS var (or passes a raw
			// colour) and already escapes the value. fillColour VARIES per item, so
			// (FR-32-4, D345) it cannot be a single scoped rule on the block root —
			// emitted into a `:nth-child(N)` scoped rule instead (same mechanism as
			// sgs/pricing-table's per-plan ribbon colour). Every item renders its
			// `.sgs-trust-bar__badge` wrapper unconditionally, so the badge's own
			// 1-based position is $tb_item_index + 1 — PLUS $tb_badge_offset, which
			// accounts for any non-badge element sibling sharing the badges' parent
			// (a rendered title, when no marquee layer is stored). See where it is computed,
			// just above the loop.
			$fill_colour = sgs_colour_value( (string) $item['fillColour'] );
			if ( $fill_colour ) {
				$tb_extra_scoped_css .= $uid_scope . ' .sgs-trust-bar__badge:nth-child(' . ( (int) $tb_item_index * $tb_badge_stride + 1 + $tb_badge_offset ) . ') .' . str_replace( ' ', '.', $circle_class ) . '{--sgs-trust-badge-icon-fill:' . esc_attr( $fill_colour ) . ';}';
			}
		}

		// A custom SVG's wrapper says so (`--custom`): the filled rule reaches its own currentColor shapes only there, so a
		// two-tone library icon (a contrasting dot drawn in currentColor) keeps its second colour (style.css).
		$items_html .= sprintf(
			'<div class="sgs-trust-bar__badge"%s><span class="%s" aria-hidden="true">%s</span><span class="sgs-trust-bar__label">%s</span>%s</div>',
			$item_attrs,
			esc_attr( $circle_class . ( $tb_custom_svg ? ' ' . $icon_base_class . '--custom' : '' ) ),
			$svg,
			esc_html( $item_label ),
			$tb_cell_separator
		);
		$items_html .= $tb_separator_html;

	} elseif ( 'text-only' === $badge_style ) {
		$inner_html = sprintf(
			'<span class="sgs-trust-bar__badge-label sgs-trust-bar__label">%s</span>%s',
			esc_html( $item_label ),
			$tb_cell_separator
		);

		if ( $item_url ) {
			$items_html .= sprintf(
				'<a%s class="sgs-trust-bar__badge"%s>%s</a>',
				$item_link_attrs,
				$item_attrs,
				$inner_html
			);
		} else {
			$items_html .= sprintf( '<div class="sgs-trust-bar__badge"%s>%s</div>', $item_attrs, $inner_html );
		}
		// A separator after every badge (a row); the per-badge :nth-child rules above count it through $tb_badge_stride.
		$items_html .= $tb_separator_html;
	} elseif ( 'image-badge' === $badge_style ) {
		// The badge's picture: the item's own `source`, `alt`, `decorative` and `fit`, printed by the shared media
		// renderer (Spec 49 §8.3). An item with no alt of its own is named by its label.
		$tb_item_key      = ! empty( $item['_key'] ) ? (string) $item['_key'] : 'idx-' . absint( $tb_item_index );
		$tb_item_key_attr = ' data-badge-key="' . esc_attr( $tb_item_key ) . '"';
		$media_item       = $item;
		if ( '' === trim( (string) ( $item['alt'] ?? '' ) ) ) {
			$media_item['alt'] = $item_label;
		}
		$item_attrs   .= $tb_item_key_attr;
		$badge_content = $tb_render_badge( $media_item, (int) $tb_item_index );
		if ( $item_label ) {
			$badge_content .= sprintf(
				'<span class="sgs-trust-bar__badge-label sgs-trust-bar__label">%s</span>',
				esc_html( $item_label )
			);
		}
		$badge_content .= $tb_cell_separator;

		if ( $item_url ) {
			$items_html .= sprintf(
				'<a%s class="sgs-trust-bar__badge"%s>%s</a>',
				$item_link_attrs,
				$item_attrs,
				$badge_content
			);
		} else {
			$items_html .= sprintf( '<div class="sgs-trust-bar__badge"%s>%s</div>', $item_attrs, $badge_content );
		}
		$items_html .= $tb_separator_html;
	}
}

// --- Marquee track wrapper ----------------------------------------------------
// The shared marquee runtime clones the `data-sgs-marquee-set` element and moves every copy.
// A marquee bar prints the set inside its own lane (`.sgs-trust-bar__lane`), so the lane clips and fades the moving
// copies while the title and the pause button, siblings of the lane, stay outside the strip and outside its edge-fade
// mask.
$tb_track_html = $tb_marquee_track
	? '<div class="sgs-trust-bar__track" data-sgs-marquee-set>' . $items_html . '</div>'
	: $items_html;
$badges_html   = $tb_marquee_track
	? '<div class="sgs-trust-bar__lane">' . $tb_track_html . '</div>'
	: $tb_track_html;

// --- Scoped typography <style> ------------------------------------------------
// Label selector covers both variants:
// .sgs-trust-bar__label      → icon-circle variant
// .sgs-trust-bar__badge-label → text-only + image-badge variants
// $uid_scope already declared above (color/border scoped-emit block).
$label_sel = $uid_scope . ' .sgs-trust-bar__label,' . $uid_scope . ' .sgs-trust-bar__badge-label';
$title_sel = $uid_scope . ' .sgs-trust-bar__title';
$typo_css  = sgs_typography_css_rule( $attributes, 'label', $label_sel, '', false, false, sgs_object_attr_keys( $block ) );
$typo_css .= sgs_typography_css_rule( $attributes, 'title', $title_sel, '', false, false, sgs_object_attr_keys( $block ) );
// No-inline contract: combine the color/border scoped rules ($tb_extra_scoped_css,
// built above — includes title/label colour), typography, and the per-item
// image-badge picture rules ($tb_media_css) into ONE <style> tag.
$all_scoped_css = $tb_extra_scoped_css . $typo_css . $tb_media_css;
$style_block    = $all_scoped_css ? '<style>' . wp_strip_all_tags( $all_scoped_css ) . '</style>' : '';

// Overflow mode 'drop' needs the badges to actually wrap onto further rows in
// flex layout (layout='grid' already wraps via grid-auto-flow) so overflow-drop.js
// can find the natural row break and hide anything past row one — a local copy
// of $attributes forces flexWrap='wrap' for THIS render call only, regardless of
// the operator's own flexWrap choice; every other use of $attributes above is
// untouched.
$tb_wrapper_render_attributes = $attributes;
if ( $tb_overflow_drop ) {
	$tb_wrapper_render_attributes['flexWrap'] = 'wrap';
}

// WS-4: outer wrapper via the shared helper; trust-bar keeps its interior.
// $style_block — built entirely from wp_style_engine_get_styles() +
// sgs_typography_css_rule() + sanitised colour/keyword/length values, then
// wp_strip_all_tags()'d (§D) — no raw user data.
// $title_html  — built with wp_kses_post + esc_attr.
// $badges_html — all user content escaped via esc_html/esc_url/esc_attr/sgs_get_lucide_icon.
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
echo $style_block . SGS_Container_Wrapper::render( $tb_wrapper_render_attributes, $block, $title_html . $badges_html, SGS_Container_Wrapper::resolve_kind( $block, 'section' ), $tb_wrapper_opts );
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
