/**
 * The editor preview of a border whose style and colour are per side or per device (src/utils/border-preview.js).
 * It paints what includes/helpers-border-style.php paints for each stored shape; a plain string paints exactly as before.
 *
 * Guards (each proven able to fail by breaking the rule in turn):
 *   1 a uniform string paints the shorthand                      -> "a uniform string paints the shorthand"
 *   2 a per-side style paints the longhands                      -> "a per-side style paints each side"
 *   3 a tier object paints the previewed device's value          -> "the previewed device picks its tier"
 *   4 a per-side colour paints each side                         -> "a per-side colour paints each side"
 *   5 a tiered gradient follows the device                       -> "the gradient follows the previewed device"
 */
'use strict';

import { sgsBorderPreview } from '../../src/utils/border-preview';

const W = { top: '5px', right: '0', bottom: '0', left: '0' };
const ALL = ( v ) => ( { top: v, right: v, bottom: v, left: v } );

describe( 'sgsBorderPreview with sided values', () => {
	test( 'a uniform string paints the shorthand', () => {
		expect( sgsBorderPreview( { widthValues: W, styleValue: 'dashed', colourValue: '#f00' } ) ).toEqual( {
			borderStyle: 'dashed',
			borderWidth: '5px 0 0 0',
			borderColor: '#f00',
		} );
	} );

	test( 'a box with the same value on every side paints the shorthand', () => {
		expect( sgsBorderPreview( { widthValues: W, styleValue: ALL( 'dotted' ) } ) ).toEqual( {
			borderStyle: 'dotted',
			borderWidth: '5px 0 0 0',
		} );
	} );

	test( 'a per-side style paints each side', () => {
		const out = sgsBorderPreview( { widthValues: W, styleValue: { top: 'dashed' } } );
		expect( out ).toEqual( {
			borderWidth: '5px 0 0 0',
			borderTopStyle: 'dashed',
			borderRightStyle: 'solid',
			borderBottomStyle: 'solid',
			borderLeftStyle: 'solid',
		} );
		expect( out.borderStyle ).toBeUndefined();
	} );

	test( 'a per-side style of none on every side paints nothing', () => {
		expect( sgsBorderPreview( { widthValues: W, styleValue: ALL( 'none' ) } ) ).toEqual( {} );
	} );

	test( 'the previewed device picks its tier', () => {
		const styleValue = {
			desktop: ALL( 'solid' ),
			tablet: { top: 'dashed', right: 'solid', bottom: 'solid', left: 'solid' },
		};
		expect( sgsBorderPreview( { widthValues: W, styleValue }, 'desktop' ).borderStyle ).toBe( 'solid' );
		expect( sgsBorderPreview( { widthValues: W, styleValue }, 'tablet' ).borderTopStyle ).toBe( 'dashed' );
		expect( sgsBorderPreview( { widthValues: W, styleValue }, 'mobile' ).borderTopStyle ).toBe( 'dashed' );
	} );

	test( 'a per-side colour paints each side that has one', () => {
		const out = sgsBorderPreview( {
			widthValues: W,
			styleValue: 'solid',
			colourValue: { top: '#f00', bottom: '#00f' },
		} );
		expect( out.borderTopColor ).toBe( '#f00' );
		expect( out.borderBottomColor ).toBe( '#00f' );
		expect( out.borderRightColor ).toBeUndefined();
		expect( out.borderColor ).toBeUndefined();
	} );

	test( 'a tiered colour follows the previewed device', () => {
		const colourValue = { desktop: '#f00', tablet: '#0f0' };
		expect( sgsBorderPreview( { widthValues: W, colourValue }, 'desktop' ).borderColor ).toBe( '#f00' );
		expect( sgsBorderPreview( { widthValues: W, colourValue }, 'mobile' ).borderColor ).toBe( '#0f0' );
	} );

	test( 'the gradient follows the previewed device', () => {
		const colourGradientValue = {
			desktop: 'linear-gradient(red, blue)',
			mobile: 'linear-gradient(green, black)',
		};
		expect( sgsBorderPreview( { widthValues: W, colourGradientValue }, 'desktop' ).borderImage ).toBe(
			'linear-gradient(red, blue) 1'
		);
		expect( sgsBorderPreview( { widthValues: W, colourGradientValue }, 'tablet' ).borderImage ).toBe(
			'linear-gradient(red, blue) 1'
		);
		expect( sgsBorderPreview( { widthValues: W, colourGradientValue }, 'mobile' ).borderImage ).toBe(
			'linear-gradient(green, black) 1'
		);
	} );

	test( 'on an element that already paints a border, a per-side style overrides only the sides it names', () => {
		const out = sgsBorderPreview(
			{ styleValue: { top: 'dashed' }, colourValue: { top: '#f00' } },
			'desktop',
			[],
			{ defaultBorder: true }
		);
		expect( out ).toEqual( { borderTopStyle: 'dashed', borderTopColor: '#f00' } );
	} );

	test( 'a per-side colour keeps the fallback off when a side names one', () => {
		const out = sgsBorderPreview(
			{ widthValues: W, colourValue: { top: '#f00' } },
			'desktop',
			[],
			{ fallbackColour: 'var(--x)' }
		);
		expect( out.borderColor ).toBeUndefined();
		expect( out.borderTopColor ).toBe( '#f00' );
	} );

	test( 'a side missing from a tablet style box takes that side from desktop', () => {
		const styleValue = {
			desktop: ALL( 'dotted' ),
			tablet: { top: 'dashed' },
		};
		const out = sgsBorderPreview( { widthValues: W, styleValue }, 'tablet' );
		expect( out.borderTopStyle ).toBe( 'dashed' );
		expect( out.borderRightStyle ).toBe( 'dotted' );
		expect( out.borderLeftStyle ).toBe( 'dotted' );
	} );

	test( 'a side missing from a tablet colour box takes that side from desktop', () => {
		const colourValue = { desktop: ALL( '#f00' ), tablet: { top: '#0f0' } };
		const out = sgsBorderPreview( { widthValues: W, colourValue }, 'tablet' );
		expect( out.borderTopColor ).toBe( '#0f0' );
		expect( out.borderBottomColor ).toBe( '#f00' );
	} );

	test( 'a side missing from a tablet width box takes that side from desktop', () => {
		const widthValues = {
			desktop: { top: '5px', right: '1px', bottom: '1px', left: '1px' },
			tablet: { top: '9px' },
		};
		expect( sgsBorderPreview( { widthValues }, 'tablet' ).borderWidth ).toBe( '9px 1px 1px 1px' );
		expect( sgsBorderPreview( { widthValues }, 'desktop' ).borderWidth ).toBe( '5px 1px 1px 1px' );
	} );

	test( 'a flat colour at a device with no gradient there turns the inherited gradient off', () => {
		const colourGradientValue = 'linear-gradient(red, blue)';
		const colourValue = { desktop: '#f00', tablet: '#00f' };
		expect( sgsBorderPreview( { widthValues: W, colourValue, colourGradientValue }, 'desktop' ).borderImage ).toBe(
			'linear-gradient(red, blue) 1'
		);
		const tablet = sgsBorderPreview( { widthValues: W, colourValue, colourGradientValue }, 'tablet' );
		expect( tablet.borderImage ).toBeUndefined();
		expect( tablet.borderColor ).toBe( '#00f' );
	} );

	test( 'style none on one side hides only that side', () => {
		const out = sgsBorderPreview( { widthValues: ALL( '2px' ), styleValue: { top: 'none' } } );
		expect( out.borderTopStyle ).toBe( 'none' );
		expect( out.borderRightStyle ).toBe( 'solid' );
		expect( out.borderBottomStyle ).toBe( 'solid' );
		expect( out.borderLeftStyle ).toBe( 'solid' );
		expect( out.borderWidth ).toBe( '2px 2px 2px 2px' );
	} );

	test( 'none at desktop, then a visible style at tablet, draws the border there with the width', () => {
		const styleValue = { desktop: ALL( 'none' ), tablet: ALL( 'dashed' ) };
		expect( sgsBorderPreview( { widthValues: ALL( '2px' ), styleValue }, 'desktop' ) ).toEqual( {} );
		expect( sgsBorderPreview( { widthValues: ALL( '2px' ), styleValue }, 'tablet' ) ).toEqual( {
			borderStyle: 'dashed',
			borderWidth: '2px 2px 2px 2px',
		} );
		expect( sgsBorderPreview( { widthValues: ALL( '2px' ), styleValue }, 'mobile' ).borderStyle ).toBe( 'dashed' );
	} );

	test( 'none at desktop, a style on one side at tablet, paints only that side at tablet', () => {
		const styleValue = { desktop: ALL( 'none' ), tablet: { top: 'dashed' } };
		const out = sgsBorderPreview( { widthValues: ALL( '2px' ), styleValue }, 'tablet' );
		expect( out.borderTopStyle ).toBe( 'dashed' );
		expect( out.borderRightStyle ).toBe( 'none' );
	} );

	test( 'a side a tablet or mobile width box leaves out takes the wider width, as the PHP twin prints it', () => {
		const widthValues = {
			desktop: ALL( '1px' ),
			tablet: { top: '3px' },
			mobile: { bottom: '6px' },
		};
		const tablet = sgsBorderPreview( { widthValues, styleValue: 'solid' }, 'tablet' );
		expect( tablet.borderWidth ).toBe( '3px 1px 1px 1px' );
		const mobile = sgsBorderPreview( { widthValues, styleValue: 'solid' }, 'mobile' );
		expect( mobile.borderWidth ).toBe( '3px 1px 6px 1px' );
	} );
} );
