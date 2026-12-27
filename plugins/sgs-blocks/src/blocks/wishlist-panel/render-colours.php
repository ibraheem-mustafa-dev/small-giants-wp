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
		$sgs_wl_card_ring  = array(
			'colour' => array(
				'base'  => 'cardBorderColour',
				'hover' => 'cardBorderColourHover',
			),
		);
		$sgs_wl_heart_ring = array(
			'colour' => array(
				'base'  => 'cardHeartBorderColour',
				'hover' => 'cardHeartBorderColourHover',
			),
		);
		$sgs_wl_card_edge  = sgs_border_element_decls( array_intersect_key( $attributes, array_flip( $sgs_wl_card_ring['colour'] ) ), '', $card, $sgs_wl_card_ring );
		$sgs_wl_heart_edge = sgs_border_element_decls( array_intersect_key( $attributes, array_flip( $sgs_wl_heart_ring['colour'] ) ), '', $heart, $sgs_wl_heart_ring );
		$sgs_wl_no_edge    = array(
			'base'  => array(),
			'hover' => array(),
		);

		foreach ( array(
			array(
				$card,
				sgs_fill_decls(
					$attributes,
					array(
						'base'  => 'cardBackgroundColour',
						'hover' => 'cardBackgroundColourHover',
					)
				),
				$sgs_wl_card_edge,
				$card,
				':focus-within',
				'',
			),
			array(
				$root_sel . ' .sgs-wishlist-panel__card-media',
				sgs_fill_decls(
					$attributes,
					array(
						'base'  => 'cardMediaBackgroundColour',
						'hover' => 'cardMediaBackgroundColourHover',
					)
				),
				$sgs_wl_no_edge,
				$card,
				':focus-within',
				' .sgs-wishlist-panel__card-media',
			),
			array(
				$root_sel . ' .sgs-wishlist-panel__card-brand',
				sgs_fill_decls(
					$attributes,
					array(
						'base'  => 'cardBrandBackgroundColour',
						'hover' => 'cardBrandBackgroundColourHover',
					)
				),
				$sgs_wl_no_edge,
				$card,
				':focus-within',
				' .sgs-wishlist-panel__card-brand',
			),
			array(
				$heart,
				sgs_fill_decls(
					$attributes,
					array(
						'base'  => 'cardHeartBackgroundColour',
						'hover' => 'cardHeartBackgroundColourHover',
					)
				),
				$sgs_wl_heart_edge,
				$heart,
				':focus-visible',
				'',
			),
		) as list( $selector, $fill, $edge, $hover_source, $focus, $suffix ) ) {
			$rest  = array_merge( $fill['normal'], $edge['base'] );
			$hover = array_merge( $fill['hover'], $edge['hover'] );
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
