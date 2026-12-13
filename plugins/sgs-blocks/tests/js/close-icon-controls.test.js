/**
 * The shared close-button controls (src/components/CloseIconControls.js): each surface that paints a close icon draws the same
 * three fields and writes the attribute names its own block.json declares. The fields are replaced by stand-ins that record the
 * props they receive, so the test reads what a call site passes and what an edit writes.
 *
 * The matching CSS side (the same saved value prints the same rules before and after) is tests/php/CloseStandardGoldenTest.php.
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

jest.mock( '../../src/components/ResponsiveLengthControl', () => ( {
	__esModule: true,
	default: ( props ) => {
		global.__closeCalls.push( { kind: 'size', props } );
		return null;
	},
} ) );
jest.mock( '../../src/components/SgsLengthControl', () => ( {
	__esModule: true,
	default: ( props ) => {
		global.__closeCalls.push( { kind: 'length', props } );
		return null;
	},
} ) );

const CloseIconControls = require( '../../src/components/CloseIconControls' ).default;
const cartAttrs = require( '../../src/blocks/cart/block.json' ).attributes;
const drawerAttrs = require( '../../src/blocks/nav-drawer/block.json' ).attributes;

function render( props ) {
	global.__closeCalls = [];
	const root = createRoot( document.createElement( 'div' ) );
	act( () => {
		root.render( React.createElement( CloseIconControls, props ) );
	} );
	act( () => root.unmount() );
	return global.__closeCalls;
}

describe( 'CloseIconControls', () => {
	test( 'the standard set is a size, a line thickness and no tap area unless asked', () => {
		const calls = render( { attributes: {}, setAttributes: () => {} } );
		expect( calls.map( ( c ) => c.kind ) ).toEqual( [ 'size', 'length' ] );
	} );

	test( 'with the tap area on, three fields are drawn and each edit writes the standard attribute it names', () => {
		const written = [];
		const calls = render( {
			attributes: { closeIconSize: { desktop: '20px' }, closeIconStrokeWidth: '3px', closeSize: '48px' },
			setAttributes: ( patch ) => written.push( patch ),
			showTapSize: true,
		} );
		expect( calls.map( ( c ) => c.kind ) ).toEqual( [ 'size', 'length', 'length' ] );
		expect( calls[ 0 ].props.value ).toEqual( { desktop: '20px' } );
		expect( calls[ 1 ].props.value ).toBe( '3px' );
		expect( calls[ 2 ].props.value ).toBe( '48px' );
		calls[ 0 ].props.onChange( { desktop: '22px' } );
		calls[ 1 ].props.onChange( '' );
		calls[ 2 ].props.onChange( undefined );
		expect( written ).toEqual( [
			{ closeIconSize: { desktop: '22px' } },
			{ closeIconStrokeWidth: '' },
			{ closeSize: '' },
		] );
	} );

	test( 'a block with its own names gets them written, and the placeholders it passes are shown', () => {
		const written = [];
		const calls = render( {
			attributes: {},
			setAttributes: ( patch ) => written.push( patch ),
			names: { size: 'x1', stroke: 'x2', tap: 'x3' },
			showTapSize: true,
			placeholders: { size: '24px', stroke: '2px', tap: '44px' },
		} );
		calls.forEach( ( c ) => c.props.onChange( c.kind === 'size' ? { desktop: '1px' } : '1px' ) );
		expect( written.map( ( w ) => Object.keys( w )[ 0 ] ) ).toEqual( [ 'x1', 'x2', 'x3' ] );
		expect( calls.map( ( c ) => c.props.placeholder ) ).toEqual( [ '24px', '2px', '44px' ] );
	} );
} );

describe( 'the blocks that use the standard names declare them', () => {
	test.each( [ 'closeIconSize', 'closeIconStrokeWidth', 'closeSize' ] )( 'sgs/cart and sgs/nav-drawer both declare %s', ( name ) => {
		expect( cartAttrs ).toHaveProperty( name );
		expect( drawerAttrs ).toHaveProperty( name );
	} );

	test( 'the cart no longer declares its old panelClose names', () => {
		[ 'panelCloseSize', 'panelCloseStrokeWidth', 'panelCloseTapSize' ].forEach( ( old ) => expect( cartAttrs ).not.toHaveProperty( old ) );
	} );

	test( 'the tap area is one length string in both blocks', () => {
		expect( cartAttrs.closeSize.type ).toBe( 'string' );
		expect( drawerAttrs.closeSize.type ).toBe( 'string' );
	} );
} );
