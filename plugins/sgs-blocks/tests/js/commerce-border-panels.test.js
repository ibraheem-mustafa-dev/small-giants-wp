/**
 * The border panels of the free-delivery bar, gift order, product search, option picker and buy box: every border is one
 * SgsBorderControl that passes the group's Hover colour (where the group has one), the nine styles and the radius row.
 *
 * Each panel is rendered for real (react-dom into jsdom) with SgsBorderControl replaced by a stand-in that records the props it
 * receives, so the test reads what a call site passes (the control's own rendering is covered by sgs-border-control-rows.test.js).
 * The row-level `showWidth` prop (a radius-only or colour-only SgsBorderControl) is part of the shared control and is not rendered
 * here.
 *
 * Negative control (run, then restored): deleting the sticker's `hover:` name from its borderColourStates() call fails "the photo
 * sticker is one control".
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
	const R = require( 'react' );
	return new Proxy(
		{
			__esModule: true,
			SgsBorderControl: ( props ) => {
				global.__borderCalls.push( props );
				return null;
			},
			ResponsiveOverride: ( { children } ) => R.createElement( 'div', null, children( { ownValue: '', effectiveValue: '', setOwnValue: () => {} } ) ),
		},
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components/primitives', () => {
	const R = require( 'react' );
	const holder = ( { children } ) => R.createElement( 'div', null, children );
	return {
		__esModule: true,
		ToggleGroupControl: () => null,
		ToggleGroupControlOption: () => null,
		NumberControl: () => null,
		ToolsPanel: holder,
		ToolsPanelItem: holder,
	};
} );
jest.mock( '../../src/components/SgsResetPanel', () => {
	const R = require( 'react' );
	return {
		__esModule: true,
		default: ( { children } ) => R.createElement( 'div', null, children ),
		SgsResetItem: ( { children } ) => R.createElement( 'div', null, children ),
	};
} );
jest.mock( '../../src/components/SgsFreeTextField', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '@wordpress/api-fetch', () => ( { __esModule: true, default: () => new Promise( () => {} ) } ) );

const BuyboxStickerPanels = require( '../../src/blocks/buybox/inspector-sticker' ).BuyboxStickerPanels;
const BuyboxExtraSettingsPanels3 = require( '../../src/blocks/buybox/inspector-extra-4' ).BuyboxExtraSettingsPanels3;
const BuyboxExtraPanels = require( '../../src/blocks/buybox/inspector-extra' ).BuyboxExtraPanels;
const ConfiguratorPanel = require( '../../src/blocks/buybox/ConfiguratorPanel' ).default;
const { configuratorColourRows } = require( '../../src/blocks/buybox/ConfiguratorPanel' );
const { getBuyboxExtraColourRows } = require( '../../src/blocks/buybox/inspector-extra' );
const LookPanels = require( '../../src/blocks/gift-order/LookPanels' ).default;
const FreeDeliveryBarEdit = require( '../../src/blocks/free-delivery-bar/edit' ).default;
const ProductSearchEdit = require( '../../src/blocks/product-search/edit' ).default;
const OptionPickerEdit = require( '../../src/blocks/option-picker/edit' ).default;
const { pillBorderVars } = require( '../../src/blocks/option-picker/pill-border-preview' );
const { borderRadiusDecls, borderWidthDecls } = require( '../../src/blocks/buybox/border-mock' );

const BUYBOX = require( '../../src/blocks/buybox/block.json' ).attributes;
const GIFT = require( '../../src/blocks/gift-order/block.json' ).attributes;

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
const states = ( call ) => call.colourStates.map( ( s ) => s.key );
const radiusOnly = ( call ) => false === call.showWidth && false === call.showColour;

describe( 'buy box border panels', () => {
	test( 'the photo sticker is one control: width, nine styles, Normal and Hover, and the corner row', () => {
		const written = [];
		const [ call ] = calls( BuyboxStickerPanels, {
			attributes: { galleryStickerText: 'New', galleryStickerShape: 'rounded', galleryStickerRadius: '6px', galleryStickerBorderColourHover: 'x' },
			setAttributes: ( patch ) => written.push( patch ),
		} );
		expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( states( call ) ).toEqual( [ 'normal', 'hover' ] );
		expect( call.radiusValues.base ).toBe( '6px' );
		expect( call.disabledRows ).toEqual( {} );
		call.colourStates[ 1 ].onChange( 'y' );
		call.onRadiusChange( 'tablet', { topLeft: '2px' } );
		expect( written ).toEqual( [
			{ galleryStickerBorderColourHover: 'y' },
			{ galleryStickerRadius: { desktop: '6px', tablet: { topLeft: '2px' } } },
		] );
	} );

	test( 'the photo tag is a second border control that reads and writes the galleryTag settings only', () => {
		const written = [];
		const [ , tag ] = calls( BuyboxStickerPanels, {
			attributes: { galleryStickerText: 'New', galleryTagText: 'baked with love', galleryTagShape: 'rounded', galleryTagRadius: '9px', galleryTagBorderColourHover: 'x' },
			setAttributes: ( patch ) => written.push( patch ),
		} );
		expect( tag.radiusValues.base ).toBe( '9px' );
		tag.colourStates[ 1 ].onChange( 'y' );
		tag.onRadiusChange( 'tablet', { topLeft: '2px' } );
		expect( written ).toEqual( [
			{ galleryTagBorderColourHover: 'y' },
			{ galleryTagRadius: { desktop: '9px', tablet: { topLeft: '2px' } } },
		] );
		Object.keys( BUYBOX ).filter( ( n ) => n.startsWith( 'galleryTag' ) ).forEach( ( n ) => expect( BUYBOX[ 'gallerySticker' + n.slice( 10 ) ] ).toBeDefined() );
	} );

	test( 'the pill and tag sticker shapes grey the corner row out', () => {
		[ 'pill', 'tag' ].forEach( ( shape ) => {
			const [ call ] = calls( BuyboxStickerPanels, { attributes: { galleryStickerText: 'New', galleryStickerShape: shape }, setAttributes: noop } );
			expect( call.disabledRows.radius ).toEqual( expect.any( String ) );
		} );
	} );

	test( 'the option border is one control with a Hover colour, and the RRP pill corners are a radius-only control', () => {
		const [ pill, rrp ] = calls( BuyboxExtraSettingsPanels3, {
			attributes: { buyboxLayout: 'configurator', pickerPillBorderWidth: '2px', rrpPillRadius: '4px' },
			setAttributes: noop,
		} );
		expect( pill.widthValues ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( pill.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( states( pill ) ).toEqual( [ 'normal', 'hover' ] );
		expect( pill.disabledRows ).toEqual( {} );
		expect( radiusOnly( rrp ) ).toBe( true );
		expect( rrp.radiusValues.base ).toBe( '4px' );
		const [ off ] = calls( BuyboxExtraSettingsPanels3, { attributes: { buyboxLayout: 'standard' }, setAttributes: noop } );
		expect( off.disabledRows.colour ).toEqual( expect.any( String ) );
	} );

	test( 'the sticky bar border is a colour-only control with a Hover colour', () => {
		const out = calls( BuyboxExtraPanels, { attributes: {}, setAttributes: noop } );
		const bar = out.find( ( c ) => c.colourStates && c.colourStates[ 0 ].label && false === c.showWidth );
		expect( bar ).toBeDefined();
		expect( states( bar ) ).toEqual( [ 'normal', 'hover' ] );
		expect( bar.styleOptions ).toEqual( ALL_BORDER_STYLES );
	} );

	test( 'the Pick a set panel: corner-only pills, and one picker box control with width, Hover and corners', () => {
		const out = calls( ConfiguratorPanel, {
			attributes: { buyboxLayout: 'configurator', pickerBoxBorderWidth: '3px', pickOptionRadius: '5px', pickPricedRadius: '6px' },
			setAttributes: noop,
		} );
		const corners = out.filter( radiusOnly );
		expect( corners.map( ( c ) => c.radiusValues.base ) ).toEqual( [ '5px', '6px' ] );
		const box = out.find( ( c ) => ! radiusOnly( c ) );
		expect( box.widthValues ).toEqual( { top: '3px', right: '3px', bottom: '3px', left: '3px' } );
		expect( states( box ) ).toEqual( [ 'normal', 'hover' ] );
		expect( box.styleOptions ).toEqual( ALL_BORDER_STYLES );
		expect( typeof box.onRadiusChange ).toBe( 'function' );
	} );

	test( 'the border colours that moved into a border control are no longer colour-panel rows', () => {
		const keys = [
			...configuratorColourRows( { attributes: { buyboxLayout: 'configurator' }, setAttributes: noop } ),
			...getBuyboxExtraColourRows( { attributes: {}, setAttributes: noop } ),
		]
			.filter( Boolean )
			.map( ( row ) => row.key );
		[ 'pickerBoxBorder', 'pickerPillBorder', 'sticky-bar-border' ].forEach( ( key ) => expect( keys ).not.toContain( key ) );
	} );

	test( 'every Hover attribute a panel writes is declared by the block', () => {
		[ 'borderColourHover', 'borderColourHoverGradient', 'galleryStickerBorderColourHover', 'pickerBoxBorderColourHover', 'pickerPillBorderColourHover', 'stickyBarBorderColourHover' ].forEach( ( name ) => expect( BUYBOX ).toHaveProperty( name ) );
	} );
} );

describe( 'gift order border panels', () => {
	test( 'the panel, tile and field borders each pass the Hover colour, the nine styles and the corner row', () => {
		const out = calls( LookPanels, { attributes: {}, setAttributes: noop } ).filter( ( c ) => c.colourStates );
		expect( out.length ).toBeGreaterThanOrEqual( 3 );
		out.forEach( ( call ) => {
			expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES );
			expect( states( call ) ).toEqual( [ 'normal', 'hover' ] );
			expect( typeof call.onRadiusChange ).toBe( 'function' );
		} );
		[ 'giftPanelBorderColourHover', 'giftTileBorderColourHover', 'fieldBorderColourHover' ].forEach( ( name ) => expect( GIFT ).toHaveProperty( name ) );
	} );
} );

describe( 'free-delivery bar, product search and option picker border panels', () => {
	// The attributes as the editor hands them over: each declared default.
	const defaults = ( slug ) =>
		Object.fromEntries(
			Object.entries( require( `../../src/blocks/${ slug }/block.json` ).attributes )
				.filter( ( [ , def ] ) => 'default' in def )
				.map( ( [ name, def ] ) => [ name, def.default ] )
		);
	const propsFor = ( slug ) => ( { attributes: defaults( slug ), setAttributes: noop, clientId: 'x' } );

	test( 'every border control passes the nine styles and a Hover colour on a group that has one', () => {
		[
			[ FreeDeliveryBarEdit, 'free-delivery-bar' ],
			[ ProductSearchEdit, 'product-search' ],
			[ OptionPickerEdit, 'option-picker' ],
		].forEach( ( [ Edit, slug ] ) => {
			const out = calls( Edit, propsFor( slug ) );
			expect( out.length ).toBeGreaterThan( 0 );
			// A call that edits the border style offers the nine; a colour-only or corner-only call edits none.
			out.filter( ( call ) => call.onStyleChange ).forEach( ( call ) => expect( call.styleOptions ).toEqual( ALL_BORDER_STYLES ) );
		} );
	} );

	test( 'the bar corners, the input border and the chosen pill are folded into border controls', () => {
		const bar = calls( FreeDeliveryBarEdit, propsFor( 'free-delivery-bar' ) );
		expect( bar.every( ( c ) => typeof c.onRadiusChange === 'function' ) ).toBe( true );
		expect( bar.every( ( c ) => states( c ).includes( 'hover' ) ) ).toBe( true );
		const search = calls( ProductSearchEdit, propsFor( 'product-search' ) );
		expect( search.some( ( c ) => false === c.showWidth && states( c ).includes( 'hover' ) ) ).toBe( true );
		const picker = calls( OptionPickerEdit, propsFor( 'option-picker' ) );
		expect( picker.some( ( c ) => false === c.showWidth && typeof c.onRadiusChange === 'function' ) ).toBe( true );
		expect( picker.filter( ( c ) => states( c ).includes( 'hover' ) ).length ).toBeGreaterThanOrEqual( 2 );
	} );
} );

describe( 'the option pill canvas preview', () => {
	test( 'a width saved as one length, a box or per device is the border-width the stylesheet reads', () => {
		expect( pillBorderVars( { pillBorderWidth: '3px' } ) ).toEqual( { '--sgs-op-border-width': '3px' } );
		expect( pillBorderVars( { pillBorderWidth: { top: '4px', right: '4px', bottom: '1px', left: '4px' } } ) ).toEqual( { '--sgs-op-border-width': '4px 4px 1px 4px' } );
		const tiered = { desktop: { top: '3px', right: '3px', bottom: '3px', left: '3px' }, tablet: { top: '2px', right: '2px', bottom: '2px', left: '2px' } };
		expect( pillBorderVars( { pillBorderWidth: tiered }, 'desktop' )[ '--sgs-op-border-width' ] ).toBe( '3px' );
		expect( pillBorderVars( { pillBorderWidth: tiered }, 'tablet' )[ '--sgs-op-border-width' ] ).toBe( '2px' );
		expect( pillBorderVars( {} ) ).toEqual( {} );
	} );

	test( 'the chosen pill takes the resting pill corners it does not set, and its own where it does', () => {
		const vars = pillBorderVars( { pillBorderRadius: '9px', pillSelectedBorderRadius: { desktop: { topLeft: '1px' } } } );
		expect( vars[ '--sgs-op-pill-radius' ] ).toBe( '9px' );
		expect( vars[ '--sgs-op-sel-pill-radius' ] ).toBe( '1px 9px 9px 9px' );
		expect( pillBorderVars( { pillSelectedBorderRadius: '4px' } ) ).toEqual( { '--sgs-op-sel-pill-radius': '4px' } );
	} );
} );

describe( 'the buy box canvas preview', () => {
	test( 'corners are the corners a setting names at the previewed device, and a width is a width with a style', () => {
		expect( borderRadiusDecls( '5px', 'desktop' ) ).toEqual( [
			'border-top-left-radius:5px',
			'border-top-right-radius:5px',
			'border-bottom-right-radius:5px',
			'border-bottom-left-radius:5px',
		] );
		const tiered = { desktop: { topLeft: '8px' }, tablet: { topLeft: '4px' } };
		expect( borderRadiusDecls( tiered, 'desktop' ) ).toEqual( [ 'border-top-left-radius:8px' ] );
		expect( borderRadiusDecls( tiered, 'tablet' ) ).toEqual( [ 'border-top-left-radius:4px' ] );
		expect( borderRadiusDecls( undefined, 'desktop' ) ).toEqual( [] );
		expect( borderWidthDecls( '2px', 'desktop' ) ).toEqual( [ 'border-width:2px', 'border-style:solid' ] );
		expect( borderWidthDecls( '', 'desktop' ) ).toEqual( [] );
	} );
} );
