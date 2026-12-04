<?php
/**
 * Sgs/buybox: the borders of the parts the box paints itself, each through the shared assembler.
 *
 * The photo sticker keeps its own placement (gallery-sticker.php) and the box's own border is painted in render.php. The parts
 * here share one placement: the assembler's base declarations go in the part's rule, its own rules, its tablet and mobile lists
 * and its hover declarations follow. The pickers the box holds take the option and tile border, and the priced pill's corners
 * as custom properties (option-picker/pill-border-vars.php), because the picker's stylesheet reads them in every pill state.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/border-scalar-width.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-hover-state.php';
require_once dirname( __DIR__ ) . '/option-picker/pill-border-vars.php';

if ( ! function_exists( 'sgs_buybox_border_tail' ) ) {
	/**
	 * What follows a part's base rule: the assembler's own rules, the tablet and mobile lists and the hover rule.
	 *
	 * @param array<string, mixed> $border   The result of sgs_border_element_decls().
	 * @param string               $selector The part's scoped selector.
	 * @param string               $focus    The focus pseudo-class the hover rule pairs with.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_border_tail( array $border, string $selector, string $focus = ':focus-within' ): array {
		$css = (array) $border['rules'];
		foreach ( array( 'tablet', 'mobile' ) as $tier ) {
			if ( $border[ $tier ] ) {
				$css[] = sgs_emit_tier_decls( $selector, array( $tier => $border[ $tier ] ) );
			}
		}
		if ( $border['hover'] ) {
			$css[] = sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), $focus );
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_buybox_border_rules' ) ) {
	/**
	 * A part's whole border CSS: its base rule, then the tail.
	 *
	 * @param array<string, mixed> $border   The result of sgs_border_element_decls().
	 * @param string               $selector The part's scoped selector.
	 * @param string               $focus    The focus pseudo-class the hover rule pairs with.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_border_rules( array $border, string $selector, string $focus = ':focus-within' ): array {
		$css = $border['base'] ? array( $selector . '{' . implode( ';', $border['base'] ) . ';}' ) : array();
		return array_merge( $css, sgs_buybox_border_tail( $border, $selector, $focus ) );
	}
}

if ( ! function_exists( 'sgs_buybox_rrp_pill_border_css' ) ) {
	/**
	 * The saving pill's corners.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $selector   The pill's scoped selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_rrp_pill_border_css( array $attributes, string $selector ): array {
		$border = sgs_border_element_decls( $attributes, 'rrpPill', $selector, array( 'radius' => 'rrpPillRadius' ) );
		return sgs_buybox_border_rules( $border, $selector );
	}
}

if ( ! function_exists( 'sgs_buybox_pick_option_border_css' ) ) {
	/**
	 * The Pick a set option's corners.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $selector   The option's scoped selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_pick_option_border_css( array $attributes, string $selector ): array {
		$border = sgs_border_element_decls( $attributes, 'pickOption', $selector, array( 'radius' => 'pickOptionRadius' ) );
		return sgs_buybox_border_rules( $border, $selector );
	}
}

if ( ! function_exists( 'sgs_buybox_pick_priced_border_css' ) ) {
	/**
	 * The priced pill's corners, on the pill itself (the chosen pill's corners travel as a custom property, see configurator.php).
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $selector   The priced pill's scoped selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_pick_priced_border_css( array $attributes, string $selector ): array {
		$border = sgs_border_element_decls( $attributes, 'pickPriced', $selector, array( 'radius' => 'pickPricedRadius' ) );
		return sgs_buybox_border_rules( $border, $selector );
	}
}

if ( ! function_exists( 'sgs_buybox_picker_box_border' ) ) {
	/**
	 * The picker box's border: width (one length or a box), colour with its Hover, and corners.
	 *
	 * The box's rule carries the base declarations with its fill and padding, so the caller places them; the rest goes through
	 * sgs_buybox_border_tail(). The caller boxes a width saved as one length first (sgs_border_boxed_widths()), because this file
	 * may not name the width attribute outside the assembler call.
	 *
	 * @param array<string, mixed> $attributes Block attributes, a bare-length width already boxed.
	 * @param string               $selector   The box's scoped selector.
	 * @return array<string, mixed> The result of sgs_border_element_decls().
	 */
	function sgs_buybox_picker_box_border( array $attributes, string $selector ): array {
		return sgs_border_element_decls(
			$attributes,
			'pickerBox',
			$selector,
			array(
				'colour' => array(
					'base'  => 'pickerBoxBorderColour',
					'hover' => 'pickerBoxBorderColourHover',
				),
				'radius' => 'pickerBoxRadius',
			)
		);
	}
}

if ( ! function_exists( 'sgs_buybox_sticky_bar_border_css' ) ) {
	/**
	 * The add-to-basket bar's border colour with its Hover. The stylesheet draws the bar's top edge; this sets its colour.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $root_sel   The block's scoped root selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_sticky_bar_border_css( array $attributes, string $root_sel ): array {
		$selector = $root_sel . ' .sgs-buybox__bar';
		$border   = sgs_border_element_decls(
			$attributes,
			'stickyBar',
			$selector,
			array(
				'colour' => array(
					'base'  => 'stickyBarBorderColour',
					'hover' => 'stickyBarBorderColourHover',
				),
				'radius' => false,
			)
		);
		return sgs_buybox_border_rules( $border, $selector );
	}
}
