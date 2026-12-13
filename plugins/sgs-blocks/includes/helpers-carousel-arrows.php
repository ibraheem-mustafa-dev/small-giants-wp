<?php
/**
 * Where a carousel's previous and next arrows sit: beside the track (the default) or in one row above it, at the slider's end
 * edge, so the cards run the full width as a draft with its arrows in the section header row draws them.
 *
 * The two settings are `arrowPlacement` (`beside` or `header`) and `arrowHeaderGap` (the row's distance above the track). The
 * button kit generates both for a block whose arrow button declares the `placement` group
 * (`src/components/button-kit/registry.json`), so no block writes either into its own `block.json`. A carousel block reads them
 * and prints the row through these functions, beside the arrow and dot kits' `sgs_carousel_controls_css()`
 * (`helpers-carousel-dots.php`); the row is `.sgs-carousel-arrows` and its stylesheet is the carousel package's
 * (`src/shared/carousel/arrows-row.css`, imported by each block's `style.css`), an out-of-flow row at the end of its host's top
 * edge. The host is the element the row is printed in: the block root, or the slider element that wraps the track. The editor
 * controls are `CarouselArrowPlacementItems` in `src/components/CarouselArrowPlacement.js`. Any other value of `arrowPlacement`
 * keeps the arrows beside the track, and a block that never sets it prints exactly what it printed before the setting existed.
 * `scripts/check-carousel-package.py` fails a carousel block that reads either setting itself.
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
	 * @param string               $host_sel   The scoped selector of the element the row is printed in (the block root, or the slider element).
	 * @return string CSS rule or ''.
	 */
	function sgs_carousel_arrows_header_css( array $attributes, string $host_sel ): string {
		$gap = sgs_carousel_arrows_in_header( $attributes ) ? sgs_css_length_value( $attributes['arrowHeaderGap'] ?? '' ) : '';
		return '' === $gap ? '' : $host_sel . '>.sgs-carousel-arrows{margin-bottom:' . $gap . ';}';
	}
}

if ( ! function_exists( 'sgs_carousel_arrows_row' ) ) {
	/**
	 * The arrows row, and the two arrows left for beside the track.
	 *
	 * Header placement with arrows drawn lifts both into one row (printed before the stage) and leaves none beside the track; any
	 * other placement, or no arrows, returns them unchanged and no row.
	 *
	 * @param array<string, mixed> $attributes  Block attributes.
	 * @param string               $prev_html   The previous arrow's markup ('' when the arrows are off).
	 * @param string               $next_html   The next arrow's markup.
	 * @param string               $block_class A class the block keeps on the row for its own hooks (its editor canvas, its styled part); '' for none.
	 * @return array{row: string, prev: string, next: string} The row markup ('' when none) and the arrows still beside the track.
	 */
	function sgs_carousel_arrows_row( array $attributes, string $prev_html, string $next_html, string $block_class = '' ): array {
		if ( sgs_carousel_arrows_in_header( $attributes ) && '' !== $prev_html ) {
			$class = 'sgs-carousel-arrows' . ( '' === $block_class ? '' : ' ' . $block_class );
			return array(
				'row'  => '<div class="' . esc_attr( $class ) . '">' . $prev_html . $next_html . '</div>',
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
