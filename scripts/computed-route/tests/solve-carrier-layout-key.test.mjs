// collectPair names the draft element that lays the pair's children out (`layoutKey`, collect.mjs::tplKeyOf): Solve reads a layout
// row only against the element the origin map names for the live part (computed-route/lib/solve-carrier.mjs). On a draft page the
// key is that element's stamp; on a page with no draft hosts (the clone) there is none.
// Run: node --test tests/solve-carrier-layout-key.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const read = async ( html, finder ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	const snap = await page.evaluate( collectPair, [ finder, [ 'gap' ], RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	await page.close();
	return snap;
};

// The draft's burger: a nav holding one button, which holds the icon span (two bars) and, when shown, the "Menu" label.
const NAV = ( label ) => `<div class="sc-host" data-sc-name="Root"><nav data-dc-tpl="15" style="display:flex"><button data-dc-tpl="17" style="display:flex;gap:10px"><span data-dc-tpl="18" style="display:flex;flex-direction:column;gap:5px"><i style="display:block;width:22px;height:2px"></i><i style="display:block;width:22px;height:2px"></i></span><span data-dc-tpl="21" style="display:${ label }">Menu</span></button></nav></div>`;

test( 'MUST FAIL: the layout element\'s draft key is the button with its label shown and the icon span without it', async () => {
	const shown = await read( NAV( 'inline' ), { tpl: 'Root/15#0' } );
	assert.equal( shown.layoutKey, 'Root/17#0', 'icon and label: the button lays two items out' );
	assert.equal( shown.styles.gap, '10px' );
	const hidden = await read( NAV( 'none' ), { tpl: 'Root/15#0' } );
	assert.equal( hidden.layoutKey, 'Root/18#0', 'the icon alone: the icon span lays the two bars out' );
	assert.equal( hidden.styles.gap, '5px' );
} );

test( 'MUST FAIL: a row stating its own gap is its own layout box while it shows one button, whatever gap the button has (F61)', async () => {
	const row = await read( `<div class="sc-host" data-sc-name="Root"><div data-dc-tpl="3" style="display:flex;gap:12px"><p style="display:none">note</p><button data-dc-tpl="4" style="display:flex;gap:10px"><span>Next</span><span>→</span></button></div></div>`, { tpl: 'Root/3#0' } );
	assert.equal( row.layoutKey, 'Root/3#0' );
	assert.equal( row.styles.gap, '12px' );
} );

test( 'controls: a page with no draft hosts, and an element with no stamp, carry no key', async () => {
	const clone = await read( '<nav id="n" style="display:flex"><button style="display:flex;gap:10px"><span>a</span><span>b</span></button></nav>', '#n' );
	assert.equal( Object.hasOwn( clone, 'layoutKey' ), false );
	const bare = await read( '<div class="sc-host" data-sc-name="Root"><nav id="n" style="display:flex"><a>x</a><a>y</a></nav></div>', '#n' );
	assert.equal( Object.hasOwn( bare, 'layoutKey' ), false );
} );
