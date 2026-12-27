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

		// Fill, text and border of one part, normal and hover. A part takes only the names it has.
		$parts = array(
			' .sgs-buybox__saving-badge'         => array( 'savingBadgeBackgroundColour', 'savingBadgeTextColour', '' ),
			' .sgs-buybox-guided__group-title'   => array( '', 'guidedGroupTitleColour', '' ),
			' .buybox__value-ladder'             => array( 'valueLadderBackgroundColour', '', 'valueLadderBorderColour' ),
			' .sgs-buybox__notify'               => array( 'notifyBackgroundColour', '', 'notifyBorderColour' ),
			' .sgs-buybox-pick__per-unit'        => array( '', 'pickPerUnitColour', '' ),
			' .sgs-buybox-pick__step'            => array( 'pickStepBackgroundColour', 'pickStepTextColour', 'pickStepBorderColour' ),
			' .sgs-buybox-pick__undo'            => array( 'pickUndoBackgroundColour', 'pickUndoTextColour', 'pickUndoBorderColour' ),
			' .sgs-buybox-guided__nav-btn--back' => array( 'guidedBackBackgroundColour', 'guidedBackTextColour', 'guidedBackBorderColour' ),
			' .sgs-buybox-guided__nav-btn--next' => array( 'guidedNextBackgroundColour', 'guidedNextTextColour', '' ),
		);
		foreach ( $parts as $part => list( $fill, $text, $border ) ) {
			if ( '' !== $fill ) {
				$css .= sgs_fill_states_css(
					$root_sel . $part,
					$attributes,
					array(
						'base'  => $fill,
						'hover' => $fill . 'Hover',
					)
				);
			}
			if ( '' !== $text ) {
				$css .= sgs_text_states_css(
					$root_sel . $part,
					$attributes,
					array(
						'base'  => $text,
						'hover' => $text . 'Hover',
					)
				);
			}
			if ( '' !== $border ) {
				$css .= sgs_border_states_css(
					$root_sel . $part,
					$attributes,
					array(
						'base'  => $border,
						'hover' => $border . 'Hover',
					)
				);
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
				'--sgs-buybox-notify-input-bg'     => 'notifyInputBackgroundColour',
				'--sgs-buybox-notify-input-border' => 'notifyInputBorderColour',
				'--sgs-buybox-notify-input-colour' => 'notifyInputColour',
			),
			' .sgs-buybox__note-input'   => array(
				'background-color'        => 'noteInputBackgroundColour',
				'--sgs-field-edge-colour' => 'noteInputBorderColour',
				'color'                   => 'noteInputColour',
			),
		);
		foreach ( $fields as $part => $map ) {
			$states = array();
			foreach ( array( '', 'Hover' ) as $state ) {
				$decls = array();
				foreach ( $map as $property => $attr ) {
					$value = sgs_colour_value( (string) ( $attributes[ $attr . $state ] ?? '' ) );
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
