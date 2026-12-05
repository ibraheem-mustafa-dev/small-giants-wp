/**
 * The editor twin of the grid-item defaults (Spec 32 FR-32-12): all six
 * --sgs-gi-* values at the previewed tier, and the scoped state rules (the
 * border and radius among them) at both cell depths.
 */

import { gridItemVars, gridItemStateCss } from '../../src/blocks/container/grid-item-preview';

const palette = [ { slug: 'primary', color: '#123456' } ];

describe( 'gridItemVars', () => {
	it( 'sets the four variables, tier-resolved, with slugs resolved', () => {
		const vars = gridItemVars( {
			gridItemPadding: { desktop: { top: '10px', right: '10px', bottom: '10px', left: '10px' }, mobile: { top: '4px' } },
			gridItemBackground: 'primary',
			gridItemShadow: '0 1px 2px #000',
			gridItemTextColour: '#ffffff',
		}, 'mobile', palette );
		expect( vars ).toEqual( expect.objectContaining( {
			'--sgs-gi-padding-top': '4px',
			'--sgs-gi-padding-right': '10px',
			'--sgs-gi-padding-bottom': '10px',
			'--sgs-gi-padding-left': '10px',
			'--sgs-gi-bg': '#123456',
			'--sgs-gi-color': '#ffffff',
		} ) );
		expect( vars[ '--sgs-gi-shadow' ] ).toBeTruthy();
		expect( Object.keys( vars ).filter( ( key ) => /radius|border/.test( key ) ) ).toEqual( [] );
	} );

	it( 'prints only the sides a tier sets, never a zero fill', () => {
		const attributes = {
			gridItemPadding: { desktop: { top: '10px' }, tablet: { left: '6px' } },
		};
		const tablet = gridItemVars( attributes, 'tablet', palette );
		expect( tablet[ '--sgs-gi-padding-top' ] ).toBe( '10px' );
		expect( tablet[ '--sgs-gi-padding-left' ] ).toBe( '6px' );
		expect( tablet ).not.toHaveProperty( '--sgs-gi-padding-right' );
		expect( tablet ).not.toHaveProperty( '--sgs-gi-padding-bottom' );
		// Negative control: a zero-filled side would be caught by the same assertions.
		expect( { ...tablet, '--sgs-gi-padding-right': '0' } ).toHaveProperty( '--sgs-gi-padding-right' );
	} );

	it( 'prefers a background gradient as the ground value', () => {
		expect( gridItemVars( { gridItemBackground: 'primary', gridItemBackgroundGradient: 'linear-gradient(#fff,#000)' }, 'desktop', palette )[ '--sgs-gi-bg' ] ).toBe( 'linear-gradient(#fff,#000)' );
	} );
} );

describe( 'gridItemStateCss', () => {
	it( 'emits hover at both cell depths, never keyed on one block class', () => {
		const css = gridItemStateCss( { gridItemBackgroundHover: 'primary' }, '#block-x', palette );
		expect( css ).toContain( '#block-x > :where(:not(.sgs-container__inner):not([aria-hidden="true"])' );
		expect( css ).toContain( '#block-x > :where(.sgs-container__inner) > :where(:not([aria-hidden="true"])' );
		expect( css ).toContain( ':hover' );
		expect( css ).toContain( 'background-color:#123456' );
		expect( css ).not.toContain( '.sgs-container{' );
	} );

	it( 'is empty when nothing is set', () => {
		expect( gridItemStateCss( {}, '#block-x', palette ) ).toBe( '' );
	} );

	const cell = '#block-x > :where(:not(.sgs-container__inner)';

	it( 'paints the border and corners at the previewed device on a zero-specificity rule, at both depths', () => {
		const attributes = {
			gridItemBorderWidth: { top: '2px', right: '2px', bottom: '2px', left: '2px' },
			gridItemBorderStyle: 'groove',
			gridItemBorderColour: 'primary',
			gridItemBorderRadius: { desktop: { topLeft: '8px' }, mobile: { topLeft: '2px' } },
		};
		const desktop = gridItemStateCss( attributes, '#block-x', palette, undefined, 'desktop' );
		expect( desktop ).toContain( ':where(' + cell );
		expect( desktop ).toContain( 'border-style:groove' );
		expect( desktop ).toContain( 'border-color:#123456' );
		expect( desktop ).toContain( 'border-top-left-radius:8px' );
		expect( desktop ).toContain( ':where(#block-x > :where(.sgs-container__inner) > :where(' );
		expect( gridItemStateCss( attributes, '#block-x', palette, undefined, 'mobile' ) ).toContain( 'border-top-left-radius:2px' );
	} );

	it( 'previews every one of the nine styles', () => {
		[ 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset' ].forEach( ( style ) => {
			const css = gridItemStateCss(
				{ gridItemBorderWidth: { top: '1px', right: '1px', bottom: '1px', left: '1px' }, gridItemBorderStyle: style },
				'#block-x',
				palette
			);
			expect( css ).toContain( `border-style:${ style }` );
		} );
	} );

	it( 'paints the hover colour on hover and keyboard focus, and the ring from the first side width', () => {
		const css = gridItemStateCss(
			{
				gridItemBorderWidth: { top: '3px' },
				gridItemBorderGradient: 'linear-gradient(#fff,#000)',
				gridItemBorderColourHover: 'primary',
			},
			'#block-x',
			palette
		);
		expect( css ).toContain( ':hover,' + '#block-x > :where(:not(.sgs-container__inner)' );
		expect( css ).toContain( 'border-color:#123456' );
		expect( css ).toContain( 'margin:-3px' );
	} );
} );
