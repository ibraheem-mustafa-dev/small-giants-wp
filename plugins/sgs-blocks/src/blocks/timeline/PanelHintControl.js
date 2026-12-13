import { __ } from '@wordpress/i18n';
import { TextControl } from '@wordpress/components';
import ResponsiveOverride from '../../components/ResponsiveOverride';

/**
 * The pinned header row's hint words per device: one text field for the device the editor's toggle shows, a blank
 * tablet taking the desktop words and a blank mobile the tablet's (`ResponsiveOverride` writes the `{ desktop, tablet,
 * mobile }` object, so setting one device keeps the others).
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.value    The `panelHint` tier object.
 * @param {Function} props.onChange Called with the next tier object.
 * @return {JSX.Element} The control.
 */
export default function PanelHintControl( { value, onChange } ) {
	const label = __( 'Hint text', 'sgs-blocks' );
	return (
		<ResponsiveOverride label={ label } value={ value } onChange={ onChange }>
			{ ( { ownValue, placeholder, setOwnValue } ) => (
				<TextControl
					label={ label }
					hideLabelFromVision
					value={ 'string' === typeof ownValue ? ownValue : '' }
					placeholder={ 'string' === typeof placeholder ? placeholder : '' }
					onChange={ ( next ) => setOwnValue( next ) }
					help={ __(
						'Shown at the end of the row, for example "Scroll to explore". Words written for Tablet or Mobile also show above the swipe row on narrow screens. Empty shows none.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			) }
		</ResponsiveOverride>
	);
}
