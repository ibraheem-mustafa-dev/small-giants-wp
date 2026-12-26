// The skeleton inventory records a typed-star run's letter width beside its box (lib/skeleton-inventory.mjs), on a planted page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readInventory } from '../lib/skeleton-inventory.mjs';

const SRC = '<main data-dc-tpl="1"><div data-dc-tpl="2">★★★★★</div><p data-dc-tpl="3">Five stars</p></main>';
const PAGE = `<body style="margin:0;font:16px sans-serif"><div class="sc-host" data-sc-name="Root"><main data-dc-tpl="1" style="width:600px"><div data-dc-tpl="2">★★★★★</div><p data-dc-tpl="3">Five stars</p></main></div></body>`;

test( 'MUST FAIL: typed stars on a line of their own record the width of the stars, not only of the line', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await p.setContent( PAGE );
		await p.evaluate( ( src ) => { window.__dcAnnotatedTemplate = () => src; window.__dcRootName = () => 'Root'; }, SRC );
		const inventory = await readInventory( { page: p, root: 'main', url: 'about:fixture', shotsDir: null, settle: async () => {} } );
		const by = ( words ) => inventory.elements.find( ( e ) => e.words === words ).box[ 1440 ];
		assert.equal( by( '★★★★★' ).w, 600 );
		assert.ok( by( '★★★★★' ).textW > 30 && by( '★★★★★' ).textW < 120, `textW ${ by( '★★★★★' ).textW }` );
		assert.equal( by( 'Five stars' ).textW, undefined, 'other words record none' );
	} finally {
		await browser.close();
	}
} );
