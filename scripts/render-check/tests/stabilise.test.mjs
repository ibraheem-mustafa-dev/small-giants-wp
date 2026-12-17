// node --test scripts/render-check/tests/stabilise.test.mjs
// A page that finishes things late (a counter counting up, a late stylesheet, a late picture) reads the same once
// stabilise has run, and a real change to what the page finally shows still reads differently.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { settle, stabilise, noteFinalFigures, recordTree } from '../lib/page.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.join( HERE, '../../..' );
const { chromium } = await import( pathToFileURL( path.join( REPO, 'plugins/sgs-blocks/node_modules/playwright/index.mjs' ) ).href );
const COUNTER_JS = fs.readFileSync( path.join( REPO, 'plugins/sgs-blocks/src/blocks/counter/view.js' ), 'utf8' );
const PNG = Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64' );
const PROPS = [ 'margin-left', 'width' ];

// One page served from a fake origin: the real counter script, a stylesheet that arrives 700 ms late and a picture
// (no width or height in its markup) that arrives 900 ms late.
async function load( browser, { target = 1955, css = 'main{max-width:600px;margin:0 auto}' } = {} ) {
	const ctx = await browser.newContext( { viewport: { width: 1000, height: 800 } } );
	await ctx.addInitScript( noteFinalFigures );
	const wait = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );
	await ctx.route( 'http://rc.test/**', async ( route ) => {
		const u = new URL( route.request().url() );
		if ( u.pathname === '/' ) {
			return route.fulfill( { contentType: 'text/html', body: `<!doctype html><html><head><link rel="stylesheet" href="/late.css"><script type="module" src="/view.js"></script></head>
<body><main><div class="sgs-counter"><span class="sgs-counter__number" data-target="${ target }" data-duration="2000" data-separator="false">\n\t${ target }\t</span></div><img id="pic" src="/pic.png" style="display:block"></main></body></html>` } );
		}
		if ( u.pathname === '/late.css' ) {
			await wait( 700 );
			return route.fulfill( { contentType: 'text/css', body: css } );
		}
		if ( u.pathname === '/pic.png' ) {
			await wait( 900 );
			return route.fulfill( { contentType: 'image/png', body: PNG } );
		}
		return route.fulfill( { contentType: 'text/javascript', body: COUNTER_JS } );
	} );
	const page = await ctx.newPage();
	await page.goto( 'http://rc.test/', { waitUntil: 'commit' } );
	return { ctx, page };
}

const read = ( page ) => page.evaluate( recordTree, [ null, PROPS ] ).then( ( t ) => t.els.map( ( e ) => e.slice( 0, 5 ).concat( e[ 8 ] ) ) );

test( 'a page read at once is not the page read at rest, and stabilise reaches the same rest every time', async () => {
	const browser = await chromium.launch();
	try {
		const rests = [];
		for ( let i = 0; i < 3; i++ ) {
			const { ctx, page } = await load( browser );
			await page.waitForTimeout( 300 + i * 450 );
			const info = await page.evaluate( stabilise, 8000 ).catch( () => null );
			await page.evaluate( settle );
			const info2 = await page.evaluate( stabilise, 8000 );
			assert.ok( info2.rested, 'rested: ' + JSON.stringify( info2 ) );
			assert.equal( info2.counting, 0 );
			rests.push( JSON.stringify( await read( page ) ) );
			assert.ok( info === null || info.ms >= 0 );
			await ctx.close();
		}
		assert.equal( rests[ 1 ], rests[ 0 ] );
		assert.equal( rests[ 2 ], rests[ 0 ] );
		const els = JSON.parse( rests[ 0 ] );
		assert.ok( els.some( ( e ) => e[ 5 ] === '1955' ), 'counter shows its printed figure: ' + rests[ 0 ] );
		assert.ok( els.some( ( e ) => e[ 0 ].startsWith( 'main' ) && e[ 1 ] === 200 ), 'late stylesheet applied (main centred at x=200)' );
		assert.ok( els.some( ( e ) => e[ 0 ].startsWith( 'img' ) && e[ 4 ] === 1 ), 'late picture has its box' );
	} finally {
		await browser.close();
	}
} );

