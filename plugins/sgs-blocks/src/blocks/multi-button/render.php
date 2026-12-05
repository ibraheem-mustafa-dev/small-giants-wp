<?php
/**
 * SGS Multi-Button -- server-side render.
 *
 * Outputs a flex container wrapping one or more sgs/button children.
 * Responsive layout is scoped per-instance via a unique ID.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered inner blocks (sgs/button instances).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';

/**
 * `flexDirection`/`flexWrap`/`alignItems`/`justifyContent` are TIER OBJECTS
 * (Spec 35 pass, {desktop,tablet,mobile}), read via the shared normaliser so
 * an unset attr resolves to `[]` rather than reading a raw array into
 * `esc_attr()`.
 */
$direction_obj    = sgs_responsive_normalise_object( $attributes['flexDirection'] ?? null );
$direction        = esc_attr( $direction_obj['desktop'] ?? 'row' );
$direction_tablet = esc_attr( $direction_obj['tablet'] ?? $direction );
$direction_mobile = esc_attr( $direction_obj['mobile'] ?? 'column' );

// Gap: resolved via the shared helper (handles preset slugs + raw CSS lengths + back-compat).
// Falls back to "12px" matching the block.json default.
// Back-compat: pre-consolidation posts stored a numeric (int) gap value; the old render
// appended "px" via absint(). Append "px" to digit-only strings before the helper so
// sgs_container_gap_value() treats them as raw CSS lengths, not WP preset slugs.
// `gap` is a TIER OBJECT (Spec 35 pass 1, 2026-08-10). ⛔ Never cast it to string —
// it is an ARRAY, and casting emits "Array to string conversion" on every render plus
// literal `gap:Array` in the CSS. Each tier keeps the fallback it had as a flat sibling.
$gap_obj = sgs_responsive_normalise_object( $attributes['gap'] ?? null );
$gap_raw = (string) ( $gap_obj['desktop'] ?? '' );
if ( '' === $gap_raw ) {
	$gap_raw = '12px';
}
if ( preg_match( '/^\d+$/', $gap_raw ) ) {
	$gap_raw = $gap_raw . 'px';
}
$gap_css = sgs_container_gap_value( $gap_raw );
if ( '' === $gap_css ) {
	$gap_css = '12px';
}
$gap_tab_raw = (string) ( $gap_obj['tablet'] ?? '' );
if ( '' !== $gap_tab_raw ) {
	if ( preg_match( '/^\d+$/', $gap_tab_raw ) ) {
		$gap_tab_raw = $gap_tab_raw . 'px';
	}
	$gap_tab_css = sgs_container_gap_value( $gap_tab_raw );
	if ( '' === $gap_tab_css ) {
		$gap_tab_css = $gap_css;
	}
} else {
	$gap_tab_css = $gap_css;
}
// An unset mobile gap inherits tablet, then desktop; the 8px stylesheet default applies only
// when all three tiers are unset.
$gap_mob_raw = '';
foreach ( array( 'mobile', 'tablet', 'desktop' ) as $gap_mob_tier ) {
	$gap_mob_raw = (string) ( $gap_obj[ $gap_mob_tier ] ?? '' );
	if ( '' !== $gap_mob_raw ) {
		break;
	}
}
$gap_mob_css = '8px';
if ( '' !== $gap_mob_raw ) {
	if ( preg_match( '/^\d+$/', $gap_mob_raw ) ) {
		$gap_mob_raw = $gap_mob_raw . 'px';
	}
	$gap_mob_resolved = sgs_container_gap_value( $gap_mob_raw );
	if ( '' !== $gap_mob_resolved ) {
		$gap_mob_css = $gap_mob_resolved;
	}
}

