<?php
/**
 * Buy box gallery width: how wide the main photo's column is at each device, for the photo's `sizes`.
 *
 * The buy box is a two-column grid (gallery column, then configurator column) from the tablet width up, or from the
 * desktop width up when `stackBelow` is `tablet`; below that the gallery stacks above the configurator at the full width.
 * The gallery track is `minmax(0, {ratio}fr)` against the configurator's `minmax(0, 1fr)`, so it takes
 * `ratio / (ratio + 1)` of the row less the gap. `ratio` is `galleryColumnRatio`, or the stylesheet's 1.15 when that is 0.
 * `gap` is `galleryColumnGap` (a length, a spacing preset, or one per device), or the stylesheet's
 * `clamp(1.5rem, 4vw, 3rem)`.
 *
 * Every figure is an upper bound, as in `Sgs_Layout_Width`: the gap is taken at its smallest, so the column is never
 * narrower than the model says and the browser never picks a file too small.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_buybox_gallery_gap_px' ) ) {
	/**
	 * The smallest gap in px the gallery grid can have at one device.
	 *
	 * @param mixed $gap The stored `galleryColumnGap` value for the device ('' for the stylesheet's own).
	 * @return float Px, 0 when the value is not a readable length.
	 */
	function sgs_buybox_gallery_gap_px( $gap ): float {
		if ( is_numeric( $gap ) && (string) (int) $gap === (string) $gap && ! in_array( (string) $gap, sgs_css_length_value_preset_slugs(), true ) ) {
			// A bare number in the per-device object is px (the same unit the scoped rule is printed in).
			return (float) $gap;
		}
		$gap = is_string( $gap ) || is_numeric( $gap ) ? sgs_css_length_value( (string) $gap ) : '';
		if ( '' === $gap ) {
			// The stylesheet's `clamp(1.5rem, 4vw, 3rem)`: 1.5rem is the least.
			return 24.0;
		}
		return (float) Sgs_Layout_Width::length_bounds( $gap )[0];
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_avail' ) ) {
	/**
	 * The width model of the buy box's gallery column per device, for the main photo's `sizes`.
	 *
	 * @param array      $attributes Buy box attributes.
	 * @param array|null $own        The buy box's own box per device (`Sgs_Layout_Width::own()`); null when the layout is unknown.
	 * @return array|null Device => `{vw, off, cap}`; null when the layout is unknown (the renderer keeps its own fallback).
	 */
	function sgs_buybox_gallery_avail( array $attributes, ?array $own ): ?array {
		if ( null === $own || ! class_exists( 'Sgs_Layout_Width' ) || ! function_exists( 'sgs_media_device_values' ) ) {
			return null;
		}
		$ratio        = (float) ( $attributes['galleryColumnRatio'] ?? 0 );
		$ratio        = $ratio > 0 ? $ratio : 1.15;
		$share        = $ratio / ( $ratio + 1 );
		$tablet       = 'tablet' === ( $attributes['stackBelow'] ?? 'mobile' );
		$gaps         = sgs_media_device_values( $attributes['galleryColumnGap'] ?? '' );
		$stacked      = array(
			'desktop' => false,
			'tablet'  => $tablet,
			'mobile'  => true,
		);
		$tablet_ratio = (float) ( $attributes['galleryColumnRatioTier']['tablet'] ?? 0 );
		$out          = array();
		foreach ( sgs_media_devices() as $device ) {
			if ( ! isset( $own[ $device ] ) ) {
				return null;
			}
			$out[ $device ] = $stacked[ $device ]
				? $own[ $device ]
				: Sgs_Layout_Width::scaled( Sgs_Layout_Width::shifted( $own[ $device ], -sgs_buybox_gallery_gap_px( $gaps[ $device ] ?? '' ) ), 'tablet' === $device && $tablet_ratio > 0 ? $tablet_ratio / ( $tablet_ratio + 1 ) : $share );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_buybox_thumb_avail' ) ) {
	/**
	 * The width model of one gallery thumbnail per device, for the thumbnails' `sizes`.
	 *
	 * At a device whose `thumbsPerRow` is 1 to 8 (an unset tablet or mobile takes the next larger device's, as
	 * extras.php prints it) the strip is a grid of that many equal columns filling the gallery column, so a thumbnail is
	 * the column over that count (the gaps left in, an upper bound). Otherwise the strip is the fixed-size rail: a
	 * thumbnail is `galleryThumbSize` at that device (px, rem or em; a device without its own value takes the wider
	 * device's, as the scoped custom property cascades) or the stylesheet's 64px, and never
	 * wider than the gallery column. The selected thumbnail is drawn `thumbSelectedScale` larger, so every figure is
	 * scaled up by it.
	 *
	 * @param array      $attributes Buy box attributes.
	 * @param array|null $gallery    The gallery column per device (`sgs_buybox_gallery_avail()`); null when unknown.
	 * @return array|null Device => `{vw, off, cap}`; null when the gallery column is unknown.
	 */
	function sgs_buybox_thumb_avail( array $attributes, ?array $gallery ): ?array {
		if ( null === $gallery || ! function_exists( 'sgs_responsive_normalise_object' ) || ! function_exists( 'sgs_media_sizes_px' ) ) {
			return null;
		}
		$per_row = sgs_responsive_normalise_object( $attributes['thumbsPerRow'] ?? array() );
		$sizes   = sgs_responsive_normalise_object( is_array( $attributes['galleryThumbSize'] ?? null ) ? $attributes['galleryThumbSize'] : array() );
		$scale   = max( 1.0, (float) ( $attributes['thumbSelectedScale'] ?? 105 ) / 100 );
		$count   = 0;
		$size_px = 64.0;
		$out     = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
			if ( ! isset( $gallery[ $device ] ) ) {
				return null;
			}
			if ( is_numeric( $per_row[ $device ] ?? null ) ) {
				$count = max( 0, min( 8, (int) $per_row[ $device ] ) );
			}
			$value = $sizes[ $device ] ?? null;
			if ( is_numeric( $value ) && (float) $value > 0 ) {
				$size_px = (float) $value;
			} elseif ( is_string( $value ) && null !== sgs_media_sizes_px( trim( $value ) ) ) {
				$size_px = (float) sgs_media_sizes_px( trim( $value ) );
			}
			$out[ $device ] = $count > 0
				? Sgs_Layout_Width::scaled( Sgs_Layout_Width::divided( $gallery[ $device ], $count ), $scale )
				: Sgs_Layout_Width::capped( $gallery[ $device ], $size_px * $scale );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_tablet_ratio_css' ) ) {
	/**
	 * The gallery column's own share at tablet width (`galleryColumnRatioTier.tablet`), where the two columns sit side by side
	 * there (`stackBelow` 'mobile'). Printed after the wide rule, so it wins inside the tablet range.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The block's scoped root selector.
	 * @return string One rule inside its media query, or ''.
	 */
	function sgs_buybox_gallery_tablet_ratio_css( array $attributes, string $root_sel ): string {
		$ratio = (float) ( $attributes['galleryColumnRatioTier']['tablet'] ?? 0 );
		if ( $ratio <= 0 || 'tablet' === ( $attributes['stackBelow'] ?? 'mobile' ) ) {
			return '';
		}

		return SGS_Breakpoints::media( 'tablet-only' ) . '{' . $root_sel . '{grid-template-columns:minmax(0,' . $ratio . 'fr) minmax(0,1fr);}}';
	}
}
