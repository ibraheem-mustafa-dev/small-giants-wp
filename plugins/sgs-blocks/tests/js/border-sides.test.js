/**
 * The border control's value logic for style, colour and gradient (src/utils/border-sides.js).
 *
 * Stored shapes (the plan's "Target shape"): style and colour are a string (every side, every device), a box
 * {top,right,bottom,left} (desktop) or a tier object {desktop,tablet,mobile} of boxes, and an empty tier takes the one
 * above, as the width does. Gradient is a string or a {desktop,tablet,mobile} object of strings.
 *
 * Guards (each proven able to fail by breaking the rule in turn):
 *   1 a uniform choice is stored as a plain string      -> "a uniform choice stays a string"
 *   2 a per-side choice is stored as a box              -> "one side at desktop makes a box"
 *   3 a tablet edit never rewrites the desktop paint    -> "a tablet edit seeds from desktop and leaves desktop alone"
 *   4 an empty tier inherits the one above              -> "reads follow the width's inheritance"
 *   5 clearing everything stores nothing                -> "clearing every side empties the value"
 */
'use strict';

import {
	borderGradientForTier,
	borderSideValue,
	borderSidedBoxForTier,
	borderSidedIsUniform,
	writeBorderGradient,
	writeBorderSided,
} from '../../src/utils/border-sides';

describe( 'reading a sided value', () => {
	test( 'a string is every side on every device', () => {
		expect( borderSideValue( 'dashed', 'mobile', 'left' ) ).toBe( 'dashed' );
		expect( borderSidedBoxForTier( 'red', 'tablet' ) ).toEqual( {
			top: 'red',
			right: 'red',
			bottom: 'red',
			left: 'red',
		} );
	} );

	test( 'a box is the desktop value and the narrower devices inherit it', () => {
		const box = { top: 'dashed' };
		expect( borderSideValue( box, 'desktop', 'top' ) ).toBe( 'dashed' );
		expect( borderSideValue( box, 'tablet', 'top' ) ).toBe( 'dashed' );
		expect( borderSideValue( box, 'mobile', 'right' ) ).toBe( '' );
	} );

	test( 'reads follow the width\'s inheritance: an empty tier takes the one above', () => {
		const value = {
			desktop: { top: 'solid', right: 'solid', bottom: 'solid', left: 'solid' },
			mobile: { top: 'dotted' },
		};
		expect( borderSideValue( value, 'tablet', 'top' ) ).toBe( 'solid' );
		expect( borderSideValue( value, 'mobile', 'top' ) ).toBe( 'dotted' );
		expect( borderSideValue( value, 'mobile', 'left' ) ).toBe( '' );
	} );

	test( 'a tier may hold a plain string too', () => {
		expect( borderSideValue( { desktop: 'red', tablet: 'blue' }, 'tablet', 'bottom' ) ).toBe( 'blue' );
		expect( borderSideValue( { desktop: 'red', tablet: 'blue' }, 'mobile', 'bottom' ) ).toBe( 'blue' );
	} );

	test( 'the all-sides read is the shared value, or empty when the sides differ', () => {
		expect( borderSideValue( 'red', 'desktop', 'all' ) ).toBe( 'red' );
		expect( borderSideValue( { top: 'red' }, 'desktop', 'all' ) ).toBe( '' );
	} );

	test( 'nothing stored reads empty', () => {
		expect( borderSideValue( undefined, 'desktop', 'top' ) ).toBe( '' );
		expect( borderSideValue( '', 'mobile', 'all' ) ).toBe( '' );
		expect( borderSideValue( {}, 'tablet', 'left' ) ).toBe( '' );
	} );
} );

describe( 'borderSidedIsUniform', () => {
	test.each( [
		[ undefined, true ],
		[ '', true ],
		[ 'solid', true ],
		[ { top: 'a', right: 'a', bottom: 'a', left: 'a' }, true ],
		[ { top: 'a' }, false ],
		[ { desktop: { top: 'a', right: 'a', bottom: 'a', left: 'a' }, tablet: { top: 'b' } }, false ],
		[ { desktop: 'a', tablet: 'b' }, true ],
	] )( '%j -> %s', ( value, expected ) => {
		expect( borderSidedIsUniform( value ) ).toBe( expected );
	} );
} );

