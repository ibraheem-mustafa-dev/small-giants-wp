/**
 * The Connector panel's line controls: the line per device and its draw-in. The render side is connector-line.php.
 */
import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';
import { ResponsiveOverride, SweepAngleControl } from '../../components';
import { WholeNumberControl } from './horizontal-panel-controls';

/**
 * Whether the connector line is hidden at one preview device (the editor's copy of the scoped `visibility` rule).
 *
 * @param {Object} hidden connectorHidden, `{desktop, tablet, mobile}`.
 * @param {string} tier   The previewed device.
 * @return {boolean} True when the line, its dots and the scroll fill are hidden there.
 */
export function connectorHiddenAt( hidden, tier ) {
	if ( ! hidden || 'object' !== typeof hidden ) {
		return false;
	}
	const order = [ 'desktop', 'tablet', 'mobile' ];
	let result = false;
	for ( const name of order ) {
		const own = hidden[ name ];
		if ( true === own || false === own ) {
			result = own;
		}
		if ( name === tier ) {
			break;
		}
	}
	return result;
}

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @return {JSX.Element} The controls.
 */
export default function ConnectorLineControls( {
	attributes,
	setAttributes,
} ) {
	const {
		orientation,
		connectorHidden,
		connectorDrawIn,
		connectorDrawAngle,
		connectorDrawMs,
		connectorDrawDelayMs,
	} = attributes;
	const hasAngle = Number.isFinite( connectorDrawAngle );
	return (
		<>
			<ResponsiveOverride
				label={ __( 'Hide connector', 'sgs-blocks' ) }
				value={ connectorHidden }
				onChange={ ( obj ) => setAttributes( { connectorHidden: obj } ) }
			>
				{ ( { tier, ownValue, effectiveValue, setOwnValue } ) => (
					<ToggleControl
						label={ __(
							'Hide the line and its dots on this device',
							'sgs-blocks'
						) }
						help={ __(
							'The line, the dots on it and the scroll fill. The cards stay where they are.',
							'sgs-blocks'
						) }
						checked={
							true === ( '' === ownValue ? effectiveValue : ownValue )
						}
						onChange={ ( value ) =>
							setOwnValue(
								value
									? true
									: 'desktop' === tier
									? undefined
									: false
							)
						}
						__nextHasNoMarginBottom
					/>
				) }
			</ResponsiveOverride>
			<ToggleControl
				label={ __( 'Draw the line in on scroll', 'sgs-blocks' ) }
				help={ __(
					'The line sweeps in once when the timeline scrolls into view. A visitor who prefers reduced motion sees it at once. Previews on the live site only.',
					'sgs-blocks'
				) }
				checked={ !! connectorDrawIn }
				onChange={ ( val ) =>
					setAttributes( { connectorDrawIn: !! val } )
				}
				__nextHasNoMarginBottom
			/>
			{ connectorDrawIn && (
				<>
					<SweepAngleControl
						angle={ connectorDrawAngle }
						fallback={ 'vertical' === orientation ? 180 : 90 }
						onAngleChange={ ( angle ) =>
							setAttributes( { connectorDrawAngle: angle } )
						}
					/>
					{ hasAngle && (
						<p className="components-base-control__help">
							{ __(
								'Unset, the line sweeps left to right on a row and top to bottom on a column, including a row at the swipe width.',
								'sgs-blocks'
							) }
						</p>
					) }
					<WholeNumberControl
						label={ __( 'Draw-in time (ms)', 'sgs-blocks' ) }
						help={ __(
							'0 uses the site entrance time.',
							'sgs-blocks'
						) }
						value={ connectorDrawMs }
						min={ 0 }
						max={ 10000 }
						onChange={ ( next ) =>
							setAttributes( { connectorDrawMs: next } )
						}
					/>
					<WholeNumberControl
						label={ __( 'Draw-in delay (ms)', 'sgs-blocks' ) }
						value={ connectorDrawDelayMs }
						min={ 0 }
						max={ 10000 }
						onChange={ ( next ) =>
							setAttributes( { connectorDrawDelayMs: next } )
						}
					/>
				</>
			) }
		</>
	);
}
