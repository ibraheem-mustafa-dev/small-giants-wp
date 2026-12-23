<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — scoped CSS, part 1b: item border (+ the
 * separators call) and featured-item styling.
 *
 * Holds the two sections that are self-contained: they read `$attributes`, the
 * item's states (`nav-menu-item-states.php`), `$uid_sel` and the resolved
 * `$t_border` treatment.
 *
 * ⚠ LOAD ORDER: NOT bootstrap-loaded — `require_once`'d per-instance from
 * render.php, immediately after `nav-menu-css.php` (matching that file's own
 * load-order note). Its functions are only in scope after a nav block's own
 * render.php has run at least once on that page load.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-border-style.php';
require_once __DIR__ . '/nav-menu-separators.php';
require_once __DIR__ . '/nav-menu-item-states.php';
require_once __DIR__ . '/nav-menu-solid-css.php';

if ( ! function_exists( 'sgs_nav_shared_item_border_css' ) ) {
	/**
	 * Build the item BORDER (three states + directional Sweep band) CSS, then the
	 * lines between items (the shared Separators setting).
	 *
	 * @param array  $attributes Block attributes (verbatim render.php param).
	 * @param array  $states     The item's states (sgs_nav_item_states()).
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $t_border   RESOLVED border hover treatment ('swap'/'none'/'sweep')
	 *                           from `sgs_nav_shared_resolved_treatments()`.
	 * @return string CSS fragment (no wrapping <style> tag).
	 */
	function sgs_nav_shared_item_border_css( array $attributes, array $states, string $uid_sel, string $t_border, string $bem_root ): string {
		$css     = '';
		$box_sel = $uid_sel . ' .' . $bem_root . '__box';
		// A line or a fill holds while the pointer or keyboard is in the item's dropdown or its mega panel.
		$held = array_merge( sgs_nav_item_pointed_states(), array( 'mega_held', 'mega_held_keys' ) );

		/*
		 * ── ITEM BORDER — three states + the directional Sweep band (FR-41-7/8). ─
		 *
		 * Terminology: on the horizontal bar the bottom-only
		 * default reads as the item's own UNDERLINE (a text-indicator sitting
		 * under one item's own label, not between two items); the identical
		 * bottom edge on a vertical list (this same instance rendered inside a
		 * nav-drawer, or a submenu-root stacked in-drawer) is geometrically a ROW
		 * SEPARATOR between two adjacent rows. Both read the SAME attribute
		 * family (see below).
		 *
		 * ONE border control, per-side by construction: a bottom border is the
		 * drawer-style row separator, a right border is a vertical divider on the
		 * flat bar, all four is a boxed item. ⛔ There is no separate
		 * "Item Divider" TOGGLE competing with this width/style/colour family —
		 * two mechanisms answering the SAME question (which edge does
		 * itemBorderWidth paint, and what colour) produce a double line.
		 *
		 * ⚠ The line BETWEEN item N and item N+1 is a different question from this one
		 * (style item N's own edge): it is the shared Separators setting (`separators`,
		 * includes/nav-menu-separators.php, called at the end of this function), so it
		 * never competes with this family for the same edge.
		 *
		 * Width is one box, or a box per device once the border panel's tablet or
		 * mobile value is edited: the desktop box prints in the base rule and each
		 * smaller device's box (its unset sides taken from the wider device) in its
		 * own query.
		 */
		$item_width_boxes  = sgs_border_width_boxes( $attributes['itemBorderWidth'] ?? null );
		$item_border_box   = $item_width_boxes['desktop'] ?? array();
		$item_border_width = $item_border_box ? sgs_box_object_shorthand( $item_border_box ) : null;
		$item_tier_widths  = array();
		foreach ( array( 'tablet', 'mobile' ) as $tier ) {
			$tier_box                  = sgs_border_width_box_for_tier( $item_width_boxes, $tier );
			$item_tier_widths[ $tier ] = null !== $tier_box ? (string) sgs_box_object_shorthand( $tier_box ) : '';
		}
		$item_bottom_edges = sgs_nav_item_bottom_edges( $attributes );
		$item_border_style = sgs_border_value_tiers( $attributes['itemBorderStyle'] ?? null );
		/*
		 * `itemBorderScope` 'label' (sgs/nav-bar-menu only; the drawer menu declares no
		 * such attribute, so it always reads 'item'): the bottom edge is drawn as a flat
		 * band on the box's `::after`, as wide as the box's content (the words and, where
		 * the item has one, its arrow: the box's inline padding is left out), instead of
		 * as the box's own border-bottom. The box keeps its border COLOUR declarations:
		 * the band reads them through `border-bottom-color:inherit`, so no second colour
		 * channel exists. No width/style is put on the box, so `itemBorderRadius` never
		 * bends the band.
		 */
		$label_scope = 'label' === (string) ( $attributes['itemBorderScope'] ?? 'item' );
		$label_lift  = sgs_css_length_value( $attributes['itemBorderOffset'] ?? '' );
		if ( $label_scope ) {
			// A device with no bottom width of its own draws the band 0 wide: the band exists where any device draws it.
			$label_edge = '' !== $item_bottom_edges['desktop'] ? $item_bottom_edges['desktop'] : ( array_filter( $item_bottom_edges ) ? '0' : '' );
			if ( '' !== $label_edge && 'sweep' !== $t_border ) {
				$css .= $box_sel . '{position:relative;}';
				$label_style = array_map( static fn( $value ) => is_array( $value ) ? ( $value['bottom'] ?? null ) : $value, $item_border_style );
				$css        .= $box_sel . '::after{' . sgs_nav_label_band_geometry( $label_lift ) . 'border-bottom:' . $label_edge . ' ' . sgs_border_style_keyword( $label_style['desktop'] ) . ' currentColor;border-bottom-color:inherit;pointer-events:none;}';
				foreach ( array( 'tablet', 'mobile' ) as $tier ) {
					if ( '' !== $item_bottom_edges[ $tier ] ) {
						$css .= sgs_emit_tier_decls( $box_sel . '::after', array( $tier => array( 'border-bottom-width:' . $item_bottom_edges[ $tier ] ) ) );
					}
				}
				foreach ( array_filter( array_diff_key( $label_style, array( 'desktop' => 1 ) ) ) as $tier => $style ) {
					$css .= sgs_emit_tier_decls( $box_sel . '::after', array( $tier => array( 'border-bottom-style:' . sgs_border_style_keyword( $style ) ) ) );
				}
			}
		} elseif ( ( null !== $item_border_width && '' !== $item_border_width ) || array_filter( $item_tier_widths ) ) {
			// A width with no style paints nothing at all, so `solid` is the shape
			// the control's own storage implies rather than a design default — an
			// operator who wants no border clears the WIDTH (or picks style `none`).
			// A border that starts on a smaller device takes the desktop style there.
			$styled = null !== $item_border_width && '' !== $item_border_width;
			if ( $styled ) {
				$css .= $box_sel . '{border-width:' . $item_border_width . ';' . implode( ';', sgs_border_style_decls( $item_border_style['desktop'], true ) ) . ';}';
			}
			foreach ( array_filter( $item_tier_widths ) as $tier => $tier_width ) {
				$css   .= sgs_emit_tier_decls( $box_sel, array( $tier => array_merge( array( 'border-width:' . $tier_width ), $styled ? array() : sgs_border_style_decls( $item_border_style['desktop'], true ) ) ) );
				$styled = true;
			}
			foreach ( array_filter( array_diff_key( $item_border_style, array( 'desktop' => 1 ) ) ) as $tier => $style ) {
				$css .= sgs_emit_tier_decls( $box_sel, array( $tier => sgs_border_style_decls( $style, false ) ) );
			}
		}
		/*
		 * A border style with no width is deliberately NOT emitted on its own:
		 * `border-style:solid` with NO border-width is not "no border" — CSS falls
		 * back to the UA default `medium` width (~3px), painting a border the
		 * operator never asked for, contradicting the comment above ("clears the
		 * WIDTH" should mean no border). Style only means anything paired with a
		 * width.
		 */

		/*
		 * ⛔ Under `sweep` the band OWNS every non-resting colour on the bottom edge.
		 * Without the suppression the shared painter repaints a real border on the
		 * BORDER box directly beneath the band on the PADDING box — two visible
		 * horizontal lines, one un-asked-for. That is prevented by the shared
		 * helper's `suppress_edges` parameter, called ONCE and
		 * normally. ⛔ No block-private `border-bottom-color` override sits alongside
		 * it: two overlapping fixes are unfalsifiable, so neither could ever be
		 * safely removed.
		 *
		 * ⛔ When the treatment is NOT `sweep`, NO `suppress_edges` key is passed at
		 * all — not an empty array, not all-false. The absent key is what keeps the
		 * emission identical to the non-sweep case (the helper emits the flat
		 * `border-color` shorthand, not per-edge longhands).
		 */
		$css .= sgs_nav_item_border_colour_css( $attributes, $states, $box_sel, $t_border, $held );

		if ( 'sweep' === $t_border ) {
			$sweep_edge   = '' !== $item_bottom_edges['desktop'] ? $item_bottom_edges['desktop'] : ( array_filter( $item_bottom_edges ) ? '0px' : '' );
			// The band is the bottom edge, so it takes that side's colours.
			$sweep_hovers  = sgs_border_colour_first( $attributes['itemBorderColourHover'] ?? null, 'bottom' );
			$sweep_normals = sgs_border_colour_first( $attributes['itemBorderColour'] ?? null, 'bottom' );
			// With a text gradient the item's `currentColor` is transparent, so the unset colour is the state's solid one.
			$unset_colour  = sgs_nav_solid_scope( $attributes )['item'] ? 'var(--sgs-nm-solid, currentColor)' : 'currentColor';
			$sweep_normal  = '' !== $sweep_normals['desktop'] ? $sweep_normals['desktop'] : $unset_colour;
			$sweep_hover   = $sweep_hovers['desktop'];
			/*
			 * ⚠ A sweep with no bottom border width emits NOTHING — there is no line
			 * to sweep. Same for a sweep with no Hover colour: Sweep reuses the row's
			 * own Hover swatch (§0's colour-reuse rule) and has no second colour of
			 * its own, so an empty swatch means there is genuinely nothing to travel
			 * to. ⛔ No colour is invented here — that would be a hardcoded render
			 * default the operator could not clear.
			 */
			if ( '' !== $sweep_edge && array_filter( $sweep_hovers ) ) {
				/*
				 * `bottom:0` on an absolutely-positioned child resolves against the
				 * containing block's PADDING box while a real border-bottom paints on
				 * the BORDER box, so the band is offset outward by exactly the border
				 * width to land on the strip the transparent border vacates. That, plus
				 * `border-bottom-color:transparent`, is what makes ONE painted line
				 * provably occupy where the border would have been.
				 *
				 * `position:relative` is emitted here too: the item-background branch
				 * above only fires when a fill is set, so a sweep with no background
				 * would otherwise have no positioned ancestor. When both fire the two
				 * rules sit on the same selector with compatible declarations —
				 * harmless duplication, not a conflict.
				 */
				$css .= $box_sel . '{position:relative;border-bottom-color:transparent;}';

				/*
				 * Directional sweep (FR-41-37) — `sgs_directional_sweep_css()`
				 * (includes/sweep-css.php), an angle-driven primitive. `sweepAngle` is
				 * standard CSS gradient-angle degrees (AnglePickerControl
				 * convention); 90deg is left-to-right and 270deg right-to-left (see
				 * the helper's own docblock).
				 *
				 * ⚠ `borderHoverAnimationDirection` is not a declared attribute, so
				 * the framework never emits it as a client-settable value. This line
				 * reads it DEFENSIVELY off the raw $attributes array only — WordPress
				 * does not strip an undeclared key from an already-serialised block's
				 * parsed attrs before render.php runs — so a post saved with it still
				 * renders its chosen direction rather than resetting to the
				 * sweepAngle default. `sweepAngle` carries its block.json default (90)
				 * on such a post; only when the value is explicitly `right-to-left`
				 * do we derive 270 instead.
				 */
				$sweep_angle = isset( $attributes['sweepAngle'] ) ? (float) $attributes['sweepAngle'] : 90.0;
				if ( ! isset( $attributes['sweepAngle'] ) && 'right-to-left' === (string) ( $attributes['borderHoverAnimationDirection'] ?? 'left-to-right' ) ) {
					$sweep_angle = 270.0;
				}
				// A device with no Hover colour travels to the resting colour: no visible change.
				$sweep = sgs_directional_sweep_css( $sweep_angle, $sweep_normal, '' !== $sweep_hover ? $sweep_hover : $sweep_normal );

				$sweep_geometry = $label_scope
					? sgs_nav_label_band_geometry( $label_lift ) . 'background-origin:content-box;background-clip:content-box;'
					: 'content:"";position:absolute;inset-inline:0;bottom:calc(-1 * ' . $sweep_edge . ');';
				$css           .= $box_sel . '::after{' . $sweep_geometry . 'height:' . $sweep_edge . ';'
					. 'background-image:' . $sweep['gradient'] . ';'
					. 'background-size:' . $sweep['background_size'] . ';background-position:' . $sweep['rest_position'] . ';background-repeat:no-repeat;'
					. 'transition:background-position var(--wp--custom--duration--medium, 300ms) var(--wp--custom--easing--ease, ease);pointer-events:none;}';
				// A smaller device's own bottom width resizes the band (and, on the link's own edge, moves it onto that border).
				foreach ( array( 'tablet', 'mobile' ) as $tier ) {
					if ( '' !== $item_bottom_edges[ $tier ] ) {
						$css .= sgs_emit_tier_decls( $box_sel . '::after', array( $tier => array_merge( array( 'height:' . $item_bottom_edges[ $tier ] ), $label_scope ? array() : array( 'bottom:calc(-1 * ' . $item_bottom_edges[ $tier ] . ')' ) ) ) );
					}
				}
				foreach ( array( 'tablet', 'mobile' ) as $tier ) {
					if ( '' === $sweep_normals[ $tier ] . $sweep_hovers[ $tier ] ) {
						continue;
					}
					$sweep_normal = '' !== $sweep_normals[ $tier ] ? $sweep_normals[ $tier ] : $sweep_normal;
					$sweep_hover  = '' !== $sweep_hovers[ $tier ] ? $sweep_hovers[ $tier ] : $sweep_hover;
					$sweep_tier   = sgs_directional_sweep_css( $sweep_angle, $sweep_normal, '' !== $sweep_hover ? $sweep_hover : $sweep_normal );
					$css         .= sgs_emit_tier_decls( $box_sel . '::after', array( $tier => array( 'background-image:' . $sweep_tier['gradient'] ) ) );
				}
				$css .= sgs_nav_item_state_rule( $states, $held, 'background-position:' . $sweep['hover_position'] . ';', array( 'suffix' => '::after' ) );
				// MANDATORY companion: keep both end states, drop only the travel.
				$css .= '@media (prefers-reduced-motion:reduce){' . $box_sel . '::after{transition:none;}}';
			}
		}

		// The lines between items (top-level items and submenu rows) are the shared
		// Separators setting: includes/nav-menu-separators.php.
		$css .= sgs_nav_menu_separators_css( $attributes, $uid_sel, $bem_root );

		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_item_border_colour_css' ) ) {
	/**
	 * The item's border colour in each state: resting on the box, Current on the item and on the parent of the current
	 * page, hover wherever the item holds its hover (its own box, and its dropdown or mega panel). A gradient border is
	 * the shared ring (`sgs_border_states_css()`), which paints resting and hover only.
	 *
	 * Under 'sweep' the band owns the bottom edge, so the hover and Current rules leave that edge alone. Under 'none'
	 * there is no hover rule.
	 *
	 * @param array    $attributes Block attributes.
	 * @param array    $states     The item's states.
	 * @param string   $box_sel    The item box selector.
	 * @param string   $t_border   Resolved hover treatment.
	 * @param string[] $held       The states that take the hover colour.
	 * @return string CSS.
	 */
	function sgs_nav_item_border_colour_css( array $attributes, array $states, string $box_sel, string $t_border, array $held ): string {
		$map = array( 'base' => 'itemBorderColour' );
		if ( 'none' !== $t_border ) {
			$map['hover'] = 'itemBorderColourHover';
		}
		foreach ( array( 'itemBorderColourGradient', 'itemBorderColourHoverGradient' ) as $gradient ) {
			if ( '' !== (string) ( is_string( $attributes[ $gradient ] ?? '' ) ? ( $attributes[ $gradient ] ?? '' ) : '' ) ) {
				return sgs_border_states_css( $box_sel, $attributes, $map );
			}
		}

		$tiers = array(
			'base'    => sgs_border_value_tiers( $attributes['itemBorderColour'] ?? null ),
			'current' => sgs_border_value_tiers( $attributes['itemBorderColourCurrent'] ?? null ),
			'hover'   => sgs_border_value_tiers( 'none' === $t_border ? null : ( $attributes['itemBorderColourHover'] ?? null ) ),
		);
		$decls = static function ( $value, bool $leave_bottom ): string {
			if ( null === $value ) {
				return '';
			}
			if ( $leave_bottom ) {
				$value = is_array( $value ) ? $value : array_fill_keys( sgs_border_sides(), $value );
				unset( $value['bottom'] );
			}
			return implode( '', array_map( static fn( string $d ): string => $d . ';', sgs_border_colour_decls( $value ) ) );
		};

		$css        = '';
		$hover_decl = '';
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$rules   = '';
			$resting = $decls( $tiers['base'][ $tier ], false );
			if ( '' !== $resting ) {
				$rules .= $box_sel . '{' . $resting . '}';
			}
			// Current before hover: hover wins when you point at the item for the page you are on. A device that sets its
			// own Current prints the hover again after it, for the same order.
			$current = $decls( $tiers['current'][ $tier ], 'sweep' === $t_border );
			$rules  .= sgs_nav_item_state_rule( $states, array( 'current', 'parent' ), $current );
			$own     = $decls( $tiers['hover'][ $tier ], 'sweep' === $t_border );
			$hover_decl .= $own;
			if ( '' !== $own || '' !== $current ) {
				$rules .= sgs_nav_item_state_rule( $states, $held, $hover_decl );
			}
			if ( '' !== $rules ) {
				$css .= 'desktop' === $tier ? $rules : SGS_Breakpoints::media( $tier ) . '{' . $rules . '}';
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_item_bottom_edges' ) ) {
	/**
	 * The bottom border width of a menu item on each device, for the label band and the sweep band that stand in for it.
	 *
	 * `itemBorderWidth` is one box or a box per device. Desktop is its own bottom side; a smaller device has a value only where it
	 * changes the bottom width it inherits (its unset sides take the wider device's), so the bands print nothing extra for a device
	 * that changes nothing.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return array{desktop:string,tablet:string,mobile:string} A CSS length per device, '' where the device sets no new bottom width.
	 */
	function sgs_nav_item_bottom_edges( array $attributes ): array {
		$boxes = sgs_border_width_boxes( $attributes['itemBorderWidth'] ?? null );
		$out   = array();
		$above = '';
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			if ( 'desktop' === $tier ) {
				$box  = is_array( $boxes['desktop'] ) ? $boxes['desktop'] : array();
				$edge = isset( $box['bottom'] ) ? sgs_css_length_value( (string) $box['bottom'] ) : '';
			} else {
				$box  = sgs_border_width_box_for_tier( $boxes, $tier );
				$edge = (string) ( $box['bottom'] ?? '' );
			}
			$out[ $tier ] = $edge !== $above ? $edge : '';
			$above        = '' !== $edge ? $edge : $above;
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_nav_label_band_geometry' ) ) {
	/**
	 * Position declarations of the label-wide bottom band (`itemBorderScope` 'label'):
	 * flush with the box's bottom edge and as wide as the box's content. The band takes
	 * the box's own inline padding (`padding-inline:inherit`) and is masked to its
	 * content box, so it follows whatever padding the box has, from a setting, the
	 * stylesheet or custom CSS. The mask layer is taller than any line, so a dashed or
	 * dotted border keeps its style.
	 *
	 * @param string $lift How far above the box's bottom edge the band sits (a sanitised CSS length), or '' for on it.
	 * @return string Declarations ending in a semicolon.
	 */
	function sgs_nav_label_band_geometry( string $lift = '' ): string {
		return 'content:"";position:absolute;bottom:' . ( '' !== $lift ? $lift : '0' ) . ';inset-inline:0;box-sizing:border-box;padding-inline:inherit;'
			. '-webkit-mask:linear-gradient(#000 0 0) 0 0/100% 100px no-repeat content-box border-box;'
			. 'mask:linear-gradient(#000 0 0) 0 0/100% 100px no-repeat content-box border-box;';
	}
}

if ( ! function_exists( 'sgs_nav_shared_featured_css' ) ) {
	/**
	 * Build the featured-item (FR-36-4) styling: LABEL or PILL resting form,
	 * the republished `--sgs-nm-featured-*` custom properties a featured
	 * submenu row inherits, and the featured Hover state.
	 *
	 * @param array  $attributes Block attributes (verbatim render.php param).
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @return string CSS fragment (no wrapping <style> tag).
	 */
	function sgs_nav_shared_featured_css( array $attributes, string $uid_sel, string $bem_root ): string {
		$css      = '';
		$solid_on = sgs_nav_solid_scope( $attributes )['item'];

		/*
		 * Shape + motion come from ATTRIBUTES and theme TOKENS, never literals —
		 * same rationale as `nav-menu-css.php`'s own `$transition_fast` (the pill
		 * hover transition below reuses that identical token/fallback pair).
		 */
		$transition_fast = 'var(--wp--custom--transition--fast, 150ms ease)';

		/*
		 * 4d. Featured items (FR-36-4). Two forms, both operator-set:
		 *
		 * LABEL form (featuredBg unset) — the accent-coloured label, the default.
		 *
		 * PILL form (featuredBg set) — a filled pill, which is what a draft typically
		 * authors a "featured" nav item as (`background:var(--primary)` +
		 * `color:var(--text)` + weight 600 on the base link's 8px radius). Without a
		 * background attribute the draft's fill would be dropped, leaving
		 * accent-on-surface text at low contrast.
		 *
		 * The pill's foreground is contrast-checked against the resolved fill by the
		 * same shared helper the hover pill uses (4c): the operator's chosen colour
		 * wins when it clears AA, else the guaranteed-safe binary fallback, so a
		 * draft's own pairing is adopted verbatim when it passes.
		 */
		$featured_sel    = $uid_sel . ' .' . $bem_root . '__item--featured .' . $bem_root . '__box';
		// The link sets the item's weight itself, so the featured weight goes on the words, not the box.
		$featured_words = $featured_sel . ':where(.' . $bem_root . '__link),' . $featured_sel . ' > :where(.' . $bem_root . '__link)';
		$featured_colour = isset( $attributes['featuredColour'] ) && '' !== $attributes['featuredColour']
			? (string) $attributes['featuredColour']
			: 'accent';
		// featuredColourGradient is the gradient sibling (mirrors burgerColourGradient)
		// -- resting LABEL form only (no featured_bg). Gradient wins when
		// set+valid.
		$featured_colour_gradient  = isset( $attributes['featuredColourGradient'] ) ? (string) $attributes['featuredColourGradient'] : '';
		$featured_colour_effective = sgs_resolve_text_colour_or_gradient( $featured_colour, $featured_colour_gradient );
		// featuredBg is a palette slug or any CSS colour: painted through
		// sgs_colour_value() (a slug stays a live palette var), resolved to a hex
		// only for the contrast maths.
		$featured_bg_raw   = isset( $attributes['featuredBg'] ) ? trim( (string) $attributes['featuredBg'] ) : '';
		$featured_bg_paint = sgs_colour_value( $featured_bg_raw );
		$featured_bg_hex   = sgs_colour_hex_for_contrast( $featured_bg_raw );
		// Gradient wins over the flat colour when set+valid.
		$featured_bg_gradient = sgs_css_gradient_value( $attributes['featuredBgGradient'] ?? '' );
		$featured_bg_active   = ( '' !== $featured_bg_paint ) || ( '' !== $featured_bg_gradient );

		// One number is a pixel radius; an object is a radius per corner, per device or both.
		$featured_radius_of    = static fn( $raw, string $unset ): array => is_array( $raw )
			? sgs_border_radius_values( $raw, $unset )
			: array(
				'desktop' => (float) $raw . 'px',
				'tablet'  => '',
				'mobile'  => '',
			);
		$featured_radius       = $featured_radius_of( $attributes['featuredRadius'] ?? 8, '8px' );
		$featured_radius['desktop'] = '' !== $featured_radius['desktop'] ? $featured_radius['desktop'] : '8px';
		$featured_radius_hover = isset( $attributes['featuredRadiusHover'] )
			? $featured_radius_of( $attributes['featuredRadiusHover'], str_contains( $featured_radius['desktop'], ' ' ) ? '8px' : $featured_radius['desktop'] )
			: $featured_radius;
		$featured_weight       = isset( $attributes['featuredFontWeight'] ) ? (int) $attributes['featuredFontWeight'] : 600;
		$featured_weight_hover = isset( $attributes['featuredFontWeightHover'] ) && null !== $attributes['featuredFontWeightHover']
			? (int) $attributes['featuredFontWeightHover']
			: $featured_weight;

		$featured_fg = '';
		if ( $featured_bg_active ) {
			$featured_bg_decl = sgs_background_paint_decl( $featured_bg_raw, $featured_bg_gradient );
			// No single hex (a gradient, or a colour with no hex form): no contrast maths.
			if ( '' !== $featured_bg_gradient || '' === $featured_bg_hex ) {
				// A gradient has no single colour to run WCAG contrast maths against
				// (sgs_wcag_preferred_text_colour_for_bg() takes ONE background hex)
				// -- skip the computation and use the operator's own FLAT
				// featuredColour choice instead. Deliberately NOT
				// $featured_colour_effective (the gradient-capable resolve): a text
				// gradient paints via background-image+background-clip:text on this
				// SAME selector, which would collide with the pill's own
				// background-image gradient set here -- the identical precondition
				// failure already documented for the flat-hex pill form
				// (featuredColourGradient's block.json note, textSharesElementWithBackground()).
				$featured_fg = sgs_colour_value( $featured_colour );
			} else {
				$preferred_fg = sgs_colour_hex_for_contrast( $featured_colour );
				$featured_fg  = sgs_wcag_preferred_text_colour_for_bg( $featured_bg_hex, $preferred_fg );
			}
			$css .= $featured_sel . '{' . $featured_bg_decl
				. ( '' !== $featured_fg ? ';color:' . esc_attr( $featured_fg ) : '' )
				. ';border-radius:' . esc_attr( $featured_radius['desktop'] ) . ';}';
			$css .= $featured_words . '{font-weight:' . esc_attr( (string) $featured_weight ) . ';}';
			$featured_solid = sgs_nav_solid_decl( $solid_on, (string) $featured_fg );
			$css           .= '' !== $featured_solid ? $featured_sel . '{' . $featured_solid . '}' : '';
			$css .= sgs_emit_tier_decls( $featured_sel, array_diff_key( sgs_tier_property_decls( array( 'border-radius' => $featured_radius ) ), array( 'desktop' => 1 ) ) );
		} else {
			$featured_colour_decl = sgs_text_colour_decl( $featured_colour_effective );
			if ( '' !== $featured_colour_decl ) {
				$css .= ( str_contains( $featured_colour_decl, 'gradient(' ) ? $featured_words : $featured_sel ) . '{' . $featured_colour_decl . ';}';
				$css .= $featured_words . '{font-weight:' . esc_attr( (string) $featured_weight ) . ';}';
			}
			$css .= sgs_text_colour_gradient_fallback_rule( $featured_sel, $featured_colour_effective );
			$featured_solid = sgs_nav_solid_decl( $solid_on, (string) $featured_colour_effective, (string) $featured_colour );
			$css           .= '' !== $featured_solid ? $featured_sel . '{' . $featured_solid . '}' : '';
		}

		/*
		 * Republish the RESOLVED featured values as custom properties so a featured
		 * SUBMENU item inherits exactly what the featured bar item uses (a priority
		 * item must look like itself wherever it appears, bar or burger drawer).
		 *
		 * Deliberately reuses the values computed ABOVE rather than re-reading the
		 * attributes: `$featured_fg` comes from sgs_wcag_preferred_text_colour_for_bg(),
		 * which picks a foreground that actually passes contrast against the chosen
		 * background. Re-deriving it here would risk a second, less accessible answer
		 * for the same setting.
		 */
		$sgs_nm_featured_vars = '--sgs-nm-featured-weight:' . (int) $featured_weight . ';';
		if ( '' !== $featured_bg_paint ) {
			// PILL form — carry the WCAG-resolved foreground computed above, verbatim.
			$sgs_nm_featured_vars .= '--sgs-nm-featured-bg:' . $featured_bg_paint . ';'
				. '--sgs-nm-featured-colour:' . $featured_fg . ';'
				. '--sgs-nm-featured-radius:' . $featured_radius['desktop'] . ';';
		} elseif ( '' !== $featured_colour ) {
			// LABEL form — no background was chosen, so the submenu row stays
			// transparent rather than inventing a pill the bar itself does not have.
			//
			// Deliberately flat-only (featuredColourGradient is NOT read here). The
			// consumer of --sgs-nm-featured-colour, render.php's
			// `.{bem}__subitem--featured .{bem}__sublink` rule, paints
			// BOTH `color:var(--sgs-nm-featured-colour,…)` AND
			// `background:var(--sgs-nm-featured-bg,…)` on the SAME selector, so
			// background-clip:text would clip that background paint too --
			// textSharesElementWithBackground() precondition failure (see
			// .claude/rules/colour-emission.md "Colour EMISSION helpers" + submenuColourGradient's block.json
			// note for the identical precedent on this same file's sublink element).
			// Supporting it needs the submenu featured background moved onto its own
			// ::after layer (sgs_block_background_layer_css()) first.
			$sgs_nm_featured_vars .= '--sgs-nm-featured-colour:' . sgs_colour_value( $featured_colour ) . ';'
				. '--sgs-nm-featured-bg:transparent;';
		}
		$css .= $uid_sel . '{' . $sgs_nm_featured_vars . '}';
		if ( '' !== $featured_bg_paint ) {
			$css .= sgs_emit_tier_decls( $uid_sel, array_diff_key( sgs_tier_property_decls( array( '--sgs-nm-featured-radius' => $featured_radius ) ), array( 'desktop' => 1 ) ) );
		}

		/*
		 * 4d-ii. Featured HOVER state. The featured item is the one nav item an
		 * operator most wants to stand out (it is usually the "Order now" / "Book"
		 * call to action). It carries its own Normal|Hover pair for both text and
		 * background, resolved by the same contrast helper as the resting state so
		 * the operator's colour wins whenever it is readable.
		 */
		$featured_bg_hover       = isset( $attributes['featuredBgHover'] ) ? trim( (string) $attributes['featuredBgHover'] ) : '';
		$featured_bg_hover_paint = sgs_colour_value( $featured_bg_hover );
		$featured_bg_hover_hex   = sgs_colour_hex_for_contrast( $featured_bg_hover );
		$featured_fg_hover     = isset( $attributes['featuredColourHover'] ) ? (string) $attributes['featuredColourHover'] : '';
		// Gradient sibling, mirrors featuredBgGradient above. Gradient wins
		// over the flat featuredBgHover colour when set+valid.
		$featured_bg_hover_gradient = sgs_css_gradient_value( $attributes['featuredBgHoverGradient'] ?? '' );
		$featured_bg_hover_active   = ( '' !== $featured_bg_hover_paint ) || ( '' !== $featured_bg_hover_gradient );

		if ( $featured_bg_hover_active ) {
			$featured_bg_hover_decl = sgs_background_paint_decl( $featured_bg_hover, $featured_bg_hover_gradient );
			if ( '' !== $featured_bg_hover_gradient || '' === $featured_bg_hover_hex ) {
				// Same WCAG-skip rationale as the resting pill above -- a gradient
				// has no single hex to contrast-check. Use the operator's own flat
				// featuredColourHover choice, falling back to the resting flat
				// featuredColour, rather than computing WCAG contrast against a
				// gradient.
				$featured_fg_h = sgs_colour_value( '' !== $featured_fg_hover ? $featured_fg_hover : $featured_colour );
			} else {
				$preferred_hover = sgs_colour_hex_for_contrast( $featured_fg_hover );
				$featured_fg_h   = '' !== $preferred_hover
					? sgs_wcag_preferred_text_colour_for_bg( $featured_bg_hover_hex, $preferred_hover )
					: sgs_wcag_text_colour_for_bg( $featured_bg_hover_hex );
			}
			$css .= sgs_hover_state_rules(
				$featured_sel,
				$featured_bg_hover_decl . ( '' !== $featured_fg_h ? ';color:' . esc_attr( $featured_fg_h ) : '' ) . ';transition:background-color ' . $transition_fast . ',color ' . $transition_fast,
				':focus-visible'
			);
			$css .= sgs_hover_state_rules( $featured_sel, sgs_nav_solid_decl( $solid_on, (string) $featured_fg_h ), ':focus-visible' );
		} elseif ( '' !== $featured_fg_hover ) {
			$css .= sgs_hover_state_rules( $featured_sel, 'color:' . sgs_colour_value( $featured_fg_hover ) . ';transition:color ' . $transition_fast, ':focus-visible' );
			$css .= sgs_hover_state_rules( $featured_sel, sgs_nav_solid_decl( $solid_on, $featured_fg_hover ), ':focus-visible' );
		}

		// Featured pill SHAPE on hover — emitted only when it differs from the resting
		// shape, so an unset hover control adds no rule at all rather than a no-op one.
		if ( $featured_radius_hover !== $featured_radius ) {
			foreach ( array_filter( $featured_radius_hover, 'strlen' ) as $tier => $radius ) {
				$rule = sgs_hover_state_rules( $featured_sel, 'border-radius:' . esc_attr( $radius ) . ';transition:border-radius ' . $transition_fast, ':focus-visible' );
				$css .= 'desktop' === $tier ? $rule : SGS_Breakpoints::media( $tier ) . '{' . $rule . '}';
			}
		}
		if ( $featured_weight_hover !== $featured_weight ) {
			$css .= sgs_hover_state_rules( $featured_sel, 'font-weight:' . esc_attr( (string) $featured_weight_hover ), ':focus-visible', ' > :where(.' . $bem_root . '__link)' );
			$css .= sgs_hover_state_rules( $featured_sel, 'font-weight:' . esc_attr( (string) $featured_weight_hover ), ':focus-visible', ':where(.' . $bem_root . '__link)' );
		}

		/*
		 * ⛔ The featured item's `::after` is deliberately left alone: a
		 * `{featured_sel}::after{content:none;}` suppression rule weighs (0,3,1)
		 * against the border sweep's band at (0,2,1), so it would WIN and the sweep
		 * would silently not render on a featured item. A suppression rule is
		 * exactly the silent override `check-hardcoded-render-defaults.js` F3b exists
		 * to catch; featured items take the sweep like every other item (project
		 * rule 3, no carve-outs).
		 */

		return $css;
	}
}
