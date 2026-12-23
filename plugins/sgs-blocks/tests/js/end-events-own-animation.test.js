/**
 * @jest-environment jsdom
 *
 * A handler for an end event acts on its own element's own animation or transition: the event of another animation on the
 * same element, or of anything inside it, reaches the same listener and is passed over.
 */
// jsdom has neither AnimationEvent nor TransitionEvent: the fields the browser sends are set on a plain event.
function send( el, type, fields = {} ) {
	const event = new Event( type, { bubbles: true } );
	Object.entries( fields ).forEach( ( [ name, value ] ) => Object.defineProperty( event, name, { value } ) );
	el.dispatchEvent( event );
}

beforeEach( () => {
	jest.resetModules();
	window.requestAnimationFrame = ( cb ) => cb();
	window.matchMedia = () => ( { matches: false, addEventListener: () => {} } );
} );

test( 'an accordion item closes when its own height transition ends, not when a child’s transition does', () => {
	document.body.innerHTML = '<div class="sgs-accordion"><details class="sgs-accordion-item" open><summary>Q</summary><div class="sgs-accordion-item__content"><a href="#">more</a></div></details></div>';
	jest.isolateModules( () => require( '../../src/blocks/accordion/view.js' ) );
	document.dispatchEvent( new Event( 'DOMContentLoaded' ) );
	const details = document.querySelector( 'details' );
	const content = document.querySelector( '.sgs-accordion-item__content' );
	document.querySelector( 'summary' ).click();
	send( content.querySelector( 'a' ), 'transitionend', { propertyName: 'color' } );
	send( content, 'transitionend', { propertyName: 'opacity' } );
	expect( details.hasAttribute( 'open' ) ).toBe( true );
	send( content, 'transitionend', { propertyName: 'height' } );
	expect( details.hasAttribute( 'open' ) ).toBe( false );
	expect( content.classList.contains( 'is-animating' ) ).toBe( false );
} );

test( 'a changed bound value keeps its mark until its own fade ends', () => {
	document.body.innerHTML = '<span class="sgs-bound" data-sgs-bound-changed=""><i></i></span>';
	jest.isolateModules( () => require( '../../src/shared/bound-sync.js' ) );
	const span = document.querySelector( 'span' );
	send( span, 'animationend', { animationName: 'sgs-me-fade' } );
	send( span.querySelector( 'i' ), 'animationend', { animationName: 'spin' } );
	expect( span.hasAttribute( 'data-sgs-bound-changed' ) ).toBe( true );
	send( span, 'animationend', { animationName: 'sgs-bound-in' } );
	expect( span.hasAttribute( 'data-sgs-bound-changed' ) ).toBe( false );
} );
