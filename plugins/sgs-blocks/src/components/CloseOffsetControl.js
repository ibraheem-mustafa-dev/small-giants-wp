/**
 * CloseOffsetControl: the inspector control for the shared close-offset shape (includes/helpers-close-offset.php).
 *
 * Two sliders, "Nudge sideways" and "Nudge up/down", per device through ResponsiveOverride; the stored value is the
 * `{desktop,tablet,mobile}` tier object of `{x,y}` in px, -40 to 40. sgs/nav-drawer and sgs/modal mount it for their
 * `closeOffset` attribute; `closeOffsetTransform()` is the editor canvas's mirror of the translate() the render prints.
 *
 * @package
 */

import { __ } from '@wordpress/i18n';
import { RangeControl } from '@wordpress/components';
import ResponsiveOverride from './ResponsiveOverride';
import { resolveTier } from '../utils/responsive';

const clamp = ( n ) =>
	Number.isFinite( Number( n ) )
		? Math.max( -40, Math.min( 40, Number( n ) ) )
		: 0;

/**
 * The offset in force at a tier, as the render resolves it.
 *
 * @param {Object} value `closeOffset` attribute value.
 * @param {string} tier  'desktop' | 'tablet' | 'mobile'.
 * @return {{x: number, y: number}} Offset in px, clamped to -40..40.
 */
export function closeOffsetAt( value, tier = 'desktop' ) {
	const own = resolveTier( value, tier, {} ).value;
	return { x: clamp( own?.x ), y: clamp( own?.y ) };
}

/**
 * The CSS transform the render prints for the offset, or '' at 0,0.
 *
 * @param {Object} value `closeOffset` attribute value.
 * @param {string} tier  Previewed tier.
 * @return {string} A `translate()` value, or ''.
 */
export function closeOffsetTransform( value, tier = 'desktop' ) {
	const { x, y } = closeOffsetAt( value, tier );
	return 0 === x && 0 === y ? '' : `translate(${ x }px,${ y }px)`;
}

/**
 * @param {Object}   props          Component props.
 * @param {Object}   props.value    `closeOffset` attribute value.
 * @param {Function} props.onChange Receives the new tier object.
 * @return {JSX.Element} The control.
 */
export default function CloseOffsetControl( { value, onChange } ) {
	return (
		<ResponsiveOverride
			label={ __( 'Position offset', 'sgs-blocks' ) }
			value={ value }
			onChange={ onChange }
		>
			{ ( { ownValue, setOwnValue } ) => (
				<>
					<RangeControl
						label={ __( 'Nudge sideways', 'sgs-blocks' ) }
						help={ __(
							'Pixels — positive moves right, negative moves left.',
							'sgs-blocks'
						) }
						min={ -40 }
						max={ 40 }
						value={ ownValue?.x ?? 0 }
						onChange={ ( x ) =>
							setOwnValue( { ...( ownValue || {} ), x: x ?? 0 } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<RangeControl
						label={ __( 'Nudge up/down', 'sgs-blocks' ) }
						help={ __(
							'Pixels — positive moves down, negative moves up.',
							'sgs-blocks'
						) }
						min={ -40 }
						max={ 40 }
						value={ ownValue?.y ?? 0 }
						onChange={ ( y ) =>
							setOwnValue( { ...( ownValue || {} ), y: y ?? 0 } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</>
			) }
		</ResponsiveOverride>
	);
}
