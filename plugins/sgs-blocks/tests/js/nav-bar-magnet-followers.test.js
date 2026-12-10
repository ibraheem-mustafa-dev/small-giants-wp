/**
 * The carets that ride the item magnet with the label (src/blocks/nav-bar-menu/magnet-followers.js): the item's own trigger
 * caret in every branch the block prints it (inside the button beside the label, or inside a separate toggle button), never a
 * sub-item's caret inside the item's panel.
 */
const { itemCarets } = require( '../../src/blocks/nav-bar-menu/magnet-followers' );

const mount = ( html ) => {
	document.body.innerHTML = html;
	return document.querySelector( '.sgs-nav-bar-menu__magnet-target' );
};
const CARET = '<span class="sgs-nav-bar-menu__caret"></span>';

describe( 'itemCarets', () => {
	test( 'a button item: the caret beside the label follows', () => {
		const label = mount( `<li class="sgs-nav-bar-menu__item"><div class="sgs-nav-bar-menu__mega"><button class="sgs-nav-bar-menu__link"><span class="sgs-nav-bar-menu__label sgs-nav-bar-menu__magnet-target">A</span>${ CARET }</button></div></li>` );
		expect( itemCarets( label ) ).toHaveLength( 1 );
	} );

	test( 'a link item: the caret in the separate toggle button follows', () => {
		const label = mount( `<li class="sgs-nav-bar-menu__item"><div class="sgs-nav-bar-menu__submenu-root"><a class="sgs-nav-bar-menu__link"><span class="sgs-nav-bar-menu__link-text sgs-nav-bar-menu__magnet-target">A</span></a><button class="sgs-nav-bar-menu__subtoggle">${ CARET }</button></div></li>` );
		expect( itemCarets( label ) ).toHaveLength( 1 );
	} );

	test( 'MUST FAIL: a sub-item\'s caret inside the item\'s dropdown or mega panel never follows', () => {
		const label = mount( `<li class="sgs-nav-bar-menu__item"><div class="sgs-nav-bar-menu__submenu-root"><a class="sgs-nav-bar-menu__link"><span class="sgs-nav-bar-menu__magnet-target">A</span></a><button class="sgs-nav-bar-menu__subtoggle">${ CARET }</button><ul class="sgs-nav-bar-menu__submenu"><li>${ CARET }</li></ul><div class="sgs-nav-bar-menu__mega-panel-wrap">${ CARET }</div></div></li>` );
		expect( itemCarets( label ) ).toHaveLength( 1 );
	} );

	test( 'an item with no caret, or a label outside any item, has no followers', () => {
		const label = mount( '<li class="sgs-nav-bar-menu__item"><a class="sgs-nav-bar-menu__link"><span class="sgs-nav-bar-menu__magnet-target">A</span></a></li>' );
		expect( itemCarets( label ) ).toEqual( [] );
		expect( itemCarets( mount( '<span class="sgs-nav-bar-menu__magnet-target">A</span>' ) ) ).toEqual( [] );
	} );
} );
