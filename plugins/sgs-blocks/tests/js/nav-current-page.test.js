/**
 * @jest-environment jsdom
 *
 * A mega panel link marks its nav item as the current page's ancestor only when it points at the current page: an
 * in-page link (`#modal-size-guide`) names a spot on whatever page it sits on, so it never does, while a page link
 * to the current page, with or without a fragment, still does. A page that is itself a top-level item of the menu is
 * that item's, so no other item's panel marks it (a Help panel linking to the lenses page, where Lenses is current).
 */
import {
	normalisePath,
	panelLinkIsCurrent,
	topItemIsCurrent,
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
		expect(
			panelLinkIsCurrent( anchor( '#modal-size-guide' ), current() )
		).toBe( false );
		expect( panelLinkIsCurrent( anchor( ' #top' ), current() ) ).toBe(
			false
		);
	} );

	test( 'a link to the current page marks it', () => {
		expect( panelLinkIsCurrent( anchor( '/help/' ), current() ) ).toBe(
			true
		);
		expect( panelLinkIsCurrent( anchor( '/help' ), current() ) ).toBe(
			true
		);
		expect(
			panelLinkIsCurrent( anchor( '/help/#returns' ), current() )
		).toBe( true );
	} );

	test( 'a link to another page or another site does not', () => {
		expect( panelLinkIsCurrent( anchor( '/contact/' ), current() ) ).toBe(
			false
		);
		expect(
			panelLinkIsCurrent(
				anchor( 'https://example.org/help/' ),
				current()
			)
		).toBe( false );
	} );

	test( 'on the home page, an in-page link never marks it and a link home does', () => {
		window.history.pushState( {}, '', '/' );
		expect(
			panelLinkIsCurrent( anchor( '#modal-size-guide' ), current() )
		).toBe( false );
		expect( panelLinkIsCurrent( anchor( '/' ), current() ) ).toBe( true );
		expect( normalisePath( '/shop/' ) ).toBe( '/shop' );
	} );
} );

describe( 'topItemIsCurrent', () => {
	const TOP = '.sgs-nav-bar-menu__link[data-sgs-nav-path]';
	beforeEach( () => {
		document.body.innerHTML = `<nav><a class="sgs-nav-bar-menu__link" data-sgs-nav-path="/prescription-lenses/" href="/prescription-lenses/">Lenses</a>
			<a class="sgs-nav-bar-menu__sublink" data-sgs-nav-path="/contact/" href="/contact/">Contact</a></nav>`;
	} );

	// MUST FAIL without the top-item guard: the lenses page is the Lenses item's, not an ancestor in Help's panel.
	test( 'a top-level link to the current page makes the page that item\'s', () => {
		expect( topItemIsCurrent( '/prescription-lenses', TOP ) ).toBe( true );
	} );

	test( 'a page no top-level link names, a sublink, or an empty path leaves panel ancestors to mark it', () => {
		expect( topItemIsCurrent( '/help', TOP ) ).toBe( false );
		expect( topItemIsCurrent( '/contact', TOP ) ).toBe( false );
		document.body.innerHTML = '<a class="sgs-nav-bar-menu__link" data-sgs-nav-path="" href="#x">Size</a>';
		expect( topItemIsCurrent( '', TOP ) ).toBe( false );
	} );
} );
