// parity/lib/devtools.mjs::settleAfter, ::pageDwell and ::motionLeft: what a read waits on after an action (a hover, a click, a resize,
// a page load) instead of a fixed number of milliseconds a busy machine can overrun. A page script that reacts 100 ms after the action
// and a 300 ms transition are both finished when the call returns, however slow the machine; a slow background animation and an endless
// spinner are not waited for; a page whose timers never run (a virtual clock) does not hang the call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { settleAfter, pageDwell, motionLeft } from '../../parity/lib/devtools.mjs';

const PAGE = `<style>
#a{background:rgb(255,0,0);transition:background-color 300ms linear}
#a.late{background:rgb(0,0,255)}
@keyframes spin{to{transform:rotate(1turn)}}
.spin{animation:spin 1s linear infinite}
@keyframes drift{to{opacity:.9}}
.drift{animation:drift 600s linear forwards}
@keyframes short{to{opacity:.5}}
.short{animation:short 900ms linear forwards}
</style>
<div id="a" onmouseenter="setTimeout(()=>this.classList.add('late'),100)">a</div><i class="spin">*</i><b class="drift">d</b><u id="s">s</u>`;

async function withPage( fn, { clock = false } = {} ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage();
		clock && await page.clock.install();
		await page.setContent( PAGE );
		await fn( page );
	} finally {
		await browser.close();
	}
}

test( 'MUST FAIL: a hover a script answers 100 ms late and a 300 ms transition are both over when the call returns', async () => {
	await withPage( async ( page ) => {
		await page.mouse.move( 30, 15 );
		const r = await settleAfter( page, 150, { cap: 20000 } );
		assert.equal( r.settled, true, 'ended by the ceiling' );
		assert.equal( await page.evaluate( () => getComputedStyle( document.getElementById( 'a' ) ).backgroundColor ), 'rgb(0, 0, 255)' );
		assert.equal( await page.evaluate( () => document.getElementById( 'a' ).getAnimations().filter( ( x ) => 'running' === x.playState ).length ), 0 );
	} );
} );

test( 'MUST FAIL: an animation that ends within the ceiling is waited for to its end, and one that ends far beyond it, like an endless one, is not', async () => {
	await withPage( async ( page ) => {
		await page.evaluate( () => document.getElementById( 's' ).classList.add( 'short' ) );
		assert.equal( await page.evaluate( motionLeft, 2000 ), 1, 'the 900 ms animation counts, the 600 s drift and the endless spinner do not' );
		const r = await settleAfter( page, 0, { cap: 20000 } );
		assert.equal( r.settled, true );
		assert.equal( await page.evaluate( () => getComputedStyle( document.getElementById( 's' ) ).opacity ), '0.5', 'the short animation ran to its end' );
		assert.equal( await page.evaluate( () => document.querySelector( '.spin' ).getAnimations()[ 0 ].playState ), 'running', 'the endless one is left running' );
	} );
} );

test( 'MUST FAIL: a page whose timers never run (a virtual clock) does not hang the dwell or the settle', async () => {
	await withPage( async ( page ) => {
		await pageDwell( page, 50 );
		const r = await settleAfter( page, 50, { cap: 500 } );
		assert.equal( typeof r.settled, 'boolean' );
	}, { clock: true } );
} );
