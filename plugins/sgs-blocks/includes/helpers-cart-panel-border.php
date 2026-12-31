<?php
/**
 * Places one element's assembled border: the basket panel's parts and the quantity pill use it.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

/**
 * The CSS rules for one element's border, from sgs_border_element_decls(): its declarations at rest and at each device, the
 * assembler's own rules (gradient ring, per-device hover) and the hover colour on hover and keyboard focus.
 *
 * Each element calls sgs_border_element_decls() itself, so its attribute names stay literal in the call; this places the result.
 *
 * @param array{base: string[], tablet: string[], mobile: string[], hover: string[], rules: string[]} $border The assembler's result.
 * @param string                                                                                      $selector The element's full scoped selector (comma-separated parts allowed).
 * @param string                                                                                      $focus    The focus pseudo-class paired with hover: ':focus-visible' for an element that takes focus itself,
 *                                                                                                              ':focus-within' for a container that holds one.
 * @return string[] CSS rule strings.
 */
function sgs_cart_border_rules( array $border, string $selector, string $focus = ':focus-visible' ): array {
	$css = array();
	if ( $border['base'] ) {
		$css[] = $selector . '{' . implode( ';', $border['base'] ) . ';}';
	}
	if ( $border['tablet'] ) {
		$css[] = sgs_emit_tier_decls( $selector, array( 'tablet' => $border['tablet'] ) );
	}
	if ( $border['mobile'] ) {
		$css[] = sgs_emit_tier_decls( $selector, array( 'mobile' => $border['mobile'] ) );
	}
	$css = array_merge( $css, $border['rules'] );
	if ( $border['hover'] ) {
		$css[] = sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), $focus );
	}
	return $css;
}
