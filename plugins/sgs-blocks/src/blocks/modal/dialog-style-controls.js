/**
 * Modal — dialog size/border/shadow controls plus the close-button style
 * toggle. Extracted out of edit.js,
 * which is already over the framework's 250-line JS file limit — new logic
 * goes in a new file rather than growing it further (same pattern as
 * anchor-open-controls.js in this block).
 *
 * @package SGS\Blocks
 */

import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { __ } from '@wordpress/i18n';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import {
	BOX_UNITS,
	SgsBorderControl,
	SgsBoxControl,
	SgsLengthControl,
	normaliseResponsiveBox,
	ResponsiveLengthControl,
	ResponsiveOverride,
	ShadowControl,
	shadowAttrKeys,
} from '../../components';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';

const DIALOG_WIDTH_UNITS = [
	{ value: 'px', label: 'px' },
	{ value: '%', label: '%' },
	{ value: 'em', label: 'em' },
	{ value: 'rem', label: 'rem' },
	{ value: 'vw', label: 'vw' },
];

/**
 * Custom dialog width + border (width/style/colour), both block-private —
 * Shape B, same shape `SgsBorderControl` gives every other adopter
 * (sgs/accordion is the oracle). Sits under `InspectorControls group="styles"`
 * alongside the Backdrop panel, matching where every other SgsBorderControl
 * mount lives.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block editor setAttributes.
 * @return {JSX.Element} The panel body.
 */
export function DialogSizeBorderControls( { attributes, setAttributes } ) {
	const {
		dialogWidth,
		dialogMaxHeight,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
	} = attributes;

	return (
		<>
			<ResponsiveOverride
				label={ __( 'Custom width', 'sgs-blocks' ) }
				value={ dialogWidth }
				onChange={ ( obj ) => setAttributes( { dialogWidth: obj } ) }
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						label={ __( 'Custom width', 'sgs-blocks' ) }
						hideLabelFromVision
						help={ __(
							'Overrides Max width (Modal Settings panel) when set. Leave blank to keep the preset width.',
							'sgs-blocks'
						) }
						value={ ownValue || '' }
						placeholder={ inherited ? effectiveValue || '' : '' }
						units={ DIALOG_WIDTH_UNITS }
						onChange={ ( raw ) => setOwnValue( raw || '' ) }
						presets={ false }
					/>
				) }
			</ResponsiveOverride>
			<ResponsiveLengthControl
				label={ __( 'Max height', 'sgs-blocks' ) }
				help={ __(
					'The dialog grows with its content up to this height, then scrolls. Leave empty for 90% of the screen.',
					'sgs-blocks'
				) }
				value={ dialogMaxHeight }
				onChange={ ( obj ) =>
					setAttributes( { dialogMaxHeight: obj } )
				}
			/>
			<SgsBorderControl
				colourStates={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: borderColour,
						onChange: ( val ) =>
							setAttributes( { borderColour: val ?? '' } ),
						gradientValue: borderColourGradient,
						onGradientChange: ( val ) =>
							setAttributes( { borderColourGradient: val ?? '' } ),
						linked: true,
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: borderColourHover,
						onChange: ( val ) =>
							setAttributes( { borderColourHover: val ?? '' } ),
						gradientValue: borderColourHoverGradient,
						onGradientChange: ( val ) =>
							setAttributes( { borderColourHoverGradient: val ?? '' } ),
						linked: true,
					},
				] }
				styleOptions={ ALL_BORDER_STYLES }
				widthValues={ borderWidth ?? {} }
				onWidthChange={ ( next ) =>
					setAttributes( { borderWidth: next } )
				}
				styleValue={ borderStyle }
				onStyleChange={ ( val ) =>
					setAttributes( { borderStyle: val } )
				}
				colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
			/>
		</>
	);
}

/**
 * Dialog padding: the per-device box of the dialog's inner wrapper, the shared box control a block's other
 * paddings use. Unset keeps the stylesheet's padding (shown as the placeholder through the block's
 * `spacingDefaults`); 0 is a value.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block editor setAttributes.
 * @return {JSX.Element} The control.
 */
export function DialogPaddingControl( { attributes, setAttributes } ) {
	const label = __( 'Dialog padding', 'sgs-blocks' );
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes.dialogPadding }
			onChange={ ( obj ) => setAttributes( { dialogPadding: obj } ) }
		>
			{ ( { ownValue, setOwnValue } ) => (
				<SgsBoxControl
					label={ label }
					hideLabelFromVision
					defaults={ spacingDefaultsFor(
						'sgs/modal',
						'dialogPadding'
					) }
					values={
						ownValue && 'object' === typeof ownValue ? ownValue : {}
					}
					units={ BOX_UNITS }
					presets
					onChange={ ( next ) =>
						setOwnValue( normaliseResponsiveBox( next ) )
					}
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * Dialog shadow — the shared layered `ShadowControl` (install-in-one-call
 * form via `shadowAttrKeys()`), matching sgs/mega-panel and sgs/nav-drawer's
 * own panel shadow. No hover sibling (the dialog panel has no hover-shaped
 * interaction, same reasoning as modalBackground/borderColour above).
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block editor setAttributes.
 * @return {JSX.Element} The control.
 */
export function DialogShadowControl( { attributes, setAttributes } ) {
	return (
		<ShadowControl
			label={ __( 'Dialog shadow', 'sgs-blocks' ) }
			attributes={ attributes }
			setAttributes={ setAttributes }
			attrNames={ shadowAttrKeys( 'dialogShadow' ) }
		/>
	);
}

/**
 * Close button style — 'icon' (default, the existing round SVG button) or
 * 'glyph' (a plain "×" text character, no background disc). Both keep the
 * same accessible name and 44px touch target (render.php/style.css).
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block editor setAttributes.
 * @return {JSX.Element} The control.
 */
export function CloseStyleControl( { attributes, setAttributes } ) {
	return (
		<ToggleGroupControl
			label={ __( 'Close button style', 'sgs-blocks' ) }
			value={ attributes.closeStyle }
			onChange={ ( val ) =>
				setAttributes( { closeStyle: val || 'icon' } )
			}
			isBlock
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		>
			<ToggleGroupControlOption
				value="icon"
				label={ __( 'Icon', 'sgs-blocks' ) }
			/>
			<ToggleGroupControlOption
				value="glyph"
				label={ __( 'Glyph (×)', 'sgs-blocks' ) }
			/>
		</ToggleGroupControl>
	);
}
