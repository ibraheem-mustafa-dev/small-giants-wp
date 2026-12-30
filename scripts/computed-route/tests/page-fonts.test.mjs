// lib/page-fonts.mjs, lib/live-placeholders.mjs and lib/fill-read-letters.mjs: a page is read with its own web fonts and with its parts
// loaded, or it is opened again, and a reading that cannot be had is refused or left out by name.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { loadChromium } from '../lib/fill-read.mjs';
import { openDraft, openLive } from '../lib/pairs-page.mjs';
import { fontsArrived, fontsMissing, onFreshPage, watchFonts } from '../lib/page-fonts.mjs';
import { fontsMissing as asked } from '../lib/part-look-run.mjs';
import { placeholdersGone, UNLOADED } from '../lib/live-placeholders.mjs';
import { lettersIn, readLettersTwice } from '../lib/fill-read-letters.mjs';

let browser, server, url, opened, fontAnswer, skeleton;
const HTML = () => `<!doctype html><style>@font-face{font-family:Own;src:url(/own.woff2)}p{font-family:Own}</style><div id="dc-root"><p>Rice</p></div>${ skeleton( opened ) ? '<div class="wp-block-totals"><span class="wc-block-components-skeleton__element">x</span></div>' : '' }`;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	server = http.createServer( ( req, res ) => {
		if ( req.url.startsWith( '/own' ) ) {
			res.writeHead( fontAnswer( opened ), { 'cache-control': 'no-store', 'content-type': 'font/woff2' } );
			return res.end( 'not a font' );
		}
		'/favicon.ico' !== req.url && opened++;
		res.writeHead( 200, { 'content-type': 'text/html', 'cache-control': 'no-store' } );
		return res.end( HTML() );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	url = `http://127.0.0.1:${ server.address().port }/`;
} );
after( async () => {
	await browser?.close();
	server?.close();
} );
beforeEach( () => {
	opened = 0;
	fontAnswer = () => 503;
	skeleton = () => false;
} );

test( 'MUST FAIL: Apply refuses a draft or a clone whose web font never arrives, after three openings', async () => {
	// The file arrives and is no font, so nothing but the face itself says it is missing.
	fontAnswer = () => 200;
	await assert.rejects( openDraft( browser, { draft: { url } }, 900 ), ( e ) => 'DraftLoadError' === e.name && /web fonts did not load after 3 tries/.test( e.message ) );
	assert.equal( opened, 3 );
	opened = 0;
	fontAnswer = () => 503;
	await assert.rejects( openLive( browser, { live: { url } }, 900 ), /web fonts did not load after 3 tries/ );
	assert.equal( opened, 3 );
	assert.equal( browser.contexts().length, 0, 'every page it opened is closed' );
} );

test( 'a font file the page names and its server does not have is named once, and the page is read as it shows', async () => {
	fontAnswer = () => 404;
	const lines = [];
	for ( let i = 0; i < 2; i++ ) {
		const page = watchFonts( await browser.newPage() );
		await page.goto( `${ url }?absent` );
		await fontsArrived( page, { log: ( l ) => lines.push( l ) } );
		await page.close();
	}
	assert.equal( lines.length, 1 );
	assert.match( lines[ 0 ], /does not exist.*own\.woff2/ );
	opened = 0;
	await ( await openDraft( browser, { draft: { url } }, 900 ) ).close();
	assert.equal( opened, 1, 'a draft with such a slip is opened once' );
} );

test( 'MUST FAIL: a face missing at a later moment starts the reading again on a fresh page, and the good reading is the one kept', async () => {
	const missing = [ [], [ 'Own 400' ], [], [] ];
	const seen = [];
	const read = await onFreshPage( browser, async ( tabs, turn ) => {
		const page = await tabs.newPage();
		await fontsArrived( page, { missingOn: async () => missing.shift() } );
		seen.push( `open ${ turn }` );
		await fontsArrived( page, { missingOn: async () => missing.shift() } );
		return `read ${ turn }`;
	} );
	assert.equal( read, 'read 2' );
	assert.deepEqual( seen, [ 'open 1', 'open 2' ] );
	await Promise.all( browser.contexts().map( ( c ) => c.close() ) );
} );

test( 'the openers and the measuring helper ask a page for its fonts in the same words', () => {
	assert.equal( fontsMissing.toString(), asked.toString() );
} );

test( 'any other failure is not tried again', async () => {
	let turns = 0;
	await assert.rejects( onFreshPage( browser, async () => {
		turns++;
		throw new Error( 'no such part' );
	} ), /no such part/ );
	assert.equal( turns, 1 );
} );

test( 'MUST FAIL: a clone still showing a loading placeholder is opened again; one that never goes is marked and named, not the page', async () => {
	fontAnswer = () => 404;
	const lines = [];
	const open = ( address ) => onFreshPage( browser, async ( tabs, turn ) => {
		const page = await tabs.newPage();
		await page.goto( address );
		const names = await placeholdersGone( page, { address, turn, polls: 1, log: ( l ) => lines.push( l ) } );
		const marked = await page.evaluate( ( m ) => [ ...document.querySelectorAll( `[${ m }]` ) ].map( ( e ) => e.className ), UNLOADED );
		await page.close();
		return { names, marked };
	} );
	skeleton = ( n ) => n < 2;
	assert.deepEqual( await open( `${ url }?slow` ), { names: [], marked: [] } );
	assert.equal( opened, 2 );
	opened = 0;
	skeleton = () => true;
	assert.deepEqual( await open( `${ url }?never` ), { names: [ 'wp-block-totals' ], marked: [ 'wp-block-totals' ] } );
	assert.equal( opened, 3 );
	assert.deepEqual( await open( `${ url }?never` ), { names: [], marked: [ 'wp-block-totals' ] }, 'a later opening does not wait for it again' );
	assert.equal( opened, 4 );
	assert.equal( lines.length, 1 );
	assert.match( fs.readFileSync( new URL( '../lib/apply-space.mjs', import.meta.url ), 'utf8' ), new RegExp( `closest\\( '\\[${ UNLOADED }\\]' \\)` ) );
} );

test( 'MUST FAIL: a width in letters is read twice, and one that differs is named and not used', async () => {
	const result = { declared: { 900: { a: { 'max-width': '32ch' }, b: { 'max-width': '20ch' }, c: { 'max-width': '300px' }, d: { width: '10ch' } } }, widths: { 900: { a: { styles: { 'max-width': '320px' } }, b: { styles: { 'max-width': '200px' } }, c: { styles: { 'max-width': '300px' } }, d: { styles: { width: '90px' } } } } };
	const trouble = [];
	const asked = [];
	await readLettersTwice( { result, jobs: [ { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd', reveal: { by: 'click' } } ], widths: [ 900 ], trouble, again: async ( width, list ) => {
		asked.push( ...list.map( ( j ) => j.id ) );
		return { a: { styles: { 'max-width': '288px' } }, b: { styles: { 'max-width': '200px' } } };
	} } );
	assert.deepEqual( asked, [ 'a', 'b' ] );
	assert.deepEqual( trouble, [ 'a max-width at 900px (32ch) read 320px and then 288px' ] );
	assert.deepEqual( [ result.widths[ 900 ].a.styles, result.declared[ 900 ].a ], [ {}, {} ] );
	assert.equal( result.widths[ 900 ].b.styles[ 'max-width' ], '200px' );
	assert.deepEqual( lettersIn( { x: { width: 'calc(3ch + 2px)', height: '4ch' }, y: undefined } ), { x: [ 'width' ] } );
} );
