/**
 * A pinned block keeps its width: the helper widens only a block GSAP read narrower than its spacer, and both pin effects
 * run it after every refresh.
 */
const fs = require( 'fs' );
const path = require( 'path' );

import {
	keepPinnedWidth,
	releasePinnedWidth,
} from '../../src/shared/effects/gsap/pin-width.js';

const pinned = ( spacerWidth, elementWidth ) => {
	const spacer = document.createElement( 'div' );
	spacer.className = 'pin-spacer';
	spacer.style.width = `${ spacerWidth }px`;
	const el = document.createElement( 'section' );
	Object.defineProperty( el, 'offsetWidth', { value: elementWidth } );
	spacer.appendChild( el );
	return el;
};

describe( 'keepPinnedWidth', () => {
	it( 'hands a narrowed block the width its spacer holds', () => {
		const el = pinned( 1440, 1240 );
		keepPinnedWidth( { pin: el } );
		expect( el.hasAttribute( 'data-sgs-fx-pin-width' ) ).toBe( true );
		expect( el.style.getPropertyValue( '--sgs-fx-pin-width' ) ).toBe(
			'1440px'
		);
		releasePinnedWidth( el );
		expect( el.hasAttribute( 'data-sgs-fx-pin-width' ) ).toBe( false );
	} );

	it( 'leaves a block that kept its width alone', () => {
		const el = pinned( 600, 600 );
		keepPinnedWidth( { pin: el } );
		expect( el.hasAttribute( 'data-sgs-fx-pin-width' ) ).toBe( false );
	} );

	it( 'does nothing without a spacer', () => {
		const el = document.createElement( 'section' );
		document.createElement( 'div' ).appendChild( el );
		expect( () => keepPinnedWidth( { pin: el } ) ).not.toThrow();
		expect( () => keepPinnedWidth( {} ) ).not.toThrow();
	} );

	it.each( [ 'fx-horizontal-panel', 'fx-pin-scrub' ] )(
		'%s runs it on refresh and ships the rule',
		( effect ) => {
			const root = path.resolve( __dirname, '../..' );
			const js = fs.readFileSync(
				path.join( root, `src/shared/effects/gsap/${ effect }.js` ),
				'utf8'
			);
			const css = fs.readFileSync(
				path.join( root, `assets/css/${ effect }.css` ),
				'utf8'
			);
			expect( js ).toMatch( /onRefresh[\s\S]{0,80}keepPinnedWidth/ );
			expect( css ).toContain( '.pin-spacer > [data-sgs-fx-pin-width]' );
		}
	);
} );
