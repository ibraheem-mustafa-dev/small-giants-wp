/**
 * @jest-environment jsdom
 *
 * A mega panel link marks its nav item as the current page's ancestor only when it points at the current page: an
 * in-page link (`#modal-size-guide`) names a spot on whatever page it sits on, so it never does, while a page link
 * to the current page, with or without a fragment, still does.
 */
import {
	normalisePath,
	panelLinkIsCurrent,
} from '../../src/shared/nav-interactivity/current-page';

function anchor( href ) {
	const a = document.createElement( 'a' );
	a.setAttribute( 'href', href );
	document.body.appendChild( a );
	return a;
}

describe( 'panelLinkIsCurrent', () => {
	beforeEach( () => {
		document.body.innerHTML = '';
		window.history.pushState( {}, '', '/help/' );
	} );

	const current = () => normalisePath( window.location.pathname );

	// MUST FAIL without the in-page guard: '#modal-size-guide' resolves to /help, the current page.
	test( 'an in-page link never marks the current page', () => {
		expect( panelLinkIsCurrent( anchor( '#modal-size-guide' ), current() ) ).toBe( false );
		expect( panelLinkIsCurrent( anchor( ' #top' ), current() ) ).toBe( false );
	} );

	test( 'a link to the current page marks it', () => {
		expect( panelLinkIsCurrent( anchor( '/help/' ), current() ) ).toBe( true );
		expect( panelLinkIsCurrent( anchor( '/help' ), current() ) ).toBe( true );
		expect( panelLinkIsCurrent( anchor( '/help/#returns' ), current() ) ).toBe( true );
	} );

	test( 'a link to another page or another site does not', () => {
		expect( panelLinkIsCurrent( anchor( '/contact/' ), current() ) ).toBe( false );
		expect( panelLinkIsCurrent( anchor( 'https://example.org/help/' ), current() ) ).toBe( false );
	} );

	test( 'on the home page, an in-page link never marks it and a link home does', () => {
		window.history.pushState( {}, '', '/' );
		expect( panelLinkIsCurrent( anchor( '#modal-size-guide' ), current() ) ).toBe( false );
		expect( panelLinkIsCurrent( anchor( '/' ), current() ) ).toBe( true );
		expect( normalisePath( '/shop/' ) ).toBe( '/shop' );
	} );
} );
