<?php
/**
 * `sgs/nav-drawer-menu` — the accordion SECTION: row alignment, the open
 * section's box (radius, shadow) and its open/close motion.
 *
 * The bar's equivalents are `justifyContent`, `submenuBorderRadius`/`submenuShadow`
 * (`includes/nav-menu-submenu-css.php`) and the panel motion block in
 * `nav-bar-menu/render.php`. The drawer's section is a native `<details>` that
 * flows inline, so it gets its own emitters here. Structure (keyframes, the
 * `::details-content` transitions, the per-row index) lives in
 * `nav-drawer-menu/style.css`, keyed on the root modifier classes and the
 * custom properties this file returns; nothing structural is emitted per instance.
 * The open/close motion runs on the `<details>` element's `::details-content`
 * pseudo-element, which the motion model cannot target, so it stays on CSS.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-hover-state.php';
require_once __DIR__ . '/helpers-responsive.php';

if ( ! function_exists( 'sgs_nav_drawer_menu_row_layout_css' ) ) {
	/**
	 * `justifyContent` — how a row's content is spread across the row, per device.
	 *
	 * A `{desktop, tablet, mobile}` object; an unset device inherits the wider one. Whitelisted, not merely escaped: the
	 * value concatenates straight into a raw `<style>` block and can arrive from a programmatic writer that bypasses the
	 * editor's `enum`. A centred row also reserves the expander's 56px on the inline-start side (the split row already
	 * reserves it at the end), so the label sits on the row's true centre; a device that leaves `center` for another
	 * spread restores the row link's own 12px start padding (`style.css`).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @return string CSS fragment, or '' when unset.
	 */
	function sgs_nav_drawer_menu_row_layout_css( array $attributes, string $uid_sel ): string {
		$allowed = array( 'flex-start', 'center', 'flex-end', 'space-between', 'space-around' );
		$tiers   = sgs_keyword_tiers( $attributes['justifyContent'] ?? null, $allowed, '' );
		$desktop = $tiers['desktop'];
		$tablet  = $tiers['tablet'] ?? $desktop;
		$mobile  = $tiers['mobile'] ?? $tablet;
		if ( '' === $desktop && $tablet === $desktop && $mobile === $tablet ) {
			return '';
		}
		$link  = $uid_sel . ' .sgs-nav-drawer-menu__link';
		$caret = $uid_sel . ' .sgs-nav-drawer-menu__accordion-summary--row > .sgs-nav-drawer-menu__caret';
		$pad   = $uid_sel . ' .sgs-nav-drawer-menu__accordion-row > .sgs-nav-drawer-menu__link';
		$css   = '';
		// Desktop first, in the order the single value always printed: the spread, the caret, the centred row's start padding.
		if ( '' !== $desktop ) {
			$css .= $link . '{justify-content:' . $desktop . ';}';
			// The whole-row toggle's caret takes the free space by default; a set spread replaces that.
			$css .= $caret . '{margin-inline-start:0;}';
			if ( 'center' === $desktop ) {
				$css .= $pad . '{padding-inline-start:56px;}';
			}
		}
		$steps = array(
			array( SGS_Breakpoints::TABLET_MAX, $desktop, $tablet ),
			array( SGS_Breakpoints::MOBILE_MAX, $tablet, $mobile ),
		);
		foreach ( $steps as $step ) {
			list( $max, $from, $to ) = $step;
			if ( $to === $from ) {
				continue;
			}
			$inner  = $link . '{justify-content:' . $to . ';}';
			$inner .= $caret . '{margin-inline-start:0;}';
			if ( 'center' === $to ) {
				$inner .= $pad . '{padding-inline-start:56px;}';
			} elseif ( 'center' === $from ) {
				$inner .= $pad . '{padding-inline-start:12px;}';
			}
			foreach ( SGS_Breakpoints::tier_at_rules( $max, false ) as $prefix ) {
				$css .= $prefix . $inner . '}';
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_drawer_menu_section_box_css' ) ) {
	/**
	 * `submenuBorderRadius` and `submenuShadow`/`submenuShadowColour` on the open section.
	 *
	 * `includes/nav-menu-submenu-link-css.php::sgs_nav_shared_submenu_link_css`
	 * forces `border-radius:0;box-shadow:none` on `.sgs-nav-drawer {uid} .{bem}__submenu`
	 * (an untouched drawer section is square and flat). These rules use the same
	 * selector, so they win on source order, and only when the attribute is set.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @return string CSS fragment, or '' when neither is set.
	 */
	function sgs_nav_drawer_menu_section_box_css( array $attributes, string $uid_sel ): string {
		$decls  = '';
		// One corner box, or one per device: a smaller device's own corners print in its query.
		$tiers  = sgs_border_radius_tiers( array( 'borderRadius' => $attributes['submenuBorderRadius'] ?? null ) );
		$radius = sgs_corner_object_longhands( $tiers['base'] );
		if ( null !== $radius && '' !== $radius ) {
			$decls .= $radius . ';';
		}
		$shadow_shape  = (string) ( $attributes['submenuShadow'] ?? '' );
		$shadow_colour = (string) ( $attributes['submenuShadowColour'] ?? '' );
		$decls        .= implode( ';', sgs_shadow_box_decls( $shadow_shape, $shadow_colour ) );
		$sel           = '.sgs-nav-drawer ' . $uid_sel . ' .sgs-nav-drawer-menu__submenu';
		$tier_css      = sgs_emit_tier_decls(
			$sel,
			array(
				'tablet' => sgs_corner_object_longhand_list( $tiers['tablet'] ),
				'mobile' => sgs_corner_object_longhand_list( $tiers['mobile'] ),
			)
		);
		if ( '' === $decls && '' === $tier_css ) {
			return '';
		}
		// The drawer is an overlay (`supports.sgs.shadowLift` false), so this returns ''
		// unless that declaration changes; the wiring keeps the section on the shared lift rule.
		return ( '' !== $decls ? $sel . '{' . $decls . '}' : '' ) . $tier_css
			. sgs_shadow_hover_rules( $sel, $shadow_shape, $shadow_colour, $attributes, 'sgs/nav-drawer-menu' );
	}
}

if ( ! function_exists( 'sgs_nav_drawer_menu_section_motion' ) ) {
	/**
	 * The section's open/close animation.
	 *
	 * Accordion mode only: a drill-down section is an overlay that slides in from
	 * the side, and animating its height as well would fight that. Returns the root
	 * modifier classes style.css keys on, plus the custom-property values it reads.
	 * Nothing is returned for an untouched drawer (`submenuAnimation` none).
	 *
	 * `submenuAnimation` values: `none`, `fade` (opacity), `fade-lift` (opacity and
	 * an 8px rise), `height` (the section's height collapses and grows). The bar's
	 * `slide-down` and `grow` are floating-panel shapes with no inline equivalent.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $model      Resolved submenu model, `accordion` or `drill-down`.
	 * @return array{css:string,classes:string[]}
	 */
	function sgs_nav_drawer_menu_section_motion( array $attributes, string $uid_sel, string $model ): array {
		$out = array(
			'css'     => '',
			'classes' => array(),
		);
		if ( 'accordion' !== $model ) {
			return $out;
		}

		$mode = (string) ( $attributes['submenuAnimation'] ?? 'none' );
		$in   = sgs_flat_duration_ms( $attributes['submenuAnimationDuration'] ?? 180, 180 );
		$ease = sgs_motion_easing_css( (string) ( $attributes['submenuAnimationEasing'] ?? 'ease-out' ), (string) ( $attributes['submenuAnimationEasingCustom'] ?? '' ), 'ease-out' );
		$vars = '';
		if ( in_array( $mode, array( 'fade', 'fade-lift', 'height' ), true ) ) {
			$out['classes'][] = 'sgs-nav-drawer-menu--acc-' . $mode;
			$vars            .= '--sgs-ndm-acc-in:' . $in . 'ms;'
				. '--sgs-ndm-acc-out:' . sgs_flat_duration_ms( $attributes['submenuExitDuration'] ?? 150, 150 ) . 'ms;'
				. '--sgs-ndm-acc-ease:' . $ease . ';';
		}

		if ( '' !== $vars ) {
			$out['css'] = $uid_sel . '{' . $vars . '}';
		}
		return $out;
	}
}
