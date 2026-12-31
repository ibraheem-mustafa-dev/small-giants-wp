// Entrances (lib/fill-entrance.mjs, the motion writer's render check): duration and delay from sampled frames, distance
// and scale from the pose at the first sampled frame, a looping element is not an entrance, and an element below the fold
// that starts moving once it scrolls into view is a scroll entrance timed from that moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { sampleEntrances, sampleMotion, shapeEntrance, translationOf, scaleOf, rotateOf, STEP_MS, JITTER_MS, openPlaying } from '../lib/fill-entrance.mjs';
import { openState, ROOT_HOST } from '../lib/fill-open.mjs';

const pose = ( opacity, transform = 'none', translate = 'none' ) => ( { opacity, transform, translate, scale: 'none', rotate: 'none' } );
const RISE = pose( 0, 'matrix(1, 0, 0, 1, 0, 18)' );

test( 'MUST FAIL: an element that never moved, and one still moving at the end, are not entrances', () => {
	assert.equal( shapeEntrance( { seenAt: 100, first: pose( 1 ), firstChange: null, start: null, end: null, loop: false } ), null, 'static' );
	assert.equal( shapeEntrance( { seenAt: 100, first: RISE, firstChange: RISE, start: 120, end: 4400, loop: true } ), null, 'a loop' );
	assert.equal( shapeEntrance( undefined ), null );
	assert.ok( shapeEntrance( { seenAt: 100, first: RISE, firstChange: RISE, start: 300, end: 900, loop: false } ), 'the control with a settled entrance is one' );
} );

test( 'delay is first change minus first sight, duration is last change minus first change, both to the 50ms an author sets; distance is the first frame\'s translation', () => {
	assert.equal( STEP_MS, 50 );
	const e = shapeEntrance( { seenAt: 1000, first: RISE, firstChange: pose( 0.1, 'matrix(1, 0, 0, 1, 0, 17)' ), start: 1203, end: 1809, loop: false } );
	assert.deepEqual( [ e.delayMs, e.durationMs, e.distancePx, e.x, e.y, e.opacityFrom, e.fromFirstChange ], [ 200, 600, 18, 0, 18, 0, false ] );
	assert.equal( e.trigger, 'load' );
	// 580 and 780 measured are the 600 and 800 an author set: a frame is read late at each end.
	assert.equal( shapeEntrance( { seenAt: 0, first: RISE, firstChange: RISE, start: 10, end: 590, loop: false } ).durationMs, 600 );
	assert.equal( shapeEntrance( { seenAt: 0, first: RISE, firstChange: RISE, start: 10, end: 790, loop: false } ).durationMs, 800 );
} );

test( 'a delay of two frames or less is jitter: it measures as 0 and no delay value is written', () => {
	assert.equal( JITTER_MS, 40 );
	const e = shapeEntrance( { seenAt: 1000, first: RISE, firstChange: RISE, start: 1034, end: 1634, loop: false } );
	assert.equal( e.delayMs, 0 );
	assert.equal( shapeEntrance( { seenAt: 1000, first: RISE, firstChange: RISE, start: 1100, end: 1700, loop: false } ).delayMs, 100 );
} );

test( 'a first frame already at rest (no backwards fill) takes the distance from the first frame that moved', () => {
	const e = shapeEntrance( { seenAt: 0, first: pose( 1 ), firstChange: pose( 0.02, 'matrix(1, 0, 0, 1, -24, 0)' ), start: 300, end: 700, loop: false } );
	assert.deepEqual( [ e.distancePx, e.x, e.fromFirstChange, e.opacityFrom ], [ 24, -24, true, 0.02 ] );
} );

test( 'translationOf reads matrix, matrix3d and the translate property, and adds them', () => {
	assert.deepEqual( translationOf( pose( 1, 'matrix(1, 0, 0, 1, 12, -6)' ) ), { x: 12, y: -6 } );
	assert.deepEqual( translationOf( pose( 1, 'matrix3d(1,0,0,0, 0,1,0,0, 0,0,1,0, 5,7,0,1)' ) ), { x: 5, y: 7 } );
	assert.deepEqual( translationOf( pose( 1, 'none', '0px 18px' ) ), { x: 0, y: 18 } );
	assert.deepEqual( translationOf( pose( 1, 'matrix(1, 0, 0, 1, 10, 0)', '5px' ) ), { x: 15, y: 0 } );
	assert.deepEqual( translationOf( pose( 1 ) ), { x: 0, y: 0 } );
} );

