/**
 * Inspector panel for the form's arrival ring: the ring that grows and fades round the box holding the form when a link
 * lands the reader on it.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { PanelBody, RangeControl, SelectControl } from '@wordpress/components';

import { DesignTokenPicker } from '../../components';

const EASING_OPTIONS = [
	{ label: __( 'Slowing down', 'sgs-blocks' ), value: 'ease-out' },
	{ label: __( 'Smooth', 'sgs-blocks' ), value: 'ease' },
	{ label: __( 'Speeding up', 'sgs-blocks' ), value: 'ease-in' },
	{ label: __( 'Slow at both ends', 'sgs-blocks' ), value: 'ease-in-out' },
	{ label: __( 'Steady', 'sgs-blocks' ), value: 'linear' },
];

const TIMINGS = [
	{ attr: 'arrivalRingWidth', label: __( 'Ring width (px)', 'sgs-blocks' ), max: 40, step: 1, fallback: 8 },
	{ attr: 'arrivalRingDelay', label: __( 'Wait before it starts (ms)', 'sgs-blocks' ), max: 3000, step: 50, fallback: 650 },
	{ attr: 'arrivalRingDuration', label: __( 'How long it lasts (ms)', 'sgs-blocks' ), max: 5000, step: 100, fallback: 1600 },
];

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The panel.
 */
export default function ArrivalRingPanel( { attributes, setAttributes } ) {
	const { arrivalRingColour, arrivalRingEasing } = attributes;

	return (
		<PanelBody
			title={ __( 'When a link opens this form', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<DesignTokenPicker
				label={ __( 'Ring round the form (none when unset)', 'sgs-blocks' ) }
				value={ arrivalRingColour }
				onChange={ ( value ) =>
					setAttributes( { arrivalRingColour: value ?? '' } )
				}
			/>
			{ !! arrivalRingColour && (
				<>
					{ TIMINGS.map( ( { attr, label, max, step, fallback } ) => (
						<RangeControl
							key={ attr }
							label={ label }
							value={ attributes[ attr ] ?? fallback }
							onChange={ ( value ) =>
								setAttributes( { [ attr ]: value ?? fallback } )
							}
							min={ 0 }
							max={ max }
							step={ step }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) ) }
					<SelectControl
						label={ __( 'Speed curve', 'sgs-blocks' ) }
						value={ arrivalRingEasing || 'ease-out' }
						options={ EASING_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { arrivalRingEasing: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</>
			) }
		</PanelBody>
	);
}
