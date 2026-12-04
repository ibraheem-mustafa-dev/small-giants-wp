/**
 * sgs/account: every border panel is one SgsBorderControl that passes the group's Hover colour, the nine styles and the radius row.
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes (the control's own rendering is covered by sgs-border-control-rows.test.js).
 * The row-level `showWidth` prop (a colour-only or radius-only SgsBorderControl) is part of the shared control and is not rendered.
 *
 * Negative controls (each failed before the source was restored): dropping a `hover` name from a call's borderColourStates()
 * names fails "passes the Hover colour"; storing the control's tier object for the sidebar line fails "the width rows are shared border controls".
 */

'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

const { ALL_BORDER_STYLES } = require( '../../src/components/BorderStyleControl' );
const {
	accountRadius,
	accountWidthBox,
	desktopWidthOnly,
} = require( '../../src/blocks/account/border-compat' );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	const passthrough = ( { children } ) => R.createElement( R.Fragment, null, children );
	return new Proxy(
		{ __esModule: true, PanelBody: passthrough },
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

jest.mock( '../../src/components/primitives', () => {
	const R = require( 'react' );
	const passthrough = ( { children } ) => R.createElement( R.Fragment, null, children );
	return {
		__esModule: true,
		ToggleGroupControl: () => null,
		ToggleGroupControlOption: () => null,
		ToolsPanel: passthrough,
		ToolsPanelItem: passthrough,
	};
} );
jest.mock( '../../src/components/ScrollbarStyleControl', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/SgsFreeTextField', () => ( { __esModule: true, default: () => null } ) );

const MenuPanel = require( '../../src/blocks/account/MenuPanel' ).default;
const OrdersPanel = require( '../../src/blocks/account/OrdersPanel' ).default;
const CellPanels = require( '../../src/blocks/account/CellPanels' ).default;
const FieldsPanel = require( '../../src/blocks/account/FieldsPanel' ).default;
const { AddressesPanel } = require( '../../src/blocks/account/ExtraPanels' );
const { SignedOutCardPanel } = require( '../../src/blocks/account/SignedOutPanel' );

const SCHEMA = require( '../../src/blocks/account/block.json' ).attributes;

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
const on = { ordersLook: true, ordersRowList: true, ordersEmptyState: true };

describe( 'the saved-shape readers', () => {
	test( 'a width saved as one length per device is a box of that width per device; a line sits on its one side', () => {
		expect( accountWidthBox( '2px' ) ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( accountWidthBox( { desktop: '2px', tablet: '1px' }, 'left' ) ).toEqual( { desktop: { left: '2px' }, tablet: { left: '1px' } } );
		expect( accountWidthBox( { top: '1px' } ) ).toEqual( { top: '1px' } );
		expect( accountWidthBox( undefined ) ).toEqual( {} );
	} );

	test( 'a corner saved as one length per device keeps the desktop length and makes tablet and mobile corner objects', () => {
		expect( accountRadius( { desktop: '8px', mobile: '4px' } ) ).toEqual( {
			desktop: '8px',
			mobile: { topLeft: '4px', topRight: '4px', bottomRight: '4px', bottomLeft: '4px' },
		} );
		expect( accountRadius( '8px' ) ).toBe( '8px' );
	} );

	test( 'the desktop-only line keeps only the desktop box', () => {
		expect( desktopWidthOnly( { desktop: { left: '2px' }, tablet: { left: '1px' } } ) ).toEqual( { left: '2px' } );
		expect( desktopWidthOnly( { left: '2px' } ) ).toEqual( { left: '2px' } );
		expect( desktopWidthOnly( { tablet: { left: '1px' } } ) ).toBeUndefined();
		expect( desktopWidthOnly( {} ) ).toBeUndefined();
	} );
} );

describe( 'account border panels', () => {
	test( 'the menu item control passes the Hover colour, the nine styles and the corner radius', () => {
		const [ call ] = calls( MenuPanel, { attributes: {}, setAttributes: noop } );
		expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( call.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( typeof call.onRadiusChange ).toBe( 'function' );
		expect( call.radiusValues ).toEqual( { base: {}, tablet: {}, mobile: {} } );
	} );

	test( 'the order row control passes the Hover colour (the colour left the Colours panel), the nine styles and the corner radius', () => {
		const rowCalls = calls( OrdersPanel, { attributes: on, setAttributes: noop } );
		const row = rowCalls.find( ( c ) => c.onStyleChange );
		expect( row.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( row.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( row.showColour ).toBeUndefined();
		expect( typeof row.onRadiusChange ).toBe( 'function' );
	} );

	test( 'the empty orders card has a colour-only control with a Hover colour', () => {
		const empty = calls( OrdersPanel, { attributes: on, setAttributes: noop } ).find( ( c ) => false === c.showWidth );
		expect( empty.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( empty.onRadiusChange ).toBeUndefined();
	} );

	test.each( [
		[ 'AddressesPanel', AddressesPanel, 'addressCard' ],
		[ 'FieldsPanel', FieldsPanel, 'field' ],
		[ 'SignedOutCardPanel', SignedOutCardPanel, 'signedOutCard' ],
	] )( '%s passes the Hover colour, the nine styles and the radius row', ( _name, Component, prefix ) => {
		// The sign-in card panel renders only for the card view.
		const attributes = { signedOutView: 'card' };
		const withStyle = calls( Component, { attributes, setAttributes: noop } ).filter( ( c ) => c.onStyleChange );
		expect( withStyle ).toHaveLength( 1 );
		const [ call ] = withStyle;
		expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( call.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( typeof call.onRadiusChange ).toBe( 'function' );
		const set = jest.fn();
		const again = calls( Component, { attributes, setAttributes: set } ).find( ( c ) => c.onStyleChange );
		again.colourStates[ 1 ].onChange( 'accent' );
		expect( set ).toHaveBeenLastCalledWith( { [ prefix + 'BorderColourHover' ]: 'accent' } );
		expect( SCHEMA[ prefix + 'BorderColourHover' ] ).toBeDefined();
	} );

	test( 'the card control in edit.js passes the Hover colour and the nine styles', () => {
		const source = fs.readFileSync( path.join( __dirname, '../../src/blocks/account/edit.js' ), 'utf8' );
		expect( source ).toMatch( /colour:\s*'cardBorderColour',\s*hover:\s*'cardBorderColourHover'/ );
		expect( source ).toMatch( /styleOptions=\{\s*ALL_BORDER_STYLES\s*\}/ );
		expect( SCHEMA.cardBorderColourHover ).toBeDefined();
	} );

	test( 'the width rows are shared border controls: the sidebar line is desktop-only, the panel and form frames carry their corners', () => {
		const set = jest.fn();
		const all = calls( CellPanels, { attributes: { menuSidebarBorderWidth: { desktop: '2px' }, authPairCellRadius: { desktop: '6px' } }, setAttributes: set } );
		const labelled = ( text ) => all.find( ( c ) => c.label === text );

		const sidebar = labelled( 'Sidebar line width (desktop sidebar)' );
		expect( sidebar.widthValues ).toEqual( { desktop: { left: '2px' } } );
		sidebar.onWidthChange( { desktop: { left: '3px' }, tablet: { left: '1px' } } );
		expect( set ).toHaveBeenLastCalledWith( { menuSidebarBorderWidth: { left: '3px' } } );

		const tabRow = labelled( 'Tab row line width' );
		tabRow.onWidthChange( { desktop: { bottom: '1px' }, tablet: { bottom: '2px' } } );
		expect( set ).toHaveBeenLastCalledWith( { menuTabRowBorderWidth: { desktop: { bottom: '1px' }, tablet: { bottom: '2px' } } } );

		const panel = labelled( 'Panel border width' );
		expect( panel.radiusValues.base ).toBe( '6px' );
		panel.onRadiusChange( 'tablet', { topLeft: '2px' } );
		expect( set ).toHaveBeenLastCalledWith( { authPairCellRadius: { desktop: '6px', tablet: { topLeft: '2px' } } } );
		expect( labelled( 'Form border width' ).onRadiusChange ).toBeDefined();
		expect( labelled( 'Frame width around the two panels' ).onRadiusChange ).toBeUndefined();

		// Seven width settings in all: the corner radius of the same group sits in the same control.
		expect( all.filter( ( c ) => false === c.showColour ) ).toHaveLength( 7 );
	} );
} );