// The element's CSS animation read through the Web Animations API on its own clock: { delay, duration } from its computed
// timing, and the animation's own time at the first and last 20 ms step at which its opacity or transform changed. The animation is
// paused and stepped by hand, so no reading depends on how fast the page loaded or how many frames the machine dropped: left to run,
// a starved page finished the 800 ms animation before this function looked, and no change was seen at all.
async function animationClock( url, selector ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.goto( url );
		return await page.evaluate( ( sel ) => {
			const el = document.querySelector( sel );
			const a = el.getAnimations()[ 0 ];
			a.pause();
			const poseAt = ( t ) => {
				a.currentTime = t;
				const own = getComputedStyle( el );
				return `${ own.opacity }|${ own.transform }`;
			};
			const t = a.effect.getComputedTiming();
			let last = poseAt( 0 );
			let firstChange = null;
			let lastChange = null;
			for ( let at = 20; at <= t.delay + t.duration + 100; at += 20 ) {
				const pose = poseAt( at );
				if ( pose !== last ) {
					firstChange ??= at;
					lastChange = at;
				}
				last = pose;
			}
			return { delay: t.delay, duration: t.duration, firstChange, lastChange };
		}, selector );
	} finally {
		await browser.close();
	}
}

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
@keyframes rise { from { opacity: 0; transform: translateY(18px) } to { opacity: 1; transform: none } }
@keyframes turn { from { opacity: 0; transform: rotate(30deg) } to { opacity: 1; transform: none } }
.turn { animation: turn 600ms cubic-bezier(.16,.84,.32,1) 200ms both }
@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
.rise { animation: rise 600ms linear 200ms both }
.late { animation: rise 600ms linear 300ms forwards }
.loop { animation: spin 1s linear infinite }
</style></head><body>
<p class="rise">Rises</p><p class="turn">Turns</p><p class="late">Late</p><p class="loop">Loops</p><p class="still">Still</p>
</body></html>`;

test( 'in a real browser: a keyframe entrance is sampled for delay, duration, distance and opacity; a loop and a still element are not entrances', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	const served = await serveDraft( dir );
	try {
		const jobs = [ 'rise', 'turn', 'late', 'loop', 'still' ].map( ( id ) => ( { id, finder: `.${ id }` } ) );
		const raw = await sampleEntrances( { url: served.url, jobs, windowMs: 2500 } );
		const rise = shapeEntrance( raw.rise );
		const turn = shapeEntrance( raw.turn );
		// The probe's times are wall-clock frames, which a loaded machine drops, so only their order is held here; the delay
		// and duration are measured on the animation's own clock (animationClock), and the rounding to STEP_MS is pinned by
		// the synthetic tests above.
		assert.ok( raw.rise.seenAt <= raw.rise.start && raw.rise.start < raw.rise.end, `probe order ${ raw.rise.seenAt } ${ raw.rise.start } ${ raw.rise.end }` );
		const clock = await animationClock( served.url, '.rise' );
		assert.deepEqual( [ clock.delay, clock.duration ], [ 200, 600 ], 'the delay and duration the animation runs with' );
		assert.ok( clock.firstChange >= 200 && clock.firstChange < 800, `the pose first changes at ${ clock.firstChange }ms of the animation's own time, inside its active phase` );
		assert.ok( clock.lastChange > clock.firstChange, `the pose keeps changing after ${ clock.firstChange }ms (last at ${ clock.lastChange }ms)` );
		assert.ok( Math.abs( rise.distancePx - 18 ) <= 1, `distance ${ rise.distancePx }` );
		assert.equal( rise.opacityFrom, 0 );
		assert.equal( rise.easing, 'linear', 'the CSS animation curve is read from its keyframes' );
		assert.equal( rise.rotate, 0 );
		assert.equal( turn.easing, 'cubic-bezier(0.16, 0.84, 0.32, 1)', 'the keyframes curve, as the browser writes it' );
		assert.ok( Math.abs( turn.rotate - 30 ) <= 3, `rotate ${ turn.rotate }` );
		const late = shapeEntrance( raw.late );
		assert.equal( late.fromFirstChange, true, 'no backwards fill: the first frame is at rest' );
		assert.ok( late.distancePx > 15 && late.distancePx <= 18, `distance from the first moving frame ${ late.distancePx }` );
		assert.equal( shapeEntrance( raw.loop ), null );
		assert.equal( shapeEntrance( raw.still ), null );
	} finally {
		await served.close();
	}
} );

