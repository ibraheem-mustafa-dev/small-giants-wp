// What the draft read carries for a glyph (lib/fill-read-collect.mjs::collectMany `glyphInk`): an svg asset's source, an inline svg's markup, a typed
// glyph's canvas ink and whether the glyph element paints a ground or an edge of its own; a cut-off for an asset that never answers.
// Split from fill-glyph-ink.test.mjs because each test starts a browser. Run: node tools/run-tests.mjs tests/fill-glyph-ink-read.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { draftInkShare } from '../lib/fill-glyph-ink.mjs';

const ASSET = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/></svg>';

test( 'the draft read carries the svg asset\'s source, an inline svg\'s markup and a typed glyph\'s canvas ink; words and a raster image carry none', async () => {
	const { default: os } = await import( 'node:os' );
	const { default: path } = await import( 'node:path' );
	const { serveDraft } = await import( '../lib/draft.mjs' );
	const { readDraft } = await import( '../lib/fill-read.mjs' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-glyph-ink-' ) );
	fs.writeFileSync( path.join( dir, 'mark.svg' ), ASSET );
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:26px sans-serif} .box{display:block;width:60px;height:30px}</style></head><body>
<img class="asset" src="mark.svg" width="21" height="21" alt="">
<svg class="inline" width="30" height="30" viewBox="0 0 24 24"><path d="M2 12h20" stroke="#000" stroke-width="2"/></svg>
<span class="typed">+</span>
<span class="bold" style="font-weight:900">+</span>
<span class="cross">×</span>
<span class="words box">Plus words</span>
<img class="raster" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10" alt="">
<svg class="tile-bg" width="30" height="30" viewBox="0 0 24 24" style="background:#25d366"><path d="M2 12h20" stroke="#000" stroke-width="2"/></svg>
<svg class="tile-border" width="30" height="30" viewBox="0 0 24 24" style="border:2px solid #000"><path d="M2 12h20" stroke="#000" stroke-width="2"/></svg>
<svg class="tile-clear" width="30" height="30" viewBox="0 0 24 24" style="background:rgba(0,0,0,0);border:0 solid #000"><path d="M2 12h20" stroke="#000" stroke-width="2"/></svg>
<svg class="tile-black" width="30" height="30" viewBox="0 0 24 24" style="background:#000"><path d="M2 12h20" stroke="#fff" stroke-width="2"/></svg>
</body></html>` );
	const served = await serveDraft( dir );
	try {
		const tree = [ '.asset', '.inline', '.typed', '.words', '.raster', '.tile-bg', '.tile-border', '.tile-clear', '.tile-black', '.bold', '.cross' ].map( ( draftRef ) => ( { name: 'sgs/responsive-logo', draftRef, attributes: {} } ) );
		const read = await readDraft( { url: served.url, nodes: skeletonNodes( tree ), headless: true, sweep: false } );
		const at = ( i ) => read.widths[ 1440 ][ `${ i }:` ].glyphInk;
		assert.ok( /<svg\b/.test( at( 0 )?.markup ?? '' ), 'the img of an svg file carries the file\'s source' );
		assert.ok( Math.abs( draftInkShare( at( 0 ).markup ) - 20 / 24 ) < 0.01 );
		assert.ok( /<svg\b/.test( at( 1 )?.markup ?? '' ), 'the inline svg carries its markup' );
		const typed = at( 2 )?.text;
		assert.ok( typed && typed.w > 6 && typed.w < 26, `a plus at 26px has an ink box of about 15px, got ${ JSON.stringify( typed ) }` );
		// The line the typed mark is drawn with, px: thin at the regular weight, thicker in bold, and the same on the slant as upright.
		assert.ok( typed.stroke > 1 && typed.stroke < 4, `a regular plus at 26px draws a line of about 2px, got ${ typed.stroke }` );
		assert.ok( at( 9 ).text.stroke > typed.stroke * 1.3, `the bold plus draws a thicker line, got ${ at( 9 ).text.stroke } against ${ typed.stroke }` );
		assert.ok( Math.abs( at( 10 ).text.stroke - typed.stroke ) < 0.6, `a slanted line is measured across, got ${ at( 10 ).text.stroke } against ${ typed.stroke }` );
		assert.equal( at( 3 ), null, 'a box of words carries no glyph ink' );
		assert.equal( at( 4 ), null, 'a raster image carries no glyph ink' );
		assert.equal( at( 1 ).boxed, false, 'a bare inline svg paints no ground or edge' );
		assert.equal( at( 5 ).boxed, true, 'an svg with a background colour is boxed' );
		assert.equal( at( 6 ).boxed, true, 'an svg with a border is boxed' );
		assert.equal( at( 7 ).boxed, false, 'a transparent background and a zero border paint nothing' );
		assert.equal( at( 8 ).boxed, true, 'a solid colour with no blue in it is a ground' );
	} finally {
		await served.close();
	}
} );

test( 'MUST FAIL: an svg asset that never answers is cut after a few seconds: the collect still returns, with no ink read for that glyph', { timeout: 60000 }, async () => {
	const { default: net } = await import( 'node:net' );
	const { loadChromium } = await import( '../lib/fill-read.mjs' );
	const { collectMany } = await import( '../lib/fill-read-collect.mjs' );
	const { PAINT_SRC } = await import( '../../parity/lib/paint.mjs' );
	const { chromium } = await loadChromium();
	// A server that accepts the request and never writes a byte back: an external asset that hangs.
	const sockets = new Set();
	const hang = net.createServer( ( sock ) => { sockets.add( sock ); sock.on( 'error', () => {} ); sock.on( 'close', () => sockets.delete( sock ) ); } );
	await new Promise( ( done ) => hang.listen( 0, '127.0.0.1', done ) );
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( `<body><img class="slow" src="http://127.0.0.1:${ hang.address().port }/slow.svg" width="21" height="21" alt=""></body>`, { waitUntil: 'commit' } );
		await page.waitForSelector( '.slow', { state: 'attached' } );
		const collect = String( () => ( { styles: {} } ) );
		const resolve = String( ( f ) => document.querySelector( f ) );
		const started = Date.now();
		const read = await Promise.race( [
			page.evaluate( collectMany, [ [ { id: 'a', finder: '.slow', mark: null } ], collect, resolve, PAINT_SRC, [], null, 'data-x' ] ),
			new Promise( ( done ) => setTimeout( () => done( 'HUNG' ), 20000 ) ),
		] );
		assert.notEqual( read, 'HUNG', 'the collect waited on an asset that never answers' );
		assert.equal( read.a.glyphInk, null, 'a glyph whose asset never answered has no ink read' );
		assert.ok( Date.now() - started < 15000, `the cut-off came after a few seconds (${ Date.now() - started }ms)` );
	} finally {
		await browser.close();
		sockets.forEach( ( sock ) => sock.destroy() );
		await new Promise( ( done ) => hang.close( done ) );
	}
} );

