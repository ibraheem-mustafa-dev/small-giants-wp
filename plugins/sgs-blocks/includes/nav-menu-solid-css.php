<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — a solid colour for the parts of an item that are not text.
 *
 * A text gradient paints through `color:transparent` (sgs_text_colour_decl()), so an icon that draws with
 * `currentColor` (the arrow, an SVG ornament, trailing icon or sub-item marker) would vanish. While a text
 * gradient is set, every state that colours an item also publishes that state's solid colour as
 * `--sgs-nm-solid`, and sgs_nav_solid_paint_css() paints the icons and the item's uncoloured borders with
 * it. A colour setting on an icon or a border out-ranks it. Without a text gradient nothing is printed.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-tokens.php';

if ( ! function_exists( 'sgs_nav_solid_scope' ) ) {
	/**
	 * Which parts of this menu carry a text gradient.
	 *
	 * @param array $attributes Block attributes.
	 * @return array{item:bool,sub:bool} `item`: the items (their own, the featured or the whole menu's gradient); `sub`: the sub-items.
	 */
	function sgs_nav_solid_scope( array $attributes ): array {
		$set = static function ( string ...$keys ) use ( $attributes ): bool {
			foreach ( $keys as $key ) {
				if ( '' !== sgs_css_gradient_value( $attributes[ $key ] ?? '' ) ) {
					return true;
				}
			}
			return false;
		};

		return array(
			'item' => $set( 'navColourGradient', 'itemColourGradient', 'itemColourHoverGradient', 'featuredColourGradient' ),
			'sub'  => $set( 'submenuColourGradient' ),
		);
	}
}

if ( ! function_exists( 'sgs_nav_solid_decl' ) ) {
	/**
	 * The `--sgs-nm-solid` declaration that travels with one state's colour.
	 *
	 * @param bool   $on    Whether a text gradient is in play for this element (sgs_nav_solid_scope()).
	 * @param string $value The state's colour, flat or gradient.
	 * @param string $flat  The flat sibling of a gradient value.
	 * @return string The declaration with its `;`, or '' when off or there is no colour.
	 */
	function sgs_nav_solid_decl( bool $on, string $value, string $flat = '' ): string {
		$colour = $on ? sgs_text_solid_colour( $value, $flat ) : '';
		return '' === $colour ? '' : '--sgs-nm-solid:' . $colour . ';';
	}
}

if ( ! function_exists( 'sgs_nav_solid_paint_css' ) ) {
	/**
	 * Paint what draws with `currentColor` inside items with the state's solid colour: SVG icons and borders.
	 *
	 * The rules weigh (0,1,1) to (0,1,2): above the stylesheet's `currentColor` and `inherit`, below every setting
	 * that gives an icon or a border a colour of its own. Where no state published a colour, both behave as usual.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $bem_root   `sgs-nav-bar-menu` or `sgs-nav-drawer-menu`.
	 * @return string CSS; '' without a text gradient.
	 */
	function sgs_nav_solid_paint_css( array $attributes, string $uid_sel, string $bem_root ): string {
		$scope = sgs_nav_solid_scope( $attributes );
		$b     = '.' . $bem_root . '__';
		$icon  = ' span:where([aria-hidden="true"]:has(svg))';
		$css   = '';

		if ( $scope['item'] ) {
			// A link that is its own box has no colour to draw a border in. (0,1,2) is above the dropdown button's `border:0` reset.
			$css .= $uid_sel . ' li :is(a, button, span):where(' . $b . 'box){border-color:var(--sgs-nm-solid);}';
			$css .= $uid_sel . ' :where(' . $b . 'box, ' . $b . 'accordion-summary)' . $icon . '{color:var(--sgs-nm-solid);}';
			if ( 'sgs-nav-drawer-menu' === $bem_root ) {
				// The ornament keeps its own colour setting.
				$css .= $uid_sel . ' :where(' . $b . 'box) span:where(' . $b . 'ornament:has(svg)){color:var(--sgs-ndm-orn-colour,var(--sgs-nm-solid));}';
			}
		}
		if ( $scope['sub'] ) {
			$css .= $uid_sel . ' :where(' . $b . 'sublink)' . $icon . '{color:var(--sgs-nm-solid);}';
		}

		return $css;
	}
}
