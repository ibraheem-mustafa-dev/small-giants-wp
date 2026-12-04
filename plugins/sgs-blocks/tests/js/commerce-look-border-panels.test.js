/**
 * The cart and checkout look's border panels: every card (and the stepper) is one SgsBorderControl that passes the group's
 * Hover colour, the nine styles and the radius row, and the table's corner radius columns are a radius-only SgsBorderControl
 * that reads a length saved per device as the same corner on all four corners.
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes. The row-level `showWidth` prop (a radius-only control) is part of the
 * shared control and is not rendered here.
 *
 * Negative control (run, then restored): deleting `hover:` from CardControls' borderColourStates() call fails "every card
 * passes its Hover colour".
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

jest.mock( '../../src/components', () =>
	new Proxy(
		{
			__esModule: true,
			SgsBorderControl: ( props ) => {
				global.__borderCalls.push( props );
				return null;
			},
		},
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	)
);

const { CardControls } = require( '../../src/blocks/extensions/commerce-look/controls' );
const { TablePanel } = require( '../../src/blocks/extensions/commerce-look/table-panels' );

function mount( element ) {
	global.__borderCalls = [];
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	global.IS_REACT_ACT_ENVIRONMENT = true;
	act( () => root.render( element ) );
	const calls = global.__borderCalls;
	act( () => root.unmount() );
	return calls;
}

const stateNames = ( call ) => call.colourStates.map( ( s ) => s.key );

describe( 'commerce look border panels', () => {
	it( 'every card passes its Hover colour, the nine styles and the radius row', () => {
		for ( const prefix of [ 'sgsItem', 'sgsSummary', 'sgsStep', 'sgsField', 'sgsNotice' ] ) {
			const setAttributes = jest.fn();
			const [ call ] = mount( <CardControls attributes={ { [ prefix + 'BorderColourHover' ]: 'primary' } } setAttributes={ setAttributes } prefix={ prefix } /> );
			expect( stateNames( call ) ).toEqual( [ 'normal', 'hover' ] );
			expect( call.colourStates[ 1 ].value ).toBe( 'primary' );
			expect( call.styleOptions ).toBe( ALL_BORDER_STYLES );
			expect( typeof call.onRadiusChange ).toBe( 'function' );
			call.colourStates[ 1 ].onChange( 'accent' );
			expect( setAttributes ).toHaveBeenCalledWith( { [ prefix + 'BorderColourHover' ]: 'accent' } );
		}
	} );

	it( 'a width saved as one length reads as the same width on every side', () => {
		const [ call ] = mount( <CardControls attributes={ { sgsItemBorderWidth: '2px' } } setAttributes={ () => {} } prefix="sgsItem" /> );
		expect( call.widthValues ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
	} );

	it( 'the stepper edits its own radius attribute through the same control', () => {
		const setAttributes = jest.fn();
		const attributes = { sgsItemStepperRadius: '12px' };
		const [ call ] = mount( <CardControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsItemStepper" radiusAttr="sgsItemStepperRadius" /> );
		expect( call.radiusValues.base ).toBe( '12px' );
		call.onRadiusChange( 'tablet', { topLeft: '4px' } );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsItemStepperRadius: { desktop: '12px', tablet: { topLeft: '4px' } } } );
	} );

	it( 'the button passes no radius row', () => {
		const [ call ] = mount( <CardControls attributes={ {} } setAttributes={ () => {} } prefix="sgsButton" noRadius /> );
		expect( call.radiusValues ).toBeUndefined();
		expect( call.onRadiusChange ).toBeUndefined();
		expect( stateNames( call ) ).toEqual( [ 'normal', 'hover' ] );
	} );

	it( 'the table corner columns are radius-only controls reading a length per device as four equal corners', () => {
		const setAttributes = jest.fn();
		const attributes = { sgsCheckboxInputRadius: { desktop: '4px', mobile: '2px' } };
		const calls = mount( <TablePanel attributes={ attributes } setAttributes={ setAttributes } isCart={ false } /> );
		const radius = calls.filter( ( c ) => false === c.showWidth && false === c.showColour );
		expect( radius.length ).toBeGreaterThanOrEqual( 2 );
		const corners = ( v ) => ( { topLeft: v, topRight: v, bottomLeft: v, bottomRight: v } );
		const checkbox = radius.find( ( c ) => c.radiusValues.base.topLeft === '4px' );
		expect( checkbox.radiusValues ).toEqual( { base: corners( '4px' ), tablet: {}, mobile: corners( '2px' ) } );
		checkbox.onRadiusChange( 'tablet', corners( '3px' ) );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsCheckboxInputRadius: { desktop: corners( '4px' ), mobile: corners( '2px' ), tablet: corners( '3px' ) } } );
	} );
} );
