<?php
/**
 * Where a carousel's previous and next arrows sit: beside the track (the default) or in one row above it, at the slider's end
 * edge, so the cards run the full width as a draft with its arrows in the section header row draws them.
 *
 * The two settings are `arrowPlacement` (`beside` or `header`) and `arrowHeaderGap` (the row's distance above the track). A
 * carousel block that declares both reads them and prints the row through these functions, beside the arrow and dot kits'
 * `sgs_carousel_controls_css()` (`helpers-carousel-dots.php`); its stylesheet positions its own row class (an out-of-flow row at
 * the end of the slider's top edge). The editor controls are `CarouselArrowPlacementItems` in
 * `src/components/CarouselArrowPlacement.js`. Any other value of `arrowPlacement` keeps the arrows beside the track.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_carousel_arrows_in_header' ) ) {
	/**
	 * Whether the arrows sit in the header row.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @return bool
	 */
	function sgs_carousel_arrows_in_header( array $attributes ): bool {
		return 'header' === ( $attributes['arrowPlacement'] ?? 'beside' );
	}
}

if ( ! function_exists( 'sgs_carousel_arrows_header_css' ) ) {
	/**
	 * The arrows row's distance above the track (header placement only): one scoped rule on the row, '' for a carousel that keeps
	 * its arrows beside the track or sets no gap.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $root_sel   The block's scoped root selector.
	 * @param string               $row_class  The row's class (the block's own, e.g. `sgs-testimonial-slider__arrows`).
	 * @return string CSS rule or ''.
	 */
	function sgs_carousel_arrows_header_css( array $attributes, string $root_sel, string $row_class ): string {
		$gap = sgs_carousel_arrows_in_header( $attributes ) ? sgs_css_length_value( $attributes['arrowHeaderGap'] ?? '' ) : '';
		return '' === $gap ? '' : $root_sel . '>.' . $row_class . '{margin-bottom:' . $gap . ';}';
	}
}

if ( ! function_exists( 'sgs_carousel_arrows_row' ) ) {
	/**
	 * The arrows row, and the two arrows left for beside the track.
	 *
	 * Header placement with arrows drawn lifts both into one row (printed before the stage) and leaves none beside the track; any
	 * other placement, or no arrows, returns them unchanged and no row.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $row_class  The row's class.
	 * @param string               $prev_html  The previous arrow's markup ('' when the arrows are off).
	 * @param string               $next_html  The next arrow's markup.
	 * @return array{row: string, prev: string, next: string} The row markup ('' when none) and the arrows still beside the track.
	 */
	function sgs_carousel_arrows_row( array $attributes, string $row_class, string $prev_html, string $next_html ): array {
		if ( sgs_carousel_arrows_in_header( $attributes ) && '' !== $prev_html ) {
			return array(
				'row'  => '<div class="' . esc_attr( $row_class ) . '">' . $prev_html . $next_html . '</div>',
				'prev' => '',
				'next' => '',
			);
		}
		return array(
			'row'  => '',
			'prev' => $prev_html,
			'next' => $next_html,
		);
	}
}
