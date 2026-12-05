/**
 * Shared inspector rows for the Cart and Checkout look extension: a colour, a card, a text style.
 *
 * Every row reads and writes the extension's `sgs*` attributes (attributes.js). A cleared value is removed from
 * the block (written as `undefined`) so an unset setting leaves no trace in the saved markup.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import {
	DesignTokenPicker,
	ResponsiveBoxControl,
	ShadowControl,
	SgsBorderControl,
	TypographyControls,
} from '../../../components';
import { ALL_BORDER_STYLES } from '../../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../../utils/border-control-props';
import { COMMERCE_LOOK_TABLE_ATTRIBUTES } from './attributes-table.generated';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];

/**
 * A tier object ({desktop, tablet, mobile}) read as the {base, tablet, mobile} shape the box controls take.
 *
 * @param {Object|undefined} value Stored tier object.
 * @return {{base: Object, tablet: Object, mobile: Object}} The box per device.
 */
export const boxTiers = ( value ) => ( {
	base: value?.desktop ?? {},
	tablet: value?.tablet ?? {},
	mobile: value?.mobile ?? {},
} );

/**
 * Write one device of a tier object, dropping the whole attribute when no device holds a value.
 *
 * @param {Object|undefined} current Stored tier object.
 * @param {string}           tier    'base' | 'tablet' | 'mobile'.
 * @param {Object}           next    The box or corner object for that device.
 * @return {Object|undefined} The next stored value.
 */
export const writeTier = ( current, tier, next ) => {
	const key = 'base' === tier ? 'desktop' : tier;
	const merged = { ...( current || {} ), [ key ]: next };
	const filled = TIERS.some(
		( t ) =>
			merged[ t ] &&
			Object.values( merged[ t ] ).some(
				( v ) => '' !== v && undefined !== v && null !== v
			)
	);
	return filled ? merged : undefined;
};

const CORNERS = [ 'topLeft', 'topRight', 'bottomLeft', 'bottomRight' ];

/**
 * A table row's corner radius as per-device corner objects: a length saved per device (the column's old shape) reads as the
 * same length on all four corners, and a corner object passes through (table.php::sgs_commerce_look_radius_corners).
 *
 * @param {Object|undefined} stored The stored radius, `{ desktop, tablet, mobile }`.
 * @return {Object} The same tiers with each length turned into a corner object.
 */
export const radiusCorners = ( stored ) => {
	const out = {};
	TIERS.forEach( ( tier ) => {
		const value = stored?.[ tier ];
		if ( 'string' === typeof value || 'number' === typeof value ) {
			if ( '' !== String( value ) ) {
				out[ tier ] = Object.fromEntries(
					CORNERS.map( ( corner ) => [ corner, String( value ) ] )
				);
			}
		} else if ( value ) {
			out[ tier ] = value;
		}
	} );
	return out;
};

/**
 * A single colour row.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.label         Row label.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @param {string}   props.name          Attribute name.
 * @return {JSX.Element} The row.
 */
export function ColourRow( { label, attributes, setAttributes, name } ) {
	return (
		<DesignTokenPicker
			linked
			clearable
			label={ label }
			states={ [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: attributes[ name ] || '',
					onChange: ( picked ) =>
						setAttributes( { [ name ]: picked || undefined } ),
					linked: true,
				},
			] }
		/>
	);
}

/**
 * A card: fill, border with per-device width and corner radius, shadow, per-device padding.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @param {string}   props.prefix        Attribute prefix (`sgsItem`, `sgsSummary`, ...).
 * @param {boolean}  [props.noPadding]   Omit the padding row.
 * @param {boolean}  [props.noShadow]    Omit the shadow row.
 * @param {boolean}  [props.noRadius]    Omit the corner radius (the element has no corner to round).
 * @param {string}   [props.radiusAttr]  The corner radius attribute when it is not `{prefix}BorderRadius` (the stepper's `sgsItemStepperRadius`).
 * @param {boolean}  [props.noFill]      Omit the fill row (the element's colours come from elsewhere).
 * @return {JSX.Element} The rows.
 */
export function CardControls( {
	attributes,
	setAttributes,
	prefix,
	noPadding = false,
	noShadow = false,
	noRadius = false,
	noFill = false,
	radiusAttr = '',
} ) {
	const radiusName = radiusAttr || prefix + 'BorderRadius';
	return (
		<>
			{ ! noFill && (
				<ColourRow
					label={ __( 'Fill', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					name={ prefix + 'Background' }
				/>
			) }
			<SgsBorderControl
				widthValues={ borderWidthBox(
					attributes[ prefix + 'BorderWidth' ]
				) }
				onWidthChange={ ( next ) =>
					setAttributes( { [ prefix + 'BorderWidth' ]: next } )
				}
				styleValue={ attributes[ prefix + 'BorderStyle' ] }
				styleOptions={ ALL_BORDER_STYLES }
				onStyleChange={ ( val ) =>
					setAttributes( {
						[ prefix + 'BorderStyle' ]: val || undefined,
					} )
				}
				colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
				colourStates={ borderColourStates( {
					attributes,
					setAttributes,
					names: {
						colour: prefix + 'BorderColour',
						hover: prefix + 'BorderColourHover',
					},
				} ) }
				radiusValues={
					noRadius
						? undefined
						: borderRadiusTiers( attributes[ radiusName ] )
				}
				onRadiusChange={
					noRadius
						? undefined
						: borderRadiusWriter(
								attributes,
								setAttributes,
								radiusName
						  )
				}
			/>
			{ ! noShadow && (
				<ShadowControl
					label={ __( 'Shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ {
						base: prefix + 'Shadow',
						colour: prefix + 'ShadowColour',
					} }
				/>
			) }
			{ ! noPadding && (
				<ResponsiveBoxControl
					presets
					label={ __( 'Padding', 'sgs-blocks' ) }
					values={ boxTiers( attributes[ prefix + 'Padding' ] ) }
					onChange={ ( tier, next ) =>
						setAttributes( {
							[ prefix + 'Padding' ]: writeTier(
								attributes[ prefix + 'Padding' ],
								tier,
								next
							),
						} )
					}
				/>
			) }
		</>
	);
}

/**
 * A text style: the shared typography controls and a colour.
 *
 * @param {Object}   props                 Props.
 * @param {Object}   props.attributes      Block attributes.
 * @param {Function} props.setAttributes   Block setAttributes.
 * @param {string}   props.prefix          Attribute prefix (`sgsStepTitle`, ...).
 * @param {boolean}  [props.noColour]      Omit the colour row (the button's colours come from the preset).
 * @param {boolean}  [props.showTextAlign] Offer a text alignment row (the row declares `{prefix}TextAlign`).
 * @return {JSX.Element} The rows.
 */
export function TextControls( {
	attributes,
	setAttributes,
	prefix,
	noColour = false,
	showTextAlign = false,
} ) {
	return (
		<>
			<TypographyControls
				showFontFamily
				showTransform
				showLetterSpacing
				showDecoration={
					prefix + 'TextDecoration' in COMMERCE_LOOK_TABLE_ATTRIBUTES
				}
				showTextAlign={ showTextAlign }
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix={ prefix }
			/>
			{ ! noColour && (
				<ColourRow
					label={ __( 'Text colour', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					name={ prefix + 'Colour' }
				/>
			) }
		</>
	);
}
