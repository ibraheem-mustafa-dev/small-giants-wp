/**
 * @jest-environment jsdom
 *
 * A menu link is current only when its own query matches. Mama's header carries a "Subscribe & save" link to
 * /product/zookies/?sub=1 whose data-sgs-nav-path is /product/zookies/ (the path alone). On the plain product page
 * /product/zookies/ the draft highlights Shop; the clone also highlights Subscribe & save, because the bar compares
 * the path only. A link whose own href carries a query is current only when the page carries that query with the same
 * value; a link with no query ignores the page's query (tracking parameters never break a highlight).
 *
 * Driven through the real view scripts of the nav bar, the nav drawer and the icon list (their markCurrentPage runs on load),
 * and through the shared helper the mega panel links use.
 */

jest.mock( '@sgs/nav-store', () => ( {} ), { virtual: true } );
jest.mock( '@sgs/motion-state', () => ( {} ), { virtual: true } );
jest.mock( '@wordpress/interactivity', () => ( { store: () => ( {} ), getContext: () => ( {} ), getElement: () => ( {} ), withSyncEvent: ( f ) => f } ), { virtual: true } );
jest.mock( '../../src/shared/nav-interactivity/mega-disclosure', () => ( {} ) );
jest.mock( '../../src/shared/effects/nav-indicator', () => ( { initNavIndicator: () => () => {} } ) );
jest.mock( '../../src/shared/effects/label-magnet', () => ( { initLabelMagnet: () => () => {} } ) );
jest.mock( '../../src/blocks/nav-bar-menu/panel-motion-state', () => () => {} );
jest.mock( '../../src/blocks/nav-bar-menu/burger-motion-state', () => () => {} );

const MENU = ( cls, extra = '' ) => `<nav class="wp-block-sgs-${ cls }"><div class="sgs-${ cls }__bar">
	<a id="shop" class="sgs-${ cls }__link" href="/shop/" data-sgs-nav-path="/shop/">Shop</a>
	<a id="sub" class="sgs-${ cls }__link" href="/product/zookies/?sub=1" data-sgs-nav-path="/product/zookies/">Subscribe &amp; save</a>
	<a id="plain" class="sgs-${ cls }__link" href="/product/zookies/" data-sgs-nav-path="/product/zookies/">Zookies</a>
	<a id="multi" class="sgs-${ cls }__link" href="/gifts/?a=1&amp;b=2" data-sgs-nav-path="/gifts/">Gifts</a>
	${ extra }
</div></nav>`;
const IDS = [ 'shop', 'sub', 'plain', 'multi' ];

const VIEWS = {
	'nav bar': [ 'nav-bar-menu', 'nav-bar-menu' ],
	'nav drawer': [ 'nav-drawer-menu', 'nav-drawer-menu' ],
};

function visit( view, url ) {
	const [ cls, dir ] = VIEWS[ view ];
	jest.resetModules();
	document.body.innerHTML = MENU( cls );
	window.history.pushState( {}, '', url );
	require( `../../src/blocks/${ dir }/view.js` );
	return Object.fromEntries( IDS.map( ( id ) => [ id, document.getElementById( id ).getAttribute( 'aria-current' ) ] ) );
}

function visitIconList( url ) {
	jest.resetModules();
	document.body.innerHTML = `<div class="wp-block-sgs-icon-list">
	<a id="shop" class="sgs-icon-list__item-link" href="/shop/" data-sgs-nav-path="/shop/">Shop</a>
	<a id="sub" class="sgs-icon-list__item-link" href="/product/zookies/?sub=1" data-sgs-nav-path="/product/zookies/">Subscribe</a>
	<a id="plain" class="sgs-icon-list__item-link" href="/product/zookies/" data-sgs-nav-path="/product/zookies/">Zookies</a>
	<a id="multi" class="sgs-icon-list__item-link" href="/gifts/?a=1&amp;b=2" data-sgs-nav-path="/gifts/">Gifts</a>
</div>`;
	window.history.pushState( {}, '', url );
	require( '../../src/blocks/icon-list/view.js' );
	return Object.fromEntries( IDS.map( ( id ) => [ id, document.getElementById( id ).getAttribute( 'aria-current' ) ] ) );
}

const none = { shop: null, sub: null, plain: null, multi: null };
const visitors = { ...Object.fromEntries( Object.keys( VIEWS ).map( ( v ) => [ v, ( url ) => visit( v, url ) ] ) ), 'icon list': visitIconList };

