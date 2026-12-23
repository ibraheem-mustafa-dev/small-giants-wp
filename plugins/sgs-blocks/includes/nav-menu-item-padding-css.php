<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — shared item-level padding emitter
 * (Spec 36 "Item hover paint", M-21): "the bar and drawer menus were one
 * block, so every item-level control belongs on both (`itemPadding`,
 * `submenuLinkPadding`)".
 *
 * Emits `itemPadding` (the top-level menu link) and `submenuLinkPadding`
 * (the dropdown/mega/accordion submenu link) for EITHER `sgs/nav-bar-menu`
 * or `sgs/nav-drawer-menu` from one shared function, given only `$bem_root`.
 *
 * Publishes each box's resting inline-start side as a CSS custom property
 * (`--sgs-nav-link-pad-start`, `--sgs-nav-sublink-pad-start`), which
 * `itemPaddingShiftHover`'s additive hover shift (nav-menu-css.php,
 * nav-menu-submenu-css.php) calc()s from. A custom property resolves from
 * the element's final computed value, not textual declaration order, so it
 * does not matter whether this file's call runs before or after the file
 * that reads it back.
 *
 * ⚠ LOAD ORDER: not bootstrap-loaded — require_once'd per-instance,
 * matching the rest of the nav-menu-*-css.php family. Depends on
 * helpers-responsive.php (sgs_emit_responsive_css) already being loaded —
 * every render.php in this family requires that file before this one.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_nav_item_padding_css' ) ) {
	/**
	 * Build the item-padding + submenu-link-padding CSS fragment shared by
	 * `sgs/nav-bar-menu` and `sgs/nav-drawer-menu`.
	 *
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $bem_root   `sgs-nav-bar-menu` or `sgs-nav-drawer-menu`.
	 * @param array  $attributes Block attributes (verbatim render.php param).
	 * @return string CSS fragment (no wrapping <style> tag).
	 */
	function sgs_nav_item_padding_css( string $uid_sel, string $bem_root, array $attributes ): string {
		$css = '';

		/*
		 * itemPadding and itemMinHeight — the top-level item's box (`.{bem}__box`: the
		 * link, or the wrapper of a link and its arrow toggle). Default
		 * 8px 12px (style.css). Emitted per side, tier-diffed, at (0,2,0) —
		 * beats the (0,1,0) stylesheet default. The resting inline-start
		 * side is ALSO published as a custom property so itemPaddingShiftHover
		 * always calc()s from whatever is actually in effect, whichever
		 * attribute set it.
		 */
		$link_sel     = $uid_sel . ' .' . $bem_root . '__link';
		$box_sel      = $uid_sel . ' .' . $bem_root . '__box';

		/*
		 * itemMinHeight — the top-level item's height floor per device. Unset
		 * keeps the stylesheet's 44px touch-target default; a design with a
		 * slimmer desktop bar sets it here (0,2,0 beats the 0,1,0 default).
		 */
		if ( is_array( $attributes['itemMinHeight'] ?? null ) && array() !== $attributes['itemMinHeight'] ) {
			$css .= sgs_emit_responsive_css(
				$box_sel,
				array(
					array(
						'value'        => $attributes['itemMinHeight'],
						'css'          => 'min-height',
						'unit_default' => 'px',
					),
					// The link that IS a sub-toggle (nav-menu-submenu-link-css.php) reads the same height through this property.
					array(
						'value'        => $attributes['itemMinHeight'],
						'css'          => '--sgs-nav-item-min-h',
						'unit_default' => 'px',
					),
				)
			);
		}

		/*
		 * itemGap — the gap between the parts of a link row (ornament, label,
		 * badge, trailing icon), per device. Unset prints nothing: a row keeps
		 * its own spacing. Only `sgs/nav-drawer-menu` holds the attribute; the
		 * other nav menu block reads an empty value and prints no rule.
		 */
		if ( is_array( $attributes['itemGap'] ?? null ) && array() !== $attributes['itemGap'] ) {
			$css .= sgs_emit_responsive_css(
				$link_sel,
				array(
					array(
						'value'     => $attributes['itemGap'],
						'css'       => 'gap',
						'transform' => static function ( $raw ): string {
							return sgs_css_length_value( (string) $raw );
						},
					),
				)
			);
		}

		$item_padding = $attributes['itemPadding'] ?? null;
		if ( is_array( $item_padding ) && array() !== $item_padding ) {
			$item_padding_start = array();
			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
				if ( isset( $item_padding[ $tier ]['left'] ) && '' !== $item_padding[ $tier ]['left'] ) {
					$item_padding_start[ $tier ] = $item_padding[ $tier ]['left'];
				}
			}
			$css .= sgs_emit_responsive_css(
				$box_sel,
				array(
					array(
						'value'        => $item_padding,
						'css'          => 'padding',
						'box'          => true,
						'unit_default' => 'px',
					),
					array(
						'value'        => $item_padding_start,
						'css'          => '--sgs-nav-link-pad-start',
						'unit_default' => 'px',
					),
				)
			);
			// The right side is also published on the root: the split toggle's tap area
			// reaches over it (nav-bar-menu/style.css), and the drawer's trailing
			// icon keeps it (nav-drawer-menu-parity-css.php).
			$item_padding_end = array();
			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
				if ( isset( $item_padding[ $tier ]['right'] ) && '' !== $item_padding[ $tier ]['right'] ) {
					$item_padding_end[ $tier ] = $item_padding[ $tier ]['right'];
				}
			}
			$css .= sgs_emit_responsive_css(
				$uid_sel,
				array(
					array(
						'value'        => $item_padding_end,
						'css'          => '--sgs-nav-link-pad-end',
						'unit_default' => 'px',
					),
				)
			);
		}

		/*
		 * submenuLinkPadding — the dropdown/mega/accordion submenu link
		 * (`.{bem}__sublink`). Default 0 16px (nav-menu-submenu-css.php's own
		 * `padding:0 16px` shorthand). Emitted as the SAME longhand-per-side
		 * shape as itemPadding above, at (0,2,0) — wins over the base rule's
		 * (0,2,0) shorthand by SOURCE ORDER (a longhand declared after a
		 * shorthand overrides only the side it names; this file's call runs
		 * after nav-menu-submenu-css.php's in every render.php in this
		 * family), never by specificity, since both are equally specific. An
		 * unset side/tier keeps the shorthand's default for that side, exactly
		 * like itemPadding. The resting inline-start side is likewise
		 * published for itemPaddingShiftHover's sublink calc
		 * (nav-menu-submenu-css.php).
		 */
		$sublink_sel      = $uid_sel . ' .' . $bem_root . '__sublink';
		$submenu_link_pad = $attributes['submenuLinkPadding'] ?? null;
		if ( is_array( $submenu_link_pad ) && array() !== $submenu_link_pad ) {
			$submenu_pad_start = array();
			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
				if ( isset( $submenu_link_pad[ $tier ]['left'] ) && '' !== $submenu_link_pad[ $tier ]['left'] ) {
					$submenu_pad_start[ $tier ] = $submenu_link_pad[ $tier ]['left'];
				}
			}
			$css .= sgs_emit_responsive_css(
				$sublink_sel,
				array(
					array(
						'value'        => $submenu_link_pad,
						'css'          => 'padding',
						'box'          => true,
						'unit_default' => 'px',
					),
					array(
						'value'        => $submenu_pad_start,
						'css'          => '--sgs-nav-sublink-pad-start',
						'unit_default' => 'px',
					),
				)
			);
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_item_badge_css' ) ) {
	/**
	 * The item badge chip's text and box ("SOON", "NEW"): size, weight, letter
	 * spacing, capitals (the shared typography helper, prefix `itemBadge`),
	 * padding per device, corner radius and the gap after the label. Shared by
	 * sgs/nav-bar-menu and sgs/nav-drawer-menu; each unset value keeps its
	 * block's stylesheet default (a :where() rule), which this scoped rule beats.
	 *
	 * @param string $badge_sel  The instance-scoped badge selector.
	 * @param array  $attributes Block attributes.
	 * @return string CSS text, or '' when nothing is set.
	 */
	function sgs_nav_item_badge_css( string $badge_sel, array $attributes ): string {
		$css = sgs_typography_css_rule( $attributes, 'itemBadge', $badge_sel );

		$padding = $attributes['itemBadgePadding'] ?? null;
		if ( is_array( $padding ) && array() !== $padding ) {
			$css .= sgs_emit_responsive_css(
				$badge_sel,
				array(
					array(
						'value'        => $padding,
						'css'          => 'padding',
						'box'          => true,
						'unit_default' => 'px',
					),
				)
			);
		}

		$decls        = '';
		$badge_border = sgs_border_element_decls( $attributes, 'itemBadge', $badge_sel, array( 'radius' => 'itemBadgeBorderRadius' ) );
		if ( $badge_border['base'] ) {
			$decls .= implode( ';', $badge_border['base'] ) . ';';
		}
		$gap = sgs_css_length_value( (string) ( $attributes['itemBadgeGap'] ?? '' ) );
		if ( '' !== $gap ) {
			$decls .= 'margin-inline-start:' . $gap . ';';
		}
		if ( '' !== $decls ) {
			$css .= $badge_sel . '{' . $decls . '}';
		}
		$css .= sgs_emit_tier_decls( $badge_sel, array( 'tablet' => $badge_border['tablet'], 'mobile' => $badge_border['mobile'] ) );
		return $css;
	}
}
