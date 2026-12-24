<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — scoped CSS, part 1: item/state colour,
 * border, treatments + featured sweep.
 *
 * Emits item typography, nav container
 * colour, the item text / background / border THREE-STATE emission (Normal,
 * Hover, Current) with its paired hover treatments (None / Swap / Sweep /
 * Highlight, Spec 36 §14 FR-41-23), and the featured-item styling.
 *
 * ⚠ The Sweep eligibility predicate, the treatment resolution and the shared
 * glyph-sweep emitter are NOT here — they live in
 * `includes/nav-menu-treatments.php`, because the trigger and submenu modules
 * consume them too. This module reads the RESOLVED treatment it is handed and
 * never re-derives it.
 *
 * ⚠ LOAD ORDER: NOT bootstrap-loaded — `require_once`'d per-instance from
 * render.php, matching product-card's pattern. Its function is only in scope
 * after a nav block's own render.php has run at least once on that page load.
 * A cross-block call needs this file required first.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// Helpers this module calls, loaded here so either menu block (or the editor's
// REST render, where no bar may have run) finds them.
require_once __DIR__ . '/nav-menu-item-padding-css.php';
require_once __DIR__ . '/nav-menu-item-transition-css.php';
require_once __DIR__ . '/nav-menu-item-states.php';
require_once __DIR__ . '/nav-menu-solid-css.php';

