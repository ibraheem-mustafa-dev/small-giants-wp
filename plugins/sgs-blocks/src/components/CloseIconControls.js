/**
 * CloseIconControls: the inspector controls for the shared close-button set (includes/helpers-close-icon.php).
 *
 * The standard attributes are sgs/nav-drawer's: `closeIconSize` (a {desktop,tablet,mobile} tier object of CSS lengths),
 * `closeIconStrokeWidth` (one CSS length for every device) and `closeSize` (one CSS length, the button's tap area). A block that
 * must prefix the names (the shop filter panel's `sgsShop…`) passes them in `names`. The three field components are exported
 * so a table-driven panel can draw one row at a time; the default export draws the whole set for a block with plain names.
 *
 * @package
 */

import { __ } from '@wordpress/i18n';
import ResponsiveLengthControl from './ResponsiveLengthControl';
import SgsLengthControl from './SgsLengthControl';

/**
 * The close cross's size per device.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.value         `closeIconSize` tier object.
 * @param {Function} props.onChange      Receives the next tier object.
 * @param {string}   [props.label]       Label.
 * @param {string}   [props.help]        Help text.
 * @param {string}   [props.placeholder] Size shown while nothing is set.
 * @param {Array}    [props.units]       Units offered.
 * @return {Element} The control.
 */
export function CloseIconSizeControl( {
	value,
	onChange,
	label = __( 'Close icon size', 'sgs-blocks' ),
	help,
	placeholder = '',
	units,
} ) {
	return (
		<ResponsiveLengthControl
			label={ label }
			help={ help }
			value={ value }
			onChange={ onChange }
			placeholder={ placeholder }
			units={ units }
		/>
	);
}

/**
 * The thickness of the close cross's lines: one length for every device.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.value         `closeIconStrokeWidth`.
 * @param {Function} props.onChange      Receives the next string ('' clears it).
 * @param {string}   [props.label]       Label.
 * @param {string}   [props.help]        Help text.
 * @param {string}   [props.placeholder] Width shown while nothing is set.
 * @param {Array}    [props.units]       Units offered (SgsLengthControl's own when omitted).
 * @return {Element} The control.
 */
export function CloseIconStrokeControl( {
	value,
	onChange,
	label = __( 'Close icon line thickness', 'sgs-blocks' ),
	help = __(
		'How thick the icon lines are. Leave empty for the default (2).',
		'sgs-blocks'
	),
	placeholder = '2px',
	units,
} ) {
	return (
		<SgsLengthControl
			label={ label }
			help={ help }
			presets={ false }
			max={ 8 }
			units={ units }
			placeholder={ placeholder }
			value={ value || '' }
			onChange={ ( next ) => onChange( next || '' ) }
		/>
	);
}

/**
 * The close button's tap area: one length for every device.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.value         `closeSize`.
 * @param {Function} props.onChange      Receives the next string ('' clears it).
 * @param {string}   [props.label]       Label.
 * @param {string}   [props.help]        Help text.
 * @param {string}   [props.placeholder] Size shown while nothing is set.
 * @return {Element} The control.
 */
export function CloseTapSizeControl( {
	value,
	onChange,
	label = __( 'Close button tap area', 'sgs-blocks' ),
	help,
	placeholder = '44px',
} ) {
	return (
		<SgsLengthControl
			label={ label }
			help={ help }
			presets={ false }
			placeholder={ placeholder }
			value={ value || '' }
			onChange={ ( next ) => onChange( next || '' ) }
		/>
	);
}

/**
 * The whole set for a block that keeps the standard names.
 *
 * @param {Object}   props                   Props.
 * @param {Object}   props.attributes        Block attributes.
 * @param {Function} props.setAttributes     Block setAttributes.
 * @param {Object}   [props.names]           Attribute names: `size`, `stroke`, `tap`.
 * @param {boolean}  [props.showTapSize]     Draw the tap-area control (a block that has no tap-area setting of its own).
 * @param {Object}   [props.placeholders]    Resting values by key (`size`, `stroke`, `tap`).
 * @param {Object}   [props.helps]           Help text by key.
 * @param {Array}    [props.strokeUnits]     Units the line thickness offers.
 * @return {Element} The controls.
 */
export default function CloseIconControls( {
	attributes,
	setAttributes,
	names = {},
	showTapSize = false,
	placeholders = {},
	helps = {},
	strokeUnits,
} ) {
	const name = {
		size: 'closeIconSize',
		stroke: 'closeIconStrokeWidth',
		tap: 'closeSize',
		...names,
	};
	return (
		<>
			<CloseIconSizeControl
				value={ attributes[ name.size ] }
				help={ helps.size }
				placeholder={ placeholders.size }
				onChange={ ( obj ) => setAttributes( { [ name.size ]: obj } ) }
			/>
			<CloseIconStrokeControl
				value={ attributes[ name.stroke ] }
				help={ helps.stroke }
				placeholder={ placeholders.stroke }
				units={ strokeUnits }
				onChange={ ( next ) =>
					setAttributes( { [ name.stroke ]: next } )
				}
			/>
			{ showTapSize && (
				<CloseTapSizeControl
					value={ attributes[ name.tap ] }
					help={ helps.tap }
					placeholder={ placeholders.tap }
					onChange={ ( next ) =>
						setAttributes( { [ name.tap ]: next } )
					}
				/>
			) }
		</>
	);
}
