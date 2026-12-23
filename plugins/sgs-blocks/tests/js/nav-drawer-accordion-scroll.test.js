/**
 * @jest-environment jsdom
 *
 * accordionScrollIntoView: whether an opened row is scrolled is judged by where the row sits; the row's
 * scroll-margin-top (accordionScrollGap) only shortens the scroll.
 */
import { initAccordionScroll } from '../../src/blocks/nav-drawer-menu/accordion-scroll';

// A scrolling area 730px tall starting 76px down the screen (its top 40% ends 292px into it), already scrolled by
// `scrolled`, holding one row whose top sits `rowAt` px below the area's top edge.
async function open( { rowAt, gap = 0, scrolled = 0 } ) {
	document.body.innerHTML =
		'<div id="area"><ul id="bar"><li class="sgs-nav-drawer-menu__item" id="row"><details></details></li></ul></div>';
	const [ area, bar, row ] = [ 'area', 'bar', 'row' ].map( ( id ) =>
		document.getElementById( id )
	);
	Object.defineProperties( area, {
		clientHeight: { value: 730 },
		scrollHeight: { value: 2000 },
		scrollTop: { value: scrolled },
	} );
	area.getBoundingClientRect = () => ( { top: 76 } );
	row.getBoundingClientRect = () => ( { top: 76 + rowAt } );
	area.scrollTo = jest.fn();
	window.getComputedStyle = ( el ) => ( {
		overflowY: el === area ? 'auto' : 'visible',
		scrollMarginTop: el === row ? `${ gap }px` : '0px',
	} );
	window.matchMedia = () => ( { matches: false } );
	window.requestAnimationFrame = ( fn ) => fn();
	initAccordionScroll( bar );
	// jsdom fires `toggle` itself when `open` changes.
	row.querySelector( 'details' ).open = true;
	await new Promise( ( resolve ) => setTimeout( resolve, 10 ) );
	return area.scrollTo.mock.calls.map( ( [ to ] ) => to.top );
}

describe( 'an opened drawer row is scrolled into view', () => {
	it( 'scrolls a row just past the top 40%, leaving the gap above it', async () => {
		expect( await open( { rowAt: 296, gap: 6 } ) ).toEqual( [ 290 ] );
		expect( await open( { rowAt: 296 } ) ).toEqual( [ 296 ] );
	} );

	it( 'scrolls a row far down the area', async () => {
		expect( await open( { rowAt: 600, gap: 6 } ) ).toEqual( [ 594 ] );
	} );

	it( 'leaves a row already in the top 40% where it is, gap or not', async () => {
		expect( await open( { rowAt: 200, gap: 6 } ) ).toEqual( [] );
		expect( await open( { rowAt: 0, gap: 6 } ) ).toEqual( [] );
	} );

	it( 'brings back a row above the visible area', async () => {
		expect( await open( { rowAt: -100, gap: 6, scrolled: 400 } ) ).toEqual(
			[ 294 ]
		);
	} );
} );
