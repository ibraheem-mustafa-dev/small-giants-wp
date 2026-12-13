<?php
/**
 * The hover gap of an sgs/button (`iconGapHover`): the flex gap between the label and the icon grows (or shrinks) on
 * hover, so the arrow slides along the row and the button's own box, which carries a bottom border or a background,
 * widens with it. A text link whose underline is the button's bottom border therefore stretches under the whole
 * content, label and arrow, as the gap changes.
 *
 * Per device, like `iconGap`: tablet takes desktop's value and mobile takes tablet's unless set. Each tier prints a
 * touch-safe hover and focus pair (sgs_hover_state_rules), wrapped in the shared tier query.
 *
 * The gap eases over the instance's own hover movement timing (the hover state's `duration` and `easing` on the root
 * element of its `sgsMotion`, the controls the Motion panel already has), so a draft that eases its gap at one speed and
 * its colour at another keeps both; with no motion hover state the gap follows the style's hover duration and easing.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/helpers-hover-state.php';

if ( ! function_exists( 'sgs_button_icon_gap_hover_values' ) ) {
	/**
	 * The effective hover gap per tier, sanitised; a tier that equals the one above it is dropped.
	 *
	 * @param mixed $tiers The `iconGapHover` attribute: {desktop,tablet,mobile} of CSS lengths (a bare number is px).
	 * @return array<string,string> Tier name => CSS length, only for tiers that print a rule.
	 */
	function sgs_button_icon_gap_hover_values( $tiers ): array {
		if ( ! is_array( $tiers ) ) {
			return array();
		}
		$out       = array();
		$effective = null;
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$raw   = $tiers[ $tier ] ?? null;
			$value = sgs_responsive_format_atom_value( $raw, 'px', 'float', null );
			if ( null === $value ) {
				continue;
			}
			if ( $value !== $effective ) {
				$out[ $tier ] = $value;
			}
			$effective = $value;
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_button_icon_gap_hover_css' ) ) {
	/**
	 * The hover gap rules for one button.
	 *
	 * @param string $selector The button's scoped selector (`.{uid}.sgs-button`).
	 * @param mixed  $tiers    The `iconGapHover` attribute.
	 * @return string CSS text; '' when no tier is set.
	 */
	function sgs_button_icon_gap_hover_css( string $selector, $tiers ): string {
		$css = '';
		foreach ( sgs_button_icon_gap_hover_values( $tiers ) as $tier => $value ) {
			$rule = sgs_hover_state_rules( $selector, 'gap:' . $value );
			$css .= 'desktop' === $tier ? $rule : SGS_Breakpoints::media( $tier ) . '{' . $rule . '}';
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_button_icon_gap_hover_timing' ) ) {
	/**
	 * The hover movement timing the instance's `sgsMotion` states on its root element, as CSS values.
	 *
	 * @param mixed $motion The `sgsMotion` attribute.
	 * @return array{duration?:string,easing?:string} Only the values the hover state holds (a token prints as its custom property).
	 */
	function sgs_button_icon_gap_hover_timing( $motion ): array {
		if ( empty( $motion ) || ! is_array( $motion ) || ! class_exists( '\SGS\Blocks\Motion\Sgs_Motion_Document' ) ) {
			return array();
		}
		$values = \SGS\Blocks\Motion\Sgs_Motion_Document::sanitise( $motion )['elements']['root']['hover']['state']['values'] ?? array();
		$out    = array();
		foreach ( array( 'duration', 'easing' ) as $key ) {
			if ( ! isset( $values[ $key ] ) ) {
				continue;
			}
			$printed = \SGS\Blocks\Motion\Sgs_Motion_Field_Types::css( $key, $values[ $key ] );
			if ( ! empty( $printed['ok'] ) && is_string( $printed['css'] ?? null ) && '' !== $printed['css'] ) {
				$out[ $key ] = $printed['css'];
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_button_icon_gap_hover_transition_css' ) ) {
	/**
	 * The rule that makes the root transition `gap` while a hover gap is set: the duration (the instance's hover movement
	 * duration, else the style's hover duration) and, when the instance states one, the movement easing.
	 *
	 * @param string $selector The button's scoped selector (`.{uid}.sgs-button`).
	 * @param mixed  $motion   The `sgsMotion` attribute.
	 * @return string CSS text.
	 */
	function sgs_button_icon_gap_hover_transition_css( string $selector, $motion ): string {
		$timing = sgs_button_icon_gap_hover_timing( $motion );
		$decls  = '--sgs-btn-gap-transition:' . ( $timing['duration'] ?? 'var(--sgs-btn-transition-duration,0.18s)' ) . ';';
		if ( isset( $timing['easing'] ) ) {
			$decls .= '--sgs-btn-gap-easing:' . $timing['easing'] . ';';
		}
		return $selector . '{' . $decls . '}';
	}
}
