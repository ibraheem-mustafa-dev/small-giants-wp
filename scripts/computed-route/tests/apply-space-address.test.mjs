// How the last pass names a part: a class that several unrelated parts of a block wear is never a part's address.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { selectorKit } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

// The name given to the first element `find` meets, and the words of every element that name reaches.
const named = async ( html, find ) => {
	const p = await browser.newPage();
	await p.setContent( `<div class="root sgs-menu">${ html }</div>` );
	const got = await p.evaluate( ( [ kitSrc, sel ] ) => {
		const root = document.querySelector( '.root' );
		const kit = new Function( `return ${ kitSrc }` )()( root );
		const e = root.querySelector( sel );
		const name = kit.selector( e );
		return { name, part: kit.pick( e ) ?? '', hits: [ ...document.querySelectorAll( `.root ${ name }` ) ].map( ( x ) => x.textContent ) };
	}, [ selectorKit.toString(), find ] );
	await p.close();
	return got;
};

const menu = '<span class="sgs-menu__title sgs-sizing">Brands</span><ul><li><span class="sgs-sizing sgs-place">01</span><b class="sgs-menu__word">Rice</b></li><li><span class="sgs-sizing sgs-place">02</span><b class="sgs-menu__word">Oil</b></li></ul><p><span class="sgs-sizing sgs-place">Own brands</span></p>';

test( 'MUST FAIL: a part wearing only helper classes is named by its place, not by a class other parts wear', async () => {
	assert.deepEqual( await named( menu, 'li span' ), { name: '> ul > li > span', part: '', hits: [ '01', '02' ] } );
	assert.deepEqual( ( await named( menu, 'p span' ) ).hits, [ 'Own brands' ] );
} );

test( 'MUST FAIL: beside another kind of part in the same place it is told apart by its turn', async () => {
	const { hits } = await named( '<div class="sgs-menu__row"><span class="sgs-menu__word sgs-sizing">Rice</span><span class="sgs-sizing">New</span></div>', 'span:not([class*="__"])' );
	assert.deepEqual( hits, [ 'New' ] );
} );

test( 'negative control: a part class keeps its short name, whatever else the part wears', async () => {
	assert.equal( ( await named( menu, '.sgs-menu__title' ) ).name, '.sgs-menu__title' );
	assert.equal( ( await named( menu, 'b' ) ).name, '.sgs-menu__word' );
} );

test( 'negative control: a class only this part wears, on every copy of it, stays its name', async () => {
	const cards = '<div class="sgs-menu__card"><h3 class="wp-block-sgs-heading">One</h3></div><div class="sgs-menu__card"><h3 class="wp-block-sgs-heading">Two</h3></div>';
	assert.deepEqual( await named( cards, 'h3' ), { name: '.wp-block-sgs-heading', part: 'wp-block-sgs-heading', hits: [ 'One', 'Two' ] } );
	assert.equal( ( await named( `<h2 class="wp-block-sgs-heading">Top</h2>${ cards }`, 'h3' ) ).name, 'h3.wp-block-sgs-heading', 'told from another kind of part by its tag' );
} );

test( 'negative control: a library class is named inside the part that holds it', async () => {
	const icons = '<i class="sgs-menu__caret"><b class="lucide">a</b></i><i class="sgs-menu__close"><b class="lucide">b</b></i>';
	assert.deepEqual( ( await named( icons, 'b' ) ), { name: '.sgs-menu__caret .lucide', part: 'lucide', hits: [ 'a' ] } );
} );