test( 'MUST FAIL: an element off-screen when first seen that moves once it meets the viewport is a scroll entrance timed from then; one that played off-screen is a load entrance', () => {
	const scroll = shapeEntrance( { seenAt: 100, visibleAt: 2400, first: pose( 1 ), firstChange: pose( 0.05, 'matrix(0.96, 0, 0, 0.96, 0, 39)' ), start: 2416, end: 3216, loop: false } );
	assert.deepEqual( [ scroll.trigger, scroll.delayMs, scroll.durationMs, scroll.delayRawMs, scroll.scale, scroll.y ], [ 'scroll', 0, 800, 16, 0.96, 39 ] );
	const staggered = shapeEntrance( { seenAt: 100, visibleAt: 2400, first: pose( 1 ), firstChange: RISE, start: 2560, end: 3360, loop: false } );
	assert.deepEqual( [ staggered.trigger, staggered.delayRawMs ], [ 'scroll', 160 ] );
	const offscreenLoad = shapeEntrance( { seenAt: 100, visibleAt: 2400, first: RISE, firstChange: RISE, start: 300, end: 900, loop: false } );
	assert.deepEqual( [ offscreenLoad.trigger, offscreenLoad.delayMs ], [ 'load', 200 ] );
	const inView = shapeEntrance( { seenAt: 100, visibleAt: 100, first: RISE, firstChange: RISE, start: 300, end: 900, loop: false } );
	assert.equal( inView.trigger, 'load' );
} );

test( 'scaleOf reads the matrix x scale and the scale property', () => {
	assert.equal( scaleOf( pose( 1, 'matrix(0.96, 0, 0, 0.96, 0, 40)' ) ), 0.96 );
	assert.equal( scaleOf( { ...pose( 1 ), scale: '1.2' } ), 1.2 );
	assert.equal( scaleOf( pose( 1 ) ), 1 );
} );

const SCROLL_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 } .gap { height: 2000px } .rv { height: 80px }
</style></head><body><div class="gap"></div><p class="rv">Reveals</p><div class="gap"></div>
<script>
const io = new IntersectionObserver( ( es ) => es.forEach( ( en ) => { if ( ! en.isIntersecting ) return; io.unobserve( en.target );
	en.target.animate( [ { opacity: 0, transform: 'translateY(40px) scale(.96)' }, { opacity: 1, transform: 'none' } ], { duration: 800, delay: 160, easing: 'linear', fill: 'backwards' } ); } ) );
io.observe( document.querySelector( '.rv' ) );
</script></body></html>`;

test( 'in a real browser: the sweep scrolls a below-the-fold reveal into view and samples it as a scroll entrance with its own delay', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-scroll-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), SCROLL_HTML );
	const served = await serveDraft( dir );
	try {
		const raw = await sampleEntrances( { url: served.url, jobs: [ { id: 'rv', finder: '.rv' } ], windowMs: 1000 } );
		const e = shapeEntrance( raw.rv );
		assert.ok( e, 'the reveal played inside the window' );
		assert.equal( e.trigger, 'scroll' );
		assert.ok( Math.abs( e.delayRawMs - 160 ) <= 34, `raw delay ${ e.delayRawMs }` );
		assert.ok( Math.abs( e.durationRawMs - 800 ) <= 34, `raw duration ${ e.durationRawMs }` );
		assert.equal( e.scale, 0.96 );
		const still = await sampleEntrances( { url: served.url, jobs: [ { id: 'rv', finder: '.rv' } ], windowMs: 1000, sweep: null } );
		assert.equal( shapeEntrance( still.rv ), null, 'negative control: with no sweep the reveal never plays' );
	} finally {
		await served.close();
	}
} );

const PLAY_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>p { height: 20px } .tr { opacity: 0; transition: opacity 200ms 130ms } .tr.on { opacity: 1 }</style></head><body><p class="one">One</p><p class="two">Two</p><p class="tr">Change</p>
<script>
const rise = [ { opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' } ];
setTimeout( () => {
	document.querySelector( '.one' ).animate( rise, { duration: 200, delay: 115, fill: 'backwards' } );
	document.querySelector( '.two' ).animate( rise, { duration: 200, delay: 50, fill: 'backwards' } );
	document.querySelector( '.two' ).animate( [ { filter: 'blur(4px)' }, { filter: 'none' } ], { duration: 200, delay: 90, fill: 'backwards' } );
	document.querySelector( '.tr' ).classList.add( 'on' );
}, 100 );
</script></body></html>`;

