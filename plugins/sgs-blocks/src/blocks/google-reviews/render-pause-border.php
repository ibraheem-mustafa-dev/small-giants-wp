<?php
/**
 * Google Reviews — the pause / play button's border colours.
 *
 * Partial of render.php, included with a plain require right after render-styles.php so it shares render.php's local
 * scope (required once per block instance). It is its own file because the border assembler's gate allows one call per
 * attribute prefix in a file, and render-styles.php already prints the arrows' border.
 *
 * Reads: $gr_arrow_border, $gr_border_css and $gr_root_sel from render-styles.php and render-wrapper.php.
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
$gr_responsive_css .= $gr_border_css(
	sgs_border_element_decls(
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
	),
	$gr_pause_sel
);
