// The wait for a page's own work after an action (lib/pending-work.mjs). MUST FAIL: a fixed wait takes the whole time on an
// idle page; this one returns at once, waits for a timer, an interval or a finite animation that is due, and never past its limit.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { settleWork, watchWork, workDue } from '../lib/pending-work.mjs';

let browser;
let page;
before( async () => {
	browser = await chromium.launch( { headless: true } );
	page = await browser.newPage();
	await page.setContent( '<style>@keyframes in{from{opacity:0}to{opacity:1}} .in{animation:in 200ms linear} .spin{animation:in 1s linear infinite} .slow{transition:opacity 5s}</style><p id="p">x</p>' );
	await page.evaluate( watchWork );
} );
after( async () => {
	await browser?.close();
} );

const waited = async ( ms ) => {
	const from = Date.now();
	await settleWork( page, ms );
	return Date.now() - from;
};

test( 'MUST FAIL: an idle page is not waited on, nor an endless animation, a transition or a timer due after the limit', async () => {
	assert.ok( await waited( 3000 ) < 1500 );
	await page.evaluate( () => {
		const p = document.getElementById( 'p' );
		p.className = 'spin slow';
		void p.offsetWidth;
		p.style.opacity = '0';
		window.far = setTimeout( () => {}, 60000 );
	} );
	assert.equal( await workDue( page, 3000 ), false );
	await page.evaluate( () => {
		clearTimeout( window.far );
		document.getElementById( 'p' ).className = '';
	} );
} );

test( 'MUST FAIL: a due timer, one a timer sets, an interval and a finite animation are each waited for', async () => {
	await page.evaluate( () => setTimeout( () => setTimeout( () => ( document.body.dataset.done = 'y' ), 150 ), 150 ) );
	await settleWork( page, 3000 );
	assert.equal( await page.evaluate( () => document.body.dataset.done ), 'y' );
	await page.evaluate( () => ( window.tick = setInterval( () => {}, 100 ) ) );
	assert.equal( await workDue( page, 500 ), true );
	await page.evaluate( () => clearInterval( window.tick ) );
	await page.evaluate( () => ( document.getElementById( 'p' ).className = 'in' ) );
	assert.equal( await workDue( page, 500 ), true );
	await settleWork( page, 3000 );
	assert.equal( await page.evaluate( () => document.getAnimations().filter( ( a ) => 'running' === a.playState ).length ), 0 );
} );

test( 'MUST FAIL: a cancelled timer is not waited for, and a long one is waited for no longer than the limit', async () => {
	await page.evaluate( () => clearTimeout( setTimeout( () => {}, 500 ) ) );
	assert.equal( await workDue( page, 3000 ), false );
	await page.evaluate( () => ( window.long = setTimeout( () => {}, 800 ) ) );
	const took = await waited( 900 );
	assert.ok( took >= 700 && took < 1800, String( took ) );
} );

test( 'a page with no watch is waited on for the whole time', async () => {
	const bare = await browser.newPage();
	const from = Date.now();
	await settleWork( bare, 300 );
	assert.ok( Date.now() - from >= 300 );
	await bare.close();
} );

test( 'MUST FAIL: a page whose clock a harness drives is never watched', async () => {
	const held = await browser.newPage();
	await held.evaluate( () => ( window.__sgsHarness = {} ) );
	await held.evaluate( watchWork );
	assert.equal( await held.evaluate( () => typeof window.__sgsRest ), 'undefined' );
	await held.close();
} );

test( 'MUST FAIL: a render sliced across message-port tasks, as React schedules one, is waited for', async () => {
	// 30 slices of 8 ms, each posting the next, that show their result in the last one.
	await page.evaluate( () => {
		delete document.body.dataset.rendered;
		const channel = new MessageChannel();
		let slices = 30;
		channel.port1.onmessage = () => {
			const end = performance.now() + 8;
			while ( performance.now() < end ) {}
			if ( --slices ) {
				channel.port2.postMessage( null );
			} else {
				document.body.dataset.rendered = 'y';
			}
		};
		channel.port2.postMessage( null );
	} );
	await settleWork( page, 3000 );
	assert.equal( await page.evaluate( () => document.body.dataset.rendered ), 'y' );
} );

test( 'MUST FAIL: a component the draft fetches when a panel first shows it is waited for', async () => {
	const { createServer } = await import( 'node:http' );
	const server = createServer( ( req, res ) => {
		if ( '/part' === req.url ) {
			setTimeout( () => res.end( 'part' ), 250 );
			return;
		}
		res.setHeader( 'content-type', 'text/html' );
		res.end( '<p>x</p>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const own = await browser.newPage();
	try {
		await own.goto( `http://127.0.0.1:${ server.address().port }/` );
		await own.evaluate( watchWork );
		await own.evaluate( () => {
			fetch( '/part' ).then( ( r ) => r.text() ).then( ( t ) => ( document.body.dataset.part = t ) );
		} );
		await settleWork( own, 3000 );
		assert.equal( await own.evaluate( () => document.body.dataset.part ), 'part' );
		// A fetch that failed is not waited for any longer.
		await own.evaluate( () => {
			fetch( 'http://127.0.0.1:1/' ).catch( () => {} );
		} );
		const from = Date.now();
		await settleWork( own, 8000 );
		assert.ok( Date.now() - from < 6000 );
	} finally {
		await own.close();
		server.closeAllConnections();
		server.close();
	}
} );