test( 'in a real browser: the probe reads the delay the code gave the animation; a transition, or two animations that differ, state none', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-play-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), PLAY_HTML );
	const served = await serveDraft( dir );
	try {
		const raw = await sampleEntrances( { url: served.url, jobs: [ 'one', 'two', 'tr' ].map( ( id ) => ( { id, finder: `.${ id }` } ) ), windowMs: 800, sweep: null } );
		assert.deepEqual( [ raw.one.playDelay, raw.two.playDelay, raw.tr.playDelay ], [ 115, null, null ] );
		assert.equal( shapeEntrance( raw.one ).playDelay, 115 );
		assert.deepEqual( [ raw.one.playDuration, raw.two.playDuration, raw.tr.playDuration ], [ 200, null, null ], 'and how long the code runs it for; animations that start apart state none' );
		assert.deepEqual( Object.keys( raw.one ).filter( ( k ) => 'playDuration' !== k ), [ 'playDelay', 'seenAt', 'visibleAt', 'first', 'firstChange', 'easing', 'start', 'secondAt', 'end', 'frameGapMs', 'loop', 'loops', 'words', 'box', 'marquee', 'smil', 'samples' ], 'every other value the probe returns is as it was' );
		assert.ok( null !== raw.tr.end, 'the control: the transition was seen moving' );
	} finally {
		await served.close();
	}
} );

