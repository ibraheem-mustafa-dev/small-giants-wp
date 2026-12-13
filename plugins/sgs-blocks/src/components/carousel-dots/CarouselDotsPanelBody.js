/**
 * The carousel dots kit's controls for one declared set of dots.
 *
 * Every attribute name is `prefix + base`, with the bases taken from `registry.json` (the table the generator writes
 * `block.json` attributes from), so a control can never write a name the generator did not create. The colours (Normal, Hover
 * and Current states, and the border colour as a second row) go in the block's one main Colour panel when the block passes
 * `colourInMainPanel`, and in the kit's own Colour panel otherwise. The lengths sit in one
 * Styles panel titled with the declared label: dot size, current dot width and gap are `{desktop,tablet,mobile}` lengths
 * (`ResponsiveOverride` around `SgsLengthControl`); the dot's border (width, style, colour with its hover, and the corner
 * radius) is one `SgsBorderControl`, like every other border panel. A width or radius saved as one length (`2px`, `50%`) reads
 * as that length on every side and corner, and the control writes a box or a per-device object from then on.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';

import registry from './registry.json';
import ResponsiveOverride from '../ResponsiveOverride';
import KitColourPanel from '../KitColourPanel';
import SgsLengthControl from '../SgsLengthControl';
import SgsBorderControl from '../SgsBorderControl';
import { ALL_BORDER_STYLES } from '../BorderStyleControl';
import { dotsColourRows } from './colour-rows';
import { carouselDotsAttrName } from '../CarouselDotsPanel';

const BASES = new Set( registry.rows.map( ( row ) => row.base ) );

/**
 * One saved length as the value of every key.
 *
 * @param {string[]} keys   The keys of the box.
 * @param {string}   length The saved length.
 * @return {Object} `{ key: length }` for each key.
 */
const uniform = ( keys, length ) =>
	Object.fromEntries( keys.map( ( key ) => [ key, length ] ) );

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ 'topLeft', 'topRight', 'bottomLeft', 'bottomRight' ];

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @param {string}   props.prefix        The dots' attribute prefix.
 * @param {string}   props.label         Panel title.
 * @param {boolean}  [props.colourInMainPanel=false] True when the block draws these colour rows in its own main Colour panel
 *                                       (`carouselDotsColourRows`), so the kit draws none; false keeps them in the kit's own panel.
 * @param {boolean}  [props.buttonBox=false] True when the block's declaration carries `buttonBox` (each dot is a pseudo-element inside
 *                                       a larger tap button): the panel then also offers the tap button's size.
 * @return {JSX.Element} The panels.
 */
export default function CarouselDotsPanelBody( {
	attributes,
	setAttributes,
	prefix,
	label,
	colourInMainPanel = false,
	buttonBox = false,
} ) {
	/**
	 * The attribute name for a registry base.
	 *
	 * @param {string} base Registry base, for example 'ColourActive'.
	 * @return {string} `prefix + base`.
	 */
	const attr = ( base ) => {
		if ( ! BASES.has( base ) ) {
			throw new Error(
				`CarouselDotsPanel: "${ base }" is not in carousel-dots/registry.json`
			);
		}
		return carouselDotsAttrName( prefix, base );
	};

	// The colour rows (`./colour-rows.js`): a block with 12 or fewer base colours draws them in its one main Colour panel, and any
	// other block gets them in the kit's own Colour panel below.
	const colourRows = colourInMainPanel
		? []
		: dotsColourRows( { attributes, setAttributes, prefix, label } );

	/**
	 * One `{desktop,tablet,mobile}` length.
	 *
	 * @param {string} base  Registry base.
	 * @param {string} title Control label.
	 * @return {JSX.Element} The control.
	 */
	const tierLength = ( base, title ) => (
		<ResponsiveOverride
			label={ title }
			value={ attributes[ attr( base ) ] }
			onChange={ ( obj ) => setAttributes( { [ attr( base ) ]: obj } ) }
		>
			{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
				<SgsLengthControl
					presets
					label={ title }
					hideLabelFromVision
					value={ ownValue ?? '' }
					placeholder={ inherited ? effectiveValue : '' }
					onChange={ ( val ) => setOwnValue( val || undefined ) }
				/>
			) }
		</ResponsiveOverride>
	);

	const borderColourState = ( key, stateLabel, base ) => ( {
		key,
		label: stateLabel,
		value: attributes[ attr( base ) ],
		onChange: ( next ) =>
			setAttributes( { [ attr( base ) ]: next ?? '' } ),
		linked: true,
	} );

	// Saved as one length: that length on every side and corner.
	const storedWidth = attributes[ attr( 'BorderWidth' ) ];
	const borderWidth =
		'string' === typeof storedWidth && '' !== storedWidth
			? uniform( SIDES, storedWidth )
			: storedWidth ?? {};
	const storedRadius = attributes[ attr( 'Radius' ) ];
	const radius =
		'string' === typeof storedRadius && '' !== storedRadius
			? { desktop: uniform( CORNERS, storedRadius ) }
			: storedRadius ?? {};

	return (
		<>
			<KitColourPanel rows={ colourRows } />
			<InspectorControls group="styles">
				<PanelBody title={ label } initialOpen={ false }>
					{ tierLength( 'Size', __( 'Dot size', 'sgs-blocks' ) ) }
					{ buttonBox &&
						tierLength(
							'ButtonSize',
							__( 'Dot tap button size', 'sgs-blocks' )
						) }
					{ tierLength(
						'ActiveWidth',
						__( 'Current dot width', 'sgs-blocks' )
					) }
					{ tierLength(
						'Gap',
						__( 'Space between dots', 'sgs-blocks' )
					) }
					<SgsBorderControl
						label={ __( 'Dot border width', 'sgs-blocks' ) }
						widthValues={ borderWidth }
						onWidthChange={ ( next ) =>
							setAttributes( { [ attr( 'BorderWidth' ) ]: next } )
						}
						styleValue={ attributes[ attr( 'BorderStyle' ) ] }
						onStyleChange={ ( next ) =>
							setAttributes( { [ attr( 'BorderStyle' ) ]: next } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Dot border colour', 'sgs-blocks' ) }
						colourStates={ [
							borderColourState(
								'normal',
								__( 'Normal', 'sgs-blocks' ),
								'BorderColour'
							),
							borderColourState(
								'hover',
								__( 'Hover', 'sgs-blocks' ),
								'BorderColourHover'
							),
						] }
						radiusLabel={ __( 'Dot corner radius', 'sgs-blocks' ) }
						radiusValues={ {
							base: radius.desktop ?? {},
							tablet: radius.tablet ?? {},
							mobile: radius.mobile ?? {},
						} }
						onRadiusChange={ ( tier, next ) =>
							setAttributes( {
								[ attr( 'Radius' ) ]: {
									...radius,
									[ 'base' === tier ? 'desktop' : tier ]: next,
								},
							} )
						}
					/>
				</PanelBody>
			</InspectorControls>
		</>
	);
}
