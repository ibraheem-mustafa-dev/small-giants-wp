// What moves on the clone beside the draft (lib/after-clone-motion.mjs): a page is read in a browser while it is scrolled, and two readings are
// held against each other by what a visitor sees move, never by the means.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { jobsOf } from '../lib/after-clone-surface.mjs';
import { lostMovement, movementOf, readMovement, watchMovement } from '../lib/after-clone-motion.mjs';

const thing = ( by, o = {} ) => ( { words: '', part: 'div.', box: [ 700, 230, 550, 360 ], loops: false, by, ...o } );

test( 'a photo that floats and zoomed out lost both when it only drops in', () => {
	const was = [ thing( { y: 276, wide: 0.06, tall: 0.06, opacity: 1 } ), thing( { wide: 0.18, tall: 0.18 }, { box: [ 700, 230, 540, 350 ] } ), thing( { y: 12 }, { loops: true } ) ];
	const now = [ thing( { y: 276, wide: 0.06, tall: 0.06, opacity: 0.99 } ) ];
	const lost = lostMovement( was, now, { chance: false } );
	assert.deepEqual( lost.map( ( l ) => [ l.loops, l.moves ] ), [ [ false, { wide: [ 0.18, 0.06 ], tall: [ 0.18, 0.06 ] } ], [ true, { y: [ 12, 0 ] } ] ] );
	assert.deepEqual( lostMovement( was, [ ...now, thing( { wide: 0.18, tall: 0.18, y: 280 }, { loops: true } ) ], { chance: false } ), [] );
} );

test( 'the same movement by another means, a little lower on the page or on another element, is not lost', () => {
	const line = { box: [ 569, 2578, 691, 2 ] };
	assert.deepEqual( lostMovement( [ thing( { wide: 1 }, line ) ], [ thing( { uncovered: 1 }, { box: [ 569, 2601, 691, 2 ] } ) ] ), [] );
	assert.equal( lostMovement( [ thing( { wide: 1 }, line ) ], [ thing( { uncovered: 1 }, { box: [ 569, 2801, 691, 2 ] } ) ] ).length, 1 );
	assert.deepEqual( lostMovement( [ thing( { y: 40 }, { words: 'Our story' } ) ], [ thing( { y: 38 }, { words: 'Our story', box: [ 0, 9000, 200, 50 ] } ) ] ), [] );
} );

test( 'a loop a clone gives its way by chance is only missed when nothing loops there, and the draft\'s is missed by its kind', () => {
	const drift = ( by ) => [ thing( by, { loops: true } ) ];
	assert.deepEqual( lostMovement( drift( { x: 16, y: 9 } ), drift( { y: 12 } ) ), [] );
	assert.deepEqual( lostMovement( drift( { x: 16, y: 9 } ), drift( { y: 12 } ), { chance: false } )[ 0 ].moves, { x: [ 16, 0 ] } );
	assert.equal( lostMovement( drift( { x: 16 } ), [] ).length, 1 );
	assert.deepEqual( lostMovement( drift( { y: 12 } ), drift( { y: 7 } ), { chance: false } ), [] );
} );

test( 'what came by itself after a while is not missed, and answers for the other side', () => {
	const slide = thing( { x: 26, opacity: 1 }, { late: true } );
	assert.deepEqual( lostMovement( [ slide ], [] ), [] );
	assert.deepEqual( lostMovement( [ thing( { x: 26, opacity: 1 } ) ], [ slide ] ), [] );
} );

test( 'a site\'s movements are one row a thing with its widths, and worse is what the last clone still had', () => {
	const drop = [ thing( { y: 40 }, { words: 'Our story' } ) ];
	const page = ( width, draft, clone ) => ( { surface: 'home', width, draft, clone } );
	const m = movementOf( [ page( 375, drop, [] ), page( 1440, drop, [] ), page( 768, [], drop ) ], [ page( 375, drop, drop ) ] );
	assert.deepEqual( m.lost.map( ( r ) => r.widths ), [ [ 375, 1440 ] ] );
	assert.deepEqual( m.added.map( ( r ) => r.widths ), [ [ 768 ] ] );
	assert.deepEqual( m.worse.map( ( r ) => [ r.surface, r.widths ] ), [ [ 'home', [ 375 ] ] ] );
	assert.equal( movementOf( [ page( 375, drop, [] ) ] ).worse, null );
} );