// An unset device tier inherits from the tier above: mobile reads tablet, tablet reads desktop.
// Direction, cross-axis alignment and gap keep their own mobile defaults below (the block's
// stacked mobile look).
$justify_content_obj    = sgs_responsive_normalise_object( $attributes['justifyContent'] ?? null );
$justify_content        = esc_attr( $justify_content_obj['desktop'] ?? 'flex-start' );
$justify_content_tablet = esc_attr( $justify_content_obj['tablet'] ?? $justify_content );
$justify_content_mobile = esc_attr( $justify_content_obj['mobile'] ?? $justify_content_tablet );

// Default `nowrap` = the CSS initial value (D228: a hardcoded non-initial default
// that overrides the draft's faithfully-ABSENT flex-wrap is a cheat to remove). A
// draft button group with no `flex-wrap` (e.g. `.sgs-hero__ctas`) is `nowrap` — the
// buttons stay in a ROW (shrinking to fit) until the device-tier `flex-direction`
// switches to column at 767px.
$wrap_obj    = sgs_responsive_normalise_object( $attributes['flexWrap'] ?? null );
$wrap        = esc_attr( $wrap_obj['desktop'] ?? 'nowrap' );
$wrap_tablet = esc_attr( $wrap_obj['tablet'] ?? $wrap );
$wrap_mobile = esc_attr( $wrap_obj['mobile'] ?? $wrap_tablet );

$align_items_obj = sgs_responsive_normalise_object( $attributes['alignItems'] ?? null );
$align_items     = esc_attr( $align_items_obj['desktop'] ?? 'center' );
// Cross-axis alignment is responsive (D288). Mobile defaults to `stretch` — mobile
// is a flex COLUMN (directionMobile default 'column'), and `stretch` is the CSS
// column default, so the cloned/authored buttons stack FULL-WIDTH on mobile like a
// draft's default column flex. Tablet (a row by default) inherits the base value.
$align_items_tablet = esc_attr( $align_items_obj['tablet'] ?? $align_items );
$align_items_mobile = esc_attr( $align_items_obj['mobile'] ?? 'stretch' );

// Generate a unique ID so responsive CSS is scoped per block instance.
$uid      = wp_unique_id( 'sgs-mb-' );
$root_sel = '.' . $uid . '.sgs-multi-button';

// The buttons' flex row sits on whichever element holds them: the root, or the
// wrapper's content band (`>.sgs-container__inner`, rendered when a content width,
// or band padding is set). When the band renders the root becomes a
// plain block so the band keeps its own width and centring.
$flex_sel = $root_sel . ',' . $root_sel . '>.sgs-container__inner';

// Build scoped responsive CSS using concatenation (WPCS: no variable interpolation in strings).
$css  = $root_sel . ':has(>.sgs-container__inner){display:block;}';
$css .= $flex_sel . '{';
$css .= 'display:flex;';
$css .= 'flex-direction:' . $direction . ';';
$css .= 'flex-wrap:' . $wrap . ';';
$css .= 'gap:' . $gap_css . ';';
$css .= 'justify-content:' . $justify_content . ';';
$css .= 'align-items:' . $align_items . ';';
$css .= '}';

// Tablet breakpoint (768px to 1023px — device-tier standard,
// .claude/rules/cloning-pipeline.md's breakpoint-discipline rule).
$css .= SGS_Breakpoints::media( 'tablet' ) . ' and ' . SGS_Breakpoints::query( 'tablet-up' ) . '{';
$css .= $flex_sel . '{';
$css .= 'flex-direction:' . $direction_tablet . ';';
$css .= 'flex-wrap:' . $wrap_tablet . ';';
$css .= 'gap:' . $gap_tab_css . ';';
$css .= 'justify-content:' . $justify_content_tablet . ';';
$css .= 'align-items:' . $align_items_tablet . ';';
$css .= '}}';

// Mobile breakpoint (max 767px — device-tier standard; was 768px, see above).
$css .= SGS_Breakpoints::media( 'mobile' ) . '{';
$css .= $flex_sel . '{';
$css .= 'flex-direction:' . $direction_mobile . ';';
$css .= 'flex-wrap:' . $wrap_mobile . ';';
$css .= 'gap:' . $gap_mob_css . ';';
$css .= 'justify-content:' . $justify_content_mobile . ';';
$css .= 'align-items:' . $align_items_mobile . ';';
$css .= '}}';

