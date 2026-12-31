<?php
/**
 * The look of a quantity pill (a minus button, the number and a plus button), shared by the basket's item rows and the
 * buy box's quantity control.
 *
 * Required from helpers-cart-panel-items-css.php and the buy box's quantity.php.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-colour-variants.php';
require_once __DIR__ . '/helpers-cart-panel-border.php';

if ( ! function_exists( 'sgs_qty_stepper_css' ) ) {

	/**
	 * Scoped CSS for one quantity pill: its colour and border rules, then its height. An unset setting prints nothing.
	 *
	 * Each caller reads its own settings (with its attribute names written out, which the setting gates read) and passes
	 * what they resolve to.
	 *
	 * @param string   $selector   The pill's full scoped selector.
	 * @param string[] $rules      The text, fill and border rules (sgs_text_states_css(), sgs_fill_states_css(),
	 *                             sgs_cart_border_rules()).
	 * @param mixed    $height     The height setting, per device.
	 * @param string   $height_var The custom property the stylesheet reads the pill's height from.
	 * @return string[] CSS rule strings.
	 */
	function sgs_qty_stepper_css( string $selector, array $rules, $height, string $height_var ): array {
		$css = $rules;

		if ( is_array( $height ) && array() !== $height ) {
			$css[] = sgs_emit_responsive_css(
				$selector,
				array(
					array(
						'value'        => $height,
						'css'          => $height_var,
						'unit_default' => 'px',
					),
				)
			);
		}

		return array_values( array_filter( $css ) );
	}

	/**
	 * A stepper with no corner setting of its own takes another control's saved corners.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $prefix     The stepper's attribute prefix.
	 * @param string $from       The attribute holding the other control's corners.
	 * @return array The attributes, with the stepper's corners filled where it had none.
	 */
	function sgs_qty_stepper_inherit_radius( array $attributes, string $prefix, string $from ): array {
		if ( empty( $attributes[ $prefix . 'Radius' ] ) && ! empty( $attributes[ $from ] ) ) {
			$attributes[ $prefix . 'Radius' ] = $attributes[ $from ];
		}
		return $attributes;
	}
}
