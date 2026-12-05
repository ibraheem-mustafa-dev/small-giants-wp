/**
 * The one border control of a media slot's panel: width, style, colour with its gradient and hover forms, and the corner radius,
 * drawn by the shared `SgsBorderControl` like every other block's border panel.
 *
 * The row it sits in is the Border width row (the leader); `row.absorbed` lists the other border bases that have a row at the
 * active device (`panel-model.js::COMPOSITES`), so a Shape that takes the corners or the border away from the slot takes that part
 * of the control away too. A style or colour waits for a width, as the shape atom's disclosure says.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';

import SgsBorderControl from '../../SgsBorderControl.js';
import { ALL_BORDER_STYLES } from '../../BorderStyleControl.js';
import {
	mediaAttrName,
	mediaStoredAttrName,
} from '../../MediaElementControls.js';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];

/**
 * @param {*} value The stored corner radius: a `{desktop,tablet,mobile}` object of corner boxes, or one corner box (desktop).
 * @return {Object} `{ desktop, tablet, mobile }`, each a corner box.
 */
function radiusTiers( value ) {
	const stored = value && 'object' === typeof value ? value : {};
	if ( TIERS.some( ( tier ) => tier in stored ) ) {
		return stored;
	}
	return { desktop: stored };
}

/**
 * @param {Object}   props
 * @param {Object}   props.row           The Border width row (`row.absorbed` lists the border bases drawn with it).
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @param {string}   props.prefix        Slot prefix.
 * @param {string}   props.blockSlug     Block slug.
 * @return {JSX.Element} The border control.
 */
export default function BorderField( {
	row,
	attributes,
	setAttributes,
	prefix,
	blockSlug,
} ) {
	const key = ( base ) =>
		row.setting.adopted
			? mediaAttrName( prefix, base )
			: mediaStoredAttrName( blockSlug, prefix, base );
	const has = ( base ) => ( row.absorbed || [] ).includes( base );
	const write = ( base ) => ( next ) =>
		setAttributes( { [ key( base ) ]: next ?? '' } );

	const radius = radiusTiers( attributes[ key( 'Radius' ) ] );

	return (
		<SgsBorderControl
			label={ row.setting.control.label }
			widthValues={ attributes[ key( 'BorderWidth' ) ] ?? {} }
			onWidthChange={ ( next ) =>
				setAttributes( { [ key( 'BorderWidth' ) ]: next } )
			}
			styleValue={ attributes[ key( 'BorderStyle' ) ] }
			onStyleChange={ write( 'BorderStyle' ) }
			styleOptions={ ALL_BORDER_STYLES }
			requireWidth
			colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
			colourLinked
			colourValue={ attributes[ key( 'BorderColour' ) ] }
			onColourChange={ write( 'BorderColour' ) }
			colourGradientValue={ attributes[ key( 'BorderColourGradient' ) ] }
			onColourGradientChange={ write( 'BorderColourGradient' ) }
			colourHoverValue={
				has( 'BorderColourHover' )
					? attributes[ key( 'BorderColourHover' ) ]
					: undefined
			}
			onColourHoverChange={
				has( 'BorderColourHover' )
					? write( 'BorderColourHover' )
					: undefined
			}
			colourHoverGradientValue={
				has( 'BorderColourHoverGradient' )
					? attributes[ key( 'BorderColourHoverGradient' ) ]
					: undefined
			}
			onColourHoverGradientChange={
				has( 'BorderColourHoverGradient' )
					? write( 'BorderColourHoverGradient' )
					: undefined
			}
			radiusValues={
				has( 'Radius' )
					? {
							base: radius.desktop ?? {},
							tablet: radius.tablet ?? {},
							mobile: radius.mobile ?? {},
					  }
					: undefined
			}
			onRadiusChange={
				has( 'Radius' )
					? ( tier, next ) =>
							setAttributes( {
								[ key( 'Radius' ) ]: {
									...radius,
									[ 'base' === tier ? 'desktop' : tier ]: next,
								},
							} )
					: undefined
			}
		/>
	);
}