// ── Child button radius tiers ──────────────────────────────────────────────
// `--sgs-mb-btn-radius-{corner}` are the fallbacks the child buttons' own style.css
// reads via var(); each tier re-declares it inside the matching @media so a
// per-breakpoint radius actually reaches them. One property per corner
// (`--sgs-mb-btn-radius-top-left` …) prints only for a corner that tier sets, so
// a narrower tier overrides just its own corners and an untouched corner keeps
// the wider tier's value, or the framework default when no tier sets it.
$mb_radius_tiers = sgs_responsive_normalise_object( $attributes['childBtnBorderRadius'] ?? null, true );
$mb_radius_base  = sgs_corner_object_property_list( $mb_radius_tiers['desktop'] ?? array(), '--sgs-mb-btn-radius-' );
$mb_radius_tab   = sgs_corner_object_property_list( $mb_radius_tiers['tablet'] ?? array(), '--sgs-mb-btn-radius-' );
$mb_radius_mob   = sgs_corner_object_property_list( $mb_radius_tiers['mobile'] ?? array(), '--sgs-mb-btn-radius-' );
if ( $mb_radius_base ) {
	$css .= $root_sel . '{' . implode( ';', $mb_radius_base ) . ';}';
}
if ( $mb_radius_tab ) {
	$css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $mb_radius_tab ) );
}
if ( $mb_radius_mob ) {
	$css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mb_radius_mob ) );
}

// NO-INLINE: this block emits zero inline style property declarations.
// Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// Emit them scoped to the SAME `#{uid}.sgs-multi-button` selector the flex
// CSS already targets, via the stable core style engine (mirrors sgs/label's
// pattern).

// D635-pattern migration: text now reads from the flat textColour attr
// (SgsColourPanel), not native style.color.text (supports.color.text is now
// false). Background (colour + gradient, resting + hover) is owned by the
// shared fill emitter below, NOT by the style engine and NOT by
// supports.color.gradients.
//
// supports.color.gradients was `true` here, so CORE rendered its own gradient
// panel in the Styles tab, competing with the SGS colour panel — the client
// saw two and could not tell which won. Switching the flag off alone would
// have REMOVED the only gradient control this block had, because the sole
// gradient read was $attributes['style']['color']['gradient'] (core's own
// storage). The flag flip is therefore PAIRED with a block-private
// backgroundColourGradient exposed through fillRow(), so capability is moved
// rather than lost.

// Background moved to ::after layer (2026-09-07, colour-conformance FILL closeout)
// to make room for text-gradient which needs background-clip:text on the element.
// sgs_block_background_layer_css() emits position:relative + the ::after layer;
// the wrapper element itself becomes the layer that text-gradient clips to.
$mb_bg_normal = sgs_css_gradient_value( (string) ( $attributes['backgroundColourGradient'] ?? '' ) );
if ( '' === $mb_bg_normal ) {
	$mb_bg_normal = sgs_colour_value( (string) ( $attributes['backgroundColour'] ?? '' ) );
}
$mb_bg_hover = sgs_css_gradient_value( (string) ( $attributes['backgroundColourHoverGradient'] ?? '' ) );
if ( '' === $mb_bg_hover ) {
	$mb_bg_hover = sgs_colour_value( (string) ( $attributes['backgroundColourHover'] ?? '' ) );
}
$mb_fill_css = sgs_block_background_layer_css( $root_sel, $mb_bg_normal, $mb_bg_hover );
if ( '' !== $mb_fill_css ) {
	$css .= $mb_fill_css;
}

