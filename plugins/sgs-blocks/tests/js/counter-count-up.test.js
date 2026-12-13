/**
 * sgs/counter view.js: a counter counts up from 0 when it scrolls into view, and a duration of 0 is no count-up (the figure stays
 * as the page printed it). jsdom has no layout, so the observer is stubbed and called by hand.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const SRC = fs.readFileSync(
	path.join( __dirname, '../../src/blocks/counter/view.js' ),
	'utf8'
);

function run( { duration, target = '1962', printed = '1,962' } ) {
	document.body.innerHTML = `<div class="sgs-counter"><span class="sgs-counter__number" data-target="${ target }" data-duration="${ duration }" data-separator="true">${ printed }</span></div>`;
	let seen = null;
	window.matchMedia = () => ( { matches: false } );
	window.IntersectionObserver = class {
		constructor( cb ) {
			seen = cb;
		}
		observe() {}
		unobserve() {}
	};
	const frames = [];
	window.requestAnimationFrame = ( fn ) => frames.push( fn );
	// eslint-disable-next-line no-eval
	window.eval( SRC );
	const el = document.querySelector( '.sgs-counter' );
	seen( [ { isIntersecting: true, target: el } ] );
	return { text: () => document.querySelector( '.sgs-counter__number' ).textContent, frames };
}

describe( 'sgs/counter count-up', () => {
	test( 'the default duration resets the figure to zero and counts up on the next frame', () => {
		const c = run( { duration: 2000 } );
		expect( c.text() ).toBe( '0' );
		expect( c.frames.length ).toBe( 1 );
	} );

	test( 'a duration of 0 leaves the printed figure alone and schedules no frame', () => {
		const c = run( { duration: 0 } );
		expect( c.text() ).toBe( '1,962' );
		expect( c.frames.length ).toBe( 0 );
	} );

	test( 'a figure of 0 is never animated, whatever the duration', () => {
		const c = run( { duration: 2000, target: '0', printed: '0' } );
		expect( c.text() ).toBe( '0' );
		expect( c.frames.length ).toBe( 0 );
	} );
} );
