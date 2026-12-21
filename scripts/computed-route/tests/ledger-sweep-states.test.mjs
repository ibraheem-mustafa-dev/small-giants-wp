// The element states and surface states the group sweep adds to the clone ledger: focus and pressed reads (lib/ledger-hover.mjs), the expander
// states and the scrolled state (lib/ledger-states.mjs). Each has a case that must fail without the code and a negative control. Chromium on pages of its own; no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { expanderProbe, expanderStates, SCROLLED_STATE, declaredStates, stepsAct } from '../lib/ledger-states.mjs';
import { statePlan, readHover, hoverDiffs, ELEMENT_STATES } from '../lib/ledger-hover.mjs';
import { readPage } from '../lib/ledger-page.mjs';
import { compareMotion } from '../lib/ledger-motion.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const same = ( p, a, b ) => a === b;

test( 'element states: hover, focus and pressed each name their selectors; only focus and pressed carry the walker\'s property lists', () => {
	assert.deepEqual( ELEMENT_STATES.hover.selectors, [ ':hover' ] );
	assert.ok( ELEMENT_STATES.focus.selectors.includes( ':focus-visible' ) );
	assert.deepEqual( ELEMENT_STATES.active.selectors, [ ':active' ] );
	assert.equal( ELEMENT_STATES.hover.props, null );
	assert.ok( ELEMENT_STATES.focus.props.length > 0 && ELEMENT_STATES.active.props.length > 0 );
} );

test( 'a state plan holds every target with a draft element; a mode that is no state refuses', () => {
	const plan = statePlan( [ { draftFinder: '.a' }, { draftFinder: null }, { draftFinder: '.b' } ], 'focus' );
	assert.deepEqual( [ ...plan.keys() ], [ 0, 2 ] );
	assert.equal( plan.get( 0 ).self, true );
	assert.throws( () => statePlan( [], 'hover' ), /not a focus or active read/ );
	assert.throws( () => statePlan( [], 'drag' ), /not a focus or active read/ );
} );

test( 'difference rows carry the state they were read in; a state moving the same way on both sides gives none', () => {
	const d = { rest: { color: 'a' }, hover: { color: 'b' } };
	assert.deepEqual( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'c' } }, same, 'focus' ).map( ( r ) => [ r.key, r.state, r.draft, r.live ] ), [ [ 'color', 'focus', 'b', 'c' ] ] );
	assert.equal( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'c' } }, same )[ 0 ].state, 'hover', 'the default state is hover' );
	assert.deepEqual( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'b' } }, same, 'active' ), [] );
} );

test( 'expander states: one per expander, read where either side has it; none when no expander', () => {
	const st = expanderStates( { 375: { draft: 3, live: 2 }, 1440: { draft: 0, live: 0 } }, { draft: '#d', live: '#l' } );
	assert.deepEqual( st.map( ( s ) => [ s.name, s.widths ] ), [ [ 'expand-1', [ 375 ] ], [ 'expand-2', [ 375 ] ], [ 'expand-3', [ 375 ] ] ] );
	assert.deepEqual( st[ 2 ].steps, [ { expandNth: 3, within: { draft: '#d', live: '#l' } } ] );
	assert.deepEqual( expanderStates( { 375: { draft: 0, live: 0 } } ), [] );
	assert.deepEqual( declaredStates( st ).map( ( s ) => s.name ), [ 'expand-1', 'expand-2', 'expand-3' ] );
	assert.deepEqual( SCROLLED_STATE.steps, [ { scrollY: 700 } ] );
} );