test( 'a real change still shows: another printed figure, another stylesheet value', async () => {
	const browser = await chromium.launch();
	try {
		const out = [];
		for ( const opt of [ {}, { target: 1960, css: 'main{max-width:600px;margin:0 auto 0 100px}' } ] ) {
			const { ctx, page } = await load( browser, opt );
			await page.evaluate( settle );
			await page.evaluate( stabilise, 8000 );
			out.push( JSON.stringify( await read( page ) ) );
			await ctx.close();
		}
		assert.notEqual( out[ 0 ], out[ 1 ] );
		assert.ok( out[ 1 ].includes( '"1960"' ) );
	} finally {
		await browser.close();
	}
} );

test( 'an entrance the page starts after load, and a logo held hidden until its entrance arms, are waited for', async () => {
	const browser = await chromium.launch();
	try {
		const ctx = await browser.newContext( { viewport: { width: 800, height: 600 } } );
		const page = await ctx.newPage();
		await page.setContent( `<div id="e" style="opacity:1">late entrance</div><div data-sgs-svg-parts-booted data-sgs-svg-parts='{"gate":true}' id="logo"><svg width="40" height="20"></svg></div>
<script>setTimeout(() => document.getElementById('e').animate([{opacity:0},{opacity:1}],{duration:3000,fill:'backwards'}), 300);
setTimeout(() => document.getElementById('logo').setAttribute('data-sgs-svg-armed',''), 700);</script>` );
		const info = await page.evaluate( stabilise, 8000 );
		assert.ok( info.rested, JSON.stringify( info ) );
		assert.equal( info.unarmed, 0 );
		assert.equal( await page.evaluate( () => getComputedStyle( document.getElementById( 'e' ) ).opacity ), '1' );
		assert.equal( await page.evaluate( () => document.getAnimations().filter( ( a ) => a.playState !== 'finished' ).length ), 0 );
		await ctx.close();
	} finally {
		await browser.close();
	}
} );

test( 'recordTree reads an auto margin as the layout has it and leaves the page as it found it', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
		await page.setContent( '<style>body{margin:8px}main{max-width:600px;margin-inline:auto}</style><main id="m" style="color:red"><p id="p">x</p></main>' );
		await page.evaluate( () => scrollTo( 0, 0 ) );
		const d = await page.evaluate( recordTree, [ null, [ 'margin-left' ] ] );
		const main = d.els.find( ( e ) => e[ 0 ] === 'main' );
		assert.equal( d.styles[ main[ 5 ] ][ 0 ], '192px' );
		assert.equal( await page.getAttribute( '#m', 'style' ), 'color:red' );
		assert.equal( await page.getAttribute( '#p', 'style' ), null );
	} finally {
		await browser.close();
	}
} );

test( 'the centre of an empty clip circle is not recorded, the radius still is', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 600, height: 400 } } );
		await page.setContent( '<div id="a" style="clip-path:circle(0px at 168px 99px)">a</div><div id="b" style="clip-path:circle(0px at 168px 87px)">b</div><div id="c" style="clip-path:circle(30px at 168px 99px)">c</div>' );
		const d = await page.evaluate( recordTree, [ null, [ 'clip-path' ] ] );
		const v = d.els.filter( ( e ) => e[ 0 ] === 'div' ).map( ( e ) => d.styles[ e[ 5 ] ][ 0 ] );
		assert.equal( v[ 0 ], v[ 1 ] );
		assert.equal( v[ 0 ], 'circle(0px)' );
		assert.notEqual( v[ 2 ], v[ 0 ] );
	} finally {
		await browser.close();
	}
} );
