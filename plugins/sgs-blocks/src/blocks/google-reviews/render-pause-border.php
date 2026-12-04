<?php
/**
 * Google Reviews — the pause / play button's border colours.
 *
 * Partial of render.php, included with a plain require right after render-styles.php so it shares render.php's local
 * scope (required once per block instance). It is its own file because the border assembler's gate allows one call per
 * attribute prefix in a file, and render-styles.php already prints the arrows' border.
 *
 * Reads: $gr_arrow_border and $gr_root_sel from render-styles.php and render-wrapper.php.
 * Writes: $gr_responsive_css.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// The pause / play button wears the arrows' border colours and nothing else of their border (no width, style or radius).
$gr_pause_sel = $gr_root_sel . ' .sgs-google-reviews__pause';
foreach ( array( 'BorderWidth', 'BorderStyle', 'BorderRadius' ) as $gr_pause_suffix ) {
	unset( $gr_arrow_border[ 'arrow' . $gr_pause_suffix ] );
}
$gr_pause_border = sgs_border_element_decls(
	$gr_arrow_border,
	'arrow',
	$gr_pause_sel,
	array(
		'colour'     => array(
			'base'           => 'arrowColourBorder',
			'hover'          => 'arrowColourBorderHover',
			'gradient'       => 'arrowColourBorderGradient',
			'hover_gradient' => 'arrowColourBorderHoverGradient',
		),
		'radius'     => false,
		'ring_width' => '2px',
	)
);
if ( $gr_pause_border['base'] ) {
	$gr_responsive_css .= $gr_pause_sel . '{' . implode( ';', $gr_pause_border['base'] ) . ';}';
}
$gr_responsive_css .= implode( '', $gr_pause_border['rules'] );
if ( $gr_pause_border['hover'] ) {
	$gr_responsive_css .= sgs_hover_state_rules( $gr_pause_sel, implode( ';', $gr_pause_border['hover'] ) );
}
foreach ( array( 'tablet', 'mobile' ) as $gr_pause_tier ) {
	if ( $gr_pause_border[ $gr_pause_tier ] ) {
		$gr_responsive_css .= sgs_emit_tier_decls( $gr_pause_sel, array( $gr_pause_tier => $gr_pause_border[ $gr_pause_tier ] ) );
	}
}
