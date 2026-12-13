<?php
/**
 * A drawn icon's line width as a rendered length: one way for every block whose glyph (a caret, a close cross) takes a "line width" setting.
 *
 * The width is one CSS length in rendered pixels. Printed on the glyph's svg, with its drawn shapes set to inherit it and keep their pixel
 * width (`vector-effect:non-scaling-stroke`), so the width a client sets is the width painted at any glyph size. Unset prints nothing, so
 * the glyph keeps its own stroke. sgs/nav-bar-menu and sgs/nav-drawer-menu (`submenuCaretStrokeWidth`) and sgs/cart (`panelCloseStrokeWidth`)
 * print through it.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_painted_stroke_width_rules' ) ) {
	/**
	 * The two scoped rules that paint a glyph's line width.
	 *
	 * @param string $svg_selector Scoped selector of the glyph's svg element.
	 * @param mixed  $raw          The stored line width: one CSS length. Anything else prints nothing.
	 * @return string[] The rules (the svg's width, then its shapes inheriting it with non-scaling strokes), or an empty array.
	 */
	function sgs_painted_stroke_width_rules( string $svg_selector, $raw ): array {
		$length = sgs_css_single_length_value( $raw );
		if ( '' === $length || '' === $svg_selector ) {
			return array();
		}
		return array(
			$svg_selector . '{stroke-width:' . $length . ';}',
			$svg_selector . ' *{stroke-width:inherit;vector-effect:non-scaling-stroke;}',
		);
	}
}