if ( ! function_exists( 'sgs_nav_shared_item_state_css' ) ) {
	/**
	 * Build the item/state-colour half of the nav blocks' scoped <style>.
	 *
	 * @param array  $attributes Block attributes (verbatim render.php param).
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param array  $treatments RESOLVED hover treatments from
	 *                           `sgs_nav_shared_resolved_treatments()` — ⛔ never the
	 *                           stored attribute, which can say 'sweep' on a row
	 *                           whose eligibility predicate is false.
	 * @param string $default_item_colour_hover Token used when the operator has
	 *                           never set `itemColourHover` (FR-41-36 locked default).
	 *                           Both callers pass 'primary': the bar and the drawer
	 *                           share the same background colour, so a per-surface
	 *                           default would only make one of them read wrong. The
	 *                           parameter stays (not hardcoded) so a surface with a
	 *                           genuinely different background can override it without
	 *                           a shared-function edit.
	 * @return string CSS fragment (no wrapping <style> tag).
	 */
	function sgs_nav_shared_item_state_css( array $attributes, string $uid_sel, string $bem_root, array $treatments = array(), string $default_item_colour_hover = 'accent' ): string {
	$css      = '';
	$link_sel = $uid_sel . ' .' . $bem_root . '__link';
	$box_sel  = $uid_sel . ' .' . $bem_root . '__box';

	// One box per item and one decision per state (includes/nav-menu-item-states.php): the fill, the border, the line and
	// the padding go on the box, the colour goes on the box and is inherited by the words and the arrow, and a property
	// the link sets itself (weight, decoration, sweep) goes on the words in the box.
	$states  = sgs_nav_item_states( $uid_sel, $bem_root, $attributes );
	$css    .= sgs_nav_item_speed_css( $uid_sel, $bem_root );
	$pointed = sgs_nav_item_pointed_states();
	$words   = array( 'words' => $bem_root );
	$tail    = array( 'tail' => true );

	// With a text gradient on an item, each state also publishes its solid colour for the icons (nav-menu-solid-css.php).
	$solid_on = sgs_nav_solid_scope( $attributes )['item'];
	$solid    = static fn( string $value, string $flat = '' ): string => sgs_nav_solid_decl( $solid_on, $value, $flat );

	// ⛔ The RESOLVED treatment, never the stored attribute. render.php resolves
	// it once (sgs_nav_shared_resolved_treatments()) immediately after the
	// eligibility evaluation; every rule below reads THAT value.
	$t_text   = (string) ( $treatments['itemColourHoverTreatment'] ?? 'swap' );
	$t_bg     = (string) ( $treatments['itemBgHoverTreatment'] ?? 'swap' );
	$t_border = (string) ( $treatments['itemBorderHoverTreatment'] ?? 'swap' );

	// 4a. Item typography — flat scalar model, shared helper (matches
	// TypographyControls' attribute contract: {prefix}FontSize/Unit/Tablet/Mobile).
	// The BEM root `sgs-nav-bar-menu` names the block `sgs/nav-bar-menu` (Spec 00): the schema says which keys are per breakpoint.
	$css .= sgs_typography_css_rule( $attributes, 'item', $link_sel, '', false, false, sgs_object_attr_keys( preg_replace( '/^sgs-/', 'sgs/', $bem_root ) ) );

	// 4a-i. Item link padding + submenu link padding (`itemPadding`,
	// `submenuLinkPadding` — Spec 36 "Item hover paint", shared with
	// sgs/nav-drawer-menu): includes/nav-menu-item-padding-css.php.
	$css .= sgs_nav_item_padding_css( $uid_sel, $bem_root, $attributes );

	// `itemHoverScope` 'with-submenu': the sweep's hover half keys on the links of items that open something (the other
	// hover rules take the scope from the states).
	$link_hover_sel = 'with-submenu' === (string) ( $attributes['itemHoverScope'] ?? 'all' )
		? $uid_sel . ' .' . $bem_root . '__item--has-submenu .' . $bem_root . '__link,'
			. $uid_sel . ' .' . $bem_root . '__item--mega .' . $bem_root . '__link'
		: $link_sel;

	/*
	 * Caret oversize. `.{bem}__caret svg` has no
	 * font-size of its own to run `width:1em;height:1em` against (the sibling
	 * rule nav-menu-submenu-css.php emits) — it falls back to the browser's UA
	 * button-reset default. nav-menu-submenu-css.php's own `.{bem}__
	 * subtoggle` rule already carries `font:inherit` FOR THIS EXACT PURPOSE,
	 * which means the resolved size must live on
	 * an ANCESTOR the button can inherit from — `.{bem}__submenu-root`:
	 * an explicit `font-size` on `.subtoggle` itself is a
	 * same-specificity sibling to that `font:inherit` shorthand and LOSES to it
	 * by source order (nav-menu-submenu-css.php concatenates after this file).
	 *
	 * Deliberately font-size ONLY — the low-level responsive emitters, not the
	 * full `sgs_typography_css_rule()` wrapper. `.submenu-root` is also the
	 * parent of the mega/dropdown PANEL (`[data-sgs-mega-panel]`), so cascading
	 * the FULL typography set (font-family/weight/line-height/text-align) there
	 * would restyle rich panel content that was never in scope for a caret-sizing
	 * fix. Font-size alone is safe: `.{bem}__sublink` already carries its
	 * own explicit `submenuFontSize` rule (nav-menu-submenu-css.php) which wins
	 * over this inherited value for the one thing panel content actually reads
	 * font-size for.
	 */
	$submenu_root_sel      = $uid_sel . ' .' . $bem_root . '__submenu-root';
	$item_size_attr        = $attributes['itemFontSize'] ?? null;
	if ( is_array( $item_size_attr ) ) {
		$item_size_unit_set = isset( $attributes['itemFontSizeUnit'] ) && '' !== $attributes['itemFontSizeUnit'];
		$item_size_unit     = $item_size_unit_set ? sgs_responsive_sanitise_unit( $attributes['itemFontSizeUnit'] ) : 'px';
		$css               .= sgs_emit_responsive_css(
			$submenu_root_sel,
			array(
				array(
					'value'        => $item_size_attr,
					'css'          => 'font-size',
					'unit_default' => $item_size_unit,
					'transform'    => function ( $raw ) use ( $item_size_unit ) {
						if ( is_numeric( $raw ) ) {
							return (string) floatval( $raw ) . $item_size_unit;
						}
						return sgs_font_size_value( (string) $raw );
					},
				),
			)
		);
	} elseif ( isset( $attributes['itemFontSize'] ) && '' !== $attributes['itemFontSize'] && is_numeric( $attributes['itemFontSize'] ) ) {
		$css .= sgs_responsive_css_rule(
			$attributes,
			array(
				array(
					'attr'         => 'itemFontSize',
					'css'          => 'font-size',
					'unit_attr'    => isset( $attributes['itemFontSizeUnit'] ) && '' !== $attributes['itemFontSizeUnit'] ? 'itemFontSizeUnit' : '',
					'unit_default' => 'px',
					'tablet_attr'  => 'itemFontSizeTablet',
					'mobile_attr'  => 'itemFontSizeMobile',
				),
			),
			$submenu_root_sel
		);
	}

	/*
	 * 4a-ii. Nav CONTAINER appearance.
	 *
	 * Every value is emitted ONLY when the operator has set it, so an untouched
	 * nav carries no container styling. `$uid_sel` targets the <nav> root itself
	 * (SGS_Container_Wrapper renders it with 'tag' => 'nav').
	 *
	 * This is also what makes drawer styling self-serve: the drawer holds its
	 * OWN sgs/nav-drawer-menu instance with its own uid, so setting a background here
	 * on the drawer's copy styles ONLY the drawer — no per-context plumbing.
	 */
	$nav_bg       = isset( $attributes['navBg'] ) ? (string) $attributes['navBg'] : '';
	$nav_bg_gradient = sgs_css_gradient_value( $attributes['navBgGradient'] ?? '' );
	$nav_colour   = isset( $attributes['navColour'] ) ? (string) $attributes['navColour'] : '';
	// The sibling gradient wins when set+valid. Safe unconditionally: navBg
	// already lives on a SEPARATE `::after` layer below, never $uid_sel itself.
	$nav_colour_gradient  = isset( $attributes['navColourGradient'] ) ? (string) $attributes['navColourGradient'] : '';
	$nav_colour_effective = sgs_resolve_text_colour_or_gradient( $nav_colour, $nav_colour_gradient );
	$nav_bg_hover = isset( $attributes['navBgHover'] ) ? (string) $attributes['navBgHover'] : '';
	
	// The background moves onto a `::after`
	// layer so `navColour` is free of a same-selector background for a future
	// navColourGradient sibling. $uid_sel is not positioned in style.css, so the
	// full helper (position:relative + isolation:isolate) is safe here.
	$nav_bg_decl       = sgs_background_paint_decl( $nav_bg, $nav_bg_gradient );
	$nav_bg_hover_decl = '' !== $nav_bg_hover ? 'background-color:' . sgs_colour_value( $nav_bg_hover ) : '';
	if ( '' !== $nav_bg_decl || '' !== $nav_bg_hover_decl ) {
		$css .= sgs_block_background_layer_css( $uid_sel, $nav_bg_decl, $nav_bg_hover_decl );
	}
	if ( '' !== $nav_colour_effective ) {
		$nav_colour_decl = sgs_text_colour_decl( $nav_colour_effective );
		if ( '' !== $nav_colour_decl ) {
			$css .= $uid_sel . '{' . $nav_colour_decl . ';}';
		}
		$css .= sgs_text_colour_gradient_fallback_rule( $uid_sel, $nav_colour_effective );
		$nav_solid = $solid( $nav_colour_effective, $nav_colour );
		$css      .= '' !== $nav_solid ? $uid_sel . '{' . $nav_solid . '}' : '';
	}
	if ( '' !== ( $attributes['navColourHover'] ?? '' ) ) {
		$css .= sgs_hover_state_rules( "{$uid_sel}", "color:" . sgs_colour_value( $attributes['navColourHover'] ), ':focus-visible' );
		$css .= sgs_hover_state_rules( $uid_sel, $solid( (string) $attributes['navColourHover'] ), ':focus-visible' );
	}
	
	// 4b. Item colours (resting). Base is `inherit` in style.css; an unset slug
	// leaves the surrounding context's colour untouched (header/footer agnostic).
	// Text and background are SEPARATE properties, each with its own Normal/Hover
	// state (Spec 35 element-first), so an operator can set a hover text colour
	// directly.
	// Resolves EITHER a palette slug OR a raw CSS colour (hex/rgb/hsl/…) to an
	// actual computable hex. Used ONLY for WCAG smart-contrast maths below —
	// never for the paint declaration itself (see $item_bg_hex vs $item_bg_raw
	// split further down).
	$sgs_nm_hex = static function ( $raw ): string {
		return sgs_colour_hex_for_contrast( (string) $raw );
	};
	$item_colour = isset( $attributes['itemColour'] ) ? (string) $attributes['itemColour'] : '';
	// The sibling gradient wins when set+valid. Safe unconditionally: itemBg
	// (below) paints on a `::before` layer, never $link_sel itself (the itemBg
	// block below explains why ::after is unusable here).
	$item_colour_gradient  = isset( $attributes['itemColourGradient'] ) ? (string) $attributes['itemColourGradient'] : '';
	$item_colour_effective = sgs_resolve_text_colour_or_gradient( $item_colour, $item_colour_gradient );
	// itemColourHoverGradient -- read here, resolved
	// further down AFTER the itemSmartContrast branch runs, because the swap
	// must win over any stored gradient (see $item_colour_hover_effective below).
	$item_colour_hover_gradient = isset( $attributes['itemColourHoverGradient'] ) ? (string) $attributes['itemColourHoverGradient'] : '';
	// RAW attribute value, never resolved to a literal hex — a slug flows
	// through sgs_background_paint_decl() -> sgs_colour_value() as a live
	// var(--wp--preset--color--{slug}) reference, so a later theme recolour
	// picks it up. Resolving to hex here would bake today's swatch in
	// permanently (the "tokens not literals" rule this file's own docblock
	// states at the top of the SHAPE section above).
	$item_bg_raw      = isset( $attributes['itemBg'] ) ? (string) $attributes['itemBg'] : '';
	$item_bg_gradient = sgs_css_gradient_value( $attributes['itemBgGradient'] ?? '' );

	/*
	 * Shape comes from ATTRIBUTES and theme TOKENS, never literals: a literal
	 * `border-radius` or featured `font-weight` would bypass
	 * a token theme.json already ships (--wp--custom--border-radius--medium), so a client
	 * changing their theme's radius would see the nav ignore it. Literal fallbacks are kept
	 * inside var() so the block still renders correctly on a non-SGS theme (the
	 * standalone-framework rule). The item's speed is sgs_nav_item_speed_css().
	 */

	/*
	 * ── Item SHAPE — `itemBorderRadius` (FR-41-7 / FR-41-33). ────────────────
	 *
	 * A CORNER-keyed box object ({topLeft,topRight,bottomRight,bottomLeft}),
	 * read through `sgs_corner_object_longhands()` — NOT the side-keyed helper.
	 * Radius rides `SgsBorderControl`'s own radius pair, and there is no hover
	 * radius (the control has no state axis for shape).
	 *
	 * ⛔ NOT emitted here — corners are only rounded "in the one case where the
	 * radius is visible": when the item has a background to clip. An item with no background renders no
	 * `border-radius` rule at all, default-8px or not. The shorthand is computed
	 * here (so it is available before the background branch needs it) but
	 * EMITTED further down, gated on the same background-presence condition the
	 * `::before` fill branch already checks — see `$item_radius_shorthand` use
	 * below.
	 */
	// One corner box, or one per device: the desktop corners go in the base rule, a smaller device's own corners in its query.
	$item_radius_tiers      = sgs_border_radius_tiers( array( 'borderRadius' => $attributes['itemBorderRadius'] ?? null ) );
	$item_radius_shorthand  = sgs_corner_object_longhands( $item_radius_tiers['base'] );
	$item_radius_tier_decls = array(
		'tablet' => sgs_corner_object_longhand_list( $item_radius_tiers['tablet'] ),
		'mobile' => sgs_corner_object_longhand_list( $item_radius_tiers['mobile'] ),
	);

	/*
	 * ── ITEM TEXT — three states (FR-41-3 / FR-41-23). ───────────────────────
	 *
	 * `itemSmartContrast` (FR-41-5) is an OPT-IN toggle, default OFF: a silent
	 * colour swap would make an operator's explicit `itemColourHover` look
	 * "not applied". The readability CHECK itself (same WCAG maths)
	 * lives unconditionally in edit.js as an advisory inspector Notice —
	 * it always warns on a failing combination, regardless of this attribute's
	 * value; only the automatic SWAP below is gated on it.
	 *
	 * When ON and the operator has set a Hover or Current BACKGROUND, the
	 * matching foreground resolves through the EXISTING shared WCAG helpers —
	 * the same two the featured pill and sgs/nav-drawer use. ⛔ No new
	 * contrast function is built.
	 *
	 * ⚠ Case two means an explicit colour does not always win: with the toggle
	 * ON, the operator's choice is kept whenever it clears AA against the
	 * resolved fill, and falls back to the guaranteed-safe binary only when it
	 * does not. With the toggle OFF (the default), the operator's choice is
	 * ALWAYS kept as-authored — the swap never runs.
	 */
	// RAW values feed the paint declaration (see $item_bg_raw's comment above);
	// the _hex siblings are resolved ONLY for the WCAG maths below — luminance
	// cannot be computed against a var() reference.
	$item_bg_hover_raw        = isset( $attributes['itemBgHover'] ) ? (string) $attributes['itemBgHover'] : '';
	$item_bg_current_raw      = isset( $attributes['itemBgCurrent'] ) ? (string) $attributes['itemBgCurrent'] : '';
	$item_bg_hover_hex        = $sgs_nm_hex( $item_bg_hover_raw );
	$item_bg_current_hex      = $sgs_nm_hex( $item_bg_current_raw );
	$item_bg_hover_gradient   = sgs_css_gradient_value( $attributes['itemBgHoverGradient'] ?? '' );
	$item_bg_current_gradient = sgs_css_gradient_value( $attributes['itemBgCurrentGradient'] ?? '' );

	$item_colour_hover   = isset( $attributes['itemColourHover'] ) ? (string) $attributes['itemColourHover'] : '';
	$item_colour_current = isset( $attributes['itemColourCurrent'] ) ? (string) $attributes['itemColourCurrent'] : '';

	// FR-41-36 locked default ("Top bar | Hover | text=accent"). Without a
	// default, an operator who never touches itemColourHover relies on WordPress
	// core's own ambient `:root :where(a:hover)` rule —
	// ZERO specificity, and it stops matching the instant the pointer leaves
	// the literal <a> even while still inside the item's own open dropdown, so
	// FR-41-13's rescue block below (which only re-emits an EXPLICITLY-set
	// hover declaration) has nothing to hold onto. Defaulting here closes the
	// gap by construction: every branch below that already gates on
	// `'' !== $item_colour_hover` (the Hover-emission branch + the FR-41-13
	// rescue block) fires for every untouched item too. Skipped only when the resolved text-hover TREATMENT is
	// 'none' — an operator who explicitly chose no text-hover signal keeps it.
	if ( '' === $item_colour_hover && 'none' !== $t_text ) {
		$item_colour_hover = $default_item_colour_hover;
	}

	// Default OFF. Unset or
	// explicitly false = the operator's itemColourHover renders exactly
	// as-authored, no swap. Only an explicit `true` opts into the swap below.
	$smart_contrast = isset( $attributes['itemSmartContrast'] ) && (bool) $attributes['itemSmartContrast'];
	if ( $smart_contrast ) {
		// $sgs_nm_hex handles a slug OR a raw CSS colour for $preferred too —
		// so a client-chosen custom hex text colour is kept when it clears AA
		// rather than falling to the "unresolved" branch below.
		$smart_fg = static function ( string $bg_hex, string $preferred ) use ( $sgs_nm_hex ): string {
			if ( '' === $bg_hex ) {
				return $preferred;
			}
			$preferred_hex = $sgs_nm_hex( $preferred );
			return '' !== $preferred_hex
				? (string) sgs_wcag_preferred_text_colour_for_bg( $bg_hex, $preferred_hex )
				: (string) sgs_wcag_text_colour_for_bg( $bg_hex );
		};
		$item_colour_hover   = $smart_fg( $item_bg_hover_hex, $item_colour_hover );
		$item_colour_current = $smart_fg( $item_bg_current_hex, $item_colour_current );
	}

	// itemColourHoverGradient -- the swap above ALWAYS wins when
	// itemSmartContrast is ON: $item_colour_hover is already the auto-computed
	// safe solid at this point, and a stored gradient value is deliberately
	// ignored here rather than resolved, so a stale gradient set while the
	// swap was OFF never silently reappears once it's switched back ON. When
	// the swap is OFF the sibling resolves exactly like the Normal state does.
	$item_colour_hover_effective = $smart_contrast
		? $item_colour_hover
		: sgs_resolve_text_colour_or_gradient( $item_colour_hover, $item_colour_hover_gradient );

	// Passed to the block-private typography-hover emitter so a hover
	// text-decoration travels WITH the swept glyphs (FR-41-26) — '' on every
	// non-sweep row, because on a resolved 'swap' `text-decoration-color`
	// already follows the instant colour change for free through currentColor.
	$item_sweep_hover = '';

	$item_text_sweep = array(
		'base'  => '',
		'hover' => '',
	);
	if ( 'sweep' === $t_text && '' !== $item_colour_hover ) {
		$item_sweep_hover = sgs_colour_value( $item_colour_hover );
		$item_text_sweep  = sgs_nav_shared_text_sweep_css(
			$link_sel,
			'' !== $item_colour ? sgs_colour_value( $item_colour ) : '',
			$item_sweep_hover,
			true,
			$link_sel . ':where(:not(.' . $bem_root . '__box))'
		);
	}

	// The item's colour in each state, printed in one order by sgs_nav_item_state_group().
	$colour = array(
		'rest'    => array(),
		'pointed' => array(),
		'open'    => array(),
		'current' => array(),
	);

	$item_colour_decl = '';
	if ( '' !== $item_text_sweep['base'] ) {
		$colour['rest'][] = $item_text_sweep['base'];
	} elseif ( '' !== $item_colour_effective ) {
		$item_colour_decl = sgs_text_colour_decl( $item_colour_effective );
		if ( '' !== $item_colour_decl ) {
			// A gradient clips to glyphs, so it goes on the words; a flat colour goes on the box and the arrow takes it.
			$colour['rest'][] = array( $item_colour_decl . ';', str_contains( $item_colour_decl, 'gradient(' ) ? $words : $tail );
		}
		$colour['rest'][] = sgs_text_colour_gradient_fallback_rule( $link_sel, $item_colour_effective );
	}
	// A sweep paints its own resting words, so the flat colour is the only one in play under it.
	$colour['rest'][] = array( $solid( '' !== $item_text_sweep['base'] ? $item_colour : $item_colour_effective, $item_colour ), $tail );

	// Current is never guarded: it is not pointer-dependent. The item of a page under it (a dropdown child, a link in its
	// panel) shows the same Current look.
	if ( '' !== $item_colour_current ) {
		$colour['current'][] = array( 'color:' . sgs_colour_value( $item_colour_current ) . ';', $tail );
		$colour['current'][] = array( $solid( $item_colour_current ), $tail );
	}

	// G-13 itemHoverScope: the sweep's BASE half (resting appearance) stays on
	// $link_sel for every item, unchanged — only its HOVER half needs
	// narrowing. sgs_nav_shared_text_sweep_css() bakes one selector into both
	// halves of its return, so a second, hover-only call re-derives just that
	// half against $link_hover_sel (the function is pure — same inputs,
	// deterministic output — so this is not a second, drifting mechanism).
	$item_text_sweep_hover = ( '' !== $item_text_sweep['hover'] && $link_hover_sel !== $link_sel )
		? sgs_nav_shared_text_sweep_css(
			$link_hover_sel,
			'' !== $item_colour ? sgs_colour_value( $item_colour ) : '',
			$item_sweep_hover
		)['hover']
		: $item_text_sweep['hover'];

	if ( '' !== $item_text_sweep_hover ) {
		$colour['pointed'][] = $item_text_sweep_hover;
		// The words hold the swept state wherever the item holds its hover, and the arrow takes the hover colour.
		$colour['pointed'][] = array( 'background-position:0 0;', $words );
		$colour['pointed'][] = array( 'color:' . $item_sweep_hover . ';', $tail );
		$colour['pointed'][] = array( $solid( $item_colour_hover ), $tail );
	} elseif ( 'none' !== $t_text && '' !== $item_colour_hover_effective ) {
		// itemColourHoverGradient: sgs_text_colour_decl() detects a gradient function on its own and swaps in the
		// background-clip:text declaration set; a flat colour resolves via `color:`. Guarded on a non-empty decl (an
		// invalid stored value resolves to '', matching every other colour branch in this file).
		$item_colour_hover_decl = sgs_text_colour_decl( $item_colour_hover_effective );
		if ( '' !== $item_colour_hover_decl ) {
			$colour['pointed'][] = array( $item_colour_hover_decl . ';', str_contains( $item_colour_hover_decl, 'gradient(' ) ? $words : $tail );
			$colour['pointed'][] = sgs_text_colour_gradient_fallback_rule(
				$link_hover_sel . ':hover' . ( sgs_focus_rests_active() ? '' : ',' . $link_hover_sel . ':focus-visible' ),
				$item_colour_hover_effective
			);
			// Under a hover gradient the icons take the client's own flat hover colour, not the built-in default.
			$colour['pointed'][] = array( $solid( $item_colour_hover_effective, (string) ( $attributes['itemColourHover'] ?? '' ) ), $tail );
		}
	}

	// The Open state: an item whose dropdown, mega panel or drawer accordion is open. It holds while pointed at.
	$item_colour_open = (string) ( $attributes['itemColourOpen'] ?? '' );
	if ( '' !== sgs_colour_value( $item_colour_open ) ) {
		$colour['open'][] = array( 'color:' . sgs_colour_value( $item_colour_open ) . ';', $tail );
		$colour['open'][] = array( $solid( $item_colour_open ), $tail );
	}

	// Words painted by a gradient or a sweep ignore the box's colour, so the Current colour also goes on the words and
	// switches that paint off. A featured item keeps its own colour.
	$painted_words = '' !== $item_text_sweep['base']
		|| str_contains( $item_colour_decl, 'gradient(' )
		|| str_contains( (string) $item_colour_hover_effective, 'gradient(' );
	if ( '' !== $item_colour_current && $painted_words ) {
		$colour['current'][] = array(
			'color:' . sgs_colour_value( $item_colour_current ) . ';background-image:none;-webkit-text-fill-color:currentColor;text-decoration-color:currentColor;',
			$words + array( 'suffix' => ':where(:not(.' . $bem_root . '__item--featured *))' ),
		);
	}
	$css .= sgs_nav_item_state_group( $states, $colour );

	// The item's weight in each state.
	$weight = array(
		'pointed' => array(
			sgs_nav_shared_typography_hover_rule(
				$attributes,
				'item',
				$link_sel,
				$item_sweep_hover,
				static fn( string $decls ): string => sgs_nav_item_state_rule( $states, $pointed, $decls . ';', $words )
			),
		),
		'current' => array(),
	);

	// Under `highlight` the per-item hover FILL is suppressed below
	// (FR-41-14/FR-41-25 — the shared sliding pill is the ONE background shape
	// for non-resting states). The pill becomes illegible when an operator sets
	// `itemBg`/`itemBgHover` to the same token, so a font-weight bump is a second
	// signal that reads whatever colour pair is picked. Emitted under `highlight`
	// without any colour comparison: it costs nothing when the colours differ.
	if ( 'highlight' === $t_bg ) {
		$highlight_hover_weight = max( 700, (int) ( $attributes['itemFontWeight'] ?? 400 ) + 200 );
		$weight['pointed'][]    = array( 'font-weight:' . $highlight_hover_weight . ';', $words );
	}

	// FR-41-6 — the Current-state weight, under the NEVER-LIGHTER rule. An
	// operator who bolds the whole menu would otherwise see the current page
	// render LIGHTER than every other item: a signal pointing the wrong way. An
	// empty itemFontWeight (the shipped default) casts to 0, so the default
	// "600" always emits.
	$item_weight_current = (int) ( $attributes['itemFontWeightCurrent'] ?? 0 );
	if ( $item_weight_current > (int) ( $attributes['itemFontWeight'] ?? 0 ) ) {
		$weight['current'][] = array( 'font-weight:' . $item_weight_current . ';', $words );
	}
	$css .= sgs_nav_item_state_group( $states, $weight );

	/*
	 * ── ITEM OPACITY + hover padding shift (M-21, item_states). ───────────────
	 *
	 * `itemOpacity`/`itemOpacityHover` are the TOP-LEVEL item link's own resting
	 * and hover opacity (Spec 36 §14 M-21 exit cell: buck/fantasy fade the hovered
	 * item 1 to 0.5). Deliberately NOT reused on `.{bem}__sublink` — fantasy's
	 * own reference needs a GENUINELY DIFFERENT rest/hover opacity pair on its
	 * submenu link (0.6 to 1, the opposite direction), so the sublink has its own
	 * pair, `submenuOpacity`/`submenuOpacityHover` (includes/nav-menu-submenu-css.php).
	 * Both numbers are clamped to 0-1 (RangeControl already restricts the
	 * inspector to that range; a pattern or programmatic writer is not bound by
	 * the control, so the clamp is the real gate). On the box, so the arrow
	 * dims with the words.
	 */
	$item_opacity = $attributes['itemOpacity'] ?? null;
	if ( is_numeric( $item_opacity ) ) {
		$css .= sgs_nav_item_state_group( $states, array( 'rest' => array( array( 'opacity:' . max( 0, min( 1, (float) $item_opacity ) ) . ';', $tail ) ) ) );
	}
	$item_opacity_hover = $attributes['itemOpacityHover'] ?? null;
	if ( is_numeric( $item_opacity_hover ) ) {
		$css .= sgs_nav_item_state_group( $states, array( 'pointed' => array( array( 'opacity:' . max( 0, min( 1, (float) $item_opacity_hover ) ) . ';', $tail ) ) ) );
	}

	/*
	 * `itemPaddingShiftHover` — an ADDITIVE hover-only inline-start padding
	 * shift, on top of the resting inline-start padding: `itemPadding`'s left
	 * side where set (published as `--sgs-nav-link-pad-start` in 4a-i above),
	 * else style.css's own `.{bem}__link{padding:8px 12px}` (bar AND drawer
	 * both carry that literal; this function is shared between the two), hence
	 * the 12px fallback. Empty/hostile input -> sgs_css_single_length_value()
	 * returns '', which the `'' !== …` gate turns into no rule at all.
	 */
	$item_padding_shift = sgs_css_single_length_value( $attributes['itemPaddingShiftHover'] ?? '' );
	if ( '' !== $item_padding_shift && 'sgs-nav-drawer-menu' === $bem_root ) {
		// A drawer row keeps its number ornament in its own column: the label alone moves, so the shift is a
		// translate on the label text, not a padding change that would carry the ornament with it. It slides on the
		// block's shared item-motion pair (--sgs-nav-item-motion, published once itemMotionDuration is set,
		// includes/nav-menu-item-transition-css.php), else 350ms on the house easing.
		$css .= $link_sel . ' .' . $bem_root . '__link-text{transition:translate var(--sgs-nav-item-motion, 350ms var(--wp--custom--easing--emphasised, ease));}';
		$css .= sgs_nav_item_state_group( $states, array( 'pointed' => array( array( 'translate:' . $item_padding_shift . ' 0;', array( 'suffix' => ' .' . $bem_root . '__link-text' ) ) ) ) );
	} elseif ( '' !== $item_padding_shift ) {
		$css .= sgs_nav_item_state_group( $states, array( 'pointed' => array( array( 'padding-inline-start:calc(var(--sgs-nav-link-pad-start, 12px) + ' . $item_padding_shift . ');' ) ) ) );
	}

	/*
	 * ── ITEM BACKGROUND — every fill on `{box}::before` (FR-41-23). ──────────
	 *
	 * ⛔ No state's fill is emitted onto the box itself. If any of
	 * them landed there, the item TEXT row's
	 * Sweep would clip the operator's hover fill to the shape of the letters —
	 * the exact defect class FR-41-26's eligibility section exists to prevent,
	 * arriving through the front door. `{box}::before` is contested by nothing:
	 * the border line and sweep band own `::after`, and the text sweep claims
	 * no pseudo-element at all.
	 *
	 * ⚠ `position:relative;isolation:isolate` is emitted whenever ANY of the
	 * three fills is set, not only the resting one — a Hover-only fill would
	 * otherwise get a `::before` with no positioned ancestor and no stacking
	 * context.
	 *
	 * FR-41-14/FR-41-25: under `highlight` the shared sliding pill is the ONE
	 * background shape for both non-resting states, so the per-item hover and
	 * current fills are skipped. Per-STATE, never per-row — the Normal fill (the
	 * pill does not replace it) and the Hover swatch (the pill is PAINTED in it)
	 * both survive. The stored `itemBgCurrent` is not cleared.
	 */
	$item_bg_normal_decl  = sgs_background_paint_decl( $item_bg_raw, $item_bg_gradient );
	$item_bg_hover_decl   = ( 'highlight' === $t_bg || 'none' === $t_bg )
		? ''
		: sgs_background_paint_decl( $item_bg_hover_raw, $item_bg_hover_gradient );
	$item_bg_current_decl = 'highlight' === $t_bg
		? ''
		: sgs_background_paint_decl( $item_bg_current_raw, $item_bg_current_gradient );
	$item_bg_open_decl    = '' !== trim( (string) ( $attributes['itemBgOpen'] ?? '' ) )
		? sgs_background_paint_decl( (string) $attributes['itemBgOpen'], '' )
		: '';

	if ( '' !== $item_bg_normal_decl || '' !== $item_bg_hover_decl || '' !== $item_bg_current_decl || '' !== $item_bg_open_decl ) {
		// Radius only ever rounds a VISIBLE fill (G13 scenario 4) — emitted here,
		// alongside the background branch it exists for, not unconditionally.
		if ( null !== $item_radius_shorthand && '' !== $item_radius_shorthand ) {
			$css .= sgs_nav_item_state_rule( $states, array( 'rest' ), $item_radius_shorthand . ';' );
		}
		$css .= sgs_emit_tier_decls( $box_sel, $item_radius_tier_decls );
		/*
		 * `itemColour`'s `color:` and `itemBg`'s `background-color:` must not
		 * paint the SAME box — a same-selector text/background
		 * collision would block an `itemColourGradient` sibling from using
		 * `background-clip:text` (it clips the element's whole background
		 * paint area, not just this declaration). The usual fix is
		 * `sgs_block_background_layer_css()`, which moves the paint onto a
		 * `::after` layer, but the border line claims `::after` here, so
		 * the background is painted on `::before` instead (same shape,
		 * hand-composed for that slot).
		 */
		$css     .= $box_sel . '{position:relative;isolation:isolate;}';
		$css     .= $box_sel . '::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;'
			. $item_bg_normal_decl . ';}';
		$fill = array(
			'pointed' => array(),
			'open'    => array(),
			'current' => array(),
		);
		if ( '' !== $item_bg_hover_decl ) {
			$fill['pointed'][] = array(
				$item_bg_hover_decl . ';',
				array(
					'suffix' => '::before',
					'mega'   => true,
				),
			);
		}
		// An open item keeps its open fill while pointed at.
		if ( '' !== $item_bg_open_decl ) {
			$fill['open'][] = array( $item_bg_open_decl . ';', array( 'suffix' => '::before' ) );
		}
		if ( '' !== $item_bg_current_decl ) {
			$fill['current'][] = array( $item_bg_current_decl . ';', array( 'suffix' => '::before' ) );
		}
		$css .= sgs_nav_item_state_group( $states, $fill );
	}

	// Item BORDER (three states, the line, the Sweep band) and item SEPARATOR — emitted by
	// includes/nav-menu-item-border-featured-css.php.
	$css .= sgs_nav_shared_item_border_css( $attributes, $states, $uid_sel, $t_border, $bem_root );

	// Featured items (LABEL/PILL forms + republished custom properties + Hover
	// state) — emitted by the same module.
	$css .= sgs_nav_shared_featured_css( $attributes, $uid_sel, $bem_root );

	$css .= sgs_nav_solid_paint_css( $attributes, $uid_sel, $bem_root );

		return $css;
	}
}
