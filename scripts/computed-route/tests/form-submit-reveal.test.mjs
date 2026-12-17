// submitForm on a form whose controls reveal on scroll (the clone reproducing a draft's scroll reveal): the submit button
// has an empty box until it enters the viewport and its transition ends, so a lookup before scrolling sees nothing.
// MUST FAIL: such a button is found and clicked; a form with truly no submit or next button still fails with the same message.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { fillVisible, submitForm, revealInPage } from '../lib/form-submit-page.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( inner, reveal = true, reverse = false ) => {
	const p = await browser.newPage( { viewport: { width: 375, height: 700 } } );
	await p.setContent( `<!doctype html><html><head><style>
		body{margin:0}.gap{height:1800px}.rev{transform:scale(0);opacity:0;transition:transform .9s,opacity .9s}.rev.in{transform:none;opacity:1}
	</style></head><body><div class="gap"></div><form class="sgs-form__inner" onsubmit="event.preventDefault();window.sent=true">${ inner }</form><div class="gap"></div>
	<script>${ reveal ? `const io=new IntersectionObserver((es)=>es.forEach((e)=>${ reverse ? "e.target.classList.toggle('in',e.isIntersecting)" : "e.isIntersecting&&e.target.classList.add('in')" }));document.querySelectorAll('.rev').forEach((e)=>io.observe(e));` : '' }</script></body></html>` );
	return p;
};

test( 'MUST FAIL: a submit button that only gets a box after scrolling into view is found and clicked', async () => {
	const p = await page( '<input type="text" name="n" required><button type="submit" class="rev">Send</button>' );
	const out = await submitForm( p, 0, { marker: 'SGS test' } );
	const sent = await p.evaluate( () => window.sent === true );
	await p.close();
	assert.equal( out.steps, 1 );
	assert.equal( sent, true );
} );

test( 'MUST FAIL: a form with no submit and no next button still fails with the same message', async () => {
	const p = await page( '<input type="text" name="n" required><button type="button" class="rev">Not a submit</button>' );
	await assert.rejects( submitForm( p, 0, { marker: 'SGS test' } ), /neither a submit nor a next button is visible/ );
	await p.close();
} );

test( 'MUST FAIL: a control that never reveals is not forced visible', async () => {
	const p = await page( '<button type="submit" class="rev">Send</button>', false );
	await assert.rejects( submitForm( p, 0 ), /neither a submit nor a next button is visible/ );
	await p.close();
} );

test( 'revealInPage returns when the form is absent', async () => {
	const p = await page( '' );
	await p.evaluate( revealInPage, [ '#none', 500 ] );
	await p.close();
} );

// A page whose window.scrollTo calls are counted (the reveal's scroll through the form is the only caller).
const countingPage = async ( inner ) => {
	const p = await page( inner, false );
	await p.evaluate( () => {
		window.__scrolls = 0;
		const orig = window.scrollTo.bind( window );
		window.scrollTo = ( ...a ) => ( window.__scrolls++, orig( ...a ) );
	} );
	return p;
};
const scrolls = ( p ) => p.evaluate( () => window.__scrolls );

test( 'MUST FAIL: the reveal puts the page back at the scroll position it found', async () => {
	const p = await page( '<input type="text" name="n" required><button type="submit" class="rev">Send</button>' );
	await p.evaluate( () => scrollTo( 0, 40 ) );
	await p.evaluate( revealInPage, [ 'form.sgs-form__inner', 1500 ] );
	const y = await p.evaluate( () => scrollY );
	await p.close();
	assert.equal( y, 40 );
} );

test( 'MUST FAIL: the scroll through a form runs once for a step, not once per pass over the same step', async () => {
	const inner = '<input type="text" name="n" required><button type="button" class="sgs-form__button--next">Next</button>';
	const one = await countingPage( inner );
	await one.evaluate( revealInPage, [ 'form.sgs-form__inner', 500 ] );
	const single = await scrolls( one );
	await one.close();
	assert.ok( single > 1, 'a reveal scrolls more than once' );
	// A next button that never moves a stepless form on: every pass is the same step, so the form is revealed once.
	const stuck = await countingPage( inner );
	await assert.rejects( submitForm( stuck, 0, { settleMs: 200 } ), /more than 14 steps/ );
	const total = await scrolls( stuck );
	await stuck.close();
	assert.equal( total, single );
} );

test( 'MUST FAIL: a control whose reveal reverses when it leaves the viewport is filled, the page stays at the form during the fill, and goes back after it', async () => {
	const p = await page( '<input type="text" name="n" required class="rev"><button type="submit">Send</button>', true, true );
	await p.evaluate( () => scrollTo( 0, 40 ) );
	const empty = await fillVisible( p, 0, { marker: 'SGS test' } );
	const value = await p.evaluate( () => document.querySelector( 'input' ).value );
	const y = await p.evaluate( () => scrollY );
	await p.close();
	assert.deepEqual( empty, [] );
	assert.notEqual( value, '', 'the field was visible while it was filled' );
	assert.equal( y, 40, 'the scroll is restored after the fill' );
} );

test( 'MUST FAIL: a submit button whose reveal reverses is found and clicked, and the page is back where it started afterwards', async () => {
	const p = await page( '<input type="text" name="n" required><button type="submit" class="rev">Send</button>', true, true );
	await p.evaluate( () => scrollTo( 0, 40 ) );
	const out = await submitForm( p, 0, { marker: 'SGS test' } );
	const [ sent, y ] = await p.evaluate( () => [ window.sent === true, scrollY ] );
	await p.close();
	assert.equal( out.steps, 1 );
	assert.equal( sent, true );
	assert.equal( y, 40 );
} );

// A control that fades in over 5s once it enters view, and a second whose fade its end sets off; an endless spinner beside them.
const SLOW = `<style>.slow{opacity:0;transition:opacity 5s}.slow.in{opacity:1}.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(1turn)}}</style>
	<input type="text" name="a" class="slow" id="a"><input type="text" name="b" class="slow" id="b"><i class="spin">*</i><button type="submit">Send</button>
	<script>const a=document.getElementById('a');a.addEventListener('transitionend',()=>document.getElementById('b').classList.add('in'));new IntersectionObserver((es)=>es.forEach((e)=>e.isIntersecting&&a.classList.add('in'))).observe(a);</script>`;

test( 'MUST FAIL: the reveal ends the transitions it sets off, those an ended one sets off included, without playing them; an endless animation keeps running', async () => {
	const p = await page( SLOW, false );
	const t0 = Date.now();
	await p.evaluate( revealInPage, [ 'form.sgs-form__inner', 30000 ] );
	const spent = Date.now() - t0;
	const looks = await p.evaluate( () => [ '#a', '#b' ].map( ( s ) => getComputedStyle( document.querySelector( s ) ).opacity ) );
	const spinning = await p.evaluate( () => document.querySelector( '.spin' ).getAnimations().map( ( a ) => a.playState ) );
	await p.close();
	assert.deepEqual( looks, [ '1', '1' ], 'both fades read at their end' );
	assert.ok( spent < 8000, `ended in ${ spent }ms, not played (5s each, 10s for both) nor held to the 30s cap` );
	assert.deepEqual( spinning, [ 'running' ], 'the endless spinner is left running' );
} );
