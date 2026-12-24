<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — the speed at which a menu item changes state.
 *
 * Publishes `--sgs-nav-item-motion`, a `<duration> <easing>` pair, only when `itemMotionDuration` is set (not gated on
 * `itemMotionEasing`, which always carries a block.json default of `ease`).
 * includes/nav-menu-item-states.php::sgs_nav_item_speed_css() prints it on every layer an item paints, falling back to
 * the site's fast fade, `var(--wp--custom--transition--fast, 150ms ease)`.
 *
 * Not includes/helpers-item-effects.php::sgs_item_motion_transition(): that pair defaults an unset duration to 300ms,
 * for the label roll, the sibling dim and the ornament crossfade.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_nav_item_transition_css' ) ) {
	/**
	 * Publish the item link's own hover/current transition timing, shared by
	 * `sgs/nav-bar-menu` and `sgs/nav-drawer-menu`.
	 *
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $bem_root   `sgs-nav-bar-menu` or `sgs-nav-drawer-menu` (unused today —
	 *                           the custom property is published on the instance root, not a
	 *                           BEM-scoped element — kept for signature parity with the
	 *                           file's sibling helpers and in case a future caller needs a
	 *                           block-specific fallback).
	 * @param array  $attributes Block attributes (verbatim render.php param).
	 * @return string CSS fragment (no wrapping <style> tag), or '' when unset.
	 */
	function sgs_nav_item_transition_css( string $uid_sel, string $bem_root, array $attributes ): string {
		unset( $bem_root );

		$duration_raw = $attributes['itemMotionDuration'] ?? null;
		if ( ! is_numeric( $duration_raw ) ) {
			return '';
		}

		$ms     = sgs_flat_duration_ms( $duration_raw, 150 );
		$easing = sgs_motion_easing_css(
			(string) ( $attributes['itemMotionEasing'] ?? '' ),
			(string) ( $attributes['itemMotionEasingCustom'] ?? '' ),
			'ease'
		);

		return $uid_sel . '{--sgs-nav-item-motion:' . $ms . 'ms ' . $easing . ';}';
	}
}