describe.each( Object.entries( visitors ) )( 'a link is current only when its own query matches: %s', ( name, go ) => {
	it( 'the plain product page marks the plain link and not the ?sub=1 link (Mama\'s Subscribe & save stays at rest)', () => {
		expect( go( '/product/zookies/' ) ).toEqual( { ...none, plain: 'page' } );
	} );

	it( 'the ?sub=1 page marks the link that names ?sub=1 and the link with no query of its own', () => {
		expect( go( '/product/zookies/?sub=1' ) ).toEqual( { ...none, sub: 'page', plain: 'page' } );
	} );

	it( 'a page carrying another value for the parameter does not mark the ?sub=1 link', () => {
		expect( go( '/product/zookies/?sub=2' ) ).toEqual( { ...none, plain: 'page' } );
	} );

	it( 'a tracking parameter on the page never breaks a link with no query of its own', () => {
		expect( go( '/shop/?utm_source=x' ) ).toEqual( { ...none, shop: 'page' } );
	} );

	it( 'a link with two parameters needs both, in any order, and ignores extra ones', () => {
		expect( go( '/gifts/?a=1' ) ).toEqual( none );
		expect( go( '/gifts/?b=2&a=1&utm_source=x' ) ).toEqual( { ...none, multi: 'page' } );
	} );
} );

describe( 'a drawer row that only toggles stands for its own page', () => {
	const ROW = ( id, path ) => `<li><div class="sgs-nav-drawer-menu__accordion-row"><details><summary id="${ id }" class="sgs-nav-drawer-menu__accordion-summary sgs-nav-drawer-menu__link sgs-nav-drawer-menu__accordion-summary--row" data-sgs-nav-path="${ path }">${ id }</summary></details></div></li>`;
	const MEGA = `<li><div class="sgs-nav-drawer-menu__accordion-row" id="trade"><details><summary>Trade</summary><div class="sgs-nav-drawer-menu__mega-body"><a href="/about/">About us</a></div></details></div></li>`;

	const open = ( url ) => {
		jest.resetModules();
		document.body.innerHTML = `<nav class="wp-block-sgs-nav-drawer-menu"><ul>${ ROW( 'about', '/about/' ) }${ ROW( 'brands', '/brands/' ) }${ MEGA }</ul></nav>`;
		window.history.pushState( {}, '', url );
		require( '../../src/blocks/nav-drawer-menu/view.js' );
		return [ 'about', 'brands' ].map( ( id ) => document.getElementById( id ).getAttribute( 'aria-current' ) );
	};

	it( 'marks the row on its own page', () => {
		expect( open( '/about/' ) ).toEqual( [ 'page', null ] );
		expect( open( '/brands/' ) ).toEqual( [ null, 'page' ] );
	} );

	it( 'marks no row as the page itself on a child page', () => {
		expect( open( '/about/our-story/' ) ).toEqual( [ null, null ] );
	} );

	it( 'keeps another item\'s panel from claiming a page that is a row of its own', () => {
		open( '/about/' );
		expect( document.getElementById( 'trade' ).hasAttribute( 'data-sgs-nav-has-current' ) ).toBe( false );
	} );
} );

describe( 'the shared helper the mega panel links use', () => {
	const { panelLinkIsCurrent, topItemIsCurrent } = require( '../../src/shared/nav-interactivity/current-page' );
	const anchor = ( href ) => {
		const a = document.createElement( 'a' );
		a.setAttribute( 'href', href );
		document.body.appendChild( a );
		return a;
	};

	it( 'a panel link with its own query is current only on that query', () => {
		document.body.innerHTML = '';
		window.history.pushState( {}, '', '/product/zookies/' );
		expect( panelLinkIsCurrent( anchor( '/product/zookies/?sub=1' ), '/product/zookies' ) ).toBe( false );
		expect( panelLinkIsCurrent( anchor( '/product/zookies/' ), '/product/zookies' ) ).toBe( true );
		window.history.pushState( {}, '', '/product/zookies/?sub=1' );
		expect( panelLinkIsCurrent( anchor( '/product/zookies/?sub=1' ), '/product/zookies' ) ).toBe( true );
	} );

	it( 'a top-level item that names a query the page lacks is not the page\'s own item', () => {
		document.body.innerHTML = MENU( 'nav-bar-menu' ).replace( /<a id="plain"[^>]*>.*?<\/a>/, '' );
		window.history.pushState( {}, '', '/product/zookies/' );
		expect( topItemIsCurrent( '/product/zookies', '.sgs-nav-bar-menu__link[data-sgs-nav-path]' ) ).toBe( false );
		window.history.pushState( {}, '', '/product/zookies/?sub=1' );
		expect( topItemIsCurrent( '/product/zookies', '.sgs-nav-bar-menu__link[data-sgs-nav-path]' ) ).toBe( true );
	} );
} );
