<?php
/**
 * SGS Tabs — server-side render.
 *
 * WS-4 composite wrapper: outer wrapper via SGS_Container_Wrapper (layout kind).
 * data-tabs-block + id attributes are passed via extra_attrs so view.js continues
 * to find the block via document.querySelectorAll('[data-tabs-block]').
 *
 * Builds the tab navigation (role="tablist") and tab panels (role="tabpanel")
 * from the inner sgs/tab child blocks. Handles deep linking via data attributes
 * consumed by view.js.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check. Base spacing/border-radius/max-width/grid stay the WRAPPER's own
 * scoped mechanism (SGS_Container_Wrapper already emits those scoped
 * internally — do NOT duplicate here). This block owns emitting its WP color
 * + border supports into ITS OWN scoped `.{uid}` <style> (composite caveat:
 * these must NOT ride through the wrapper's `extra_styles`, which inlines).
 * Mirrors sgs/hero exactly.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered inner blocks (not used — we render manually).
 * @var \WP_Block $block      Block instance with ->inner_blocks available.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';

// CSS-keyword sanitiser — for free-text attrs concatenated into raw CSS
// declarations (border-style). Letters + hyphen only. Mirrors sgs/hero.
// CSS-length sanitiser — strips everything except digits, dot, %, and unit
// letters so a border-width/radius value can never break out of its
// declaration. Mirrors sgs/hero.
$orientation = $attributes['orientation'] ?? 'horizontal';
$tab_style   = $attributes['tabStyle'] ?? 'underline';
$tab_align   = in_array( $attributes['tabAlignment'] ?? 'start', array( 'start', 'center', 'end', 'stretch' ), true )
	? $attributes['tabAlignment']
	: 'start';
$transition  = isset( $attributes['transitionDuration'] )
	? (int) $attributes['transitionDuration']
	: 200;

// Collect tabs from inner blocks.
$tabs = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- local render.php scope; $tabs is not a WP global.
foreach ( $block->inner_blocks as $inner_block ) {
	if ( 'sgs/tab' !== $inner_block->name ) {
		continue;
	}
	$tabs[] = array( // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- $tabs[] append, not a WP global.
		'label'   => isset( $inner_block->attributes['label'] )
			? (string) $inner_block->attributes['label'] // Typed rich text: sanitised once where it prints.
			: __( 'Tab', 'sgs-blocks' ),
		// Render the EXISTING WP_Block instance — it carries the inherited
		// block context (postId/postType). Re-constructing from parsed_block
		// without passing context strips it, so context-dependent children
		// (core/post-content in the PDP details tab) render EMPTY.
		'content' => $inner_block->render(),
	);
}

// Drop a tab whose rendered content is empty (no text, no media), together
// with its button — mirrors WooCommerce's own core Product Details block.
// Re-indexed via array_values() so the first REMAINING tab becomes the
// active one below ($is_first checks against 0), and the block-id hash
// below counts only the tabs that will actually render.
$hide_empty_tabs = ! isset( $attributes['hideEmptyTabs'] ) || (bool) $attributes['hideEmptyTabs'];
if ( $hide_empty_tabs ) {
	$tabs = array_values( // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- local render.php scope; $tabs is not a WP global.
		array_filter(
			$tabs,
			static function ( $tab ) {
				return ! sgs_tab_content_is_empty( $tab['content'] );
			}
		)
	);
}

if ( empty( $tabs ) ) {
	return;
}

// Generate a stable block ID for ARIA relationships.
$block_id = ! empty( $attributes['anchor'] )
	? sanitize_html_class( $attributes['anchor'] )
	: 'sgs-tabs-' . substr( md5( serialize( $attributes ) . count( $tabs ) ), 0, 8 ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.serialize_serialize -- $attributes is a plain array of scalars from block.json; no objects, no injection risk.

// ─── Inline CSS custom properties ───────────────────────────────────────────
$css_vars = array();

$colour_props = array(
	'tabTextColour'            => '--sgs-tab-text',
	'tabActiveTextColour'      => '--sgs-tab-active-text',
	'tabActiveBgColour'        => '--sgs-tab-active-bg',
	'tabIndicatorColour'       => '--sgs-tab-indicator',
	'tabActiveIndicatorColour' => '--sgs-tab-active-indicator',
	'tabHoverBgColour'         => '--sgs-tab-hover-bg',
);

foreach ( $colour_props as $attr => $prop ) {
	if ( ! empty( $attributes[ $attr ] ) && is_string( $attributes[ $attr ] ) ) {
		$resolved = sgs_colour_value( $attributes[ $attr ] );
		if ( $resolved ) {
			$css_vars[] = $prop . ':' . $resolved;
		}
	}
}

// tabBgColour/panelBgColour gradient siblings (2026-09-06, colour-conformance
// closeout) — same custom-property-gradient shape already proven on
// brand-strip/post-grid/social-icons/form/gallery/before-after/option-picker
// (helpers-tokens.php:953); style.css carries the matching
// background-image:var(--sgs-tab-bg[/panel]-gradient,none) line next to the
// existing background-color/background rule.
$css_vars = array_merge( $css_vars, sgs_custom_property_gradient_decls( 'sgs-tab-bg', $attributes['tabBgColour'] ?? '', $attributes['tabBgColourGradient'] ?? '' ) );
$css_vars = array_merge( $css_vars, sgs_custom_property_gradient_decls( 'sgs-panel-bg', $attributes['panelBgColour'] ?? '', $attributes['panelBgColourGradient'] ?? '', (string) ( $attributes['panelBgColourHover'] ?? '' ), (string) ( $attributes['panelBgColourHoverGradient'] ?? '' ) ) );

$css_vars[] = '--sgs-transition-duration:' . $transition . 'ms';

// ── Tab button padding / min-height / indicator thickness.
// tabPadding is a flat box {top,right,bottom,left} — mirrors sgs/form's submitPadding exactly, resolved to a CSS
// shorthand via the shared sgs_box_object_shorthand() helper and emitted as a
// real scoped declaration below (element-manifest conformance requires
// css:padding to reach a real `padding` property, not a custom-property
// proxy — unlike min-height/indicator-thickness, which style.css already
// reads via var()). tabMinHeight/tabIndicatorThickness stay CSS-length attrs
// sanitised through sgs_css_length_value() and emitted as inline CUSTOM-
// PROPERTY VALUES (allowed under the no-inline contract §A — only real
// property declarations are forbidden); style.css reads each with its
// existing literal as the var() fallback, so an unconfigured client renders
// byte-identical to before.
$tab_padding_box = is_array( $attributes['tabPadding'] ?? null ) ? $attributes['tabPadding'] : array();
$tab_padding     = function_exists( 'sgs_box_object_longhands' ) ? sgs_box_object_longhands( $tab_padding_box, 'padding' ) : null;
$tab_min_height  = sgs_css_length_value( $attributes['tabMinHeight'] ?? '' );
if ( '' !== $tab_min_height ) {
	$css_vars[] = '--sgs-tab-min-height:' . $tab_min_height;
}
// Drives the underline style's box-shadow spread + sliding ::after bar
// (style.css) — the indicator is drawn with box-shadow, not a real CSS
// border, so this is NOT the same custom property SGS_Container_Wrapper's
// own border-width mechanism uses.
$tab_indicator_thickness = sgs_css_length_value( $attributes['tabIndicatorThickness'] ?? '' );
if ( '' !== $tab_indicator_thickness ) {
	$css_vars[] = '--sgs-tab-indicator-thickness:' . $tab_indicator_thickness;
}

// border-colour gradient rollout — resting/active tab indicator + panel
// border. tabIndicatorColour/tabActiveIndicatorColour resolve to css:border-
// color in the DB (the box-shadow underline is this block's visual technique
// for border-colour), so they take the same masked ::before ring mechanism
// as every other border-colour attribute. Non-empty gradient wins over the
// flat colour; each state uses its own selector (not `:hover`) so the ring
// only appears on the tab actually in that state.
// D948-follow-up (2026-09-05) — resting tab TEXT colour/gradient. tabTextColour
// resolves to css:color in the DB (a genuine text row, not border), so it takes
// the text-colour/gradient primitive rather than the masked-ring border
// mechanism above. Resting state only (`:not([aria-selected='true'])`) — mirrors
// the indicator scoping so this override never clobbers the ALREADY-
// selected tab, which stays governed by tabActiveTextColour (untouched here).
$tab_text_effective = sgs_resolve_text_colour_or_gradient( $attributes['tabTextColour'] ?? '', $attributes['tabTextColourGradient'] ?? '' );
$tab_text_decl      = sgs_text_colour_decl( $tab_text_effective );

$tab_indicator_gradient        = sgs_css_gradient_value( $attributes['tabIndicatorColourGradient'] ?? '' );
$tab_active_indicator_gradient = sgs_css_gradient_value( $attributes['tabActiveIndicatorColourGradient'] ?? '' );

// ─── Scoped uid + root selector (NO-INLINE contract §A) ──────────────────────
// Own uid, independent of the wrapper's internal uid — mirrors sgs/hero. Added
// as an extra class so $root_sel resolves against the rendered wrapper element.
$tabs_uid = 'sgs-tabs-uid-' . substr( md5( wp_json_encode( $attributes ) . ( $block->parsed_block['attrs']['anchor'] ?? '' ) ), 0, 8 );
$root_sel = '.' . $tabs_uid . '.wp-block-sgs-tabs';

// ─── Own classes + styles ─────────────────────────────────────────────────────
$extra_classes = array(
	'sgs-tabs',
	'sgs-tabs--' . esc_attr( $orientation ),
	'sgs-tabs--style-' . esc_attr( $tab_style ),
	'sgs-tabs--align-' . esc_attr( $tab_align ),
	$tabs_uid,
);
if ( 'row' === ( $attributes['mobileLayout'] ?? 'stack' ) ) {
	$extra_classes[] = 'sgs-tabs--mobile-row';
}

// Skip-serialised `color` support stops WP auto-adding the standard
// has-*-color / has-*-background-color classes onto the wrapper — re-add them
// manually (mirrors sgs/hero + sgs/quote) so preset palette colours resolve.
$tabs_preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$tabs_preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $tabs_preset_text_slug ) {
	$extra_classes[] = 'has-text-color';
	$extra_classes[] = 'has-' . $tabs_preset_text_slug . '-color';
}
if ( '' !== $tabs_preset_bg_slug ) {
	$extra_classes[] = 'has-background';
	$extra_classes[] = 'has-' . $tabs_preset_bg_slug . '-background-color';
}

// ─── WP-native color / border supports — no-inline contract (§A) ─────────────
// Read the resolved values from $attributes['style'] (still populated — skip-
// serialisation only stops the AUTO-INLINE) and emit into TABS' OWN scoped
// <style> via the stable core API. Mirrors sgs/hero exactly; spacing/max-width/
// grid stay the wrapper's own scoped mechanism (not duplicated here).
$tabs_responsive_css = '';

// A vertical tab list becomes a sideways-scrolling row on phones; its scrollbar (includes/helpers-scrollbar.php) is
// hidden unless the block chooses otherwise.
if ( 'vertical' === $orientation ) {
	$tabs_responsive_css .= sgs_scrollbar_css( "{$root_sel} .sgs-tabs__nav", sgs_scrollbar_style( $attributes['scrollbarStyle'] ?? null, 'hidden' ), \SGS_Breakpoints::query_fractional( 'mobile' ) );
}

$tabs_style_engine_args = array();

$tabs_color_args = array();
if ( isset( $attributes['style']['color']['text'] ) && '' !== $attributes['style']['color']['text'] ) {
	$tabs_color_args['text'] = (string) $attributes['style']['color']['text'];
}
if ( isset( $attributes['style']['color']['background'] ) && '' !== $attributes['style']['color']['background'] ) {
	$tabs_color_args['background'] = (string) $attributes['style']['color']['background'];
}
if ( isset( $attributes['style']['color']['gradient'] ) && '' !== $attributes['style']['color']['gradient'] ) {
	$tabs_color_args['gradient'] = (string) $attributes['style']['color']['gradient'];
}
if ( ! empty( $tabs_color_args ) ) {
	$tabs_style_engine_args['color'] = $tabs_color_args;
}

if ( ! empty( $tabs_style_engine_args ) ) {
	$tabs_scoped_styles = wp_style_engine_get_styles(
		$tabs_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $tabs_scoped_styles['css'] ) ) {
		$tabs_responsive_css .= $tabs_scoped_styles['css'];
	}
}

// border-colour gradient rollout — masked ::before ring per state.
// Resting/active are distinct static selectors (aria-selected), never a CSS
// `:hover`, so hover_paint stays null on every call here. The ring thickness
// follows tabIndicatorThickness so a client who
// sets a custom thickness gets it painted for the gradient path too, not just
// the flat-colour box-shadow path below; '2px' stays the fallback so this is
// byte-identical to before when unset.
$tab_indicator_ring_width = '' !== $tab_indicator_thickness ? $tab_indicator_thickness : '2px';
// A resting tab's hover and keyboard-focus text colour. The selected tab keeps its own.
$tab_text_hover = sgs_colour_value( (string) ( $attributes['tabTextColourHover'] ?? '' ) );
if ( '' !== $tab_text_hover ) {
	$tabs_responsive_css .= sgs_hover_state_rules( "{$root_sel} .sgs-tabs__tab:not([aria-selected='true'])", 'color:' . $tab_text_hover );
}
if ( '' !== $tab_indicator_gradient ) {
	$tabs_responsive_css .= sgs_border_gradient_css(
		"{$root_sel} .sgs-tabs__tab:not([aria-selected='true'])",
		$tab_indicator_gradient,
		null,
		$tab_indicator_ring_width
	);
}
if ( '' !== $tab_active_indicator_gradient ) {
	$tabs_responsive_css .= sgs_border_gradient_css(
		"{$root_sel} .sgs-tabs__tab[aria-selected='true']",
		$tab_active_indicator_gradient,
		null,
		$tab_indicator_ring_width
	);
}
// Panel border colour (resting, hover, gradient ring) through the shared assembler. The stylesheet draws the tab bar's
// divider lines in the same colour through --sgs-panel-border, so a flat resting colour the assembler resolves is also
// printed as that property (a colour per side, which a divider cannot take, leaves the stylesheet's default).
$panel_sel            = "{$root_sel} .sgs-tabs__panel";
$panel_border         = sgs_border_element_decls(
	$attributes,
	'panel',
	$panel_sel,
	array(
		'colour' => array(
			'base'           => 'panelBorderColour',
			'hover'          => 'panelBorderColourHover',
			'gradient'       => 'panelBorderColourGradient',
			'hover_gradient' => 'panelBorderColourHoverGradient',
		),
		'radius' => false,
	)
);
if ( $panel_border['base'] ) {
	$tabs_responsive_css .= $panel_sel . '{' . implode( ';', $panel_border['base'] ) . ';}';
	foreach ( $panel_border['base'] as $panel_border_decl ) {
		if ( 1 === preg_match( '/^border-color:((?:[^\s()]|\([^()]*\))+)$/', $panel_border_decl, $panel_border_flat ) && 'transparent' !== $panel_border_flat[1] ) {
			$css_vars[] = '--sgs-panel-border:' . $panel_border_flat[1];
		}
	}
}
$tabs_responsive_css .= implode( '', $panel_border['rules'] );
if ( $panel_border['tablet'] ) {
	$tabs_responsive_css .= sgs_emit_tier_decls( $panel_sel, array( 'tablet' => $panel_border['tablet'] ) );
}
if ( $panel_border['mobile'] ) {
	$tabs_responsive_css .= sgs_emit_tier_decls( $panel_sel, array( 'mobile' => $panel_border['mobile'] ) );
}
if ( $panel_border['hover'] ) {
	$tabs_responsive_css .= sgs_hover_state_rules( $panel_sel, implode( ';', $panel_border['hover'] ), ':focus-within' );
}

// Resting tab TEXT colour/gradient override (D948-follow-up) — scoped rule
// beats the compiled stylesheet's `color: var( --sgs-tab-text, … )` default by
// source order (this <style> is enqueued after style-index.css) at
// equal-or-greater specificity. `:not([aria-selected='true'])` keeps this from
// ever painting the active tab, which stays governed by tabActiveTextColour.
if ( '' !== $tab_text_decl ) {
	$tab_text_sel         = "{$root_sel} .sgs-tabs__tab:not([aria-selected='true'])";
	$tabs_responsive_css .= "{$tab_text_sel}{{$tab_text_decl};}";
	$tabs_responsive_css .= sgs_text_colour_gradient_fallback_rule( $tab_text_sel, $tab_text_effective );
}

// Tab button typography — shared
// TypographyControls/sgs_typography_css_rule() mechanism, prefix 'tab'.
// Every tab button shares one inherited default (no per-tab typography attr
// exists), same shape as tabTextColour above. Applies to every tab button
// (resting + active alike) — text-transform/letter-spacing/font-weight/size
// are not state-dependent in the draft.
$tabs_responsive_css .= sgs_typography_css_rule( $attributes, 'tab', "{$root_sel} .sgs-tabs__tab" );

// The line along the tab strip: under it, or at its side where the tabs are stacked. Unset leaves style.css's own.
$tab_strip_line = sgs_css_length_value( $attributes['tabStripLineThickness'] ?? '' );
if ( '' !== $tab_strip_line ) {
	$tabs_responsive_css .= 'vertical' === $orientation
		? "{$root_sel} .sgs-tabs__nav{border-right-width:{$tab_strip_line};}"
		: "{$root_sel} .sgs-tabs__nav{border-bottom-width:{$tab_strip_line};}";
}

// Tab button padding — a real
// `padding` declaration (mirrors sgs/form's submitPadding mechanism exactly),
// scoped to $root_sel so it beats style.css's `.sgs-tabs__tab{padding:12px
// 20px}` default by specificity ((0,3,0) vs (0,1,0)) regardless of source
// order. Unset (every side empty) leaves style.css's literal untouched.
if ( null !== $tab_padding ) {
	$tabs_responsive_css .= "{$root_sel} .sgs-tabs__tab{{$tab_padding};}";
}

// Panel padding — BOX-object per tier, emitted as scoped longhands on `.sgs-tabs__panel`
// ($root_sel + class beats style.css's single-class `padding:24px` default). Unset prints nothing.
$panel_padding_obj = is_array( $attributes['panelPadding'] ?? null ) ? $attributes['panelPadding'] : array();
if ( ! empty( $panel_padding_obj ) ) {
	$tabs_responsive_css .= sgs_emit_responsive_css(
		"{$root_sel} .sgs-tabs__panel",
		array(
			array(
				'value'        => $panel_padding_obj,
				'css'          => 'padding',
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
}

// $css_vars (CSS custom-property VALUES only, e.g. --sgs-tab-text:…) stay
// inline via extra_styles — a `--x: value` VALUE is allowed by the no-inline
// contract (only real property declarations are forbidden).
$extra_styles = $css_vars;

// ─── Attrs that view.js queries on the OUTER wrapper ─────────────────────────
// view.js: document.querySelectorAll('[data-tabs-block]')
// The id is also on the outer wrapper for ARIA labelledby on panels.
$extra_attrs = array(
	'id'              => esc_attr( $block_id ),
	'data-tabs-block' => 'true',
);

// ─── Build interior HTML (tablist + panels) ───────────────────────────────────
$tab_count   = count( $tabs );
$nav_html    = '';
$panels_html = '';

$aria_label = ! empty( $attributes['blockLabel'] )
	? $attributes['blockLabel']
	: ( '' !== sgs_authored_text_plain( $tabs[0]['label'] ?? '' ) ? sgs_authored_text_plain( $tabs[0]['label'] ) : __( 'Content tabs', 'sgs-blocks' ) );

$nav_html .= sprintf(
	'<div class="sgs-tabs__nav" role="tablist" aria-label="%s" aria-orientation="%s">',
	esc_attr( $aria_label ),
	esc_attr( $orientation )
);

foreach ( $tabs as $i => $tab ) { // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- $tab is not a WP global; local loop variable.
	$tab_id   = esc_attr( $block_id . '-tab-' . $i );
	$panel_id = esc_attr( $block_id . '-panel-' . $i );
	$is_first = ( 0 === $i );

	$nav_html .= sprintf(
		'<button id="%s" class="sgs-tabs__tab sgs-focus--inset%s" role="tab" aria-selected="%s" aria-controls="%s" tabindex="%s" data-tab-index="%d">%s</button>',
		$tab_id,
		$is_first ? ' sgs-tabs__tab--active' : '',
		$is_first ? 'true' : 'false',
		$panel_id,
		$is_first ? '0' : '-1',
		$i,
		sgs_rich_text_kses( $tab['label'], false )
	);
}

$nav_html .= '</div>';

$panels_html .= '<div class="sgs-tabs__panels">';
foreach ( $tabs as $i => $tab ) { // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- $tab is not a WP global; local loop variable.
	$tab_id   = esc_attr( $block_id . '-tab-' . $i );
	$panel_id = esc_attr( $block_id . '-panel-' . $i );
	$is_first = ( 0 === $i );

	$panels_html .= sprintf(
		'<div id="%s" class="sgs-tabs__panel" role="tabpanel" aria-labelledby="%s" tabindex="0"%s>%s</div>',
		$panel_id,
		$tab_id,
		$is_first ? '' : ' hidden',
		$tab['content'] // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered block HTML.
	);
}
$panels_html .= '</div>';

$inner_html = $nav_html . $panels_html;

// Output the block's own scoped color/border CSS (if any). wp_strip_all_tags
// (NOT esc_html) blocks a </style> breakout while leaving CSS combinators
// like `>` intact (contract §D — matches SGS_Container_Wrapper + sgs/hero).

// ── Border (width, style, colour, gradient ring, radius at three tiers)
// through the shared assembler. The base rule prints before the tier rules so
// a tablet or mobile radius (same specificity) wins inside its media query.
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
	$tabs_responsive_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['hover'] ) {
	$tabs_responsive_css .= sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
$tabs_responsive_css .= implode( '', $border['rules'] );
if ( $border['tablet'] ) {
	$tabs_responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$tabs_responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

// Every value reaching $tabs_responsive_css is pre-sanitised (sgs_css_length_value() /
// sgs_css_keyword_sanitise() / wp_style_engine_get_styles), so nothing un-sanitised
// survives to here.
if ( $tabs_responsive_css ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_strip_all_tags() applied below.
	printf( '<style id="%s">%s</style>', esc_attr( $tabs_uid ), wp_strip_all_tags( $tabs_responsive_css ) );
}

// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
echo SGS_Container_Wrapper::render(
	$attributes,
	$block,
	$inner_html,
	'layout',
	array(
		'tag'           => 'div',
		'extra_classes' => $extra_classes,
		'extra_styles'  => $extra_styles,
		'extra_attrs'   => $extra_attrs,
	)
);
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