const TIMES_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>p { height: 20px }</style></head><body><p class="plain">Plain</p><p class="late">Late</p><p class="drift">Drift</p><p class="hand">Hand</p>
<script>
const rise = [ { opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' } ];
const p = ( c ) => document.querySelector( '.' + c );
// A reveal a script steps frame by frame: the browser states no time for it.
const stepped = ( el, ms, write ) => { const from = performance.now(); const step = () => { const t = Math.min( performance.now() - from, ms ); write( el, t / ms ); t < ms && requestAnimationFrame( step ); }; step(); };
// A stall of at least 900ms on a clock that runs, however fast or busy the machine; a held clock does not move while a script
// runs, so there it is only the work. It is started by the frame-timed entrance itself, so it always falls before that ends.
const stall = () => { const from = performance.now(); let x = 0; for ( let i = 0; i < 5e7; i++ ) x += i % 7; window.sink = x; if ( performance.now() > from ) while ( performance.now() - from < 900 ); };
window.play = ( slow, hand = true ) => {
	p( 'plain' ).animate( rise, { duration: 300, delay: 1300, fill: 'backwards' } );
	p( 'late' ).animate( rise, { duration: 300 } );
	p( 'drift' ).animate( rise, { duration: 300 } );
	stepped( p( 'drift' ), 1000, ( el, k ) => { el.style.scale = 1 + k / 5; } );
	let due = slow;
	hand && stepped( p( 'hand' ), 600, ( el, k ) => { el.style.opacity = 0.2 + 0.8 * k; if ( due && k >= 0.25 && k < 1 ) { due = false; stall(); } } );
};
</script></body></html>`;

async function sampleStalled( stalls, plays = () => true ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-times-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), TIMES_HTML );
	const served = await serveDraft( dir );
	try {
		const opened = [];
		const openWith = async ( page, opener, width ) => {
			const nth = opened.filter( ( w ) => w === width ).length;
			await page.evaluate( ( [ slow, hand ] ) => window.play( slow, hand ), [ stalls( nth ), plays( nth ) ] );
			opened.push( width );
			return { ok: true };
		};
		const out = await sampleMotion( { url: served.url, jobs: [ 'plain', 'late', 'drift', 'hand' ].map( ( id ) => ( { id, finder: `.${ id }` } ) ), windowMs: 2500, sweep: null, opener: { state: 'open' }, openWith } );
		return { ...out, pages: opened };
	} finally {
		await served.close();
	}
}

test( "MUST FAIL: a time the browser states is the entrance's time however late the frames came, and one only the frames time, read between frames too far apart, is read again on a fresh page with its clock held", async () => {
	// Every page stalls while the entrances play; only the held clock does not feel it.
	const { entrances, unsettled, pages } = await sampleStalled( () => true );
	assert.deepEqual( pages, [ 375, 375, 768, 768, 1440, 1440 ], 'one more page at each width, for the entrance the frames alone time' );
	for ( const width of [ 375, 768, 1440 ] ) {
		for ( const id of [ 'plain', 'late', 'drift' ] ) {
			assert.deepEqual( [ entrances[ id ][ width ].durationRawMs, entrances[ id ][ width ].durationMs ], [ 300, 300 ], `${ id } ${ width }` );
		}
		assert.ok( entrances.hand[ width ].frameGapMs <= STEP_MS && Math.abs( entrances.hand[ width ].durationRawMs - 600 ) <= 34, `hand ${ width }: the second reading, ${ entrances.hand[ width ].durationRawMs }ms between frames ${ entrances.hand[ width ].frameGapMs }ms apart` );
	}
	assert.deepEqual( unsettled, [] );
} );

test( 'MUST FAIL: an entrance the frames cannot time and the held reading does not find is named', async () => {
	const { unsettled } = await sampleStalled( () => true, ( n ) => 0 === n );
	assert.equal( unsettled.length, 3 );
	assert.ok( unsettled.every( ( l ) => /^hand at \d+px: only the frames time its entrance and they came \d+ms apart on two readings, so the time is not exact$/.test( l ) ), unsettled.join( '\n' ) );
} );

// A jump to the from-pose, a hold, then a script stepping the rise by its own clock, and a rise a CSS transition runs.
// The stalls sit where the hold ends and where the transition ends.
const HELD_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>p { height: 20px } .css { transform: translateY(40px); transition: transform 900ms linear } .css.on { transform: none }</style></head><body><p class="jump">Jump</p><p class="css">Css</p>
<script>
const stall = () => { let x = 0; for ( let i = 0; i < 4e8; i++ ) x += i % 7; window.sink = x; };
window.play = () => {
	const el = document.querySelector( '.jump' );
	el.style.transform = 'translateY(40px)';
	const from = Date.now() + 200;
	const step = () => { const k = Math.min( ( Date.now() - from ) / 1500, 1 ); k > 0 && ( el.style.transform = 'translateY(' + 40 * ( 1 - k ) + 'px)' ); k < 1 && setTimeout( step, 16 ); };
	step();
	document.querySelector( '.css' ).classList.add( 'on' );
	setTimeout( stall, 150 );
	setTimeout( () => setTimeout( stall, 0 ), 850 );
};
</script></body></html>`;

test( 'MUST FAIL: late frames where a hold ends are counted, and the held reading times a script and a CSS transition as the draft has them', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-held-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HELD_HTML );
	const served = await serveDraft( dir );
	try {
		const openWith = async ( page ) => {
			await page.evaluate( () => window.play() );
			return { ok: true };
		};
		const { entrances, unsettled } = await sampleMotion( { url: served.url, jobs: [ 'jump', 'css' ].map( ( id ) => ( { id, finder: `.${ id }` } ) ), windowMs: 3000, sweep: null, opener: { state: 'open' }, openWith } );
		for ( const width of [ 375, 768, 1440 ] ) {
			const { jump, css } = Object.fromEntries( Object.entries( entrances ).map( ( [ id, by ] ) => [ id, by[ width ] ] ) );
			assert.ok( Math.abs( jump.durationRawMs - 1500 ) <= 34, `jump ${ width }: ${ jump.durationRawMs }ms, frames ${ jump.frameGapMs }ms apart` );
			assert.ok( Math.abs( css.durationRawMs - 900 ) <= 34, `css ${ width }: ${ css.durationRawMs }ms, frames ${ css.frameGapMs }ms apart` );
		}
		assert.deepEqual( unsettled, [] );
	} finally {
		await served.close();
	}
} );

test( "the browser's stated time is the entrance's: a delay where the frames would time the same start, and the frames' time only where none is stated", () => {
	const raw = ( over ) => ( { seenAt: 0, visibleAt: 2000, first: pose( 1 ), firstChange: RISE, start: 2004, secondAt: 2180, end: 2980, frameGapMs: 33, loop: false, ...over } );
	const times = ( e ) => [ e.durationRawMs, e.durationMs, e.delayRawMs, e.delayMs ];
	assert.deepEqual( times( shapeEntrance( raw( { playDuration: 700, playDelay: 120 } ) ) ), [ 700, 700, 120, 100 ], 'a held jump: both stated' );
	assert.deepEqual( times( shapeEntrance( raw( {} ) ) ), [ 816, 800, 160, 150 ], 'a transition or a script states none: the frames' );
	const scrolled = raw( { start: 2300, secondAt: 2316, playDuration: 700, playDelay: 0 } );
	assert.equal( shapeEntrance( scrolled ).delayRawMs, 300, "a scroll entrance with no hold: the script's own wait is in the frames, not in the animation's delay" );
	assert.equal( shapeEntrance( { ...scrolled, visibleAt: 0, seenAt: 0 } ).delayRawMs, 0, 'a load entrance: the stated delay' );
} );

