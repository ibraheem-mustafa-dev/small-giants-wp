/**
 * sgs/choice-flow — every colour row, for the block's one Styles-tab
 * SgsColourPanel (Spec 35 PART O §1 field 4(a) and 9e): progress, stage and help note, header step name, the option cards' '?'
 * toggle, and the summary panel's help note. The panels that set the rest of
 * each element live on the Settings tab, where a nested Styles fill never
 * renders. A row whose element is not shown is omitted.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { fillRow, textRow } from '../../components';

/**
 * @param {Object}   o
 * @param {Object}   o.attributes    Block attributes.
 * @param {Function} o.setAttributes Block setAttributes.
 * @return {Array} Colour rows for SgsColourPanel.
 */
export default function choiceFlowColourRows( { attributes, setAttributes } ) {
	return [
		fillRow( {
			key: 'progress-fill',
			heading: __( 'Progress', 'sgs-blocks' ),
			label: __( 'Progress bar fill', 'sgs-blocks' ),
			attrs: {
				base: 'progressColour',
				gradient: 'progressColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'stepper',
			label: __( 'Numbered steps (not yet reached)', 'sgs-blocks' ),
			attrs: { base: 'stepperColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'stepper-active',
			label: __( 'Numbered steps (current and done)', 'sgs-blocks' ),
			attrs: { base: 'stepperActiveColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'stepper-circle',
			label: __( 'Numbered step circle fill (not yet reached)', 'sgs-blocks' ),
			attrs: { base: 'stepperCircleBackground' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'stepper-circle-active',
			label: __( 'Numbered step circle fill (current and done)', 'sgs-blocks' ),
			attrs: { base: 'stepperActiveCircleBackground' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'stepper-connector',
			label: __( 'Line between numbered steps', 'sgs-blocks' ),
			attrs: { base: 'stepperConnectorColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'continue-hint',
			label: __( 'Choose-an-option hint', 'sgs-blocks' ),
			attrs: { base: 'continueHintColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'summary-total-label',
			label: __( 'Summary “Total” label', 'sgs-blocks' ),
			attrs: { base: 'summaryTotalLabelColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'summary-line',
			label: __( 'Summary lines', 'sgs-blocks' ),
			attrs: { base: 'summaryLineColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'summary-line-muted',
			label: __( 'Summary line not yet chosen', 'sgs-blocks' ),
			attrs: { base: 'summaryMutedLineColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'progress-badge',
			label: __( 'Step-count badge text', 'sgs-blocks' ),
			attrs: { base: 'progressBadgeColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'eyebrow',
			label: __( 'Header step name', 'sgs-blocks' ),
			attrs: { base: 'headerEyebrowColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'stage',
			heading: __( 'Stage and help note', 'sgs-blocks' ),
			label: __( 'Stage and chosen card', 'sgs-blocks' ),
			attrs: { base: 'stageColour', gradient: 'stageColourGradient' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'note-icon',
			label: __( 'Help note icon', 'sgs-blocks' ),
			attrs: {
				base: 'stageNoteIconColour',
				gradient: 'stageNoteIconColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'note-border',
			label: __( 'Help note border', 'sgs-blocks' ),
			attrs: {
				base: 'stageNoteBorderColour',
				hover: 'stageNoteBorderColourHover',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'note-ground',
			label: __( 'Help note background', 'sgs-blocks' ),
			attrs: {
				base: 'stageNoteColour',
				gradient: 'stageNoteColourGradient',
				hover: 'stageNoteHoverColour',
				hoverGradient: 'stageNoteHoverColourGradient',
			},
			attributes,
			setAttributes,
		} ),
		!! attributes.showPricePanel &&
			textRow( {
				key: 'summary-note',
				label: __( 'Help note text', 'sgs-blocks' ),
				attrs: {
					base: 'summaryNoteColour',
					hover: 'summaryNoteColourHover',
				},
				attributes,
				setAttributes,
			} ),
		!! attributes.showPricePanel &&
			textRow( {
				key: 'summary-note-sub',
				label: __( 'Help note second line', 'sgs-blocks' ),
				attrs: {
					base: 'summaryNoteSubColour',
					hover: 'summaryNoteSubColourHover',
				},
				attributes,
				setAttributes,
			} ),
		!! attributes.showPricePanel &&
			textRow( {
				key: 'summary-no-photo',
				label: __( 'Brand in place of a photo', 'sgs-blocks' ),
				attrs: {
					base: 'summaryNoPhotoColour',
					hover: 'summaryNoPhotoColourHover',
				},
				attributes,
				setAttributes,
			} ),
		// The '?' toggle paints its own disc under the glyph, so the glyph and the border take a hover colour only (a clipped
		// text gradient would hide the disc, and a border gradient ring would pull the absolutely placed toggle out of its
		// corner); the ground takes the full set.
		textRow( {
			key: 'toggle',
			heading: __( 'Option cards', 'sgs-blocks' ),
			label: __( 'Option ’?’ toggle', 'sgs-blocks' ),
			attrs: {
				base: 'infoToggleColour',
				hover: 'infoToggleColourHover',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'toggle-bg',
			label: __( 'Option ’?’ toggle ground', 'sgs-blocks' ),
			attrs: {
				base: 'infoToggleBg',
				gradient: 'infoToggleBgGradient',
				hover: 'infoToggleBgHover',
				hoverGradient: 'infoToggleBgHoverGradient',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'toggle-border',
			label: __( 'Option ’?’ toggle border', 'sgs-blocks' ),
			attrs: {
				base: 'infoToggleBorderColour',
				hover: 'infoToggleBorderColourHover',
			},
			attributes,
			setAttributes,
		} ),
	];
}