describe( 'writing a sided value', () => {
	test( 'a uniform choice stays a string', () => {
		expect( writeBorderSided( '', 'desktop', 'all', 'dashed' ) ).toBe( 'dashed' );
		expect( writeBorderSided( 'solid', 'desktop', 'all', 'dotted' ) ).toBe( 'dotted' );
	} );

	test( 'one side at desktop makes a box', () => {
		expect( writeBorderSided( '', 'desktop', 'top', 'dashed' ) ).toEqual( { top: 'dashed' } );
	} );

	test( 'a string split by one side becomes a box of the string plus the change', () => {
		expect( writeBorderSided( 'solid', 'desktop', 'top', 'dashed' ) ).toEqual( {
			top: 'dashed',
			right: 'solid',
			bottom: 'solid',
			left: 'solid',
		} );
	} );

	test( 'changing the last odd side back collapses to a string again', () => {
		const box = { top: 'dashed', right: 'solid', bottom: 'solid', left: 'solid' };
		expect( writeBorderSided( box, 'desktop', 'top', 'solid' ) ).toBe( 'solid' );
	} );

	test( 'a tablet edit seeds from desktop and leaves desktop alone', () => {
		const out = writeBorderSided( 'solid', 'tablet', 'top', 'dashed' );
		expect( out ).toEqual( {
			desktop: { top: 'solid', right: 'solid', bottom: 'solid', left: 'solid' },
			tablet: { top: 'dashed', right: 'solid', bottom: 'solid', left: 'solid' },
		} );
		expect( borderSideValue( out, 'desktop', 'top' ) ).toBe( 'solid' );
		expect( borderSideValue( out, 'mobile', 'top' ) ).toBe( 'dashed' );
	} );

	test( 'a linked tablet edit writes all four sides of the tablet', () => {
		const out = writeBorderSided( 'red', 'tablet', 'all', 'blue' );
		expect( out.tablet ).toEqual( { top: 'blue', right: 'blue', bottom: 'blue', left: 'blue' } );
		expect( borderSideValue( out, 'desktop', 'all' ) ).toBe( 'red' );
	} );

	test( 'a desktop edit on a tier object keeps the other tiers', () => {
		const value = {
			desktop: { top: 'a', right: 'a', bottom: 'a', left: 'a' },
			tablet: { top: 'b', right: 'b', bottom: 'b', left: 'b' },
		};
		const out = writeBorderSided( value, 'desktop', 'all', 'c' );
		expect( out.tablet ).toEqual( value.tablet );
		expect( out.desktop ).toEqual( { top: 'c', right: 'c', bottom: 'c', left: 'c' } );
	} );

	test( 'clearing the tablet tier collapses back to the desktop value', () => {
		const value = writeBorderSided( 'solid', 'tablet', 'all', 'dashed' );
		expect( writeBorderSided( value, 'tablet', 'all', '' ) ).toBe( 'solid' );
	} );

	test( 'clearing every side empties the value', () => {
		expect( writeBorderSided( 'solid', 'desktop', 'all', '' ) ).toBe( '' );
		expect( writeBorderSided( { top: 'solid' }, 'desktop', 'top', '' ) ).toBe( '' );
	} );

	test( 'a box never stores an empty side', () => {
		const out = writeBorderSided( '', 'desktop', 'left', 'dotted' );
		expect( Object.keys( out ) ).toEqual( [ 'left' ] );
	} );
} );

describe( 'gradient per device', () => {
	const G1 = 'linear-gradient(red, blue)';
	const G2 = 'linear-gradient(green, black)';

	test( 'a string is every device', () => {
		expect( borderGradientForTier( G1, 'mobile' ) ).toBe( G1 );
	} );

	test( 'a tier object inherits the device above', () => {
		expect( borderGradientForTier( { desktop: G1, mobile: G2 }, 'tablet' ) ).toBe( G1 );
		expect( borderGradientForTier( { desktop: G1, mobile: G2 }, 'mobile' ) ).toBe( G2 );
	} );

	test( 'a desktop write stays a string', () => {
		expect( writeBorderGradient( '', 'desktop', G1 ) ).toBe( G1 );
	} );

	test( 'a tablet write makes a tier object and keeps desktop', () => {
		expect( writeBorderGradient( G1, 'tablet', G2 ) ).toEqual( { desktop: G1, tablet: G2 } );
	} );

	test( 'clearing the tablet collapses to a string; clearing all stores nothing', () => {
		expect( writeBorderGradient( { desktop: G1, tablet: G2 }, 'tablet', '' ) ).toBe( G1 );
		expect( writeBorderGradient( G1, 'desktop', '' ) ).toBe( '' );
	} );
} );