test( 'MUST FAIL: a backwards fill that jumps to the from-pose and holds through its delay: the jump is the trigger and the hold, to its second change, is the exact delay', () => {
	const held = shapeEntrance( { seenAt: 0, visibleAt: 2000, first: pose( 1 ), firstChange: RISE, start: 2004, secondAt: 2180, end: 2980, loop: false } );
	assert.deepEqual( [ held.trigger, held.delayRawMs, held.durationRawMs, held.exactDelay ], [ 'scroll', 160, 816, true ] );
	const moving = shapeEntrance( { seenAt: 0, visibleAt: 2000, first: pose( 1 ), firstChange: RISE, start: 2004, secondAt: 2020, end: 2804, loop: false } );
	assert.equal( moving.delayRawMs, 4, 'the control: a second change one frame later is movement, not a hold' );
	assert.equal( moving.exactDelay, false, 'a scroll entrance with no hold is timed from first sight in view: an upper bound' );
} );

const LOOP_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0; } .track { width: 3000px; height: 40px; } .ring { width: 40px; height: 40px; animation: pulse 2s linear infinite; }
@keyframes pulse { from { opacity: 1; } to { opacity: 0.4; } } .still { width: 40px; height: 40px; } .wide { width: 40px; height: 40px; } @media (min-width: 1000px) { .wide { animation: pulse 2s linear infinite; } }
</style></head><body><div class="track"></div><div class="ring"></div><div class="wide"></div><div class="still"><svg width="20" height="20"><circle r="5" cx="10" cy="10"><animate attributeName="opacity" values="1;0.4;1" dur="2s" repeatCount="indefinite"/></circle></svg></div><div class="gate"><svg width="20" height="20"><g opacity="0"><circle r="5" cx="10" cy="10"/><set attributeName="opacity" to="1" begin="2s" fill="freeze"/></g></svg></div>
<script>const t = document.querySelector( '.track' ); const dist = 1700; t.animate( [ { transform: 'translateX(0)' }, { transform: 'translateX(-' + dist + 'px)' } ], { duration: dist / 0.045, iterations: Infinity } );</script></body></html>`;

test( 'in a real browser: sampleMotion reads each element\'s endless animations as the code made them, its box and its SVG animation elements', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-loops-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), LOOP_HTML );
	const served = await serveDraft( dir );
	try {
		const jobs = [ { id: 'track', finder: '.track' }, { id: 'ring', finder: '.ring' }, { id: 'still', finder: '.still' }, { id: 'wide', finder: '.wide' }, { id: 'gate', finder: '.gate' } ];
		const { entrances, loops } = await sampleMotion( { url: served.url, jobs, windowMs: 800, sweep: null } );
		const track = loops.track[ 1440 ];
		assert.equal( track.loops.length, 1 );
		assert.ok( Math.abs( track.loops[ 0 ].duration - 1700 / 0.045 ) < 1, `duration ${ track.loops[ 0 ].duration }` );
		assert.match( track.loops[ 0 ].frames[ 1 ].transform, /translateX\(-1700px\)/ );
		assert.equal( track.box.width, 3000 );
		const ring = loops.ring[ 375 ].loops[ 0 ];
		assert.deepEqual( [ ring.css, ring.name, ring.duration, ring.frames.map( ( f ) => f.opacity ) ], [ true, 'pulse', 2000, [ '1', '0.4' ] ] );
		assert.deepEqual( loops.still[ 768 ].loops, [], 'negative control: an element holding an SVG animation runs no endless animation itself' );
		assert.equal( loops.still[ 768 ].smil[ 0 ].values, '1;0.4;1' );
		const set = loops.gate[ 1440 ].smil[ 0 ];
		assert.deepEqual( [ set.tag, set.attributeName, set.to, set.begin, set.fill, set.base ], [ 'set', 'opacity', '1', '2s', 'freeze', '0' ], 'an SVG <set> is sampled with its begin, fill and the value it overrides' );
		assert.equal( loops.still[ 768 ].smil[ 0 ].begin, null, 'negative control: an <animate> states no begin' );
		assert.equal( loops.wide[ 1440 ].loops.length, 1 );
		assert.deepEqual( [ loops.wide[ 375 ].loops, loops.wide[ 768 ].loops ], [ [], [] ], 'a loop the render shows at 1440 only has an empty entry at the other widths' );
		assert.equal( entrances.track[ 1440 ], null, 'a loop is not an entrance' );
		for ( const id of [ 'track', 'ring', 'still', 'wide', 'gate' ] ) {
			assert.deepEqual( Object.keys( loops[ id ] ).sort(), [ '1440', '375', '768' ], `${ id }: a loop job has an entry at every width the element was found` );
		}
	} finally {
		await served.close();
	}
} );

test( 'rotateOf reads the matrix angle and the rotate property and adds them; shapeEntrance carries the probe easing, null when none', () => {
	assert.equal( rotateOf( pose( 1, 'matrix(0.866, 0.5, -0.5, 0.866, 0, 0)' ) ), 30 );
	assert.equal( rotateOf( { ...pose( 1 ), rotate: '45deg' } ), 45 );
	assert.equal( rotateOf( pose( 1 ) ), 0 );
	assert.equal( shapeEntrance( { seenAt: 100, first: RISE, firstChange: RISE, start: 300, end: 900, loop: false, easing: 'ease-out' } ).easing, 'ease-out' );
	assert.equal( shapeEntrance( { seenAt: 100, first: RISE, firstChange: RISE, start: 300, end: 900, loop: false } ).easing, null );
} );

// A page that answers the opener's in-page calls and lists every in-page function it was asked to run.
const recordingPage = () => {
	const ran = [];
	return { ran, waitForTimeout: async () => {}, viewportSize: () => ( { width: 1440 } ), evaluate: async ( fn ) => {
		ran.push( fn.name );
		return 'logicState' === fn.name || 'renderedTpls' === fn.name ? 1 : 0;
	} };
};
const OPENER = { component: ROOT_HOST, state: 'open', keys: { active: 1 }, expect: [ '63' ], route: '*' };

test( "MUST FAIL: the probe's opener lets the state's transitions play, while a read's opener ends them", async () => {
	const probe = recordingPage();
	assert.equal( ( await openPlaying( probe, OPENER, 1440 ) ).ok, true );
	assert.ok( probe.ran.includes( 'unfinishedAnimations' ), "the probe's opener waits for the motion" );
	assert.ok( ! probe.ran.includes( 'endTransitions' ), 'and ends no transition the probe is sampling' );
	const read = recordingPage();
	assert.equal( ( await openState( read, OPENER, 1440 ) ).ok, true );
	assert.ok( read.ran.includes( 'endTransitions' ), "negative control: a read's opener ends the transitions" );
} );

const GATED_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body { margin: 0; } @keyframes rise { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } } .panel { animation: rise 600ms ease-out both; height: 40px; }</style></head><body><div id="host"></div>
<script>window.openPanel = () => { const p = document.createElement( 'div' ); p.className = 'panel'; document.getElementById( 'host' ).append( p ); };</script></body></html>`;