// Text colour + gradient, resting + hover (colour-conformance FILL closeout 2026-09-07).
// Trio: textColour (flat), textColourGradient, textColourHover (flat),
// textColourHoverGradient. sgs_resolve_text_colour_or_gradient() picks the
// gradient if valid, else falls back to flat. sgs_text_colour_decl() emits
// the right CSS (bare color: for flat, or background-clip:text for gradient).
// sgs_text_colour_gradient_fallback_rule() adds the @supports fallback.
// sgs_hover_state_rules() wraps the hover pair in :hover/:focus-visible.
$mb_text_normal_resolved = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColour'] ?? '' ),
	(string) ( $attributes['textColourGradient'] ?? '' )
);
$mb_text_normal_decl = sgs_text_colour_decl( $mb_text_normal_resolved );
if ( '' !== $mb_text_normal_decl ) {
	$css .= "{$root_sel}{" . $mb_text_normal_decl . ';}';
}
$css .= sgs_text_colour_gradient_fallback_rule( $root_sel, $mb_text_normal_resolved );

$mb_text_hover_resolved = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColourHover'] ?? '' ),
	(string) ( $attributes['textColourHoverGradient'] ?? '' )
);
if ( '' !== $mb_text_hover_resolved && $mb_text_hover_resolved !== $mb_text_normal_resolved ) {
	$mb_text_hover_decl = sgs_text_colour_decl( $mb_text_hover_resolved );
	if ( '' !== $mb_text_hover_decl ) {
		$css .= sgs_hover_state_rules( $root_sel, $mb_text_hover_decl . ';' );
	}
	$css .= sgs_text_colour_gradient_fallback_rule( $root_sel . ':hover', $mb_text_hover_resolved );
}
// Base padding/margin are NOT read here (2026-08-27). They were, and that was a
// genuine DOUBLE EMISSION: this block calls SGS_Container_Wrapper::render() below
// with kind='content' and no `container_queries` opt, so the wrapper's own base
// spacing branch (class-sgs-container-wrapper.php:1904-1937) already read the very
// same values and painted them on ITS scoped selector — while the block re-painted
// them on `.{uid}.sgs-multi-button`. One value, two selectors.
//
// Now that base spacing lives in the block-OWNED `padding`/`margin` attrs, the
// wrapper's owned-attr-first branch picks them up automatically (it is ungated by
// slug, container_kind or any roster), so the wrapper is the SINGLE emitter and the
// fold that stood here is deleted rather than redirected.
// ⛔ Do NOT pass `container_queries => true` for this block to "fix" anything: that
// flag DISABLES the owned-attr read and silently falls it back to native spacing,
// which no longer exists here.
// Preset colour/gradient SLUGS (e.g. backgroundColor:"primary") don't carry a raw
// value for the style engine above — WP paints them via the standard has-* classes
// instead. Re-add those classes onto the wrapper (mirrors sgs/label's step 5).
$mb_preset_classes       = array();
$mb_preset_bg_slug       = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
$mb_preset_text_slug     = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$mb_preset_gradient_slug = isset( $attributes['gradient'] ) ? sanitize_html_class( $attributes['gradient'] ) : '';
if ( '' !== $mb_preset_bg_slug ) {
	$mb_preset_classes[] = 'has-background';
	$mb_preset_classes[] = 'has-' . $mb_preset_bg_slug . '-background-color';
}
if ( '' !== $mb_preset_text_slug ) {
	$mb_preset_classes[] = 'has-text-color';
	$mb_preset_classes[] = 'has-' . $mb_preset_text_slug . '-color';
}
if ( '' !== $mb_preset_gradient_slug ) {
	$mb_preset_classes[] = 'has-background';
	$mb_preset_classes[] = 'has-' . $mb_preset_gradient_slug . '-gradient-background';
}

