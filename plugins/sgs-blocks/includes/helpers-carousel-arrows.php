<?php
/**
 * Where a carousel's previous and next arrows sit: beside the track (the default) or in one row above it, at the slider's end
 * edge, so the cards run the full width as a draft with its arrows in the section header row draws them.
 *
 * The settings are `arrowPlacement` (`beside` or `header`), `arrowHeaderGap` (the row's distance above the track) and
 * `arrowHeaderAlign` (per device, where the row sits along the track: `start`, `center` or `end`, the default). The
 * button kit generates them for a block whose arrow button declares the `placement` group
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
	 * The arrows row's scoped rules (header placement only): its distance above the track and, per device, where it sits along
	 * the track. '' for a carousel that keeps its arrows beside the track or sets neither.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $host_sel   The scoped selector of the element the row is printed in (the block root, or the slider element).
	 * @return string CSS rules or ''.
	 */
	function sgs_carousel_arrows_header_css( array $attributes, string $host_sel ): string {
		if ( ! sgs_carousel_arrows_in_header( $attributes ) ) {
			return '';
		}
		// A host that wraps its parts in the container's content band prints the row inside `.sgs-container__inner`.
		$row     = $host_sel . '>.sgs-carousel-arrows,' . $host_sel . '>.sgs-container__inner>.sgs-carousel-arrows';
		$gap     = sgs_css_length_value( $attributes['arrowHeaderGap'] ?? '' );
		$css     = '' === $gap ? '' : $row . '{margin-bottom:' . $gap . ';}';
		$spacing = sgs_css_length_value( $attributes['arrowHeaderSpacing'] ?? '' );
		$css    .= '' === $spacing ? '' : $row . '{column-gap:' . $spacing . ';}';

		$align = $attributes['arrowHeaderAlign'] ?? array();
		if ( ! is_array( $align ) || array() === $align ) {
			return $css;
		}
		// Every alignment states all three properties, so a narrower device's choice fully replaces a wider one's.
		$places = array(
			'inset-inline-start' => array(
				'start'  => '0',
				'center' => '50%',
				'end'    => 'auto',
			),
			'inset-inline-end'   => array(
				'start'  => 'auto',
				'center' => 'auto',
				'end'    => '0',
			),
			'translate'          => array(
				'start'  => 'none',
				'center' => '-50% 0',
				'end'    => 'none',
			),
		);
		$specs  = array();
		foreach ( $places as $property => $values ) {
			$specs[] = array(
				'value'     => $align,
				'css'       => $property,
				'transform' => static fn( $raw ) => $values[ $raw ] ?? '',
			);
		}
		return $css . sgs_emit_responsive_css( $row, $specs );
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
