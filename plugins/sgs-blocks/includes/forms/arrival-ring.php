<?php
/**
 * A form's arrival ring: the ring that grows and fades round the box holding the form when a link lands the reader on it.
 * view.js publishes the form's `arrived` state; the rules below paint its holder, so the ring follows the card the form
 * stands in (the block holder's content band is stepped over).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_form_arrival_ring_css' ) ) {
	/**
	 * The ring's keyframes and rule, or an empty string when no ring colour is set.
	 *
	 * @param array  $attributes Form block attributes.
	 * @param string $uid        The form's scope class.
	 * @return string CSS.
	 */
	function sgs_form_arrival_ring_css( array $attributes, string $uid ): string {
		$colour = sgs_colour_value( (string) ( $attributes['arrivalRingColour'] ?? '' ) );
		if ( '' === $colour ) {
			return '';
		}
		$width    = max( 0, (float) ( $attributes['arrivalRingWidth'] ?? 8 ) );
		$duration = max( 0, (int) ( $attributes['arrivalRingDuration'] ?? 1600 ) );
		$delay    = max( 0, (int) ( $attributes['arrivalRingDelay'] ?? 650 ) );
		$easing   = (string) ( $attributes['arrivalRingEasing'] ?? 'ease-out' );
		$easing   = in_array( $easing, array( 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear' ), true ) ? $easing : 'ease-out';
		$name     = 'sgs-arrival-' . $uid;
		$form     = '.' . $uid . '[data-sgs-motion-state~="arrived"]';

		return '@keyframes ' . $name . '{0%,100%{box-shadow:0 0 0 0 transparent;}40%{box-shadow:0 0 0 ' . $width . 'px ' . $colour . ';}}'
			. '@media (prefers-reduced-motion:no-preference){:has(> ' . $form . '):not(.sgs-container__inner),:has(> .sgs-container__inner > ' . $form . '){animation:' . $name . ' ' . $duration . 'ms ' . $easing . ' ' . $delay . 'ms;}}';
	}
}
