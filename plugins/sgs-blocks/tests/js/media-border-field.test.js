/**
 * `BorderField`, the media panel's one border control: what it hands the shared `SgsBorderControl` and what its callbacks write.
 */
import { ALL_BORDER_STYLES } from '../../src/components/BorderStyleControl';

jest.mock( '../../src/components/SgsBorderControl.js', () => ( {
	__esModule: true,
	default: () => null,
} ) );

import BorderField from '../../src/components/media/panels/BorderField.js';

const row = ( absorbed, adopted = true ) => ( {
	setting: { base: 'BorderWidth', adopted, control: { label: 'Border width' } },
	absorbed,
} );
const ALL = [ 'BorderStyle', 'BorderColour', 'BorderColourGradient', 'BorderColourHover', 'BorderColourHoverGradient', 'Radius' ];

/** Calls the component as a function: it holds no hook, so its element is the control's props. */
const props = ( attributes, absorbed = ALL, setAttributes = jest.fn() ) => {
	const element = BorderField( { row: row( absorbed ), attributes, setAttributes, prefix: 'item', blockSlug: 'gallery' } );
	return { p: element.props, setAttributes };
};

describe( 'BorderField', () => {
	it( 'offers the nine styles, waits for a width, and passes the hover colour and hover gradient', () => {
		const { p } = props( { itemBorderColourHover: '#0f0', itemBorderColourHoverGradient: 'linear-gradient(red,blue)' } );
		expect( p.styleOptions ).toBe( ALL_BORDER_STYLES );
		expect( p.styleOptions ).toHaveLength( 9 );
		expect( p.requireWidth ).toBe( true );
		expect( p.colourHoverValue ).toBe( '#0f0' );
		expect( p.colourHoverGradientValue ).toBe( 'linear-gradient(red,blue)' );
		expect( typeof p.onColourHoverChange ).toBe( 'function' );
		expect( typeof p.onColourHoverGradientChange ).toBe( 'function' );
	} );

	it( 'writes each part to its own attribute', () => {
		const { p, setAttributes } = props( {} );
		p.onWidthChange( { top: 2 } );
		p.onStyleChange( { top: 'dashed' } );
		p.onColourChange( 'primary' );
		p.onColourGradientChange( 'linear-gradient(red,blue)' );
		p.onColourHoverChange( '#0f0' );
		p.onColourHoverGradientChange( undefined );
		expect( setAttributes.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [
			{ itemBorderWidth: { top: 2 } },
			{ itemBorderStyle: { top: 'dashed' } },
			{ itemBorderColour: 'primary' },
			{ itemBorderColourGradient: 'linear-gradient(red,blue)' },
			{ itemBorderColourHover: '#0f0' },
			{ itemBorderColourHoverGradient: '' },
		] );
	} );

	it( 'reads a per-device radius into the control and writes a tier back', () => {
		const attributes = { itemRadius: { desktop: { topLeft: 4 }, tablet: { topLeft: 2 } } };
		const { p, setAttributes } = props( attributes );
		expect( p.radiusValues ).toEqual( { base: { topLeft: 4 }, tablet: { topLeft: 2 }, mobile: {} } );
		p.onRadiusChange( 'mobile', { topLeft: 0 } );
		p.onRadiusChange( 'base', { topLeft: 8 } );
		expect( setAttributes.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [
			{ itemRadius: { desktop: { topLeft: 4 }, tablet: { topLeft: 2 }, mobile: { topLeft: 0 } } },
			{ itemRadius: { desktop: { topLeft: 8 }, tablet: { topLeft: 2 } } },
		] );
	} );

	it( 'reads one corner box as the desktop corners', () => {
		const { p } = props( { itemRadius: { topLeft: 6 } } );
		expect( p.radiusValues.base ).toEqual( { topLeft: 6 } );
	} );

	it( 'leaves out the corners and the hover forms a slot has no row for', () => {
		const { p } = props( {}, [ 'BorderStyle', 'BorderColour', 'BorderColourGradient' ] );
		expect( p.radiusValues ).toBeUndefined();
		expect( p.onRadiusChange ).toBeUndefined();
		expect( p.onColourHoverChange ).toBeUndefined();
		expect( p.onColourHoverGradientChange ).toBeUndefined();
	} );

	it( 'a slot whose attributes are not adopted keeps the names its block stores', () => {
		const element = BorderField( {
			row: row( ALL, false ),
			attributes: { itemBorderWidth: { top: 1 } },
			setAttributes: jest.fn(),
			prefix: 'item',
			blockSlug: 'gallery',
		} );
		expect( element.props.widthValues ).toEqual( { top: 1 } );
	} );
} );
