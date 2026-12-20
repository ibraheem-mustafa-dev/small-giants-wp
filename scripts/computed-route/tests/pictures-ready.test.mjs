// The wait for a page's pictures before its sizes are read (lib/pictures-ready.mjs). Indus's About picture comes from another server:
// read before it landed, its natural size was 0 and the saved 500 by 569 was lost. A local server holds each picture back for a set time.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { picturesReady } from '../lib/pictures-ready.mjs';

const { chromium } = createRequire( import.meta.url )( 'playwright' );
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="57"></svg>';
let server;
let browser;
let base;
before( async () => {
	server = http.createServer( ( req, res ) => {
		const [ , kind, ms ] = req.url.split( '/' );
		if ( 'late' === kind ) {
			setTimeout( () => {
				res.writeHead( 200, { 'content-type': 'image/svg+xml' } );
				res.end( SVG );
			}, Number( ms ) );
		} else if ( 'broken' === kind ) {
			setTimeout( () => {
				res.writeHead( 404 );
				res.end();
			}, Number( ms ) );
		} else if ( 'never' !== kind ) {
			res.writeHead( 200, { 'content-type': 'text/html' } );
			res.end( '<!doctype html><body></body>' );
		}
	} );
	await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
	base = `http://127.0.0.1:${ server.address().port }`;
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
	server?.closeAllConnections();
	server?.close();
} );

// The page with `html` in its body (`shadow`: inside an open shadow root), after the wait: how many were missing, each picture's width.
async function waited( html, { shadow = false, cap } = {} ) {
	const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	try {
		await page.goto( base );
		await page.evaluate( ( [ h, s ] ) => {
			const at = s ? document.body.appendChild( document.createElement( 'div' ) ).attachShadow( { mode: 'open' } ) : document.body;
			at.innerHTML = h;
			window.__at = at;
		}, [ html, shadow ] );
		const from = Date.now();
		const missing = await picturesReady( page, cap ? { cap } : {} );
		return { missing, ms: Date.now() - from, widths: await page.evaluate( () => [ ...window.__at.querySelectorAll( 'img' ) ].map( ( i ) => i.naturalWidth ) ) };
	} finally {
		await page.close();
	}
}

test( 'a picture that lands late is waited for, in the page and inside a shadow root', async () => {
	assert.deepEqual( ( await waited( '<img src="/late/700">' ) ).widths, [ 50 ] );
	assert.deepEqual( ( await waited( '<img src="/late/700">', { shadow: true } ) ).widths, [ 50 ] );
} );

test( 'a lazy picture in view is waited for; one the browser never starts holds nothing up', async () => {
	assert.deepEqual( ( await waited( '<img loading="lazy" width="10" height="10" src="/late/700">' ) ).widths, [ 50 ] );
	const far = await waited( '<div style="height:20000px"></div><img loading="lazy" src="/never/1"><img loading="lazy" style="display:none" src="/never/2">', { cap: 5000 } );
	assert.equal( far.missing, 0 );
	assert.ok( far.ms < 2500, `waited ${ far.ms } ms for pictures that were never asked for` );
} );

test( 'a picture that fails ends its wait, and one that never answers ends at the cap', async () => {
	const broken = await waited( '<img src="/broken/300">', { cap: 8000 } );
	assert.equal( broken.missing, 0 );
	assert.ok( broken.ms < 4000, `waited ${ broken.ms } ms after the failure` );
	assert.equal( ( await waited( '<img src="/never/3">', { cap: 600 } ) ).missing, 1 );
} );
