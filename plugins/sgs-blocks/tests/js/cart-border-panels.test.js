/**
 * sgs/cart: every border panel is one SgsBorderControl that passes the group's Hover colour, the nine styles and the radius row.
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes (the control's own rendering is covered by sgs-border-control-rows.test.js).
 * The row-level `showWidth` prop (a radius-only SgsBorderControl) is part of the shared control and is not rendered here.
 *
 * Negative controls (each failed before the source was restored): dropping a `hover` name from a call's borderColourStates() names
 * fails "passes the Hover colour"; reverting a corner control to SgsLengthControl fails "radius-only groups".
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

const { ALL_BORDER_STYLES } = require( '../../src/components/BorderStyleControl' );
const {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} = require( '../../src/utils/border-control-props' );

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
		},
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components/primitives', () => ( {
	__esModule: true,
	ToggleGroupControl: () => null,
	ToggleGroupControlOption: () => null,
} ) );
jest.mock( '../../src/components/SgsFreeTextField', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/ResponsiveLengthControl', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/motion/EasingAtom', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/blocks/icon/inspector-shape', () => ( { __esModule: true, ShapeSizeControl: () => null } ) );

const PillBorderControl = require( '../../src/blocks/cart/PillBorderControl' ).default;
const PanelItemRowDesign = require( '../../src/blocks/cart/PanelItemRowDesign' ).default;
const PanelFooterDesign = require( '../../src/blocks/cart/PanelFooterDesign' ).default;
const PanelDrawerLookControls = require( '../../src/blocks/cart/PanelDrawerLookControls' ).default;
const PanelDesignControls = require( '../../src/blocks/cart/PanelDesignControls' ).default;
const TriggerSettingsControls = require( '../../src/blocks/cart/TriggerSettingsControls' ).default;
const buildPanelColourRows = require( '../../src/blocks/cart/panelColourRows' ).default;

const SCHEMA = require( '../../src/blocks/cart/block.json' ).attributes;

/**
 * Render a component and return the SgsBorderControl calls it made.
 *
 * @param {Function} Component The panel.
 * @param {Object}   props     Its props.
 * @return {Object[]} The props of each SgsBorderControl.
 */
function calls( Component, props ) {
	global.__borderCalls = [];
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	act( () => {
		root.render( React.createElement( Component, props ) );
	} );
	act( () => root.unmount() );
	return global.__borderCalls;
}

const noop = () => {};
const withPanel = { attributes: { itemQtyStyle: 'stepper', panelGiftShow: true, upsellProductId: 5 }, setAttributes: noop, hasPanel: true, hasDrawer: true, name: 'sgs/cart' };

