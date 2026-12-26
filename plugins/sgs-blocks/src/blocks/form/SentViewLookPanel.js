/**
 * The controls for the look of the view a sent form shows: its panel, the icon circle's frame and tilt, the space
 * above each part, the message's width and the button's height. All unset by default, so the stylesheet decides.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { RangeControl, ToggleControl } from '@wordpress/components';
import {
	ResponsiveOverride,
	SgsBorderControl,
	SgsLengthControl,
	ShadowControl,
	shadowAttrKeys,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusProps,
	borderWidthProps,
} from '../../utils/border-control-props';

// The space above each part of the view, with the stylesheet's own value as the placeholder.
const SPACES = [
	[
		'successHeadingMarginTop',
		__( 'Space above the heading', 'sgs-blocks' ),
		'1.25rem',
	],
	[
		'successTextMarginTop',
		__( 'Space above the message', 'sgs-blocks' ),
		'0.625rem',
	],
	[
		'successResetMarginTop',
		__( 'Space above the button', 'sgs-blocks' ),
		'1.5rem',
	],
];

/**
 * One frame's border, style, colour and corners.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @param {string}   props.prefix        The frame's attribute prefix.
 * @param {string}   props.colourLabel   The colour control's label.
 * @param {boolean}  props.radius        Whether the frame has its own corner setting.
 * @return {JSX.Element} The control.
 */
function Frame( { attributes, setAttributes, prefix, colourLabel, radius } ) {
	return (
		<SgsBorderControl
			{ ...borderWidthProps(
				attributes,
				setAttributes,
				`${ prefix }BorderWidth`
			) }
			styleValue={ attributes[ `${ prefix }BorderStyle` ] }
			onStyleChange={ ( val ) =>
				setAttributes( { [ `${ prefix }BorderStyle` ]: val } )
			}
			styleOptions={ ALL_BORDER_STYLES }
			colourLabel={ colourLabel }
			colourStates={ borderColourStates( {
				attributes,
				setAttributes,
				names: { colour: `${ prefix }BorderColour` },
			} ) }
			{ ...( radius
				? borderRadiusProps(
						attributes,
						setAttributes,
						`${ prefix }BorderRadius`
				  )
				: {} ) }
		/>
	);
}

/**
 * A length that may differ per device.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.label       Control label.
 * @param {Object}   props.value       The stored tier object.
 * @param {string}   props.placeholder What an unset value looks like.
 * @param {Function} props.onChange    Receives the next tier object.
 * @return {JSX.Element} The control.
 */
function TierLength( { label, value, placeholder, onChange } ) {
	return (
		<ResponsiveOverride
			label={ label }
			value={ value }
			onChange={ onChange }
		>
			{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
				<SgsLengthControl
					presets={ false }
					label={ label }
					hideLabelFromVision
					value={ ownValue ?? '' }
					placeholder={ inherited ? effectiveValue : placeholder }
					onChange={ ( val ) => setOwnValue( val || undefined ) }
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * The message box's frame and shadow, for a form that stays once sent.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The controls.
 */
export function MessageLookControls( { attributes, setAttributes } ) {
	return (
		<>
			<Frame
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="success"
				colourLabel={ __( 'Message box border colour', 'sgs-blocks' ) }
				radius
			/>
			<ShadowControl
				label={ __( 'Message box shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'successShadow' ) }
			/>
		</>
	);
}

export default function SentViewLookPanel( { attributes, setAttributes } ) {
	return (
		<>
			<Frame
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="successIcon"
				colourLabel={ __(
					'Sent view icon circle border colour',
					'sgs-blocks'
				) }
			/>
			<ShadowControl
				label={ __( 'Sent view icon circle shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'successIconShadow' ) }
			/>
			<RangeControl
				__nextHasNoMarginBottom
				label={ __( 'Sent view icon circle tilt', 'sgs-blocks' ) }
				value={ attributes.successIconRotate ?? 0 }
				min={ -45 }
				max={ 45 }
				onChange={ ( val ) =>
					setAttributes( { successIconRotate: val ?? 0 } )
				}
			/>
			<Frame
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="success"
				colourLabel={ __( 'Sent view border colour', 'sgs-blocks' ) }
				radius
			/>
			<ShadowControl
				label={ __( 'Sent view shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'successShadow' ) }
			/>
			<SgsLengthControl
				presets={ false }
				label={ __( 'Sent view widest', 'sgs-blocks' ) }
				value={ attributes.successMaxWidth ?? '' }
				onChange={ ( val ) =>
					setAttributes( { successMaxWidth: val || '' } )
				}
			/>
			{ SPACES.map( ( [ attr, label, placeholder ] ) => (
				<TierLength
					key={ attr }
					label={ label }
					placeholder={ placeholder }
					value={ attributes[ attr ] }
					onChange={ ( obj ) => setAttributes( { [ attr ]: obj } ) }
				/>
			) ) }
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Message uses the full width', 'sgs-blocks' ) }
				checked={ 'none' === attributes.successTextMaxWidth }
				onChange={ ( on ) =>
					setAttributes( { successTextMaxWidth: on ? 'none' : '' } )
				}
			/>
			{ 'none' !== attributes.successTextMaxWidth && (
				<SgsLengthControl
					presets={ false }
					label={ __( 'Widest the message gets', 'sgs-blocks' ) }
					value={ attributes.successTextMaxWidth ?? '' }
					placeholder="460px"
					onChange={ ( val ) =>
						setAttributes( { successTextMaxWidth: val || '' } )
					}
				/>
			) }
			<RangeControl
				__nextHasNoMarginBottom
				label={ __( 'Button minimum height (px)', 'sgs-blocks' ) }
				help={ __( '0 keeps the usual 44px.', 'sgs-blocks' ) }
				value={ attributes.successResetMinHeight ?? 0 }
				min={ 0 }
				max={ 60 }
				onChange={ ( val ) =>
					setAttributes( { successResetMinHeight: val ?? 0 } )
				}
			/>
		</>
	);
}
