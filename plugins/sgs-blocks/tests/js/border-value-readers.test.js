/**
 * The readers the editor previews share for a border setting held as one value, per side or per device.
 */
'use strict';

const {
	borderPropertyList,
	borderFirstValue,
} = require( '../../src/utils/border-sides' );
const {
	borderBoxPreview,
	borderWidthBoxForTier,
} = require( '../../src/utils/border-style' );
const { borderRadiusLonghands } = require( '../../src/utils/radius-preview' );

const same = ( value ) => value;
const DEVICES = { desktop: 'one', tablet: 'two', mobile: { top: 'three' } };

describe( 'border value readers', () => {
	test( 'borderPropertyList gives one value, or one per side', () => {
		expect( borderPropertyList( 'one', 'mobile', same ) ).toBe( 'one' );
		expect( borderPropertyList( DEVICES, 'desktop', same ) ).toBe( 'one' );
		expect( borderPropertyList( DEVICES, 'tablet', same ) ).toBe( 'two' );
		expect( borderPropertyList( DEVICES, 'mobile', same ) ).toBe( 'three two two two' );
		expect( borderPropertyList( { top: 'one' }, 'desktop', same ) ).toBe(
			'one currentColor currentColor currentColor'
		);
		expect( borderPropertyList( { top: 'one' }, 'desktop', same, 'solid' ) ).toBe( 'one solid solid solid' );
		expect( borderPropertyList( undefined, 'desktop', same ) ).toBe( '' );
	} );

	test( 'borderFirstValue gives the wanted side, else the first side set', () => {
		expect( borderFirstValue( 'one', 'desktop' ) ).toBe( 'one' );
		expect( borderFirstValue( { bottom: 'two' }, 'desktop' ) ).toBe( 'two' );
		expect( borderFirstValue( { bottom: 'two' }, 'desktop', 'top' ) ).toBe( '' );
		expect( borderFirstValue( DEVICES, 'mobile', 'top' ) ).toBe( 'three' );
	} );

	test( 'a width held as one length per device is a box on every side', () => {
		const width = { desktop: '1px', tablet: '2px' };
		const box = ( v ) => ( { top: v, right: v, bottom: v, left: v } );
		expect( borderWidthBoxForTier( width, 'desktop' ) ).toEqual( box( '1px' ) );
		expect( borderWidthBoxForTier( width, 'mobile' ) ).toEqual( box( '2px' ) );
		expect( borderBoxPreview( width, { desktop: 'dashed', tablet: { top: 'dotted' } }, 'tablet' ) ).toEqual( {
			borderStyle: 'dotted dashed dashed dashed',
			borderWidth: '2px 2px 2px 2px',
		} );
		expect( borderBoxPreview( width, { desktop: 'none' }, 'desktop' ) ).toEqual( {} );
	} );

	test( 'a radius held as one length per device rounds every corner', () => {
		expect( Object.values( borderRadiusLonghands( { desktop: '1px', mobile: '3px' }, 'mobile' ) ) ).toEqual(
			Array( 4 ).fill( '3px' )
		);
	} );
} );
