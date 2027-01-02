/**
 * The height a sticky header publishes (`--sgs-header-height`, the room a jump to part of a page leaves above its
 * target) already has the leading rows that slide away taken off it, from the first figure: the slide is set before
 * the header is measured, without waiting for a ResizeObserver report. The fixture is a cloned site's header markup.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const HEADER = fs.readFileSync( path.join( __dirname, '..', 'fixtures', 'clone-looks', 'header-with-sliding-strip.html' ), 'utf8' );
const HEIGHTS = [ 46, 75, 40 ];

/** Boot view.js with rows of the given heights; no observer ever reports. Returns the published header height. */
function boot( html, heights = HEIGHTS, position = 'sticky' ) {
	jest.resetModules();
	document.documentElement.removeAttribute( 'style' );
	document.body.innerHTML = html;
	window.matchMedia = () => ( { matches: false, addEventListener() {}, removeEventListener() {} } );
	global.ResizeObserver = window.ResizeObserver = class {
		observe() {}
		disconnect() {}
	};
	const header = document.querySelector( 'header' );
	// Only the silent-sticky console warning reads this, and jsdom's computed styles always set it off.
	header.removeAttribute( 'data-sgs-header-sticky' );
	header.style.position = position;
	const rows = Array.from( header.querySelectorAll( '.sgs-site-header-row' ) );
	const box = ( height ) => () => ( { height, top: 0, bottom: height, left: 0, right: 0, width: 0 } );
	rows.forEach( ( row, i ) => ( row.getBoundingClientRect = box( heights[ i ] ) ) );
	header.getBoundingClientRect = box( rows.reduce( ( sum, row, i ) => sum + heights[ i ], 0 ) );
	// eslint-disable-next-line global-require
	require( '../../src/header-behaviours/view.js' );
	return document.documentElement.style.getPropertyValue( '--sgs-header-height' );
}

const total = ( html, heights = HEIGHTS ) => {
	const host = document.createElement( 'div' );
	host.innerHTML = html;
	return Array.from( host.querySelectorAll( '.sgs-site-header-row' ) ).reduce( ( sum, row, i ) => sum + heights[ i ], 0 );
};

test( 'the first published height leaves out the strip that slides away', () => {
	expect( boot( HEADER ) ).toBe( `${ total( HEADER ) - 46 }px` );
	expect( document.querySelector( 'header' ).style.top ).toBe( '-46px' );
} );

test( 'a header with no row that slides away publishes its whole height', () => {
	const none = HEADER.replace( / data-sgs-row-scroll-away="[^"]*"/g, '' );
	expect( boot( none ) ).toBe( `${ total( none ) }px` );
	expect( document.querySelector( 'header' ).style.top ).toBe( '' );
} );

test( 'a header that is not pinned still publishes 0px', () => {
	expect( boot( HEADER, HEIGHTS, 'relative' ) ).toBe( '0px' );
} );

test( 'two leading rows that slide away are both left out; one that follows a staying row is not', () => {
	const row = ( away ) => `<div class="sgs-site-header-row sgs-row-behaviour"${ away ? ' data-sgs-row-scroll-away="desktop"' : '' }></div>`;
	const header = ( ...away ) => `<header class="sgs-site-header">${ away.map( row ).join( '' ) }</header>`;
	expect( boot( header( true, true, false ), [ 30, 20, 60 ] ) ).toBe( '60px' );
	expect( boot( header( false, true, false ), [ 30, 20, 60 ] ) ).toBe( '110px' );
} );
