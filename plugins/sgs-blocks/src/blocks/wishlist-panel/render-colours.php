<?php
/**
 * Sgs/wishlist-panel — scoped colour CSS for the FR-30-14/15 elements
 * (price-drop text, stock chip, guest/alerts bar, share field).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_wishlist_panel_new_element_css' ) ) {
	/**
	 * Build the scoped `<style>` rules for the block's new visible elements.
	 *
	 * @param string $root_sel   The block's root CSS selector.
	 * @param array  $attributes Block attributes.
	 * @return array Scoped CSS rule strings (some may be '').
	 */
	function sgs_wishlist_panel_new_element_css( $root_sel, $attributes ) {
		$css = array();

		$css[] = sgs_text_states_css(
			$root_sel . ' .sgs-wishlist-panel__row-price-drop',
			$attributes,
			array( 'base' => 'priceDropColour' )
		);

		$css[] = sgs_fill_states_css(
			$root_sel . ' .sgs-wishlist-panel__row-stock',
			$attributes,
			array( 'base' => 'stockChipBackgroundColour' )
		);
		$css[] = sgs_text_states_css(
			$root_sel . ' .sgs-wishlist-panel__row-stock',
			$attributes,
			array( 'base' => 'stockChipTextColour' )
		);

		$css[] = sgs_fill_states_css(
			$root_sel . ' .sgs-wishlist-panel__bar, ' . $root_sel . ' .sgs-wishlist-panel__guest-prompt',
			$attributes,
			array(
				'base'     => 'barBackgroundColour',
				'gradient' => 'barBackgroundColourGradient',
			)
		);

		$css[] = sgs_fill_states_css(
			$root_sel . ' .sgs-wishlist-panel__share-field',
			$attributes,
			array( 'base' => 'shareFieldBackgroundColour' )
		);
		$css[] = sgs_text_states_css(
			$root_sel . ' .sgs-wishlist-panel__share-field',
			$attributes,
			array( 'base' => 'shareFieldTextColour' )
		);

		// The saved-item card parts (cards layout). The photo backing and brand label follow the card's hover; the heart
		// button has its own.
		$card  = $root_sel . ' .sgs-wishlist-panel__card';
		$heart = $root_sel . ' .sgs-wishlist-panel__card-heart';
		foreach ( array(
			array( $card, 'cardBackgroundColour', 'cardBorderColour', $card, ':focus-within', '' ),
			array( $root_sel . ' .sgs-wishlist-panel__card-media', 'cardMediaBackgroundColour', '', $card, ':focus-within', ' .sgs-wishlist-panel__card-media' ),
			array( $root_sel . ' .sgs-wishlist-panel__card-brand', 'cardBrandBackgroundColour', '', $card, ':focus-within', ' .sgs-wishlist-panel__card-brand' ),
			array( $heart, 'cardHeartBackgroundColour', 'cardHeartBorderColour', $heart, ':focus-visible', '' ),
		) as list( $selector, $fill_attr, $border_attr, $hover_source, $focus, $suffix ) ) {
			$fill  = sgs_fill_decls(
				$attributes,
				array(
					'base'  => $fill_attr,
					'hover' => $fill_attr . 'Hover',
				)
			);
			$rest  = $fill['normal'];
			$hover = $fill['hover'];
			if ( '' !== $border_attr ) {
				$border       = sgs_colour_value( (string) ( $attributes[ $border_attr ] ?? '' ) );
				$border_hover = sgs_colour_value( (string) ( $attributes[ $border_attr . 'Hover' ] ?? '' ) );
				if ( '' !== $border ) {
					$rest[] = 'border-color:' . $border;
				}
				if ( '' !== $border_hover ) {
					$hover[] = 'border-color:' . $border_hover;
				}
			}
			if ( $rest ) {
				$css[] = $selector . '{' . implode( ';', $rest ) . '}';
			}
			if ( $hover ) {
				$css[] = sgs_hover_state_rules( $hover_source, implode( ';', $hover ), $focus, $suffix );
			}
		}

		return $css;
	}
}