test( 'MUST FAIL: entrance sampling sets the surface\'s state before it probes, so a drawer\'s entrance is read from the open drawer', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-opener-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), GATED_HTML );
	// The page's clock is held and stepped a frame at a time, so a busy machine cannot miss the 600ms rise.
	const served = await serveDraft( dir );
	try {
		const jobs = [ { id: 'panel', finder: '.panel' } ];
		const opened = [];
		const openWith = async ( page, opener ) => {
			opened.push( opener.state );
			await page.evaluate( () => window.openPanel() );
		};
		const closed = await sampleMotion( { held: true, url: served.url, jobs, windowMs: 1500, sweep: null } );
		assert.deepEqual( Object.keys( closed.entrances.panel ), [], 'negative control: with no opener the closed surface is not found' );
		const withOpener = await sampleMotion( { held: true, url: served.url, jobs, windowMs: 3000, sweep: null, opener: { state: 'open', component: 'Root', keys: {}, expect: [] }, openWith } );
		assert.deepEqual( opened, [ 'open', 'open', 'open' ], 'the state is set at each of the three widths' );
		assert.deepEqual( Object.keys( withOpener.entrances.panel ).sort(), [ '1440', '375', '768' ] );
		assert.equal( withOpener.entrances.panel[ 1440 ]?.trigger, 'load' );
		await sampleMotion( { held: true, url: served.url, jobs, windowMs: 400, sweep: null, opener: { state: null, refused: [] }, openWith } );
		assert.equal( opened.length, 3, 'an opener that refused its state sets nothing' );
	} finally {
		await served.close();
	}
} );

