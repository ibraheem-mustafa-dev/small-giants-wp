// The words of an element whose text the draft's code puts in as pieces side by side (`{{ material }}, {{ colour }}`) are read as
// the browser draws them, one run with no space added between the pieces (lib/skeleton-inventory.mjs `own`).
// A real browser reads a planted draft; no site, no draft server.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readInventory } from '../lib/skeleton-inventory.mjs';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => browser?.close() );
const words = async ( inner, pieces = null ) => {
	const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	try {
		await p.setContent( `<!doctype html><html><body><div class="sc-host" data-sc-name="Root" data-dc-tpl=""><div data-dc-tpl="99"><main data-dc-tpl="1"><p data-dc-tpl="2">${ inner }</p></main></div></div></body></html>` );
		await p.evaluate( ( list ) => {
			window.__dcAnnotatedTemplate = () => '';
			window.__dcRootName = () => 'Root';
			list && document.querySelector( 'p' ).replaceChildren( ...list.map( ( t ) => document.createTextNode( t ) ) );
		}, pieces );
		return ( await readInventory( { page: p, root: 'main', settle: async () => {} } ) ).elements.find( ( e ) => 'p' === e.tag ).words;
	} finally {
		await p.close();
	}
};

test( 'MUST FAIL: text pieces side by side gain no space of their own', async () => {
	assert.equal( await words( '', [ 'Pilot', ' shape in ', 'Metal', ', ', 'Gold' ] ), 'Pilot shape in Metal, Gold' );
	assert.equal( await words( '', [ '£', '12.50' ] ), '£12.50' );
} );

test( 'NEGATIVE: words either side of an element stay two words, and a space the draft states is kept', async () => {
	assert.equal( await words( 'Pay<b data-dc-tpl="3">£3</b>now' ), 'Pay now' );
	assert.equal( await words( '', [ 'Order ', 'now' ] ), 'Order now' );
} );

test( 'MUST FAIL: a filled-in value in its own inline wrapper gains no space', async () => {
	assert.equal( await words( 'Cat-eye shape in <span class="v">Acetate</span>, <span class="v">Ivory</span>' ), 'Cat-eye shape in Acetate, Ivory' );
	assert.equal( await words( '£<span class="v">129</span>' ), '£129' );
} );

test( 'NEGATIVE: a wrapper drawn as its own box, and a line break, still part the words', async () => {
	assert.equal( await words( '<span style="display:block">Frame</span><span style="display:block">Lens</span>' ), 'Frame Lens' );
	assert.equal( await words( 'Frame<br>Lens' ), 'Frame Lens' );
} );
