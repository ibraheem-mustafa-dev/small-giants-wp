/**
 * The form family's border panels: each call to SgsBorderControl passes the group's Hover colour, the nine styles and the rows
 * the group edits (sgs/form's upload zone, divider, sticky row line and focus width; sgs/choice-flow-question's option card and badge).
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes (the control's own rendering is covered by sgs-border-control-rows.test.js).
 * The row-level `showWidth` prop (a colour-only or radius-only SgsBorderControl) is part of the shared control and is not rendered here.
 *
 * Negative controls (run, then the source restored): dropping `hover` from the upload zone's borderColourStates() names fails
 * "the upload zone passes ..." and "writes each state ..."; reading the divider's single length as a four-sided box fails "the
 * divider reads a single length as the top edge alone".
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

const { ALL_BORDER_STYLES } = require( '../../src/components/BorderStyleControl' );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	const pass = ( { children } ) => R.createElement( 'section', null, children );
	return new Proxy(
		{ __esModule: true, PanelBody: pass },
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

jest.mock( '../../src/components/primitives', () => {
	const R = require( 'react' );
	const pass = ( { children } ) => R.createElement( 'div', null, children );
	return new Proxy(
		{ __esModule: true, ToolsPanel: pass, ToolsPanelItem: pass },
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components/SgsResetPanel', () => {
	const R = require( 'react' );
	return { __esModule: true, default: ( { children } ) => R.createElement( 'div', null, children ) };
} );

const UploadZonePanel = require( '../../src/blocks/form/UploadZonePanel' ).default;
const StepSettingsPanel = require( '../../src/blocks/form/StepSettingsPanel' ).default;
const FieldFocusPanel = require( '../../src/blocks/form/FieldFocusPanel' ).default;
const { OptionCardPanel, OptionBadgeBoxPanel } = require( '../../src/blocks/choice-flow-question/OptionCardPanels' );

/**
 * Render a component and return the SgsBorderControl calls it made.
 *
 * @param {Function} Component The panel.
 * @param {Object}   attributes The block's attributes.
 * @param {Function} setAttributes The setter.
 * @return {Object[]} The props of each SgsBorderControl.
 */
function calls( Component, attributes = {}, setAttributes = () => {} ) {
	global.__borderCalls = [];
	global.IS_REACT_ACT_ENVIRONMENT = true;
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	act( () => {
		root.render( React.createElement( Component, { attributes, setAttributes } ) );
	} );
	act( () => root.unmount() );
	return global.__borderCalls;
}

const stateKeys = ( call ) => call.colourStates.map( ( state ) => state.key );

describe( 'sgs/form upload zone', () => {
	const [ zone, holder ] = calls( UploadZonePanel );

	it( 'the upload zone passes its Hover colour with both gradients, the nine styles and the radius row', () => {
		expect( stateKeys( zone ) ).toEqual( [ 'normal', 'hover' ] );
		expect( zone.colourStates.map( ( s ) => typeof s.onGradientChange ) ).toEqual( [ 'function', 'function' ] );
		expect( zone.styleOptions ).toBe( ALL_BORDER_STYLES );
		expect( typeof zone.onRadiusChange ).toBe( 'function' );
		expect( zone.showColour ).not.toBe( false );
	} );

	it( 'writes each state to its own attribute', () => {
		const set = jest.fn();
		const [ call ] = calls( UploadZonePanel, {}, set );
		call.colourStates[ 1 ].onChange( 'accent' );
		call.colourStates[ 1 ].onGradientChange( 'linear-gradient(red,blue)' );
		expect( set ).toHaveBeenCalledWith( { fileLabelBorderColourHover: 'accent' } );
		expect( set ).toHaveBeenCalledWith( { fileLabelBorderColourHoverGradient: 'linear-gradient(red,blue)' } );
	} );

	it( 'the icon holder corners are a radius-only control', () => {
		expect( holder.showWidth ).toBe( false );
		expect( holder.showColour ).toBe( false );
		expect( typeof holder.onRadiusChange ).toBe( 'function' );
		expect( holder.onWidthChange ).toBeUndefined();
	} );

	it( 'reads a width saved as one length as the same width on every side', () => {
		const [ call ] = calls( UploadZonePanel, { fileLabelBorderWidth: '3px' } );
		expect( call.widthValues ).toEqual( { top: '3px', right: '3px', bottom: '3px', left: '3px' } );
	} );
} );

describe( 'sgs/form buttons row', () => {
	const [ divider, sticky ] = calls( StepSettingsPanel );

	it( 'the divider passes its Hover colour and the nine styles', () => {
		expect( stateKeys( divider ) ).toEqual( [ 'normal', 'hover' ] );
		expect( divider.styleOptions ).toBe( ALL_BORDER_STYLES );
	} );

	it( 'the divider reads a single length as the top edge alone', () => {
		const [ one ] = calls( StepSettingsPanel, { actionsBorderTopWidth: '2px' } );
		expect( one.widthValues ).toEqual( { top: '2px' } );
		const [ boxed ] = calls( StepSettingsPanel, { actionsBorderTopWidth: { top: '2px', bottom: '1px' } } );
		expect( boxed.widthValues ).toEqual( { top: '2px', bottom: '1px' } );
		const [ none ] = calls( StepSettingsPanel, { actionsBorderTopWidth: '' } );
		expect( none.widthValues ).toEqual( {} );
	} );

	it( 'the sticky row line is a colour-only control with a Hover colour', () => {
		expect( sticky.showWidth ).toBe( false );
		expect( stateKeys( sticky ) ).toEqual( [ 'normal', 'hover' ] );
		const set = jest.fn();
		const [ , call ] = calls( StepSettingsPanel, {}, set );
		call.colourStates[ 1 ].onChange( 'accent' );
		expect( set ).toHaveBeenCalledWith( { actionsStickyBorderColourHover: 'accent' } );
	} );
} );

describe( 'sgs/form focus width', () => {
	it( 'is a width-only control', () => {
		const [ call ] = calls( FieldFocusPanel );
		expect( call.showColour ).toBe( false );
		expect( typeof call.onWidthChange ).toBe( 'function' );
		expect( call.onStyleChange ).toBeUndefined();
	} );
} );

describe( 'sgs/choice-flow-question option card and badge', () => {
	it( 'the card passes its nine styles, per-device corners and a width saved as a length', () => {
		const [ card ] = calls( OptionCardPanel, { optionCardBorderWidth: '2px' } );
		expect( card.styleOptions ).toBe( ALL_BORDER_STYLES );
		expect( card.widthValues ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( typeof card.onRadiusChange ).toBe( 'function' );
	} );

	it( 'the badge corners are a radius-only control', () => {
		const [ badge ] = calls( OptionBadgeBoxPanel );
		expect( badge.showWidth ).toBe( false );
		expect( badge.showColour ).toBe( false );
		expect( typeof badge.onRadiusChange ).toBe( 'function' );
	} );
} );
