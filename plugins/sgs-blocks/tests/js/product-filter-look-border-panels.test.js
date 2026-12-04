/**
 * The product filter look's border panels: the chips' width and corner radius, the count pill's corner radius and the sort
 * select's width, colour (with its Hover colour) and corner radius are each one SgsBorderControl, and the editor preview reads
 * a width or corner saved as a length, a box or a tier object.
 *
 * The extension registers its editor filters when the module loads; the test applies the real `editor.BlockEdit` filter chain,
 * renders the block's inspector for real (react-dom into jsdom) and records the props SgsBorderControl receives.
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

jest.mock( '@wordpress/block-editor', () => {
	const R = require( 'react' );
	return {
		__esModule: true,
		InspectorControls: ( { children } ) => R.createElement( 'div', null, children ),
		useSettings: () => [ [] ],
	};
} );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	return new Proxy(
		{ __esModule: true, PanelBody: ( { children } ) => R.createElement( 'section', null, children ) },
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );

jest.mock( '../../src/components/SgsBorderControl', () => ( {
	__esModule: true,
	default: ( props ) => {
		global.__borderCalls.push( props );
		return null;
	},
} ) );
jest.mock( '../../src/components/SgsLengthControl', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/SgsBoxControl', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/ShadowControl', () => ( { __esModule: true, default: () => null } ) );
jest.mock( '../../src/components/DesignTokenPicker', () => ( {
	__esModule: true,
	default: () => null,
	resolveColourToken: ( raw ) => raw,
} ) );
jest.mock( '../../src/utils', () => ( {
	__esModule: true,
	resolveShadowPreviewComposed: () => '',
	usePreviewTier: () => 'desktop',
} ) );
jest.mock( '../../src/utils/presetSettings', () => ( { __esModule: true, flattenPresetSetting: () => [] } ) );
jest.mock( '../../src/blocks/extensions/product-filter-look.scss', () => ( {} ), { virtual: true } );

const { applyFilters } = require( '@wordpress/hooks' );
require( '../../src/blocks/extensions/product-filter-look' );

const CHIPS = 'woocommerce/product-filter-chips';
const SORT = 'woocommerce/catalog-sorting';

function inspect( name, attributes, setAttributes = () => {} ) {
	global.__borderCalls = [];
	const BlockEdit = applyFilters( 'editor.BlockEdit', () => null );
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	global.IS_REACT_ACT_ENVIRONMENT = true;
	act( () => root.render( <BlockEdit name={ name } attributes={ attributes } setAttributes={ setAttributes } isSelected clientId="c1" /> ) );
	const calls = global.__borderCalls;
	act( () => root.unmount() );
	return calls;
}

describe( 'product filter look border panels', () => {
	it( 'the chips edit width and corner radius in one control, with no colour row', () => {
		const setAttributes = jest.fn();
		const calls = inspect( CHIPS, { sgsChipBorderWidth: '2px', sgsChipRadius: '12px', sgsChipCountPill: true }, setAttributes );
		const chip = calls.find( ( c ) => false === c.showColour && undefined === c.showWidth );
		expect( chip.widthValues ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( chip.radiusValues.base ).toBe( '12px' );
		chip.onWidthChange( { top: '1px', right: '1px', bottom: '1px', left: '1px' } );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsChipBorderWidth: { top: '1px', right: '1px', bottom: '1px', left: '1px' } } );
		chip.onRadiusChange( 'mobile', { topLeft: '2px' } );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsChipRadius: { desktop: '12px', mobile: { topLeft: '2px' } } } );
	} );

	it( 'the count pill edits only its corner radius', () => {
		const calls = inspect( CHIPS, { sgsChipCountPill: true, sgsChipCountRadius: '6px' } );
		const pill = calls.find( ( c ) => false === c.showWidth );
		expect( pill.showColour ).toBe( false );
		expect( pill.radiusValues.base ).toBe( '6px' );
	} );

	it( 'the sort select passes its Hover border colour, width and corner radius', () => {
		const setAttributes = jest.fn();
		const [ sort ] = inspect( SORT, { sgsSortBorderWidth: '2px', sgsSortHoverBorderColour: 'accent', sgsSortBorderRadius: '999px' }, setAttributes );
		expect( sort.colourStates.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( sort.colourStates[ 1 ].value ).toBe( 'accent' );
		sort.colourStates[ 0 ].onChange( 'primary' );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsSortBorderColour: 'primary' } );
		expect( sort.widthValues.left ).toBe( '2px' );
		expect( sort.radiusValues.base ).toBe( '999px' );
	} );
} );