test( 'MUST FAIL: a surface that opens after the window\'s own length is still sampled: the clock starts when it is up', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-late-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), GATED_HTML );
	const served = await serveDraft( dir );
	try {
		const openWith = async ( page ) => {
			await page.waitForTimeout( 1600 );
			await page.evaluate( () => window.openPanel() );
			return { ok: true, reason: null };
		};
		for ( const sweep of [ null, { afterMs: 50, everyMs: 50, step: 0.7, settleMs: 1200 } ] ) {
			const raw = await sampleEntrances( { url: served.url, jobs: [ { id: 'panel', finder: '.panel' } ], windowMs: 1200, sweep, opener: { state: 'open', component: 'Root', keys: {}, expect: [] }, openWith } );
			assert.equal( shapeEntrance( raw.panel )?.trigger, 'load', `sweep ${ !! sweep }: the panel that opened late played its entrance` );
		}
	} finally {
		await served.close();
	}
} );

test( 'MUST FAIL: a state the opener reports as not open samples nothing, and its verdict is handed back so a row can name it', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-verdict-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), GATED_HTML );
	const served = await serveDraft( dir );
	try {
		const jobs = [ { id: 'panel', finder: '.panel' } ];
		// The page does show the panel (so a probe would find motion), but the opener says the state did not hold.
		const refuses = async ( page ) => {
			await page.evaluate( () => window.openPanel() );
			return { ok: false, reason: 'none of the 1 sc-if ids rendered' };
		};
		const shut = await sampleMotion( { url: served.url, jobs, windowMs: 1500, sweep: null, opener: { state: 'open', component: 'Root', keys: {}, expect: [] }, openWith: refuses } );
		assert.deepEqual( Object.keys( shut.entrances.panel ), [], 'nothing is sampled from a state that did not open' );
		assert.deepEqual( Object.keys( shut.opened ).sort(), [ '1440', '375', '768' ] );
		assert.equal( shut.opened[ 375 ].ok, false );
		assert.match( shut.opened[ 375 ].reason, /sc-if ids/ );
		const opens = async ( page ) => {
			await page.evaluate( () => window.openPanel() );
			return { ok: true, reason: null };
		};
		const held = await sampleMotion( { url: served.url, jobs, windowMs: 3000, sweep: null, opener: { state: 'open', component: 'Root', keys: {}, expect: [] }, openWith: opens } );
		assert.equal( held.entrances.panel[ 1440 ]?.trigger, 'load', 'the control: a state that opened is sampled' );
	} finally {
		await served.close();
	}
} );

const BUILT_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0; } .mq { display: inline-flex; width: 3000px; animation: mq 32s linear infinite; } @keyframes mq { from { transform: translateX(0); } to { transform: translateX(-50%); } }
.spin { width: 20px; height: 20px; animation: mq 4s linear infinite; }
</style></head><body><div class="strip" data-dc-tpl="18" style="overflow:hidden"><div class="mq"><span>One</span><span>Two</span></div></div>
<div class="host" data-dc-tpl="5"><div class="spin" data-dc-tpl="6"></div></div><div class="loose"><div class="mq"></div></div></body></html>`;

test( 'MUST FAIL in a real browser: a stamped element owns the endless animations of the elements the code builds inside it, each with the moving element’s own box; never a stamped child’s, nor any for an unstamped element', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-entrance-built-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), BUILT_HTML );
	const served = await serveDraft( dir );
	try {
		const jobs = [ { id: 'strip', finder: '.strip' }, { id: 'host', finder: '.host' }, { id: 'loose', finder: '.loose' } ];
		const { loops } = await sampleMotion( { url: served.url, jobs, windowMs: 600, sweep: null } );
		const strip = loops.strip[ 1440 ];
		assert.equal( strip.loops.length, 1, 'the code-built track’s loop is the strip’s' );
		assert.deepEqual( [ strip.loops[ 0 ].name, strip.loops[ 0 ].box.width ], [ 'mq', 3000 ] );
		assert.deepEqual( loops.host?.[ 1440 ]?.loops || [], [], 'a stamped child’s loop is its own target’s, not its parent’s' );
		assert.deepEqual( loops.loose?.[ 1440 ]?.loops || [], [], 'an unstamped element owns no descendant’s loop' );
	} finally {
		await served.close();
	}
} );

test( 'Fill lists each measured time it did not use in its report, on a reused reading too', () => {
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /opened: motionOpened, unsettled \} = await laps\.lap\( 'motion sample', \(\) => sampleMotionCached\(/ );
	assert.match( fill, /result\.notes\.push\( \.\.\.unsettled\.map\(/ );
} );
