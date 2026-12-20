// A-1 in a real browser (headless Chromium on local HTML, never a site): the walker settles on the page's animations,
// reads every hover by forcing :hover through the DevTools protocol, and reads declared sizes from the matched rules.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { resolveFinder, hoverStyles } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { openDevtools, settleAnimations, waitForMotion, triggerArmed, armedEntrances, scrollArmedIntoView, forcedHover, declaredValues, cascadeWinner, WALK_DECLARED } from '../../parity/lib/devtools.mjs';

const { chromium } = await import( 'playwright' );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const pageWith = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	await page.setContent( `<!doctype html><html><body>${ html }</body></html>` );
	return page;
};
const opacity = ( page ) => page.evaluate( () => getComputedStyle( document.querySelector( '.fade' ) ).opacity );
const FADE = '<style>@keyframes in { from { opacity: 0 } to { opacity: 1 } } .fade { animation: in 1.2s linear 0.2s both }</style><p class="fade">Hi</p><i class="spin" style="display:block;animation:in 1s infinite"></i>';

test( 'MUST FAIL TO READ MID-ENTRANCE: the settle waits for a 1.4s entrance and ignores an infinite loop', async () => {
	const page = await pageWith( FADE );
	const r = await settleAnimations( page, { floor: 100 } );
	assert.equal( r.settled, true );
	assert.equal( await opacity( page ), '1' );
	assert.ok( r.waited < 3000, `settled in ${ r.waited }ms, not held by the infinite loop` );
	await page.close();
} );

test( 'negative control: the floor alone reads the entrance mid-way', async () => {
	const page = await pageWith( FADE );
	await page.waitForTimeout( 300 );
	assert.notEqual( await opacity( page ), '1' );
	await page.close();
} );

const CHAINED = '<style>.a, .b { opacity: 1; transition: opacity 2s 1s } .on { opacity: 0.5 }</style><p class="a fade">A</p><p class="b">B</p>';
const startChain = ( page ) => page.evaluate( () => {
	document.querySelector( '.a' ).addEventListener( 'transitionend', () => document.querySelector( '.b' ).classList.add( 'on' ) );
	getComputedStyle( document.querySelector( '.a' ) ).opacity;
	document.querySelector( '.a' ).classList.add( 'on' );
} );
const chainOpacity = ( page ) => page.evaluate( () => [ '.a', '.b' ].map( ( s ) => getComputedStyle( document.querySelector( s ) ).opacity ) );

test( 'MUST FAIL: the settle reads a slow transition, and the one its end sets off, at their end without playing them', async () => {
	const page = await pageWith( CHAINED );
	await startChain( page );
	const r = await settleAnimations( page, { floor: 30, cap: 2500 } );
	assert.equal( r.settled, true );
	assert.ok( r.waited < 1000, `ended in ${ r.waited }ms, not played (3s each)` );
	assert.deepEqual( await chainOpacity( page ), [ '0.5', '0.5' ] );
	await page.close();
} );

test( 'MUST FAIL: the settle plays a script animation, never ends it: its finish handler may move the page', async () => {
	const page = await pageWith( '<p class="fade">A</p>' );
	await page.evaluate( () => {
		window.moved = 0;
		document.querySelector( '.fade' ).animate( [ { opacity: 0 }, { opacity: 1 } ], 60000 ).onfinish = () => window.moved++;
	} );
	const r = await settleAnimations( page, { floor: 30, cap: 300 } );
	assert.equal( r.settled, false );
	assert.equal( await page.evaluate( () => window.moved ), 0 );
	await page.close();
} );

test( 'MUST FAIL: waitForMotion lets a transition play, ending none, for a probe sampling it', async () => {
	const page = await pageWith( CHAINED );
	await startChain( page );
	const r = await waitForMotion( page, { floor: 30, cap: 1500 } );
	assert.equal( r.settled, false, 'the transition is still playing at the cap' );
	const [ a, b ] = await chainOpacity( page );
	assert.notEqual( a, '0.5', 'the first transition is still on its way: nothing was ended' );
	assert.equal( b, '1', 'and the one its end sets off has not started' );
	await page.close();
} );