describe( 'the helpers', () => {
	test( 'a width saved as one length reads as the same width on every side', () => {
		expect( borderWidthBox( '2px' ) ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( borderWidthBox( '' ) ).toEqual( {} );
		expect( borderWidthBox( { top: '1px' } ) ).toEqual( { top: '1px' } );
		expect( borderWidthBox( { desktop: { top: '1px' } } ) ).toEqual( { desktop: { top: '1px' } } );
	} );

	test( 'a radius saved as one length is the desktop tier, and writing a tier keeps it', () => {
		expect( borderRadiusTiers( '8px' ) ).toEqual( { base: '8px', tablet: {}, mobile: {} } );
		const set = jest.fn();
		borderRadiusWriter( { r: '8px' }, set, 'r' )( 'tablet', { topLeft: '2px' } );
		expect( set ).toHaveBeenCalledWith( { r: { desktop: '8px', tablet: { topLeft: '2px' } } } );
		const set2 = jest.fn();
		borderRadiusWriter( { r: { desktop: { topLeft: '1px' }, mobile: { topLeft: '3px' } } }, set2, 'r' )( 'base', { topLeft: '9px' } );
		expect( set2 ).toHaveBeenCalledWith( { r: { desktop: { topLeft: '9px' }, mobile: { topLeft: '3px' } } } );
	} );

	test( 'colourStates carries Normal, and Hover when the group has a hover attribute', () => {
		const set = jest.fn();
		const states = borderColourStates( { attributes: { c: 'a', h: 'b' }, setAttributes: set, names: { colour: 'c', hover: 'h' } } );
		expect( states.map( ( s ) => [ s.key, s.value ] ) ).toEqual( [ [ 'normal', 'a' ], [ 'hover', 'b' ] ] );
		states[ 1 ].onChange( undefined );
		expect( set ).toHaveBeenCalledWith( { h: '' } );
		expect( borderColourStates( { attributes: {}, setAttributes: set, names: { colour: 'c' } } ) ).toHaveLength( 1 );
	} );
} );

describe( 'cart border panels', () => {
	const bordered = [
		[ 'PillBorderControl', PillBorderControl, { isPill: true, pillBorderColour: 'a', pillBorderColourHover: 'b', setAttributes: noop }, [ 'pill' ] ],
		[ 'PanelItemRowDesign', PanelItemRowDesign, withPanel, [ 'itemQty' ] ],
		[ 'PanelFooterDesign', PanelFooterDesign, withPanel, [ 'freeDeliveryBand' ] ],
		[ 'PanelDrawerLookControls', PanelDrawerLookControls, withPanel, [ 'giftBox', 'giftField', 'upsellButton' ] ],
	];

	test.each( bordered )( '%s passes the Hover colour, the nine styles and the width box', ( _name, Component, props, prefixes ) => {
		// The item link rule (width and style only, its colour is a colour-panel row) is covered by its own test below.
		const withStyle = calls( Component, props ).filter( ( c ) => c.onStyleChange && false !== c.showColour );
		expect( withStyle ).toHaveLength( prefixes.length );
		withStyle.forEach( ( call ) => {
			expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
			expect( call.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
			expect( typeof call.onWidthChange ).toBe( 'function' );
		} );
	} );

	test( 'each hover state writes its own group Hover attribute, and the schema declares it', () => {
		const written = [];
		const set = ( patch ) => written.push( ...Object.keys( patch ) );
		const all = [
			...calls( PanelItemRowDesign, { ...withPanel, setAttributes: set } ),
			...calls( PanelFooterDesign, { ...withPanel, setAttributes: set } ),
			...calls( PanelDrawerLookControls, { ...withPanel, setAttributes: set } ),
			...calls( PillBorderControl, { isPill: true, setAttributes: set } ),
		].filter( ( c ) => c.colourStates );
		all.forEach( ( call ) => call.colourStates[ 1 ].onChange( 'x' ) );
		expect( written.sort() ).toEqual( [
			'freeDeliveryBandBorderColourHover',
			'giftBoxBorderColourHover',
			'giftFieldBorderColourHover',
			'itemQtyBorderColourHover',
			'pillBorderColourHover',
			'upsellButtonBorderColourHover',
		] );
		written.forEach( ( name ) => expect( SCHEMA[ name ] ).toBeDefined() );
	} );

	test( 'the item link rule is a width and a style on the links, and its colour stays a colour-panel row (EC-029)', () => {
		const set = jest.fn();
		const rule = calls( PanelDrawerLookControls, { ...withPanel, setAttributes: set } ).find( ( c ) => c.showColour === false && c.onWidthChange );
		expect( rule ).toBeDefined();
		expect( rule.styleOptions ).toEqual( ALL_BORDER_STYLES );
		rule.onWidthChange( { bottom: '1px' } );
		expect( set ).toHaveBeenLastCalledWith( { itemActionBorderWidth: { bottom: '1px' } } );
		rule.onStyleChange( 'solid' );
		expect( set ).toHaveBeenLastCalledWith( { itemActionBorderStyle: 'solid' } );
		[ 'itemActionBorderWidth', 'itemActionBorderStyle', 'itemActionTextDecoration', 'itemRemoveMinHeight' ].forEach( ( attr ) => expect( SCHEMA[ attr ] ).toBeDefined() );
		// Negative control: the radius-only groups (no width) are not this control.
		expect( calls( PanelDesignControls, withPanel ).filter( ( c ) => c.onWidthChange ) ).toHaveLength( 0 );
	} );

	test( 'a Hover edit writes the Hover attribute and nothing else', () => {
		const set = jest.fn();
		const call = calls( PanelItemRowDesign, { ...withPanel, setAttributes: set } ).find( ( c ) => c.onStyleChange );
		call.colourStates[ 1 ].onChange( 'accent' );
		expect( set ).toHaveBeenLastCalledWith( { itemQtyBorderColourHover: 'accent' } );
		call.colourStates[ 0 ].onChange( 'primary' );
		expect( set ).toHaveBeenLastCalledWith( { itemQtyBorderColour: 'primary' } );
	} );

	test( 'the corner radius is the border control\'s radius row: bordered groups carry it, radius-only groups are the row alone', () => {
		const stepper = calls( PanelItemRowDesign, withPanel ).find( ( c ) => c.onStyleChange );
		expect( stepper.radiusValues ).toEqual( { base: {}, tablet: {}, mobile: {} } );
		const set = jest.fn();
		const call = calls( PanelItemRowDesign, { ...withPanel, attributes: { ...withPanel.attributes, itemQtyRadius: '10px' }, setAttributes: set } ).find( ( c ) => c.onStyleChange );
		expect( call.radiusValues.base ).toBe( '10px' );
		call.onRadiusChange( 'mobile', { topLeft: '1px' } );
		expect( set ).toHaveBeenLastCalledWith( { itemQtyRadius: { desktop: '10px', mobile: { topLeft: '1px' } } } );

		const radiusOnly = [ ...calls( PanelDesignControls, withPanel ), ...calls( PanelDrawerLookControls, withPanel ), ...calls( TriggerSettingsControls, { attributes: { displayMode: 'flyout' }, setAttributes: noop, displayMode: 'flyout' } ) ].filter( ( c ) => false === c.showWidth );
		// four panel corners, two upsell corners, the trigger's
		expect( radiusOnly.length ).toBeGreaterThanOrEqual( 6 );
		radiusOnly.forEach( ( c ) => {
			expect( c.showColour ).toBe( false );
			expect( typeof c.onRadiusChange ).toBe( 'function' );
			expect( c.onWidthChange ).toBeUndefined();
		} );
	} );

	test( 'the colour rows give each divider and underline a Hover state', () => {
		const rows = buildPanelColourRows( { attributes: { itemQtyStyle: 'input' }, setAttributes: noop, hasPanel: true } );
		[ 'panelHeadBorderColour', 'panelFooterBorderColour', 'itemRemoveBorderColour', 'itemActionBorderColour' ].forEach( ( attr ) => {
			const row = rows.find( ( r ) => r.key === attr );
			expect( row.states.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
			expect( SCHEMA[ attr + 'Hover' ] ).toBeDefined();
		} );
	} );
} );
