/**
 * R112: the nav bar's label magnet engages while the pointer is anywhere over the item row, including the caret's
 * subtoggle button that sits beside the link (a split item), as the draft's whole-button magnet does.
 */
jest.mock( '@sgs/nav-store', () => ( {} ), { virtual: true } );
jest.mock( '../../src/shared/nav-interactivity/mega-disclosure', () => ( {} ) );
jest.mock( '../../src/shared/effects/nav-indicator', () => ( { initNavIndicator: jest.fn( () => () => {} ) } ) );
jest.mock( '../../src/blocks/nav-bar-menu/panel-motion-state', () => ( { __esModule: true, default: jest.fn() } ) );
jest.mock( '../../src/blocks/nav-bar-menu/burger-motion-state', () => ( { __esModule: true, default: jest.fn() } ) );
jest.mock( '../../src/shared/effects/label-magnet', () => ( { initLabelMagnet: jest.fn( () => () => {} ) } ) );

const load = ( html ) => {
	jest.resetModules();
	document.body.innerHTML = html;
	require( '../../src/blocks/nav-bar-menu/view' );
	return require( '../../src/shared/effects/label-magnet' ).initLabelMagnet.mock.calls.map( ( c ) => c[ 0 ] );
};
const SPLIT = '<li class="sgs-nav-bar-menu__item"><div class="sgs-nav-bar-menu__submenu-root"><a class="sgs-nav-bar-menu__link" href="/shop/"><span class="sgs-nav-bar-menu__link-text sgs-nav-bar-menu__magnet-target">Shop</span></a><button class="sgs-nav-bar-menu__subtoggle"><span class="sgs-nav-bar-menu__caret"></span></button></div></li>';
const PLAIN = '<li class="sgs-nav-bar-menu__item"><a class="sgs-nav-bar-menu__link" href="/about/"><span class="sgs-nav-bar-menu__link-text sgs-nav-bar-menu__magnet-target">About</span></a></li>';
const bar = ( items ) => `<div class="wp-block-sgs-nav-bar-menu"><nav class="sgs-nav-bar-menu__bar" data-magnet>${ items }</nav></div>`;

describe( 'nav bar label magnet catch area (split item)', () => {
	beforeEach( () => {
		require( '../../src/shared/effects/label-magnet' ).initLabelMagnet.mockClear();
	} );

	test( 'a split item binds the row holding the link and its chevron; a plain item binds its link only', () => {
		const [ split, plain ] = load( bar( SPLIT + PLAIN ) );
		expect( split.classList.contains( 'sgs-nav-bar-menu__submenu-root' ) ).toBe( true );
		expect( split.contains( document.querySelector( '.sgs-nav-bar-menu__subtoggle' ) ) ).toBe( true );
		expect( plain.classList.contains( 'sgs-nav-bar-menu__link' ) ).toBe( true );
		expect( plain.querySelector( '.sgs-nav-bar-menu__subtoggle' ) ).toBeNull();
	} );

	test( 'a link whose parent is the bar itself (no wrapper) never binds the whole bar', () => {
		const [ only ] = load( bar( '<a class="sgs-nav-bar-menu__link" href="/x/"><span class="sgs-nav-bar-menu__link-text sgs-nav-bar-menu__magnet-target">X</span></a><button class="sgs-nav-bar-menu__subtoggle"></button>' ) );
		expect( only.classList.contains( 'sgs-nav-bar-menu__link' ) ).toBe( true );
	} );
} );
} );
