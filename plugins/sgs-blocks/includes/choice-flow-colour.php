<?php
/**
 * Scoped colour rules for sgs/choice-flow's text and border controls.
 *
 * Each rule is written by the shared composers (`sgs_text_states_css()`,
 * `sgs_border_states_css()`) at the element's own selector under the flow's
 * root, so the colour is a real declaration rather than a custom property the
 * stylesheet has to read. The three fills (stage, help-note icon, help-note
 * hover) and the progress bar fill stay custom properties because several
 * stylesheet rules, in two blocks, paint from them
 * (`choice-flow-showcase.php::sgs_choice_flow_showcase_css()`,
 * `choice-flow-chrome.php::sgs_choice_flow_chrome_progress_colour_css()`).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_choice_flow_colour_rules_css' ) ) {
	/**
	 * The flow's text and border colour rules, one scoped rule per control.
	 *
	 * Specificity notes: every selector sits one class above the stylesheet's
	 * own rule for the same element, so the chosen colour wins without a
	 * source-order tie. The step indicator's resting rule excludes the current
	 * and complete items (which have their own control), and the '?' toggle's
	 * resting glyph and ground rules exclude its hover and focus state (the stylesheet
	 * inverts the toggle there, so a fixed glyph colour would vanish on the dark fill)
	 * unless the client sets that part's hover value.
	 *
	 * @param array  $attributes Root block attributes.
	 * @param string $root_sel   The instance's scoped root selector.
	 * @return string Scoped rules, or '' when none of the controls is set.
	 */
	function sgs_choice_flow_colour_rules_css( array $attributes, string $root_sel ): string {
		if ( ! function_exists( 'sgs_text_states_css' ) || ! function_exists( 'sgs_border_states_css' ) ) {
			return '';
		}

		$showcase = $root_sel . '.sgs-choice-flow--layout-showcase';
		$step     = $root_sel . ' .sgs-choice-flow__stepper-item';
		$rest     = $step . ':not(.is-current):not(.is-complete)';

		$css  = sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__summary-note,' . $showcase . ' .sgs-choice-flow__summary-note-sub',
			$attributes,
			array( 'base' => 'summaryNoteColour' )
		);
		// The note's second line has its own colour; while empty it takes the rule above.
		$sub_sel = $showcase . ' .sgs-choice-flow__summary-note-sub';
		$css    .= sgs_text_states_css( $sub_sel, $attributes, array( 'base' => 'summaryNoteSubColour' ) );
		// The help note as a link card (showcase layout, a link set): its text and its link line take the hover colour when the
		// client sets one, on hover and keyboard focus inside the touch guard. An unset hover prints nothing.
		$note_link  = $showcase . ' .sgs-choice-flow__summary-note--link';
		$note_map   = array(
			'base'  => 'summaryNoteColour',
			'hover' => 'summaryNoteColourHover',
		);
		$note_hover = sgs_text_decls( $attributes, $note_map )['hover'];
		if ( $note_hover ) {
			$css .= sgs_text_states_css( $note_link, $attributes, $note_map );
			$css .= sgs_emit_state_colour_css( $note_link, array(), $note_hover, array(), ' .sgs-choice-flow__summary-note-sub' );
		}
		$sub_hover = sgs_text_decls(
			$attributes,
			array(
				'base'  => 'summaryNoteSubColour',
				'hover' => 'summaryNoteSubColourHover',
			)
		)['hover'];
		if ( $sub_hover ) {
			$css .= sgs_emit_state_colour_css( $note_link, array(), $sub_hover, array(), ' .sgs-choice-flow__summary-note-sub' );
		}
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__summary-no-photo',
			$attributes,
			array(
				'base'  => 'summaryNoPhotoColour',
				'hover' => 'summaryNoPhotoColourHover',
			)
		);
		$css .= sgs_text_states_css(
			$showcase . ' .sgs-choice-flow__chrome-eyebrow',
			$attributes,
			array( 'base' => 'headerEyebrowColour' )
		);
		// The '?' toggle: its glyph, ground and border. The resting rules keep off the hover and focus state (the stylesheet
		// fills the toggle dark there) until the client sets a hover value for that part; then the part's own hover rule, which
		// the helpers print inside the touch guard, takes the state over.
		$toggle      = $showcase . ' .sgs-info-toggle';
		$toggle_rest = $toggle . ':not(:hover):not(:focus-visible)';
		$css        .= sgs_text_states_css(
			'' !== (string) ( $attributes['infoToggleColourHover'] ?? '' ) ? $toggle : $toggle_rest,
			$attributes,
			array(
				'base'  => 'infoToggleColour',
				'hover' => 'infoToggleColourHover',
			)
		);
		$bg_has_hover = '' !== ( (string) ( $attributes['infoToggleBgHover'] ?? '' ) . (string) ( $attributes['infoToggleBgHoverGradient'] ?? '' ) );
		$css        .= sgs_fill_states_css(
			$bg_has_hover ? $toggle : $toggle_rest,
			$attributes,
			array(
				'base'           => 'infoToggleBg',
				'gradient'       => 'infoToggleBgGradient',
				'hover'          => 'infoToggleBgHover',
				'hover_gradient' => 'infoToggleBgHoverGradient',
			)
		);
		$css .= sgs_text_states_css(
			$rest . ' .sgs-choice-flow__stepper-circle,' . $rest . ' .sgs-choice-flow__stepper-label',
			$attributes,
			array( 'base' => 'stepperColour' )
		);
		$css .= sgs_text_states_css(
			$step . '.is-current .sgs-choice-flow__stepper-circle,' . $step . '.is-complete .sgs-choice-flow__stepper-circle,' . $step . '.is-current .sgs-choice-flow__stepper-label,' . $step . '.is-complete .sgs-choice-flow__stepper-label',
			$attributes,
			array( 'base' => 'stepperActiveColour' )
		);
		// The numbered steps' circle fill (not yet reached, then current and done) and the line joining the circles.
		$css .= sgs_fill_states_css(
			$rest . ' .sgs-choice-flow__stepper-circle',
			$attributes,
			array( 'base' => 'stepperCircleBackground' )
		);
		$css .= sgs_fill_states_css(
			$step . '.is-current .sgs-choice-flow__stepper-circle,' . $step . '.is-complete .sgs-choice-flow__stepper-circle',
			$attributes,
			array( 'base' => 'stepperActiveCircleBackground' )
		);
		$css .= sgs_fill_states_css(
			$root_sel . ' .sgs-choice-flow__stepper-connector',
			$attributes,
			array( 'base' => 'stepperConnectorColour' )
		);
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__continue-hint',
			$attributes,
			array( 'base' => 'continueHintColour' )
		);
		// The word "Total", in the summary and in its narrow-screen copy.
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__summary-total-label,' . $root_sel . ' .sgs-choice-flow__summary-summary-total-label',
			$attributes,
			array( 'base' => 'summaryTotalLabelColour' )
		);
		// The summary's lines, and apart from them the quieter ones (no price, or nothing chosen yet).
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__summary-lines li:not(.is-muted)',
			$attributes,
			array( 'base' => 'summaryLineColour' )
		);
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__summary-lines li.is-pending',
			$attributes,
			array( 'base' => 'summaryMutedLineColour' )
		);
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-choice-flow__progress-badge',
			$attributes,
			array( 'base' => 'progressBadgeColour' )
		);
		// The stage note's and the '?' toggle's border colour, at rest and on hover, through the shared border assembler.
		$print_border = static function ( array $border, string $selector ): string {
			$out = '';
			if ( array() !== $border['base'] ) {
				$out .= $selector . '{' . implode( ';', $border['base'] ) . ';}';
			}
			// A width saved per device prints its tablet and mobile values in their own media rules.
			foreach ( array( 'tablet', 'mobile' ) as $tier ) {
				if ( array() !== $border[ $tier ] ) {
					$out .= sgs_emit_tier_decls( $selector, array( $tier => $border[ $tier ] ) );
				}
			}
			if ( array() !== $border['hover'] ) {
				$out .= sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-within' );
			}
			return $out . implode( '', $border['rules'] );
		};
		$note_sel     = $showcase . ' .sgs-choice-flow__summary-note';
		$css         .= $print_border(
			sgs_border_element_decls(
				$attributes,
				'stageNote',
				$note_sel,
				array(
					'colour' => array(
						'base'  => 'stageNoteBorderColour',
						'hover' => 'stageNoteBorderColourHover',
					),
					'radius' => false,
				)
			),
			$note_sel
		);
		$css .= $print_border(
			sgs_border_element_decls(
				$attributes,
				'infoToggle',
				$toggle,
				array(
					'colour' => array(
						'base'  => 'infoToggleBorderColour',
						'hover' => 'infoToggleBorderColourHover',
					),
					'radius' => false,
				)
			),
			$toggle
		);

		// The step indicator's active ring follows the active colour too.
		$css .= sgs_border_states_css(
			$step . '.is-current .sgs-choice-flow__stepper-circle,' . $step . '.is-complete .sgs-choice-flow__stepper-circle',
			$attributes,
			array( 'base' => 'stepperActiveColour' )
		);

		return $css;
	}
}
