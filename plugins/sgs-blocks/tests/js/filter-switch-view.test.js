/**
 * @jest-environment jsdom
 *
 * sgs/filter-switch's view: a change of the switch sets or removes its query parameter and navigates, keeping every other
 * parameter; a switch with no parameter or term to act on (not one of this block's) does nothing.
 */
const SWITCH = ( param, term ) => `<div data-sgs-filter-switch data-sgs-filter-switch-param="${ param }" data-sgs-filter-switch-term="${ term }">
	<div class="sgs-shop-filters__bool-filter"><label class="sgs-shop-filters__bool-filter-label">
		<input type="checkbox" role="switch" class="sgs-shop-filters__bool-filter-input" aria-checked="false">
		<span class="sgs-shop-filters__bool-filter-switch"></span>
	</label></div></div>`;

let assign;
let listeners = [];

function load( html, href ) {
	jest.resetModules();
	document.body.innerHTML = html;
	assign = jest.fn();
	delete window.location;
	window.location = { href, assign };
	// The module registers one document listener each time it loads; keep them so a later test starts with none.
	const add = jest.spyOn( document, 'addEventListener' );
	require( '../../src/blocks/filter-switch/view.js' );
	listeners.push( ...add.mock.calls );
	add.mockRestore();
}

function toggle( checked ) {
	const input = document.querySelector( '.sgs-shop-filters__bool-filter-input' );
	input.checked = checked;
	input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	return input;
}

describe( 'sgs/filter-switch view', () => {
	afterEach( () => {
		listeners.forEach( ( [ type, fn ] ) => document.removeEventListener( type, fn ) );
		listeners = [];
	} );

	test( 'switching on sets the parameter to the term and keeps the other parameters', () => {
		load( SWITCH( 'filter_lens-type', 'polarised' ), 'https://shop.test/shop/?orderby=price&min_price=10' );
		const input = toggle( true );
		expect( input.getAttribute( 'aria-checked' ) ).toBe( 'true' );
		expect( assign ).toHaveBeenCalledTimes( 1 );
		const url = new URL( assign.mock.calls[ 0 ][ 0 ] );
		expect( url.searchParams.get( 'filter_lens-type' ) ).toBe( 'polarised' );
		expect( url.searchParams.get( 'orderby' ) ).toBe( 'price' );
		expect( url.searchParams.get( 'min_price' ) ).toBe( '10' );
	} );

	test( 'switching off removes the parameter and keeps the others', () => {
		load( SWITCH( 'tags', 'sale' ), 'https://shop.test/shop/?tags=sale&orderby=price' );
		const input = toggle( false );
		expect( input.getAttribute( 'aria-checked' ) ).toBe( 'false' );
		const url = new URL( assign.mock.calls[ 0 ][ 0 ] );
		expect( url.searchParams.has( 'tags' ) ).toBe( false );
		expect( url.searchParams.get( 'orderby' ) ).toBe( 'price' );
	} );

	test( 'a switch outside this block (no root, or no parameter) does nothing', () => {
		load( SWITCH( 'filter_x', 'y' ).replace( 'data-sgs-filter-switch ', '' ), 'https://shop.test/shop/' );
		toggle( true );
		load( SWITCH( '', 'y' ), 'https://shop.test/shop/' );
		toggle( true );
		expect( assign ).not.toHaveBeenCalled();
	} );

	test( 'it still works after the drawer moves the switch to another place in the page', () => {
		load( '<div id="a"></div><div id="b"></div>' + SWITCH( 'filter_x', 'y' ), 'https://shop.test/shop/' );
		document.getElementById( 'b' ).appendChild( document.querySelector( '[data-sgs-filter-switch]' ) );
		toggle( true );
		expect( assign ).toHaveBeenCalledTimes( 1 );
	} );
} );