test( 'in Chromium: the expander probe counts collapsed expanders, opens the nth without navigating, and ignores hidden ones', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<nav id="n"><button aria-expanded="false" id="b1" onclick="this.setAttribute(\'aria-expanded\',\'true\');document.getElementById(\'sub\').hidden=false">Shop</button><div id="sub" hidden><button aria-expanded="false">Nested</button></div><a href="#went" aria-haspopup="true" id="a1">Menu</a><button aria-expanded="true">Open already</button><button aria-expanded="false" style="display:none">Hidden</button><details><summary>More</summary>x</details></nav><p><button aria-expanded="false">Outside</button></p>' );
		const all = await page.evaluate( expanderProbe, [ '#n', null ] );
		assert.equal( all.count, 3, 'Shop, Menu and More: not the open one, the hidden one or the one outside the surface' );
		assert.deepEqual( all.names, [ 'Shop', 'Menu', 'More' ] );
		assert.equal( ( await page.evaluate( expanderProbe, [ null, null ] ) ).count, 4, 'the whole page also holds the outside one' );
		assert.equal( ( await page.evaluate( expanderProbe, [ '#absent', null ] ) ).found, false );
		const opened = await page.evaluate( expanderProbe, [ '#n', 1 ] );
		assert.equal( opened.clicked, true );
		assert.equal( opened.after, 3, 'Shop closed its own flag and opened one nested expander: 3 - 1 + 1' );
		const link = await page.evaluate( expanderProbe, [ '#n', 2 ] );
		assert.equal( link.clicked, true );
		assert.equal( await page.evaluate( () => location.hash ), '', 'the anchor was not followed' );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: the expandNth and scrollY steps act on the page and log what they did; a step that finds nothing logs a miss', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<div style="height:3000px"><button aria-expanded="false" onclick="document.title=\'opened\'">Shop</button></div>' );
		const log = [];
		const h = { page, side: 'live', log, wait: ( ms ) => page.waitForTimeout( Math.min( ms, 50 ) ) };
		await stepsAct( [ { expandNth: 1, within: null, wait: 10 }, { scrollY: 700, wait: 10 } ] )( h );
		assert.equal( await page.title(), 'opened' );
		assert.equal( await page.evaluate( () => window.scrollY ), 700 );
		assert.deepEqual( log.map( ( l ) => [ l.type, l.hit ?? null ] ), [ [ 'click', true ], [ 'expanders', null ], [ 'scroll', true ] ] );
		const log2 = [];
		await stepsAct( [ { expandNth: 5, wait: 10 } ] )( { ...h, log: log2 } );
		assert.equal( log2[ 0 ].hit, false, 'there is no fifth expander: a miss, logged' );
		await assert.rejects( stepsAct( [ { dance: 1 } ] )( h ), /expandNth, scrollY/ );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: a focus read sees a :focus-visible look and a pressed read an :active look; an element with no such rule is not touched', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<style>a.f:focus-visible{outline:3px solid red}button.p:active{background:#000}</style><a href="#" class="f" id="f">f</a><button class="p" id="p">p</button><span id="s" tabindex="0">s</span><input id="m">' );
		// The page last saw the mouse (a click on a field): a focus put there by a script is not :focus-visible unless the keyboard is in use.
		await page.evaluate( () => {
			window.__up = 0;
			window.__clicks = 0;
			addEventListener( 'mouseup', () => window.__up++ );
			document.getElementById( 'p' ).addEventListener( 'click', () => window.__clicks++ );
		} );
		await page.click( '#m' );
		await page.evaluate( () => { window.__up = 0; } );
		await page.evaluate( () => [ 'f', 'p', 's' ].forEach( ( id, n ) => document.getElementById( id ).setAttribute( 'data-ledger-n', String( n ) ) ) );
		const item = ( n, props ) => ( { n, props, pseudo: {}, self: true } );
		const focus = await readHover( page, [ item( 0, [ 'outline-style', 'outline-width' ] ), item( 2, [ 'outline-style' ] ) ], { mode: 'focus' } );
		assert.equal( focus[ 0 ].hover[ 'outline-style' ], 'solid' );
		assert.notEqual( focus[ 0 ].rest[ 'outline-style' ], 'solid' );
		assert.equal( focus[ 2 ].hover, undefined, 'negative control: no focus rule reaches the span, so its rest look stands' );
		const active = await readHover( page, [ item( 1, [ 'background-color' ] ) ], { mode: 'active' } );
		assert.equal( active[ 1 ].hover[ 'background-color' ], 'rgb(0, 0, 0)' );
		assert.notEqual( active[ 1 ].rest[ 'background-color' ], 'rgb(0, 0, 0)' );
		assert.deepEqual( await page.evaluate( () => [ window.__up, window.__clicks ] ), [ 1, 0 ], 'the held button was released, away from the element, so nothing was clicked' );
		assert.equal( await page.evaluate( () => document.querySelector( ':active' )?.tagName ?? null ), null, 'the button is released: nothing is left pressed' );
		await assert.rejects( readHover( page, [], { mode: 'drag' } ), /not an element state/ );
	} finally {
		await browser.close();
	}
} );

test( 'motion read: blocks are counted per side, moving blocks apart from still ones, and a start more than 150 ms apart is a difference row', () => {
	const side = ( blocks, loops = [] ) => ( { blocks, loops, refs: {} } );
	const same = compareMotion( side( { a: [ 0, 400 ], b: null } ), side( { a: [ 0, 420 ], b: null } ) );
	assert.deepEqual( [ same.draftBlocks, same.liveBlocks, same.moved, same.rows ], [ 2, 2, { draft: 1, live: 1 }, [] ], 'negative control: a 20 ms difference is inside the tolerance' );
	const late = compareMotion( side( { a: [ 0, 400 ], b: [ 100, 500 ] } ), side( { a: [ 0, 400 ], b: [ 600, 1000 ] } ) );
	assert.equal( late.rows.length, 1 );
	assert.match( late.rows[ 0 ].key, /"b"/ );
	assert.equal( compareMotion( side( { a: [ 0, 400 ] } ), side( { a: null } ) ).rows.length, 1, 'animated on one side only' );
	assert.deepEqual( compareMotion( null, null ).rows, [] );
	assert.deepEqual( compareMotion( side( { a: [ 0, 1 ] }, [ 'a' ] ), side( { a: null }, [ 'a' ] ) ).loops, { draft: 1, live: 1 } );
} );

test( 'in Chromium: a page that has not loaded in time is asked for once more, so one stalled load does not end a run; a page that never loads still fails', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	let asked = 0;
	const server = http.createServer( ( req, res ) => {
		asked++;
		if ( 1 === asked || req.url.startsWith( '/never' ) ) {
			return; // never answered: the first ask stalls
		}
		res.setHeader( 'content-type', 'text/html' );
		res.end( '<div id="t">loaded</div>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const base = `http://127.0.0.1:${ server.address().port }`;
	try {
		const out = await readPage( browser, `${ base }/`, 800, [ { n: 0, finder: '#t' } ], { settleMs: 50, gotoMs: 600 } );
		assert.equal( out[ 0 ].snap.text, 'loaded' );
		assert.equal( asked, 2, 'asked twice: the stalled load and the retry' );
		await assert.rejects( readPage( browser, `${ base }/never`, 800, [], { settleMs: 50, gotoMs: 600 } ), /Timeout/ );
	} finally {
		await browser.close();
		server.closeAllConnections?.();
		await new Promise( ( r ) => server.close( r ) );
	}
} );