test( 'every page is scrolled once at each width, and a header or footer with the page it stands on', () => {
	const moving = ( o ) => jobsOf( { key: 'x', cfg: { states: [ { name: 'rest' } ] }, act: false, ...o } ).jobs.filter( ( j ) => 'moving' === j.kind ).map( ( j ) => j.width );
	assert.deepEqual( moving( {} ), [ 375, 768, 1440 ] );
	assert.deepEqual( moving( { inEvery: true } ), [] );
} );

// The first frames of `up` are over before one is drawn, as on a busy machine; `long` is still on its way when the page is scrolled on.
test( 'a page is read as a visitor sees it move: rules, scripts, parts drawn by a stylesheet, loops and timed slides', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
		await page.addInitScript( watchMovement );
		await page.route( 'http://page.test/', ( r ) => r.fulfill( { contentType: 'text/html', body: `<!doctype html><style>
			body { margin: 0; padding-bottom: 2400px } div { width: 300px; height: 100px; margin: 0 0 1100px }
			@keyframes up { 0% { opacity: 0; translate: 0 var( --far ) } 0.2% { opacity: 0.5; translate: 0 20px } } @keyframes long { from { transform: translateX( 30% ) } } @keyframes float { 50% { translate: 0 -12px } } @keyframes grow { from { scale: 0 1 } }
			.in { --far: 40px; animation: up .6s .1s } .in3 { animation: long 1.6s linear backwards } #loop { animation: float 2s infinite } #rule.in2::after { content: ""; position: absolute; left: 10px; width: 200px; height: 2px; animation: grow .5s backwards }
		</style><div id=loop>It floats</div><div id=up>It rises</div><div id=rule style="position:relative">It is underlined</div><div id=script>A script moves it</div><div id=long>It is scrolled past</div><div id=still>It stands still</div>
		<script>
			const seen = new IntersectionObserver( ( l ) => l.forEach( ( e ) => e.isIntersecting && ( 'up' === e.target.id ? e.target.classList.add( 'in' ) : 'rule' === e.target.id ? e.target.classList.add( 'in2' ) : 'long' === e.target.id ? e.target.classList.add( 'in3' ) : ( () => { let n = 0; const go = () => { e.target.style.transform = 'translateX(' + Math.min( 50, n++ * 5 ) + 'px)'; n < 12 && requestAnimationFrame( go ); }; go(); } )() ) ) );
			for ( const id of [ 'up', 'rule', 'script', 'long' ] ) { seen.observe( document.getElementById( id ) ); }
			const slide = () => { if ( ! window.__movesRead ) { return setTimeout( slide, 50 ); } document.getElementById( 'loop' ).insertAdjacentHTML( 'beforeend', '<p class=slide>The next slide</p>' ); document.querySelector( '.slide' ).animate( [ { translate: '26px 0' }, { translate: '0 0' } ], 300 ); }; slide();
		</script>` } ) );
		await page.goto( 'http://page.test/' );
		const rows = await readMovement( page );
		const by = ( words ) => rows.find( ( r ) => r.words.startsWith( words ) );
		assert.deepEqual( [ by( 'It floats' ).loops, by( 'It floats' ).by.y > 11 ], [ true, true ] );
		assert.deepEqual( [ by( 'It rises' ).by.y, by( 'It rises' ).by.opacity ], [ 40, 1 ] );
		assert.deepEqual( [ by( 'It is underlined' ).part, by( 'It is underlined' ).by ], [ 'div.::after', { wide: 1 } ] );
		assert.equal( by( 'A script' ).by.x, 50 );
		assert.equal( by( 'It is scrolled past' ).by.x, 90 );
		assert.equal( by( 'It stands' ), undefined );
		assert.equal( by( 'The next slide' ).late, true );
	} finally {
		await browser.close();
	}
} );
