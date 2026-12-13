<?php
/**
 * The close-button set shared by every block that draws a close cross: the cross's size, the thickness of its lines, and the
 * button's tap area.
 *
 * The standard names, taken from sgs/nav-drawer, are `closeIconSize` (a {desktop,tablet,mobile} tier object of CSS lengths),
 * `closeIconStrokeWidth` (one CSS length for every device) and `closeSize` (one CSS length: the button's tap area). The close
 * button's position is `closeOffset` (helpers-close-offset.php). A block that cannot take a bare name on a core block it extends
 * prefixes them (the shop filter panel's `sgsShopCloseIconSize` and `sgsShopCloseIconStrokeWidth`). Each block calls these
 * functions with its own selector, so what a stored value paints is decided here once:
 *
 * - size: `width` and `height` on the cross's svg, per device (a block may name other properties, e.g. a custom property its
 *   stylesheet reads).
 * - stroke width, `grid` mode: one `stroke-width` on the svg, in the icon's own 24-unit grid, so the line scales with the icon
 *   (sgs/nav-drawer, the shop filter drawer). `rendered` mode: the width in rendered pixels at any icon size, the shapes
 *   non-scaling (helpers-painted-stroke.php; sgs/cart).
 * - tap area: `min-width` and `min-height` on the button.
 * - tap floor: the flag that lets a size set at a device overrule the 44px floor at that device.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_close_icon_size_css' ) ) {
	/**
	 * The scoped rules that size a close cross, per device.
	 *
	 * @param string               $selector Scoped selector of the element the declarations sit on (the cross's svg).
	 * @param mixed                $raw      The stored tier object `{desktop,tablet,mobile}`; anything else prints nothing.
	 * @param array<string, mixed> $opts     `props` (declared properties; default width and height), `transform` (a length
	 *                                       formatter function name; default none, a bare number is px).
	 * @return string CSS, or ''.
	 */
	function sgs_close_icon_size_css( string $selector, $raw, array $opts = array() ): string {
		if ( '' === $selector || ! is_array( $raw ) || array() === $raw ) {
			return '';
		}
		$specs = array();
		foreach ( $opts['props'] ?? array( 'width', 'height' ) as $prop ) {
			$spec = array(
				'value' => $raw,
				'css'   => $prop,
			);
			if ( ! empty( $opts['transform'] ) ) {
				$spec['transform'] = $opts['transform'];
			} else {
				$spec['unit_default'] = 'px';
			}
			$specs[] = $spec;
		}
		return sgs_emit_responsive_css( $selector, $specs );
	}
}

if ( ! function_exists( 'sgs_close_icon_stroke_css' ) ) {
	/**
	 * The scoped rules that set the thickness of a close cross's lines.
	 *
	 * @param string               $selector Scoped selector (the cross's svg, or the element a custom property sits on).
	 * @param mixed                $raw      The stored width: one CSS length. Anything else prints nothing.
	 * @param array<string, mixed> $opts     `mode` ('grid' or 'rendered'; default 'grid'), `prop` (the declared property;
	 *                                       default stroke-width; a custom property in `grid` mode only).
	 * @return string CSS, or ''.
	 */
	function sgs_close_icon_stroke_css( string $selector, $raw, array $opts = array() ): string {
		if ( '' === $selector ) {
			return '';
		}
		if ( 'rendered' === ( $opts['mode'] ?? 'grid' ) ) {
			return implode( '', sgs_painted_stroke_width_rules( $selector, $raw ) );
		}
		$length = sgs_css_length_value( is_scalar( $raw ) ? (string) $raw : '' );
		return '' === $length ? '' : $selector . '{' . ( $opts['prop'] ?? 'stroke-width' ) . ':' . $length . ';}';
	}
}

if ( ! function_exists( 'sgs_close_tap_size_css' ) ) {
	/**
	 * The scoped rule that sets a close button's tap area: its width and height floor.
	 *
	 * @param string $selector Scoped selector of the button.
	 * @param mixed  $raw      The stored `closeSize`: one CSS length. Anything else prints nothing.
	 * @return string CSS, or ''.
	 */
	function sgs_close_tap_size_css( string $selector, $raw ): string {
		$length = sgs_css_single_length_value( is_scalar( $raw ) ? (string) $raw : '' );
		return '' === $selector || '' === $length ? '' : $selector . '{min-width:' . $length . ';min-height:' . $length . ';}';
	}
}

if ( ! function_exists( 'sgs_close_tap_floor_css' ) ) {
	/**
	 * The rule that zeroes a close button's tap floor wherever the cross's size is set, so the button wraps the cross it sizes.
	 * It prints in the tier shape of the size it follows.
	 *
	 * @param string $selector Scoped selector the flag sits on.
	 * @param mixed  $size_raw The stored `closeIconSize` tier object.
	 * @param string $var      The custom property the block's stylesheet reads as the floor.
	 * @return string[] One rule per device that sets a size (the tablet and mobile ones in their media query).
	 */
	function sgs_close_tap_floor_css( string $selector, $size_raw, string $var ): array {
		$rules = array();
		$tiers = sgs_responsive_normalise_object( $size_raw, false );
		foreach ( array(
			'desktop' => '',
			'tablet'  => SGS_Breakpoints::media( 'tablet' ),
			'mobile'  => SGS_Breakpoints::media( 'mobile' ),
		) as $tier => $media ) {
			$size = $tiers[ $tier ] ?? null;
			if ( null === $size || '' === $size || '' === sgs_css_length_value( is_numeric( $size ) ? $size . 'px' : (string) $size ) ) {
				continue;
			}
			$rule    = $selector . '{' . $var . ':0px;}';
			$rules[] = '' === $media ? $rule : $media . '{' . $rule . '}';
		}
		return $rules;
	}
}
