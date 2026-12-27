<?php
/**
 * Buy box: the colours of the parts that otherwise take them from the stylesheet alone.
 *
 * Every setting is empty by default, and an empty one prints nothing.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/helpers-colour-variants.php';

if ( ! function_exists( 'sgs_buybox_part_colour_css' ) ) {

	/**
	 * Scoped CSS for the buy box's part colours.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The instance's own selector.
	 * @return string CSS, or '' when nothing is set.
	 */
	function sgs_buybox_part_colour_css( array $attributes, string $root_sel ): string {
		$css = '';

		// Fill, text and border of one part, normal and hover. A part lists only the settings it has.
		$parts = array(
			' .sgs-buybox__saving-badge' => array(
				'fill' => array( 'base' => 'savingBadgeBackgroundColour', 'hover' => 'savingBadgeBackgroundColourHover' ),
				'text' => array( 'base' => 'savingBadgeTextColour', 'hover' => 'savingBadgeTextColourHover' ),
			),
			' .sgs-buybox-guided__group-title' => array(
				'text' => array( 'base' => 'guidedGroupTitleColour', 'hover' => 'guidedGroupTitleColourHover' ),
			),
			' .buybox__value-ladder' => array(
				'fill' => array( 'base' => 'valueLadderBackgroundColour', 'hover' => 'valueLadderBackgroundColourHover' ),
				'border' => array( 'base' => 'valueLadderBorderColour', 'hover' => 'valueLadderBorderColourHover' ),
			),
			' .sgs-buybox__notify' => array(
				'fill' => array( 'base' => 'notifyBackgroundColour', 'hover' => 'notifyBackgroundColourHover' ),
				'border' => array( 'base' => 'notifyBorderColour', 'hover' => 'notifyBorderColourHover' ),
			),
			' .sgs-buybox-pick__per-unit' => array(
				'text' => array( 'base' => 'pickPerUnitColour', 'hover' => 'pickPerUnitColourHover' ),
			),
			' .sgs-buybox-pick__step' => array(
				'fill' => array( 'base' => 'pickStepBackgroundColour', 'hover' => 'pickStepBackgroundColourHover' ),
				'text' => array( 'base' => 'pickStepTextColour', 'hover' => 'pickStepTextColourHover' ),
				'border' => array( 'base' => 'pickStepBorderColour', 'hover' => 'pickStepBorderColourHover' ),
			),
			' .sgs-buybox-pick__undo' => array(
				'fill' => array( 'base' => 'pickUndoBackgroundColour', 'hover' => 'pickUndoBackgroundColourHover' ),
				'text' => array( 'base' => 'pickUndoTextColour', 'hover' => 'pickUndoTextColourHover' ),
				'border' => array( 'base' => 'pickUndoBorderColour', 'hover' => 'pickUndoBorderColourHover' ),
			),
			' .sgs-buybox-guided__nav-btn--back' => array(
				'fill' => array( 'base' => 'guidedBackBackgroundColour', 'hover' => 'guidedBackBackgroundColourHover' ),
				'text' => array( 'base' => 'guidedBackTextColour', 'hover' => 'guidedBackTextColourHover' ),
				'border' => array( 'base' => 'guidedBackBorderColour', 'hover' => 'guidedBackBorderColourHover' ),
			),
			' .sgs-buybox-guided__nav-btn--next' => array(
				'fill' => array( 'base' => 'guidedNextBackgroundColour', 'hover' => 'guidedNextBackgroundColourHover' ),
				'text' => array( 'base' => 'guidedNextTextColour', 'hover' => 'guidedNextTextColourHover' ),
			),
		);
		foreach ( $parts as $part => $settings ) {
			if ( isset( $settings['fill'] ) ) {
				$css .= sgs_fill_states_css( $root_sel . $part, $attributes, $settings['fill'] );
			}
			if ( isset( $settings['text'] ) ) {
				$css .= sgs_text_states_css( $root_sel . $part, $attributes, $settings['text'] );
			}
			if ( isset( $settings['border'] ) ) {
				$css .= sgs_border_states_css( $root_sel . $part, $attributes, $settings['border'] );
			}
		}

		// A thumbnail's fill shows round a picture that does not fill it; the chosen thumbnail can differ.
		$thumb = sgs_fill_decls(
			$attributes,
			array(
				'base'    => 'galleryThumbBackgroundColour',
				'hover'   => 'galleryThumbBackgroundColourHover',
				'current' => 'galleryThumbBackgroundColourCurrent',
			)
		);
		$css  .= sgs_emit_state_colour_css(
			$root_sel . ' .product-card__thumb',
			$thumb['normal'],
			$thumb['hover'],
			array(
				'current' => array(
					'suffix'  => '[aria-current="true"]',
					'decls'   => $thumb['current'],
					'guarded' => false,
				),
			)
		);

		// The two fields travel as the custom properties style.css reads, so its focus and error rules still win.
		$fields = array(
			' .sgs-buybox__notify-email' => array(
				'--sgs-buybox-notify-input-bg' => array( 'base' => 'notifyInputBackgroundColour', 'hover' => 'notifyInputBackgroundColourHover' ),
				'--sgs-buybox-notify-input-border' => array( 'base' => 'notifyInputBorderColour', 'hover' => 'notifyInputBorderColourHover' ),
				'--sgs-buybox-notify-input-colour' => array( 'base' => 'notifyInputColour', 'hover' => 'notifyInputColourHover' ),
			),
			' .sgs-buybox__note-input' => array(
				'background-color' => array( 'base' => 'noteInputBackgroundColour', 'hover' => 'noteInputBackgroundColourHover' ),
				'--sgs-field-edge-colour' => array( 'base' => 'noteInputBorderColour', 'hover' => 'noteInputBorderColourHover' ),
				'color' => array( 'base' => 'noteInputColour', 'hover' => 'noteInputColourHover' ),
			),
		);
		foreach ( $fields as $part => $map ) {
			$states = array();
			foreach ( array( 'base', 'hover' ) as $state ) {
				$decls = array();
				foreach ( $map as $property => $names ) {
					$value = sgs_colour_value( (string) ( $attributes[ $names[ $state ] ] ?? '' ) );
					if ( '' !== $value ) {
						$decls[] = $property . ':' . $value;
					}
				}
				$states[] = $decls;
			}
			$css .= sgs_emit_state_colour_css( $root_sel . $part, $states[0], $states[1] );
		}

		return $css;
	}
}
