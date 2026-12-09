/**
 * src/shared/nav-interactivity/custom-css-scope.js: a drawer or mega panel moved to <body>
 * keeps its block's Custom CSS scope classes, and gives them back when moved home.
 */
import {
	carryCustomCssScope,
	dropCustomCssScope,
} from '../../src/shared/nav-interactivity/custom-css-scope';

function mount() {
	document.body.innerHTML =
		'<div class="sgs-c-r1bag sgs-cart sgs-cart-6ac04cc2"><div class="inner sgs-c-outer2"><dialog class="sgs-cart__panel sgs-cart-6ac04cc2"><img class="sgs-cart__item-thumb"></dialog></div></div>' +
		'<style>.sgs-c-r1bag.sgs-c-r1bag .sgs-cart__item-thumb{padding:4px}</style>';
	return document.querySelector( 'dialog' );
}

describe( 'carryCustomCssScope', () => {
	test( 'without the carry, a scoped rule stops matching once the dialog leaves its block (negative control)', () => {
		const dialog = mount();
		const thumb = dialog.querySelector( 'img' );
		expect( thumb.matches( '.sgs-c-r1bag.sgs-c-r1bag .sgs-cart__item-thumb' ) ).toBe( true );
		document.body.appendChild( dialog );
		expect( thumb.matches( '.sgs-c-r1bag.sgs-c-r1bag .sgs-cart__item-thumb' ) ).toBe( false );
	} );

	test( 'copies every ancestor scope class, and only scope classes, before the move', () => {
		const dialog = mount();
		const added = carryCustomCssScope( dialog );
		expect( added.sort() ).toEqual( [
			'sgs-c-outer2',
			'sgs-c-r1bag',
			'sgs-cc-outer2',
			'sgs-cc-r1bag',
		] );
		expect( dialog.classList.contains( 'sgs-cart' ) ).toBe( false );
		document.body.appendChild( dialog );
		expect( dialog.querySelector( 'img' ).matches( '.sgs-c-r1bag.sgs-c-r1bag .sgs-cart__item-thumb' ) ).toBe( true );
		expect( dialog.matches( '.sgs-c-r1bag.sgs-c-r1bag.sgs-cart__panel' ) ).toBe( true );
	} );

	test( 'carries the block motion class too, so a part hover inside the moved panel still matches', () => {
		document.body.innerHTML =
			'<div class="sgs-cart cr-ref-header-13 sgs-m-4f61809c16"><dialog class="sgs-cart__panel"><a class="sgs-cart__panel-checkout" data-sgs-mh="self"></a></dialog></div>';
		const dialog = document.querySelector( 'dialog' );
		const checkout = dialog.querySelector( 'a' );
		const rule = '.sgs-m-4f61809c16 .sgs-cart__panel-checkout';
		const moved = dialog.cloneNode( true );
		document.body.appendChild( moved );
		expect( moved.querySelector( 'a' ).matches( rule ) ).toBe( false );
		const added = carryCustomCssScope( dialog );
		expect( added ).toEqual( [ 'sgs-m-4f61809c16' ] );
		expect( dialog.classList.contains( 'cr-ref-header-13' ) ).toBe( false );
		document.body.appendChild( dialog );
		expect( checkout.matches( rule ) ).toBe( true );
	} );

	// The scoper's subject for a rule on the block's own box (includes/class-custom-css-scoper.php::own_box) is
	// `<scope>:where(:not(.sgs-cc-<key>))`; jsdom does not evaluate `:where()`, so the same match is asserted with the
	// bare `:not()` (the served selector is asserted by tests/shared/custom-css-scope-cases.json).
	const OWN = ( key ) => `.sgs-c-${ key }.sgs-c-${ key }:not(.sgs-cc-${ key })`;

	test( "a carried panel never takes the rules of the block's own box: the basket's 48px height stays on the button (MUST FAIL without the marker)", () => {
		const dialog = mount();
		const root = document.querySelector( '.sgs-cart' );
		expect( root.matches( OWN( 'r1bag' ) ) ).toBe( true );
		carryCustomCssScope( dialog );
		document.body.appendChild( dialog );
		expect( dialog.matches( OWN( 'r1bag' ) ) ).toBe( false );
		expect( dialog.matches( `${ OWN( 'r1bag' ) }:not(.x)` ) ).toBe( false );
		// Negative control: the rules for its contents still reach it.
		expect(
			dialog
				.querySelector( 'img' )
				.matches( '.sgs-c-r1bag.sgs-c-r1bag .sgs-cart__item-thumb' )
		).toBe( true );
	} );

	test( "a moved element that is the block's own root keeps its own box rules (the nav drawer's dialog width)", () => {
		document.body.innerHTML =
			'<header class="sgs-c-head1"><dialog class="sgs-c-drw1 sgs-nav-drawer"></dialog></header>';
		const dialog = document.querySelector( 'dialog' );
		const added = carryCustomCssScope( dialog );
		expect( added ).toEqual( [ 'sgs-c-head1', 'sgs-cc-head1' ] );
		document.body.appendChild( dialog );
		expect( dialog.matches( OWN( 'drw1' ) ) ).toBe( true );
		expect( dialog.matches( OWN( 'head1' ) ) ).toBe( false );
	} );

	test( 'dropCustomCssScope removes only what was added', () => {
		const dialog = mount();
		dialog.classList.add( 'sgs-c-own' );
		const added = carryCustomCssScope( dialog );
		dropCustomCssScope( dialog, added );
		expect( [ ...dialog.classList ] ).toEqual( [ 'sgs-cart__panel', 'sgs-cart-6ac04cc2', 'sgs-c-own' ] );
	} );
} );
