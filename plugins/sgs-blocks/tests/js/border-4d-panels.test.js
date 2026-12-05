/**
 * Border Task 4 part D: the container's grid-item defaults panel and the post grid's card style panel mount the shared border
 * control, and the choice-flow-question badge preview takes all nine styles.
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes and what it writes (the control's own rendering is covered by
 * sgs-border-control-rows.test.js).
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

const { ALL_BORDER_STYLES } = require( '../../src/components/BorderStyleControl' );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	return new Proxy(
		{ __esModule: true, PanelBody: ( { children } ) => R.createElement( 'section', null, children ) },
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components', () => {
	return new Proxy(
		{
			__esModule: true,
			SgsBorderControl: ( props ) => {
				global.__borderCalls.push( props );
				return null;
			},
			SgsLengthControl: ( props ) => {
				global.__lengthCalls.push( props );
				return null;
			},
		},
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components/ShadowControl', () => ( {
	__esModule: true,
	default: () => null,
	shadowAttrKeys: () => ( {} ),
} ) );
jest.mock( '../../src/components/motion/easing-master-list', () => ( { __esModule: true, CSS_EASING_OPTIONS: [] } ) );

const { GridItemDefaultsPanel } = require( '../../src/blocks/container/components/GridItemDefaultsPanel' );
const CardStylePanel = require( '../../src/blocks/post-grid/components/CardStylePanel' ).default;
const { tierBorderPreview } = require( '../../src/blocks/choice-flow-question/OptionCardPanels' );
const containerSchema = require( '../../src/blocks/container/block.json' ).attributes;

/**
 * Render a panel and return the SgsBorderControl and SgsLengthControl calls it made.
 *
 * @param {Function} Component The panel.
 * @param {Object}   props     Its props.
 * @return {{border: Object[], length: Object[]}} The props of each call.
 */
function render( Component, props ) {
	global.__borderCalls = [];
	global.__lengthCalls = [];
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	act( () => {
		root.render( React.createElement( Component, props ) );
	} );
	act( () => root.unmount() );
	return { border: global.__borderCalls, length: global.__lengthCalls };
}

describe( 'container grid-item defaults panel', () => {
	const attributes = {
		layout: 'grid',
		gridItemBorderWidth: { top: '2px', right: '2px', bottom: '2px', left: '2px' },
		gridItemBorderStyle: 'dashed',
		gridItemBorderColour: 'primary',
		gridItemBorderColourHover: 'accent',
		gridItemBorderGradient: 'linear-gradient(#fff,#000)',
		gridItemBorderGradientHover: '',
		gridItemBorderRadius: { desktop: { topLeft: '8px' } },
	};

	test( 'one SgsBorderControl carries width, the nine styles, colour with its Hover, both gradients and the radius row', () => {
		const { border } = render( GridItemDefaultsPanel, { attributes, setAttributes: () => {} } );
		expect( border ).toHaveLength( 1 );
		const call = border[ 0 ];
		expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( call.widthValues ).toEqual( attributes.gridItemBorderWidth );
		expect( call.styleValue ).toBe( 'dashed' );
		expect( call.colourValue ).toBe( 'primary' );
		expect( call.colourHoverValue ).toBe( 'accent' );
		expect( call.colourGradientValue ).toBe( attributes.gridItemBorderGradient );
		expect( typeof call.onColourHoverGradientChange ).toBe( 'function' );
		expect( call.radiusValues ).toEqual( { base: { topLeft: '8px' }, tablet: {}, mobile: {} } );
	} );

	test( 'every edit writes the group attribute it names, and each is declared in the block', () => {
		const written = {};
		const set = ( patch ) => Object.assign( written, patch );
		const call = render( GridItemDefaultsPanel, { attributes, setAttributes: set } ).border[ 0 ];
		call.onWidthChange( { top: '1px' } );
		call.onStyleChange( 'dotted' );
		call.onColourChange( 'secondary' );
		call.onColourHoverChange( undefined );
		call.onColourGradientChange( 'linear-gradient(#000,#fff)' );
		call.onColourHoverGradientChange( 'linear-gradient(#111,#222)' );
		call.onRadiusChange( 'tablet', { topLeft: '2px' } );
		expect( written ).toEqual( {
			gridItemBorderWidth: { top: '1px' },
			gridItemBorderStyle: 'dotted',
			gridItemBorderColour: 'secondary',
			gridItemBorderColourHover: '',
			gridItemBorderGradient: 'linear-gradient(#000,#fff)',
			gridItemBorderGradientHover: 'linear-gradient(#111,#222)',
			gridItemBorderRadius: { desktop: { topLeft: '8px' }, tablet: { topLeft: '2px' } },
		} );
		Object.keys( written ).forEach( ( name ) => expect( containerSchema ).toHaveProperty( name ) );
		expect( containerSchema ).not.toHaveProperty( 'gridItemBorder' );
	} );

	test( 'writes the width as a box: a saved one-length width opens as that width on every side', () => {
		const call = render( GridItemDefaultsPanel, {
			attributes: { ...attributes, gridItemBorderWidth: '3px' },
			setAttributes: () => {},
		} ).border[ 0 ];
		expect( call.widthValues ).toEqual( { top: '3px', right: '3px', bottom: '3px', left: '3px' } );
	} );

	test( 'a container that is not a grid shows no panel', () => {
		expect( render( GridItemDefaultsPanel, { attributes: { layout: 'stack' }, setAttributes: () => {} } ).border ).toHaveLength( 0 );
	} );
} );

describe( 'post grid card style panel', () => {
	test( 'the card radius is the radius row of a radius-only SgsBorderControl, not a length control', () => {
		const written = {};
		const { border, length } = render( CardStylePanel, {
			attributes: { cardRadius: '12px', categoryRadius: {} },
			setAttributes: ( patch ) => Object.assign( written, patch ),
			set: () => () => {},
		} );
		expect( length ).toHaveLength( 0 );
		const card = border.find( ( call ) => 'Card corner radius' === call.radiusLabel );
		expect( card ).toBeDefined();
		expect( card.showWidth ).toBe( false );
		expect( card.showColour ).toBe( false );
		expect( card.radiusValues ).toEqual( { base: '12px', tablet: {}, mobile: {} } );
		card.onRadiusChange( 'mobile', { topLeft: '2px' } );
		expect( written.cardRadius ).toEqual( {
			desktop: { topLeft: '12px', topRight: '12px', bottomRight: '12px', bottomLeft: '12px' },
			mobile: { topLeft: '2px' },
		} );
	} );
} );

describe( 'choice-flow-question badge border preview', () => {
	test.each( ALL_BORDER_STYLES )( 'the %s style previews', ( style ) => {
		expect( tierBorderPreview( { desktop: { width: '2px', style, colour: 'primary' } }, 'desktop' ).borderStyle ).toBe( style );
	} );

	test( 'a style outside the nine previews nothing, and a smaller device takes what it leaves empty from the wider one', () => {
		expect( tierBorderPreview( { desktop: { style: 'wavy' } }, 'desktop' ).borderStyle ).toBeUndefined();
		const mobile = tierBorderPreview(
			{ desktop: { width: '2px', style: 'groove' }, mobile: { colour: 'accent' } },
			'mobile'
		);
		expect( mobile.borderStyle ).toBe( 'groove' );
		expect( mobile.borderWidth ).toBe( '2px' );
	} );
} );