// The wait that plays transitions out serves only a read that samples motion as it plays; every other read ends them.
test( 'MUST FAIL: waitForMotion is called only by the entrance probe', () => {
	const scripts = path.resolve( import.meta.dirname, '../..' );
	const callers = [];
	const walk = ( dir ) => {
		for ( const e of fs.readdirSync( dir, { withFileTypes: true } ) ) {
			const f = path.join( dir, e.name );
			if ( e.isDirectory() ) {
				'node_modules' !== e.name && 'tests' !== e.name && walk( f );
			} else if ( /\.(mjs|js)$/.test( e.name ) && /\bwaitForMotion\(/.test( fs.readFileSync( f, 'utf8' ) ) ) {
				callers.push( path.relative( scripts, f ).split( path.sep ).join( '/' ) );
			}
		}
	};
	walk( scripts );
	assert.deepEqual( callers.sort(), [ 'computed-route/lib/fill-entrance.mjs', 'parity/lib/devtools.mjs' ] );
} );

const HOVER = `<style>
	.card .title { color: rgb(0, 0, 0) } .card:hover .title { color: rgb(200, 0, 0) }
	.btn { display: inline-block; transition: transform 0.3s } .btn:hover { transform: translateY(-3px) }
</style><div class="card"><h2 class="title">Title</h2><a class="btn" href="#">Shop</a></div>`;
const read = ( page, sel, props ) => () => page.evaluate( hoverStyles, [ sel, props, RESOLVE, PAINT_SRC ] );

test( 'MUST FAIL TO MISS: forced :hover reads a parent-hover colour and a finished lift, then clears', async () => {
	const page = await pageWith( HOVER );
	const cdp = await openDevtools( page );
	const title = await forcedHover( cdp, page, '.title', RESOLVE, read( page, '.title', [ 'color' ] ) );
	assert.equal( title.color, 'rgb(200, 0, 0)', 'the ancestor .card is hovered too' );
	const btn = await forcedHover( cdp, page, '.btn', RESOLVE, read( page, '.btn', [ 'transform' ] ) );
	assert.equal( btn.transform, 'matrix(1, 0, 0, 1, 0, -3)', 'read after the 0.3s transition finished' );
	assert.equal( ( await read( page, '.title', [ 'color' ] )() ).color, 'rgb(0, 0, 0)', 'the force is cleared' );
	assert.equal( await forcedHover( cdp, page, '.nothing', RESOLVE, read( page, '.nothing', [ 'color' ] ) ), null );
	await page.close();
} );

test( 'negative control: without the force the same reads give the rest values', async () => {
	const page = await pageWith( HOVER );
	assert.equal( ( await read( page, '.title', [ 'color' ] )() ).color, 'rgb(0, 0, 0)' );
	assert.equal( ( await read( page, '.btn', [ 'transform' ] )() ).transform, 'none' );
	await page.close();
} );

test( 'MUST FAIL TO FREEZE: declared sizes come from the matched rules where computed style gives used pixels', async () => {
	const page = await pageWith( `<style>
		.wrap { width: 400px } .addr { width: 50%; max-width: 20rem } #a.addr { width: 168px }
		.loose { width: 30% !important } .loose { width: 10px } p { min-height: 1px }
	</style><div class="wrap"><div class="addr" id="a">A</div><div class="addr">B</div><div class="loose">C</div><span class="none">D</span></div>` );
	const cdp = await openDevtools( page );
	assert.deepEqual( await declaredValues( cdp, '.addr:not(#a)', RESOLVE ), { width: '50%', 'max-width': '20rem' } );
	assert.equal( await page.evaluate( () => getComputedStyle( document.querySelector( '.addr:not(#a)' ) ).width ), '200px' );
	assert.deepEqual( await declaredValues( cdp, '#a', RESOLVE ), { width: '168px', 'max-width': '20rem' }, 'the more specific rule wins' );
	assert.deepEqual( await declaredValues( cdp, '.loose', RESOLVE ), { width: '30%' }, '!important beats a later normal rule' );
	assert.deepEqual( await declaredValues( cdp, '.none', RESOLVE ), {}, 'nothing declared: no declared values' );
	await page.close();
} );

test( 'cascade winner: inline beats rules, user-agent rules are ignored, a disabled or unparsed one never wins', () => {
	const rule = ( origin, props ) => ( { rule: { origin, style: { cssProperties: props } } } );
	const m = { matchedCSSRules: [ rule( 'user-agent', [ { name: 'width', value: 'auto' } ] ), rule( 'regular', [ { name: 'width', value: '10px' } ] ), rule( 'regular', [ { name: 'width', value: '12px', disabled: true } ] ) ], inlineStyle: { cssProperties: [ { name: 'width', value: '20px' }, { name: 'height', value: 'x', parsedOk: false } ] } };
	assert.equal( cascadeWinner( m, 'width' ), '20px' );
	assert.equal( cascadeWinner( m, 'height' ), null );
	assert.equal( cascadeWinner( { matchedCSSRules: [ rule( 'user-agent', [ { name: 'width', value: 'auto' } ] ) ] }, 'width' ), null );
} );

test( 'MUST FAIL: a presentation attribute declares, below every author rule, a unitless length in px', () => {
	// The Eye Care footer glyph: <svg width="18">, which CDP lists only as attributesStyle.
	const attrs = { attributesStyle: { cssProperties: [ { name: 'width', value: '18' }, { name: 'fill', value: 'none' } ] } };
	assert.equal( cascadeWinner( attrs, 'width' ), '18px' );
	assert.equal( cascadeWinner( attrs, 'fill' ), 'none' );
	// negative control: any author rule or inline style beats the attribute.
	const rule = ( props ) => ( { rule: { origin: 'regular', style: { cssProperties: props } } } );
	assert.equal( cascadeWinner( { ...attrs, matchedCSSRules: [ rule( [ { name: 'width', value: '24px' } ] ) ] }, 'width' ), '24px' );
	assert.equal( cascadeWinner( { ...attrs, inlineStyle: { cssProperties: [ { name: 'width', value: '30px' } ] } }, 'width' ), '30px' );
} );

test( 'MUST FAIL TO MISS: a text run reads its rows and the space between them in the page', async () => {
	const page = await pageWith( `<style>ul { margin: 0; padding: 0; list-style: none; display: grid; row-gap: 14px; font: 16px/20px sans-serif }</style>
		<ul class="hours"><li><span>Mon</span> <span>9 to 5</span></li><li>Tue 9 to 5</li><li>Wed 9 to 5</li></ul>` );
	const rows = await page.evaluate( ( src ) => new Function( `${ src }; return textRun( document.querySelector( '.hours' ), false ).rows;` )(), PAINT_SRC );
	assert.equal( rows.count, 3, 'a day and its hours on one line are one row' );
	assert.ok( Math.abs( rows.space - 14 ) <= 1, `space ${ rows.space } is the list's 14px gap` );
	await page.close();
} );

// An armed entrance: created paused at its start pose (opacity 0), far below the fold. `WITH_TRIGGER` plays it once it
// nears the viewport (as animation-observer.js does); `NO_TRIGGER` never plays it (a broken reveal).
const ARMED = '<style>.gap { height: 2400px } .rise { opacity: 1 }</style><div class="gap"></div><p class="rise" data-sgs-animation="fade-up">Hi</p>';
const ARM_JS = 'const el = document.querySelector( ".rise" ); const a = el.animate( [ { opacity: 0 }, { opacity: 1 } ], { duration: 400, fill: "backwards" } ); a.pause();';
const WITH_TRIGGER = `<script>${ ARM_JS } new IntersectionObserver( ( es ) => es.forEach( ( e ) => e.isIntersecting && a.play() ) ).observe( el );</script>`;
const NO_TRIGGER = `<script>${ ARM_JS }</script>`;
const riseOpacity = ( page ) => page.evaluate( () => getComputedStyle( document.querySelector( '.rise' ) ).opacity );

test( 'MUST FAIL TO READ AT THE START FRAME: an armed entrance is invisible to the settle and played by triggerArmed', async () => {
	const page = await pageWith( ARMED + WITH_TRIGGER );
	const r = await settleAnimations( page, { floor: 100 } );
	assert.equal( r.settled, true, 'the settle alone declares the page settled' );
	assert.equal( ( await page.evaluate( armedEntrances ) ).length, 1, 'while one entrance still sits paused' );
	assert.equal( await riseOpacity( page ), '0', 'negative control: the resting read after the settle alone is the start frame' );
	const t = await triggerArmed( page, { floor: 100 } );
	assert.deepEqual( [ t.armed, t.played, t.unfired.length ], [ 1, 1, 0 ] );
	assert.equal( await riseOpacity( page ), '1', 'the resting read is the settled value' );
	assert.equal( await page.evaluate( () => window.scrollY ), 0, 'the scroll is put back' );
	await page.close();
} );

test( 'MUST NOT OVER-SUPPRESS: an entrance that never fires surfaces as unfired, not as settled', async () => {
	const page = await pageWith( ARMED + NO_TRIGGER );
	const t = await triggerArmed( page, { floor: 100, cap: 1000 } );
	assert.equal( t.armed, 1 );
	assert.equal( t.played, 0 );
	assert.equal( t.unfired.length, 1, 'the walker reports the reveal it cannot resolve' );
	assert.equal( t.unfired[ 0 ].animation, 'fade-up' );
	assert.equal( await riseOpacity( page ), '0', 'and the element really is still at its start frame' );
	await page.close();
} );

// A CSS scroll reveal (Spec 38A): hidden under .sgs-motion-ready until the real reveal module sets data-sgs-in.
const REVEAL_JS = fs.readFileSync( path.resolve( import.meta.dirname, '../../../plugins/sgs-blocks/assets/js/motion-reveal.js' ), 'utf8' );
const CSS_REVEAL = '<style>.gap { height: 2400px } .sgs-motion-ready [data-sgs-me~="scroll"]:not([data-sgs-in]) { opacity: 0 }</style><div class="gap"></div><p class="rise" data-sgs-me="scroll opacity">Hi</p><div class="gap"></div>';

test( 'MUST FAIL TO MISS A CSS REVEAL: a [data-sgs-me] element without data-sgs-in is armed and triggerArmed fires it', async () => {
	const page = await pageWith( `${ CSS_REVEAL }<script>${ REVEAL_JS }</script>` );
	const armed = await page.evaluate( armedEntrances );
	assert.equal( armed.length, 1, 'the CSS reveal is armed' );
	assert.equal( armed[ 0 ].animation, 'scroll opacity' );
	assert.equal( await riseOpacity( page ), '0', 'negative control: it rests at its hidden start' );
	const t = await triggerArmed( page, { floor: 100 } );
	assert.deepEqual( [ t.armed, t.played, t.unfired.length ], [ 1, 1, 0 ] );
	assert.equal( await page.evaluate( () => document.querySelector( '.rise' ).hasAttribute( 'data-sgs-in' ) ), true );
	assert.equal( ( await page.evaluate( armedEntrances ) ).length, 0, 'and it is no longer armed once revealed' );
	await page.close();
} );

test( 'MUST NOT OVER-SUPPRESS: a CSS reveal whose module never runs surfaces as unfired; a load entrance is never armed', async () => {
	const page = await pageWith( `${ CSS_REVEAL }<p class="load" data-sgs-me="load opacity">Hi</p>` );
	assert.equal( ( await page.evaluate( armedEntrances ) ).length, 1, 'only the scroll reveal counts' );
	const t = await triggerArmed( page, { floor: 100, cap: 1000 } );
	assert.deepEqual( [ t.armed, t.played, t.unfired.length ], [ 1, 0, 1 ] );
	await page.close();
} );

test( 'a page with no armed entrance reports nothing', async () => {
	const page = await pageWith( FADE );
	assert.deepEqual( await triggerArmed( page, { floor: 50 } ), { armed: 0, played: 0, unfired: [] } );
	await page.close();
} );

// The armed list the walker reports and the list its scroll step indexes are one list: a paused infinite loop is not
// armed, so it must not shift the index of the entrances after it.
const MIXED = `<style>.gap { height: 1500px } .sgs-motion-ready [data-sgs-me~="scroll"]:not([data-sgs-in]) { opacity: 0 }</style>
	<p class="pa">A</p><div class="gap"></div><p class="pb">B</p><div class="gap"></div><p class="pc">C</p><div class="gap"></div><p class="pd" data-sgs-me="scroll opacity">D</p><div class="gap"></div>
	<script>
		document.documentElement.classList.add( 'sgs-motion-ready' );
		const arm = ( sel, timing ) => document.querySelector( sel ).animate( [ { opacity: 0 }, { opacity: 1 } ], timing ).pause();
		arm( '.pa', { duration: 400 } ); arm( '.pb', { duration: 400, iterations: Infinity } ); arm( '.pc', { duration: 400 } );
	</script>`;
const centredClass = ( page ) => page.evaluate( () => {
	const mid = window.innerHeight / 2;
	const near = [ ...document.querySelectorAll( '.pa, .pb, .pc, .pd' ) ].map( ( e ) => ( { c: e.className.split( ' ' )[ 0 ], d: Math.abs( e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2 - mid ) } ) );
	return near.sort( ( a, b ) => a.d - b.d )[ 0 ].c;
} );

test( 'MUST FAIL TO DRIFT: the Nth armed element scrolled is the Nth listed, past a paused infinite loop', async () => {
	const page = await pageWith( MIXED );
	const listed = await page.evaluate( armedEntrances );
	assert.deepEqual( listed.map( ( d ) => d.cls.split( ' ' )[ 0 ] ), [ 'pa', 'pc', 'pd' ], 'the infinite loop is not armed' );
	for ( const d of listed ) {
		assert.equal( await scrollArmedIntoView( page, d.index ), true );
		assert.equal( await centredClass( page ), d.cls.split( ' ' )[ 0 ], `armed #${ d.index } scrolls the element listed at that index` );
	}
	assert.equal( await scrollArmedIntoView( page, listed.length ), false, 'an index past the list scrolls nothing' );
	await page.close();
} );

test( 'MUST FAIL before the fix: the walk\'s read of a group pinned to the foot of a drawer says `auto`, where its computed margin is the free space in pixels', async () => {
	const page = await pageWith( '<style>.d { display: flex; flex-direction: column; height: 400px } .g { margin: auto 20px 0; height: 50px }</style><div class="d"><p style="margin:0;height:100px">a</p><div class="g">b</div></div>' );
	const cdp = await openDevtools( page );
	assert.equal( await page.evaluate( () => getComputedStyle( document.querySelector( '.g' ) ).marginTop ), '250px' );
	const read = await declaredValues( cdp, '.g', RESOLVE, WALK_DECLARED );
	assert.deepEqual( [ read[ 'margin-top' ], read[ 'margin-left' ], read.height ], [ 'auto', '20px', '50px' ] );
	await page.close();
} );
