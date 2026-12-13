<?php
/**
 * The close-offset shape: one way for every block that draws a close part to let the close button sit off its default corner.
 *
 * The attribute `closeOffset` is a {desktop,tablet,mobile} tier object of {x,y} in px, each clamped to -40..40 (x on the inline
 * axis: positive moves toward the inline end). A blank tier takes the tier above; unset or 0,0 is the block's own placement and
 * prints nothing, so a block that adopts the shape changes no existing site. sgs/nav-drawer resolves its offset here and joins
 * it to its placement; a block with a plain close button (sgs/modal) prints it as a translate() on the close selector. A block
 * whose close offset is a margin length at the end of its header row (sgs/cart's panelCloseOffset) names that margin through
 * sgs_close_offset_end_margin(), so it sits on the inline end of a right-to-left site as it does on a left-to-right one.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_close_offset_end_margin' ) ) {
	/**
	 * The physical margin property that is the inline end of a close button's header row: `margin-right` on a left-to-right site (the
	 * property the cart always printed, so its CSS does not change there), `margin-left` on a right-to-left one.
	 *
	 * @return string 'margin-right' | 'margin-left'.
	 */
	function sgs_close_offset_end_margin(): string {
		return function_exists( 'is_rtl' ) && is_rtl() ? 'margin-left' : 'margin-right';
	}
}

if ( ! function_exists( 'sgs_close_offset_resolve' ) ) {
	/**
	 * The offset in force at one device tier.
	 *
	 * @param mixed  $raw  The `closeOffset` attribute value.
	 * @param string $tier 'desktop' | 'tablet' | 'mobile'.
	 * @return array{x: float, y: float} Px, clamped to -40..40; 0 for anything that is not a number.
	 */
	function sgs_close_offset_resolve( $raw, string $tier ): array {
		$clamp    = static function ( $value ): float {
			return is_numeric( $value ) ? max( -40.0, min( 40.0, (float) $value ) ) : 0.0;
		};
		$resolved = sgs_resolve_tier( is_array( $raw ) ? $raw : array(), $tier, array() )['value'];
		$resolved = is_array( $resolved ) ? $resolved : array();
		return array(
			'x' => $clamp( $resolved['x'] ?? 0 ),
			'y' => $clamp( $resolved['y'] ?? 0 ),
		);
	}

	/**
	 * The scoped CSS that moves one close part: a rule at desktop, and a media rule only at a tier whose offset differs from the
	 * tier above. Empty while the offset is 0,0 at every tier.
	 *
	 * @param mixed  $raw      The `closeOffset` attribute value.
	 * @param string $selector The close part's scoped selector.
	 * @return string CSS.
	 */
	function sgs_close_offset_css( $raw, string $selector ): string {
		$rule = static function ( array $offset ) use ( $selector ): string {
			return $selector . '{transform:translate(' . $offset['x'] . 'px,' . $offset['y'] . 'px);}';
		};
		$tiers = array(
			'desktop' => sgs_close_offset_resolve( $raw, 'desktop' ),
			'tablet'  => sgs_close_offset_resolve( $raw, 'tablet' ),
			'mobile'  => sgs_close_offset_resolve( $raw, 'mobile' ),
		);
		$zero  = array(
			'x' => 0.0,
			'y' => 0.0,
		);
		$css   = $tiers['desktop'] === $zero ? '' : $rule( $tiers['desktop'] );
		if ( $tiers['tablet'] !== $tiers['desktop'] ) {
			$css .= SGS_Breakpoints::media( 'tablet' ) . '{' . $rule( $tiers['tablet'] ) . '}';
		}
		if ( $tiers['mobile'] !== $tiers['tablet'] ) {
			$css .= SGS_Breakpoints::media( 'mobile' ) . '{' . $rule( $tiers['mobile'] ) . '}';
		}
		return $css;
	}
}