// A2 (D638 §4/§5) — child-button GROUP DEFAULTS, a CSS custom-property
// fallback chain, NOT the Block Context API and NOT editor-time copy-on-
// insert (both rejected, see decisions.md D638 §4). Emitted here as
// `--sgs-mb-btn-<prop>-default` custom properties on THIS block's own
// wrapper element; button/style.css consumes each one as the SECOND
// fallback tier of its own `--sgs-btn-*` var (colour props) or as the FIRST
// var() wrapped around a value (radius/font-size/font-weight — sgs/button
// has no per-instance custom property for those, it wins on selector
// specificity instead, see button/style.css's docblock addition). Custom
// properties are explicitly allowed inline (Spec 32 no-inline contract only
// bans REAL property declarations), so these route through SGS_Container_Wrapper's
// `extra_styles` opt exactly like any other --sgs-* var elsewhere in this
// codebase.
//
// Sanitisation: colours reuse the shared sgs_colour_value() token-or-literal
// resolver (defined in includes/helpers-tokens.php, already loaded via
// render-helpers.php above). Radius/font-size are free-form CSS length
// strings from a TextControl — strip anything that isn't a digit/letter/dot/
// percent so a value can never break out of the custom-property declaration.
// Font-weight is a SelectControl-constrained numeric string (100-900); cast
// through absint() so only a bare number can ever reach the declaration.
$mb_child_defaults = array();
$mb_css_length     = static function ( $value ) {
	return preg_replace( '/[^A-Za-z0-9.%]/', '', (string) $value );
};
if ( isset( $attributes['childBtnBackground'] ) && '' !== $attributes['childBtnBackground'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-bg-default:' . sgs_colour_value( (string) $attributes['childBtnBackground'] );
}
// childBtnBackgroundGradient/Hover(Gradient) (2026-09-06, FILL closeout) — the
// group-default cascade previously only reached RESTING colour; button/
// style.css's own background-image/hover fallback chains had no rung for a
// group default at all. sgs_css_gradient_value() returns '' for anything that
// doesn't parse as a real gradient function, so this can never emit an
// invalid background-image value.
$mb_child_bg_gradient = sgs_css_gradient_value( (string) ( $attributes['childBtnBackgroundGradient'] ?? '' ) );
if ( '' !== $mb_child_bg_gradient ) {
	$mb_child_defaults[] = '--sgs-mb-btn-bg-image-default:' . $mb_child_bg_gradient;
}
if ( isset( $attributes['childBtnBackgroundHover'] ) && '' !== $attributes['childBtnBackgroundHover'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-bg-hover-default:' . sgs_colour_value( (string) $attributes['childBtnBackgroundHover'] );
}
$mb_child_bg_hover_gradient = sgs_css_gradient_value( (string) ( $attributes['childBtnBackgroundHoverGradient'] ?? '' ) );
if ( '' !== $mb_child_bg_hover_gradient ) {
	$mb_child_defaults[] = '--sgs-mb-btn-bg-hover-image-default:' . $mb_child_bg_hover_gradient;
}
if ( isset( $attributes['childBtnTextColour'] ) && '' !== $attributes['childBtnTextColour'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-color-default:' . sgs_colour_value( (string) $attributes['childBtnTextColour'] );
}
// The child buttons' default text colour on hover and keyboard focus: the rung button/style.css reads between a button's own
// colours and its group's resting text colour. Unset, the hover keeps the resting default.
if ( isset( $attributes['childBtnTextColourHover'] ) && '' !== $attributes['childBtnTextColourHover'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-color-hover-default:' . sgs_colour_value( (string) $attributes['childBtnTextColourHover'] );
}
// The child buttons' default border: colour, hover colour, width and style, as the custom properties button/style.css reads
// (a `:where()` ancestor rule of zero specificity, so a button's own preset border still wins). The assembler cannot paint
// it: it prints declarations on an element, and these are defaults handed down to the buttons. Each setting is the shared
// border panel's shape: a string (every side, every device), a box (per side) or a {desktop,tablet,mobile} object. A side
// the box leaves out takes `$fill`; a custom property holds one value per side, so a box prints as a four-value list. The
// tablet and mobile values print as the same properties inside their media queries, on the block's own selector.
$mb_border_tier_props = array(
	'desktop' => array(),
	'tablet'  => array(),
	'mobile'  => array(),
);
$mb_border_list       = static function ( $value, callable $clean, string $fill ): string {
	if ( is_array( $value ) ) {
		$parts = array();
		foreach ( sgs_border_sides() as $side ) {
			$one     = isset( $value[ $side ] ) ? $clean( $value[ $side ] ) : '';
			$parts[] = '' !== $one ? $one : $fill;
		}
		return implode( ' ', $parts );
	}
	return null === $value ? '' : $clean( $value );
};
$mb_border_colour     = static function ( $slug ): string {
	return sgs_colour_value( (string) $slug );
};
$mb_border_style      = static function ( $keyword ): string {
	return sgs_border_style_keyword( $keyword );
};
foreach ( array(
	'--sgs-mb-btn-border-default'       => 'childBtnBorderColour',
	'--sgs-mb-btn-border-hover-default' => 'childBtnBorderColourHover',
) as $mb_border_prop => $mb_border_attr ) {
	foreach ( sgs_border_value_tiers( $attributes[ $mb_border_attr ] ?? null ) as $mb_border_tier => $mb_border_value ) {
		$mb_border_list_value = $mb_border_list( $mb_border_value, $mb_border_colour, 'transparent' );
		if ( '' !== $mb_border_list_value ) {
			$mb_border_tier_props[ $mb_border_tier ][] = $mb_border_prop . ':' . $mb_border_list_value;
		}
	}
}
// 2026-08-30 owner decision (Residual 1, scoped-to-multi-button option). Consumed
// by a `:where(.sgs-multi-button) .sgs-button` rule in button/style.css -- zero
// specificity ancestor, so it never outranks a preset's own border and never
// matches a standalone button (see that rule's comment for the full reasoning).
$mb_border_width_raw = $attributes['childBtnBorderWidth'] ?? null;
$mb_border_tiered    = is_array( $mb_border_width_raw ) && ( isset( $mb_border_width_raw['desktop'] ) || isset( $mb_border_width_raw['tablet'] ) || isset( $mb_border_width_raw['mobile'] ) );
$mb_border_style_by  = sgs_border_value_tiers( $attributes['childBtnBorderStyle'] ?? null );
$mb_border_has_width = false;
foreach ( array( 'desktop', 'tablet', 'mobile' ) as $mb_border_tier ) {
	$mb_border_box      = $mb_border_tiered ? ( $mb_border_width_raw[ $mb_border_tier ] ?? null ) : ( 'desktop' === $mb_border_tier ? $mb_border_width_raw : null );
	$mb_border_shorthand = is_array( $mb_border_box ) ? sgs_box_object_shorthand( $mb_border_box ) : null;
	if ( null !== $mb_border_shorthand ) {
		$mb_border_has_width                       = true;
		$mb_border_tier_props[ $mb_border_tier ][] = '--sgs-mb-btn-border-width-default:' . $mb_border_shorthand;
	}
	// The style travels with the width: a width with no chosen style paints solid
	// (helpers-border-style.php), and a style with no width paints nothing (G5).
	if ( 'desktop' === $mb_border_tier && null !== $mb_border_shorthand ) {
		$mb_border_style_value = $mb_border_list( $mb_border_style_by['desktop'], $mb_border_style, 'solid' );
		$mb_border_tier_props['desktop'][] = '--sgs-mb-btn-border-style-default:' . ( '' !== $mb_border_style_value ? $mb_border_style_value : 'solid' );
	} elseif ( 'desktop' !== $mb_border_tier && null !== $mb_border_style_by[ $mb_border_tier ] && $mb_border_has_width ) {
		$mb_border_tier_props[ $mb_border_tier ][] = '--sgs-mb-btn-border-style-default:' . $mb_border_list( $mb_border_style_by[ $mb_border_tier ], $mb_border_style, 'solid' );
	}
}
$mb_child_defaults = array_merge( $mb_child_defaults, $mb_border_tier_props['desktop'] );
// childBtnBorderRadius is a RESPONSIVE TIER OBJECT (2026-09-07), matching this
// block's own `borderRadius` and every other radius attr in the framework. Its
// three tiers are emitted into this block's own scoped <style> below (search
// "child button radius tiers") rather than here, because $mb_child_defaults
// becomes a single flat `.{wrapper-uid}{…}` rule with no @media of its own.
if ( isset( $attributes['childBtnFontSize'] ) && '' !== $attributes['childBtnFontSize'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-font-size-default:' . $mb_css_length( $attributes['childBtnFontSize'] );
}
if ( isset( $attributes['childBtnFontWeight'] ) && '' !== $attributes['childBtnFontWeight'] ) {
	$mb_child_defaults[] = '--sgs-mb-btn-font-weight-default:' . absint( $attributes['childBtnFontWeight'] );
}

// WS-4: the outer wrapper is now the shared sgs/container element. multi-button keeps
// its own scoped flex CSS (#uid.sgs-multi-button) + the id via extra_attrs; the buttons
// ($content) become the interior. The mirror adds the container width capability.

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
			'gradient'       => 'borderColourGradient',
			'hover'          => 'borderColourHover',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['tablet'] ) {
	$css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}
$css .= implode( '', $border['rules'] );
if ( $border['hover'] ) {
	$css .= sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
// The child buttons' default border at tablet and mobile (the desktop values are the wrapper's custom properties above).
foreach ( array( 'tablet', 'mobile' ) as $mb_border_tier ) {
	if ( $mb_border_tier_props[ $mb_border_tier ] ) {
		$css .= sgs_emit_tier_decls( $root_sel, array( $mb_border_tier => $mb_border_tier_props[ $mb_border_tier ] ) );
	}
}

// wp_strip_all_tags (NOT esc_html) blocks a `</style>` breakout while leaving CSS
// combinators intact (contract §D) — every value reaching $css is either hand-built
// from sanitised scalars above or the output of wp_style_engine_get_styles().
$mb_style = '<style>' . wp_strip_all_tags( $css ) . '</style>';

// ⛔ kind MUST stay 'content'. Do NOT set kind='layout' here.
// 'layout' makes SGS_Container_Wrapper emit its own display:flex / flex-wrap /
// align-items / flex-direction as an INLINE style on this same element, built from
// the separate non-responsive $attributes['flexDirection']. An inline style always
// beats the #uid.sgs-multi-button <style> rule above regardless of specificity or
// @media, so ANY non-empty flexDirection (the cloning converter always sets one)
// pins flex-direction at every viewport and permanently disables this block's own
// direction/directionTablet/directionMobile responsive system.
// 'content' is correct because multi-button already owns display/flex-wrap/gap/
// justify-content/align-items/flex-direction responsively above and needs only the
// width/contentWidth mirror (align/maxWidth/contentWidth + padding/spacing) — the
// same pattern as sgs/quote, sgs/testimonial and sgs/product-card.
// The buttons are always a flex row, so the wrapper reads layout 'flex' unless one is
// stored: that is what turns on its Separators feature
// (helpers-container-separators.php::sgs_container_separators_active). With kind
// 'content' the wrapper emits no display/flex declarations of its own.
$mb_wrapper_attributes = $attributes;
if ( '' === ( is_string( $attributes['layout'] ?? null ) ? $attributes['layout'] : '' ) ) {
	$mb_wrapper_attributes['layout'] = 'flex';
}
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $mb_style CSS is wp_strip_all_tags()'d; SGS_Container_Wrapper::render() escapes its output internally; $content is WP-rendered inner blocks.
echo $mb_style . SGS_Container_Wrapper::render(
	$mb_wrapper_attributes,
	$block,
	$content,
	'content',
	array(
		'tag'           => 'div',
		'extra_classes' => array_merge( array( 'sgs-multi-button', $uid ), $mb_preset_classes ),
		'extra_attrs'   => array( 'id' => esc_attr( $uid ) ),
		'extra_styles'  => $mb_child_defaults,
	)
);
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
