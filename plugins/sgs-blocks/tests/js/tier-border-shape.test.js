/**
 * The composite border's adapter: the stored `{ desktop|tablet|mobile: { width, style, colour } }` shape is read as the
 * shared border control's values and written back unchanged in shape (`utils/tier-border-shape.js`).
 */
import {
	tierBorderControlValues,
	writeTierBorderMember,
} from '../../src/utils/tier-border-shape';

describe( 'tierBorderControlValues', () => {
	test( 'an empty or foreign value reads as nothing set', () => {
		expect( tierBorderControlValues( undefined ) ).toEqual( { width: {}, style: {}, colour: {} } );
		expect( tierBorderControlValues( 'x' ) ).toEqual( { width: {}, style: {}, colour: {} } );
	} );

	test( 'a device width becomes a four-side box and style and colour stay one value per device', () => {
		const out = tierBorderControlValues( {
			desktop: { width: '2px', style: 'solid', colour: 'primary' },
			mobile: { width: '1px' },
		} );
		expect( out.width.desktop ).toEqual( { top: '2px', right: '2px', bottom: '2px', left: '2px' } );
		expect( out.width.mobile.top ).toBe( '1px' );
		expect( out.width.tablet ).toBeUndefined();
		expect( out.style ).toEqual( { desktop: 'solid' } );
		expect( out.colour ).toEqual( { desktop: 'primary' } );
	} );
} );

describe( 'writeTierBorderMember', () => {
	const box = ( v ) => ( { top: v, right: v, bottom: v, left: v } );

	test( 'a width written for every side is stored as one length on desktop', () => {
		expect( writeTierBorderMember( undefined, 'width', box( '3px' ) ) ).toEqual( {
			desktop: { width: '3px' },
		} );
	} );

	test( 'a tablet width written beside a desktop width keeps both devices and the other members', () => {
		const stored = { desktop: { width: '2px', style: 'dashed', colour: 'accent' } };
		const next = writeTierBorderMember( stored, 'width', { desktop: box( '2px' ), tablet: box( '1px' ) } );
		expect( next ).toEqual( {
			desktop: { width: '2px', style: 'dashed', colour: 'accent' },
			tablet: { width: '1px' },
		} );
	} );

	test( 'when the sides differ the side just changed is the one stored', () => {
		const stored = { desktop: { width: '2px' } };
		const next = writeTierBorderMember( stored, 'width', { top: '2px', right: '2px', bottom: '5px', left: '2px' } );
		expect( next.desktop.width ).toBe( '5px' );
	} );

	test( 'a style string is stored for desktop; clearing a set style stores none', () => {
		expect( writeTierBorderMember( {}, 'style', 'double' ) ).toEqual( { desktop: { style: 'double' } } );
		expect( writeTierBorderMember( { desktop: { width: '1px', style: 'solid' } }, 'style', '' ) ).toEqual( {
			desktop: { width: '1px', style: 'none' },
		} );
	} );

	test( 'clearing the last member of a device drops the device', () => {
		expect( writeTierBorderMember( { desktop: { colour: 'x' } }, 'colour', '' ) ).toEqual( {} );
	} );

	test( 'a colour written for a tablet tier keeps desktop', () => {
		const next = writeTierBorderMember( { desktop: { colour: 'a' } }, 'colour', { desktop: 'a', tablet: 'b' } );
		expect( next ).toEqual( { desktop: { colour: 'a' }, tablet: { colour: 'b' } } );
	} );
} );
