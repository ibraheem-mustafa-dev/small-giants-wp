/**
 * A tap made before the page's scripts arrive is held and given to the control once they have
 * (src/shared/early-taps.js).
 *
 * @jest-environment jsdom
 */

/** Load the script, then wire the control as a late module would, and let the document finish. */
function arrive() {
	document.dispatchEvent( new Event( 'DOMContentLoaded' ) );
	jest.runAllTimers();
}

describe( 'early taps', () => {
	let listeners;

	beforeEach( () => {
		jest.useFakeTimers();
		delete window.requestIdleCallback;
		listeners = [];
		const add = window.addEventListener.bind( window );
		jest.spyOn( window, 'addEventListener' ).mockImplementation(
			( type, fn, options ) => {
				listeners.push( [ type, fn, options ] );
				add( type, fn, options );
			}
		);
	} );

	afterEach( () => {
		listeners.forEach( ( [ type, fn, options ] ) =>
			window.removeEventListener( type, fn, options )
		);
		jest.restoreAllMocks();
		jest.useRealTimers();
		document.body.innerHTML = '';
	} );

	const load = () =>
		jest.isolateModules( () => require( '../../src/shared/early-taps' ) );

	const tap = ( selector ) =>
		document.querySelector( selector ).dispatchEvent(
			new MouseEvent( 'click', { bubbles: true, cancelable: true } )
		);

	const wire = ( selector ) => {
		const run = jest.fn();
		document.querySelector( selector ).addEventListener( 'click', run );
		return run;
	};

	it.each( [
		[ 'a plain button', '<button id="c">Next</button>' ],
		[ 'a type="button" in a form', '<form><button id="c" type="button">Continue</button></form>' ],
		[ 'a role="button" element', '<div id="c" role="button">Open</div>' ],
		[ 'a pop-up opener', '<span id="c" data-sgs-modal-open="guide">Guide</span>' ],
		[ 'a link to a pop-up', '<a id="c" href="#guide">Guide</a><div class="sgs-modal" id="guide"></div>' ],
		[ 'a link to something not parsed yet', '<a id="c" href="#later">Later</a>' ],
	] )( 'replays one tap on %s', ( name, html ) => {
		load();
		document.body.innerHTML = html;
		// Tapped twice before the script arrives: held, not lost, and given once.
		tap( '#c' );
		tap( '#c' );
		const run = wire( '#c' );
		arrive();
		expect( run ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps only the last control tapped', () => {
		load();
		document.body.innerHTML = '<button id="a">A</button><button id="b">B</button>';
		tap( '#a' );
		tap( '#b' );
		const a = wire( '#a' );
		const b = wire( '#b' );
		arrive();
		expect( a ).not.toHaveBeenCalled();
		expect( b ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [
		[ 'a submit button', '<form><button id="c">Send</button></form>' ],
		[ 'a drawer opener', '<button id="c" data-sgs-drawer-toggle>Menu</button>' ],
		[ 'a drawer close', '<button id="c" data-sgs-nav-close>Close</button>' ],
		[ 'a popover button', '<button id="c" popovertarget="p">Show</button>' ],
		[ 'a link to a section', '<a id="c" href="#build">Build</a><section id="build"></section>' ],
		[ 'a link elsewhere', '<a id="c" href="/shop/">Shop</a>' ],
		[ 'a bare hash link', '<a id="c" href="#">All</a>' ],
	] )( 'leaves %s to whatever already answers it', ( name, html ) => {
		load();
		document.body.innerHTML = html;
		const run = wire( '#c' );
		// jsdom would follow the link or submit the form; the browser does, so only the count matters.
		document.body.addEventListener( 'click', ( e ) => e.preventDefault() );
		tap( '#c' );
		expect( run ).toHaveBeenCalledTimes( 1 );
		arrive();
		expect( run ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'holds nothing once the scripts have arrived', () => {
		load();
		document.body.innerHTML = '<button id="c">Next</button>';
		arrive();
		const run = wire( '#c' );
		tap( '#c' );
		expect( run ).toHaveBeenCalledTimes( 1 );
	} );
} );
