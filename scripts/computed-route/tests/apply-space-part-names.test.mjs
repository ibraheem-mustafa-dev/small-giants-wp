// lib/apply-space.mjs::selectorKit: the name a rule gives a part must answer to no other kind of part. A part that wears two variant
// classes is named by the one that is its own; where every one it wears is worn by another kind too, that kind is left out.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadChromium } from '../lib/fill-read.mjs';
import { selectorKit } from '../lib/apply-space.mjs';

const pages = JSON.parse( fs.readFileSync( new URL( './fixtures/part-names-two-kinds.json', import.meta.url ), 'utf8' ) );

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

// The name of each element `find` matches, and how many elements of the block that name answers to.
const names = async ( html, find ) => {
	const p = await browser.newPage();
	await p.setContent( `<body>${ html }</body>` );
	const out = await p.evaluate( ( [ kit, pick ] ) => {
		const root = document.body.firstElementChild;
		const { selector } = new Function( `return ${ kit }` )()( root );
		return [ ...root.querySelectorAll( pick ) ].map( ( e ) => {
			const name = selector( e );
			const hit = [ ...root.querySelectorAll( `:scope ${ name }` ) ];
			return { name, reaches: hit.length, own: hit.includes( e ) };
		} );
	}, [ selectorKit.toString(), find ] );
	await p.close();
	return out;
};
const one = async ( html, find ) => ( await names( html, find ) )[ 0 ];

test( 'MUST FAIL: a button that borrows another button\'s look is named by the variant that is its own', async () => {
	assert.deepEqual( await one( pages.form, '.sgs-form__button--reset' ), { name: '.sgs-form__button.sgs-form__button--reset', reaches: 1, own: true } );
} );

test( 'MUST FAIL: the button whose look is borrowed is named with the borrower left out', async () => {
	assert.deepEqual( await one( pages.form, '.sgs-form__button--prev:not(.sgs-form__button--reset)' ), { name: '.sgs-form__button.sgs-form__button--prev:not(.sgs-form__button--reset)', reaches: 1, own: true } );
} );

test( 'MUST FAIL: menu rows with a submenu and rows without one are named apart', async () => {
	const rows = await names( pages.menu, '.sgs-nav-drawer-menu__item' );
	const plain = { name: '.sgs-nav-drawer-menu__item:not(.sgs-nav-drawer-menu__item--has-submenu)', reaches: 2, own: true };
	const parent = { name: '.sgs-nav-drawer-menu__item.sgs-nav-drawer-menu__item--has-submenu', reaches: 4, own: true };
	assert.deepEqual( rows, [ plain, parent, parent, parent, parent, plain ] );
} );

test( 'control: a button whose first variant no other wears keeps its name', async () => {
	assert.equal( ( await one( pages.form, '.sgs-form__button--submit' ) ).name, '.sgs-form__button.sgs-form__button--submit' );
	assert.equal( ( await one( pages.form, '.sgs-form__button--next' ) ).name, '.sgs-form__button.sgs-form__button--next' );
} );

test( 'MUST FAIL: invented: in a price list, three tags share a variant, one adds its own, and each is named apart', async () => {
	const tags = '<ul class="sgs-menu"><li><span class="sgs-menu__tag sgs-menu__tag--pill">Vegan</span></li><li><span class="sgs-menu__tag sgs-menu__tag--pill sgs-menu__tag--warn">Nuts</span></li><li><span class="sgs-menu__tag sgs-menu__tag--pill sgs-menu__tag--new">New</span></li></ul>';
	assert.deepEqual( await names( tags, '.sgs-menu__tag' ), [
		{ name: '.sgs-menu__tag:not(.sgs-menu__tag--warn):not(.sgs-menu__tag--new)', reaches: 1, own: true },
		{ name: '.sgs-menu__tag.sgs-menu__tag--warn', reaches: 1, own: true },
		{ name: '.sgs-menu__tag.sgs-menu__tag--new', reaches: 1, own: true },
	] );
} );

test( 'control: invented: parts of one kind keep one name between them', async () => {
	const cards = '<div class="sgs-menu"><article class="sgs-menu__card sgs-menu__card--flat">A</article><article class="sgs-menu__card sgs-menu__card--flat">B</article></div>';
	assert.deepEqual( ( await names( cards, '.sgs-menu__card' ) ).map( ( n ) => n.name ), [ '.sgs-menu__card', '.sgs-menu__card' ] );
} );
