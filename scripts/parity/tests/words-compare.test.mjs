// The words check (glyph-contrast.mjs::collectText, auto-compare.mjs::compareText): missing, extra, unreadable and wrong-font
// words between a draft page and a clone, read from planted pages in a real headless browser.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectText } from '../lib/glyph-contrast.mjs';
import { compareText, textKey } from '../lib/auto-compare.mjs';
import { playwrightIndex } from '../lib/playwright-path.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
let browser;
before( async () => {
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: HERE } ) ).href );
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const read = async ( body, css = '' ) => {
	const p = await browser.newPage( { viewport: { width: 600, height: 400 } } );
	await p.setContent( `<!doctype html><html><head><style>body{background:#fff;color:#222;font-family:serif}${ css }</style></head><body>${ body }</body></html>` );
	const out = await collectText( p );
	await p.close();
	return out;
};
const keys = async ( draft, live, css = '' ) => compareText( await read( draft, css ), await read( live, css ) ).map( ( r ) => r.key );

test( 'MUST FAIL: a choice whose words take the colour of their own fill is unreadable', async () => {
	const rows = await keys( '<label style="background:#eee">WhatsApp</label>', '<label style="background:#2c3e50;color:#2c3e50">WhatsApp</label>' );
	assert.deepEqual( rows, [ 'unreadable "whatsapp"' ] );
} );

test( 'MUST FAIL: a button label lost in its button, a missing line, an added line and a changed font are each listed', async () => {
	const rows = await keys(
		'<a style="background:#3a2a22;color:#fff">Start building</a><p>Skip or cancel any time</p><h2>Our story</h2>',
		'<a style="background:#3a2a22;color:#3a2a22">Start building</a><p>Add to cart</p><h2 style="font-family:monospace">Our story</h2>'
	);
	assert.deepEqual( rows, [ 'missing "skip or cancel any time"', 'extra "add to cart"', 'unreadable "start building"', 'font serif -> monospace' ] );
} );

test( 'MUST PASS: dates, prices split over elements, stock counts, lone marks and a waiting slide are no fault', async () => {
	const slide = '<div style="width:200px;overflow:hidden;display:flex"><p style="min-width:200px">First review</p><p style="min-width:200px;opacity:0">Second review</p></div>';
	const rows = await keys(
		`<p>Posts 3 June 2026</p><p>From £9.50</p><p>4 in stock</p><p>✦</p>${ slide }`,
		`<p>Posts 12 July 2027</p><p>From <span>£</span><span>7.00</span></p><p>9 in stock</p><p>→</p>${ slide }`
	);
	assert.deepEqual( rows, [] );
	assert.equal( textKey( '14 July 2026' ), null );
} );

test( 'MUST PASS: a closed disclosure, an underline not grown yet and numbers a list draws itself', async () => {
	const css = 'a.u{position:relative}a.u::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:#222;transform:scaleX(0)}a.f{position:relative}a.f::after{content:"";position:absolute;left:0;width:100%;height:0;background:#222}';
	assert.deepEqual( await keys( '<details><summary>Delivery</summary></details>', '<details><summary>Delivery</summary><p>Yes, anywhere in the country</p></details>' ), [] );
	assert.deepEqual( await keys( '<a>Help</a> <a>Allergens</a>', '<a class="u">Help</a> <a class="f">Allergens</a>', css ), [] );
	assert.deepEqual( await keys( '<p><span>07</span> Orders</p>', '<ol start="7" style="list-style-type:decimal-leading-zero"><li>Orders</li></ol>' ), [] );
} );

test( 'MUST FAIL: invented case, a heading faded out on the clone only', async () => {
	assert.deepEqual( await keys( '<h3>Fresh every morning</h3>', '<div style="opacity:0"><h3>Fresh every morning</h3></div>' ), [ 'unreadable "fresh every morning"' ] );
} );
