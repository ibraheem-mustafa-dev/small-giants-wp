<?php
/**
 * Buy box spacing settings: the space around the price row, above each picker group, between a picker's label and its options,
 * between a picker's options, above and between the two cart buttons, around the line under them, between the lines of the
 * buy box column, and the add-to-basket bar button's own size.
 *
 * One model, so no two settings space the same gap: `configColGap` is the gap between every line of the column (the added blocks
 * above and below included), and each margin setting is one named line's own extra space on top of that gap.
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

if ( ! function_exists( 'sgs_buybox_title_selectors' ) ) {
	/**
	 * Every title class the buy box draws above a set of options, the one list its title spacing settings share:
	 * the label row, a picker's own label, a pick group's title and a guided step's title.
	 *
	 * @param string $root_sel The block's scoped root selector.
	 * @return array<string, string> Selector by title kind.
	 */
	function sgs_buybox_title_selectors( string $root_sel ): array {
		return array(
			'row'    => $root_sel . ' .sgs-buybox__picker-label-row',
			'label'  => $root_sel . ' .sgs-option-picker .sgs-option-picker__label',
			'group'  => $root_sel . ' .sgs-buybox-pick__group-title',
			'guided' => $root_sel . ' .sgs-buybox-guided__group-title',
		);
	}
}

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
		$rules  = array();
		$titles = sgs_buybox_title_selectors( $root_sel );

		$row_margin = sgs_box_object_longhands(
			is_array( $attributes['priceRowMargin'] ?? null ) ? $attributes['priceRowMargin'] : array(),
			'margin'
		);
		if ( null !== $row_margin ) {
			$rules[] = $root_sel . ' .buybox__price-row{' . $row_margin . ';}';
		}

		// Cart buttons: the flow's row, or the bare add-to-cart form where no flow is kept. Space above only.
		$actions_margin = sgs_box_object_longhands(
			array_intersect_key( is_array( $attributes['cartActionsMargin'] ?? null ) ? $attributes['cartActionsMargin'] : array(), array( 'top' => true ) ),
			'margin'
		);
		if ( null !== $actions_margin ) {
			$rules[] = $root_sel . ' .sgs-buybox__cart-actions,' . $root_sel . ' .sgs-buybox__config-col > .buybox__cart-form{' . $actions_margin . ';}';
		}

		$instalments_margin = sgs_box_object_longhands(
			is_array( $attributes['instalmentsLineMargin'] ?? null ) ? $attributes['instalmentsLineMargin'] : array(),
			'margin'
		);
		if ( null !== $instalments_margin ) {
			$rules[] = $root_sel . ' .sgs-buybox__instalments{' . $instalments_margin . ';}';
		}

		// Pick a set: the space above and below the whole picker area.
		$pick_margin = sgs_box_object_longhands(
			is_array( $attributes['pickMargin'] ?? null ) ? $attributes['pickMargin'] : array(),
			'margin'
		);
		if ( null !== $pick_margin ) {
			$rules[] = $root_sel . ' .sgs-buybox-pick{' . $pick_margin . ';}';
		}

		// A heading and the hint beside it: a set gap makes the heading a wrapping row, so the gap is the whole space between them.
		$hint_gap = sgs_css_length_value( (string) ( $attributes['pickHintGap'] ?? '' ) );
		if ( '' !== $hint_gap ) {
			// The two titles that hold a hint.
			$rules[] = $titles['group'] . ',' . $titles['row'] . '{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:' . $hint_gap . ';}';
			$rules[] = $root_sel . ' .sgs-buybox-pick__hint,' . $root_sel . ' .sgs-buybox__picker-hint{margin-inline-start:0;}';
		}

		// A picker group starts at its label row where it prints one (the picker's own style element may sit between the two),
		// else at the picker itself.
		$group_start = $titles['row'] . ',' . $root_sel . ' .sgs-option-picker:not(.sgs-buybox__picker-label-row + .sgs-option-picker,.sgs-buybox__picker-label-row + style + .sgs-option-picker)';

		$by_length = array(
			'pickerGroupGap'  => array( $group_start, 'margin-top' ),
			'pickerLabelGap'  => array( implode( ',', $titles ), 'margin-bottom' ),
			'pickerPillGap'   => array( $root_sel . ' .sgs-option-picker .sgs-option-picker__options', 'gap' ),
			'cartActionsGap'  => array( $root_sel . ' .sgs-buybox__cart-actions', 'gap' ),
			// The blocks added above the pickers, above the buttons and under them each stand in a box inside the column: their
			// lines are lines of the column too.
			'configColGap'    => array( $root_sel . ' .sgs-buybox__config-col,' . $root_sel . ' .sgs-buybox__extras', 'gap' ),
			// After configColGap: the blocks above the pickers take their own gap where one is set.
			'configBeforeGap' => array( $root_sel . ' .sgs-buybox__extras.sgs-buybox__extras--before', 'gap' ),
		);
		foreach ( $by_length as $attr => $target ) {
			$length = sgs_css_length_value( (string) ( $attributes[ $attr ] ?? '' ) );
			if ( '' !== $length ) {
				$rules[] = $target[0] . '{' . $target[1] . ':' . $length . ';}';
			}
		}

		// Option columns per device for the pill pickers; tile pickers keep their own grid.
		$counts = is_array( $attributes['pickerPillColumns'] ?? null ) ? $attributes['pickerPillColumns'] : array();
		$tiers  = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$count = (int) ( $counts[ $tier ] ?? 0 );
			if ( $count >= 1 && $count <= 12 ) {
				$tiers[ $tier ] = array( 'grid-template-columns:repeat(' . $count . ',minmax(0,1fr))' );
			}
		}
		if ( $tiers ) {
			$rules[] = sgs_emit_tier_decls( $root_sel . ' .sgs-option-picker:not(.sgs-option-picker--tile) .sgs-option-picker__options', $tiers );
		}

		// The add-to-basket bar's button is the Add to bag button again, so its own size needs a rule scoped to the bar.
		$bar_button = array();
		$min_height = sgs_css_length_value( (string) ( $attributes['stickyBarButtonMinHeight'] ?? '' ) );
		if ( '' !== $min_height ) {
			$bar_button[] = 'min-height:' . $min_height;
		}
		$padding = sgs_box_object_longhands(
			is_array( $attributes['stickyBarButtonPadding'] ?? null ) ? $attributes['stickyBarButtonPadding'] : array(),
			'padding'
		);
		if ( null !== $padding ) {
			$bar_button[] = $padding;
		}
		if ( array() !== $bar_button ) {
			$rules[] = $root_sel . ' .sgs-buybox__bar .buybox__add-to-cart{' . implode( ';', $bar_button ) . ';}';
		}

		return $rules;
	}
}
