<?php
/**
 * The card tile's border attributes for the shared border assembler.
 *
 * @package SGS\Blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'sgs_card_grid_card_border_attrs' ) ) {
	/**
	 * The attributes the card tile's assembler call reads.
	 *
	 * The card's hover colour and gradient are `cardBorderColourHover` and `cardBorderColourHoverGradient`. A card-grid saved
	 * before they existed holds its card hover in `borderColourHover` and `borderColourHoverGradient`, so those stand in until
	 * the card's own are set.
	 *
	 * @param array $attributes The block's attributes.
	 * @return array The attributes with the card hover values filled in.
	 */
	function sgs_card_grid_card_border_attrs( array $attributes ): array {
		$out = $attributes;
		foreach ( array(
			'cardBorderColourHover'         => 'borderColourHover',
			'cardBorderColourHoverGradient' => 'borderColourHoverGradient',
		) as $own => $legacy ) {
			if ( ! array_filter( sgs_border_value_tiers( $attributes[ $own ] ?? null ) ) ) {
				$out[ $own ] = $attributes[ $legacy ] ?? '';
			}
		}
		return $out;
	}
}
