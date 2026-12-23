<?php
/**
 * Buy box spacing settings: the space around the price row, between picker groups, between a picker's label and its options,
 * between a picker's options, between the two cart buttons, and between the lines of the buy box column.
 *
 * Each is an off-by-default setting: an empty value prints nothing, so the stylesheet's own spacing governs. Split out of
 * render.php so that file does not grow (its size cap).
 *
 * The gap of a picker's options row has one owner inside a buy box: `pickerPillGap` here. sgs/option-picker's own `tileGap`
 * (a custom property its tile style reads) is the gap of a standalone picker; the buy box forwards no `tileGap` to the pickers it
 * draws, and this rule's selector (the buy box's scope class, `.sgs-option-picker`, then the options row) outranks the picker's own
 * gap rule, so a picker inside a buy box takes its gap from `pickerPillGap` alone. The configurator's pick-box settings
 * (`pickTileGap`, `pickPricedGap`, `pickOptionGap`) are narrower scopes with their own rules (configurator.php). Pinned by
 * tests/php/BuyboxPickerGapPrecedenceTest.php.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_buybox_spacing_css' ) ) {
	/**
	 * The scoped rules the buy box's spacing settings print.
	 *
	 * The picker rules use two classes after the root so they win over the stylesheet's own picker rules at equal
	 * specificity (this block's inline style prints after the compiled stylesheet).
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $root_sel   The block's scoped root selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_spacing_css( array $attributes, string $root_sel ): array {
		$rules = array();

		$row_margin = sgs_box_object_longhands(
			is_array( $attributes['priceRowMargin'] ?? null ) ? $attributes['priceRowMargin'] : array(),
			'margin'
		);
		if ( null !== $row_margin ) {
			$rules[] = $root_sel . ' .buybox__price-row{' . $row_margin . ';}';
		}

		$by_length = array(
			'pickerGroupGap' => array( $root_sel . ' .sgs-option-picker', 'margin-top' ),
			'pickerLabelGap' => array( $root_sel . ' .sgs-buybox__picker-label-row,' . $root_sel . ' .sgs-option-picker .sgs-option-picker__label', 'margin-bottom' ),
			'pickerPillGap'  => array( $root_sel . ' .sgs-option-picker .sgs-option-picker__options', 'gap' ),
			'cartActionsGap' => array( $root_sel . ' .sgs-buybox__cart-actions', 'gap' ),
			// The blocks added under the buttons stand in their own box inside the column: its lines are lines of the column too.
			'configColGap'   => array( $root_sel . ' .sgs-buybox__config-col,' . $root_sel . ' .sgs-buybox__extras:not(.sgs-buybox__extras--before,.sgs-buybox__extras--before-cart)', 'gap' ),
		);
		foreach ( $by_length as $attr => $target ) {
			$length = sgs_css_length_value( (string) ( $attributes[ $attr ] ?? '' ) );
			if ( '' !== $length ) {
				$rules[] = $target[0] . '{' . $target[1] . ':' . $length . ';}';
			}
		}

		return $rules;
	}
}
