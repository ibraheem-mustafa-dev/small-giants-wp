// The draft is read with its finite animations at their end (lib/fill-read-collect.mjs::collectMany): a fade still running is motion, never
// styling. Timers run on; a looping or reversed animation is left alone; the held ones play on after the read. Planted page, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { collectMany } from '../lib/fill-read-collect.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const HTML = `<style>
@keyframes in { from { opacity: 0 } to { opacity: 1 } }
@keyframes part { from { opacity: 0 } to { opacity: .6 } }
@keyframes pulse { from { opacity: .2 } to { opacity: .3 } }
.fade { animation: in 60s linear }
.held { animation: part 60s linear forwards; opacity: .9 }
.still { opacity: .35 }
.loop { animation: pulse 60s linear infinite }
.back { opacity: 1 }
</style><div class="fade">a</div><div class="held">b</div><div class="still">c</div><div class="loop">d</div><div class="back">e</div><img class="pic" src="http://draft.test/late.svg" width="20" height="20" alt=""><div class="late">f</div>`;
// A stand-in for the walker's collector: the one value under test.
const collect = String( ( [ finder ] ) => ( { styles: { opacity: getComputedStyle( document.querySelector( finder ) ).opacity } } ) );
const NAMES = [ 'fade', 'held', 'still', 'loop', 'back', 'pic', 'late' ];

let browser;
let read;
let after_;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	const page = await browser.newPage();
	// The picture's source answers late: the timer below starts a fade while the read waits for it.
	await page.route( 'http://draft.test/late.svg', ( r ) => setTimeout( () => r.fulfill( { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0h2v2H0z"/></svg>', headers: { 'access-control-allow-origin': '*' } } ), 400 ) );
	await page.setContent( HTML );
	await page.evaluate( () => {
		window.ticks = 0;
		setInterval( () => window.ticks++, 20 );
		document.querySelector( '.back' ).animate( [ { opacity: 0.1 }, { opacity: 0.9 } ], { duration: 60000, fill: 'both' } ).reverse();
		setTimeout( () => document.querySelector( '.late' ).animate( [ { opacity: 0 }, { opacity: 1 } ], { duration: 60000 } ), 100 );
	} );
	const jobs = NAMES.map( ( n ) => ( { id: n, finder: `.${ n }`, mark: null } ) );
	const start = await page.evaluate( () => window.ticks );
	read = await page.evaluate( collectMany, [ jobs, collect, String( resolveFinder ), PAINT_SRC, [ 'opacity' ], null, 'data-x' ] );
	after_ = await page.evaluate( ( from ) => ( { ticked: window.ticks - from, fade: ( ( a ) => ( { state: a.playState, at: a.currentTime } ) )( document.querySelector( '.fade' ).getAnimations()[ 0 ] ) } ), start );
} );
after( () => browser?.close() );
const opacity = ( n ) => Number( read[ n ].styles.opacity );

test( 'MUST FAIL: a fade still running is read at its end, one that starts during an await too', () => {
	assert.equal( opacity( 'fade' ), 1 );
	assert.equal( opacity( 'held' ), 0.6, 'a forwards fill ends on its last frame' );
	assert.equal( opacity( 'late' ), 1, 'started while the picture was fetched' );
} );

test( 'negative controls: a stated opacity, a looping animation and a reversed one are not moved to an end', () => {
	assert.equal( opacity( 'still' ), 0.35 );
	assert.ok( opacity( 'loop' ) < 0.31, 'the pulse is inside its own range' );
	assert.ok( opacity( 'back' ) > 0.8, 'the reversed animation is read where it stands, near its start' );
} );

test( 'the page is left running: timers ticked, and the held fade plays on from where it was', () => {
	assert.ok( after_.ticked > 5, `timer ticks during the read: ${ after_.ticked }` );
	assert.equal( after_.fade.state, 'running' );
	assert.ok( after_.fade.at < 30000, `the fade is back near its start: ${ after_.fade.at }` );
} );
