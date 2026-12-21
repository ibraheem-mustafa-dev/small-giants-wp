// The clone difference ledger's states and pairing numbers (lib/ledger-states.mjs, lib/ledger-pairs.mjs::ledgerTargets,
// lib/ledger-page.mjs::readPage's act and prime, lib/ledger-hover.mjs's default hover plan and its hidden-element rule).
// Each reading has a case that must fail without the code and a negative control. Chromium on pages of its own; no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ledgerTargets, pairingMismatches, blockClassOf } from '../lib/ledger-pairs.mjs';
import { surfaceStates, stateAt, stateAct, composeState, stateOnly, declaredStates, stepsAct, isOverlay, notApplicableAt, REST, OPEN, expanderRootsOf, HEADER_ROOT } from '../lib/ledger-states.mjs';
import { readPage, holdEndlessAnimations } from '../lib/ledger-page.mjs';
import { defaultHoverPlan, hoverLookInPage, readHover, HOVER_PROPS } from '../lib/ledger-hover.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

// A footer: a column holding a Site Info row (Fill expands it into three generated icons) and, after it, the copyright line.
const FOOTER = [ { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/1#0' }, innerBlocks: [
	{ name: 'sgs/social-icons', attributes: {}, draftRef: '.row', siteInfoRow: [ 'instagram', 'google', 'whatsapp' ], childRefs: { instagram: 'a.ig', google: 'a.gg', whatsapp: 'a.wa' } },
	{ name: 'sgs/business-info', attributes: {}, draftRef: { tpl: 'Root/9#0' }, innerBlocks: [] },
] } ];

test( 'pairing: a node after a Site Info row is numbered as the live page numbers it, past the icons the row generates', () => {
	const t = ledgerTargets( FOOTER, 'f' );
	const copyright = t.find( ( x ) => 'Root/9#0' === x.draftKey );
	// container 0, social-icons 1, its three generated icons 2, 3, 4, then the copyright block 5 (never 2).
	assert.equal( copyright.ref, 'cr-ref-f-5' );
	assert.equal( copyright.liveRoot, '.cr-ref-f-5' );
	assert.deepEqual( [ ...new Set( t.filter( ( x ) => 'sgs/icon' === x.block ).map( ( x ) => x.ref ) ) ], [ 'cr-ref-f-2', 'cr-ref-f-3', 'cr-ref-f-4' ] );
	// A skeleton with no row is numbered as it is written (negative control).
	const plain = ledgerTargets( [ { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/1#0' }, innerBlocks: [ { name: 'sgs/business-info', attributes: {}, draftRef: { tpl: 'Root/9#0' }, innerBlocks: [] } ] } ], 'f' );
	assert.equal( plain.find( ( x ) => 'Root/9#0' === x.draftKey ).ref, 'cr-ref-f-1' );
} );

test( 'pairing check: a node whose live element prints another block\'s class is reported; a matching block, a bare element and a slot are not', () => {
	const t = ledgerTargets( FOOTER, 'f' );
	const live = {};
	t.forEach( ( x, n ) => ( live[ n ] = { found: true, blocks: [ blockClassOf( x.block ) ] } ) );
	assert.deepEqual( pairingMismatches( t, live ), [] );
	const i = t.findIndex( ( x ) => 'sgs/business-info' === x.block );
	live[ i ] = { found: true, blocks: [ 'wp-block-sgs-icon-list' ] };
	assert.deepEqual( pairingMismatches( t, live ).map( ( m ) => [ m.ref, m.block, m.live ] ), [ [ 'cr-ref-f-5', 'sgs/business-info', [ 'wp-block-sgs-icon-list' ] ] ] );
	live[ i ] = { found: true, blocks: [] };
	assert.deepEqual( pairingMismatches( t, live ), [], 'an element that prints no block class is not judged' );
	live[ i ] = { found: false };
	assert.deepEqual( pairingMismatches( t, live ), [], 'an element not found is the rows\' own finding' );
	const slot = t.findIndex( ( x ) => x.slot );
	assert.ok( slot >= 0 );
	live[ slot ] = { found: true, blocks: [ 'wp-block-other' ] };
	assert.deepEqual( pairingMismatches( t, live ), [], 'a slot is not a block root' );
	assert.equal( blockClassOf( 'core/group' ), 'wp-block-group' );
	assert.equal( blockClassOf( 'sgs/business-info' ), 'wp-block-sgs-business-info' );
	assert.equal( blockClassOf( 'woocommerce/checkout' ), 'wp-block-woocommerce-checkout' );
} );

test( 'composeState: the surface state then the element state; a surface at rest keeps the element state alone', () => {
	assert.equal( composeState( REST ), undefined );
	assert.equal( composeState( REST, 'hover' ), 'hover' );
	assert.equal( composeState( OPEN ), 'open' );
	assert.equal( composeState( OPEN, 'hover' ), 'open hover' );
	assert.equal( composeState( 'scrolled', 'hover' ), 'scrolled hover' );
	assert.equal( composeState( null, null ), undefined );
} );

const walker = ( names, extra = {} ) => ( { states: names.map( ( name ) => ( { name, draft: async () => {}, live: async () => {} } ) ), draft: {}, live: {}, ...extra } );

test( 'surfaceStates: an overlay is read open, any other surface at rest and in each walker state after the first', () => {
	const overlay = walker( [ 'brands' ], { live: { open: async () => {} } } );
	assert.equal( isOverlay( overlay ), true );
	assert.deepEqual( surfaceStates( overlay ).map( ( s ) => s.name ), [ OPEN ] );
	// An overlay's walker states are its width variants, which the opener's ways already take: no read of their own.
	assert.deepEqual( surfaceStates( walker( [ 'open-side-by-side', 'open-stacked' ], { live: { open: async () => {} } } ) ).map( ( s ) => s.name ), [ OPEN ] );
	const page = walker( [ 'top', 'scrolled', 'signed-in' ] );
	assert.equal( isOverlay( page ), false );
	assert.deepEqual( surfaceStates( page ).map( ( s ) => s.name ), [ REST, 'scrolled', 'signed-in' ] );
	// The first walker state is the rest the walker starts from, not a state to read again.
	assert.ok( ! surfaceStates( page ).some( ( s ) => 'top' === s.name ) );
	assert.deepEqual( surfaceStates( page, { only: [ 'scrolled' ] } ).map( ( s ) => s.name ), [ 'scrolled' ] );
	assert.deepEqual( surfaceStates( null ).map( ( s ) => s.name ), [ REST ] );
	assert.deepEqual( surfaceStates( walker( [ 'default' ] ) ).map( ( s ) => s.name ), [ REST ] );
} );

test( 'stateAt: a state bound to widths, and a width the surface cannot be opened at, are not read there', () => {
	const cfg = walker( [ 'a', 'b' ], { notApplicable: { 375: 'no control at 375' } } );
	const bounded = { name: 'compact', state: { name: 'compact', widths: [ 375, 768 ] } };
	assert.equal( stateAt( cfg, bounded, 768 ), true );
	assert.equal( stateAt( cfg, bounded, 1440 ), false );
	assert.equal( stateAt( cfg, { name: 'x', state: { name: 'x' } }, 375 ), false );
	assert.equal( notApplicableAt( cfg, 375 ), 'no control at 375' );
	assert.equal( stateAt( cfg, { name: 'x', state: { name: 'x' } }, 1440 ), true );
	assert.equal( stateAt( null, { name: 'rest', state: null }, 375 ), true );
} );

test( 'stateOpener: the state list takes a declared state after the walker states, and refuses a name that is a read of its own', () => {
	const list = surfaceStates( walker( [ 'default' ] ), { declared: [ { name: 'tab-open', steps: [ { clickText: '^Details$' } ] } ] } );
	assert.deepEqual( list.map( ( s ) => s.name ), [ REST, 'tab-open' ] );
	assert.equal( list[ 1 ].declared, true );
	assert.throws( () => declaredStates( [ { name: 'open', steps: [] } ] ), /name of its own/ );
	assert.throws( () => declaredStates( [ { name: 'rest', steps: [] } ] ), /name of its own/ );
	assert.throws( () => declaredStates( [ { steps: [] } ] ), /name of its own/ );
} );

test( 'stepsAct: each step is the walker helper call it names; a step that names none is refused', async () => {
	const calls = [];
	const h = { clickText: async ( ...a ) => calls.push( [ 'clickText', ...a ] ), click: async ( ...a ) => calls.push( [ 'click', ...a ] ), hover: async ( ...a ) => calls.push( [ 'hover', ...a ] ), wait: async ( ...a ) => calls.push( [ 'wait', ...a ] ) };
	await stepsAct( [ { clickText: '^Details$', within: '.tabs', wait: 100 }, { click: '.btn' }, { hover: '.card' }, { wait: 50 } ] )( h );
	assert.deepEqual( calls, [ [ 'clickText', '^Details$', { within: '.tabs', wait: 100, optional: false } ], [ 'click', '.btn', { wait: 700 } ], [ 'hover', '.card', { wait: 400 } ], [ 'wait', 50 ] ] );
	await assert.rejects( () => stepsAct( [ { tap: '.x' } ] )( h ), /clickText, clickName, click, expandNth, scrollY, hover or wait/ );
	// `draftSteps` and `liveSteps` replace `steps` on their side; each side runs its own.
	const [ st ] = declaredStates( [ { name: 'x', steps: [ { click: '.both' } ], liveSteps: [ { click: '.live-only' } ] } ] );
	const seen = [];
	await st.state.draft( { ...h, click: async ( s ) => seen.push( `draft ${ s }` ) } );
	await st.state.live( { ...h, click: async ( s ) => seen.push( `live ${ s }` ) } );
	assert.deepEqual( seen, [ 'draft .both', 'live .live-only' ] );
	const [ other ] = declaredStates( [ { name: 'y', steps: [ { click: '.both' } ], draftSteps: [ { click: '.draft-only' } ] } ] );
	const seen2 = [];
	await other.state.draft( { ...h, click: async ( s ) => seen2.push( `draft ${ s }` ) } );
	await other.state.live( { ...h, click: async ( s ) => seen2.push( `live ${ s }` ) } );
	assert.deepEqual( seen2, [ 'draft .draft-only', 'live .both' ] );
} );

test( 'stateAct: a plain rest read has no action; an overlay opens on its own side then runs the state; a click that found nothing is reported', async () => {
	assert.equal( stateAct( { cfg: walker( [ 'default' ] ), st: { name: REST, state: null }, side: 'draft' } ), null );
	// The walker helpers take a page that can listen to requests; the actions here only note which side ran them.
	const waits = [];
	// The wait after an action is run on the page's own clock (settleAfter), so the planted page records the dwell it is asked for.
	const page = { on() {}, evaluate: async ( fn, arg ) => ( 'number' === typeof arg ? waits.push( arg ) : undefined ) };
	const ran = [];
	const cfg = walker( [ 'top', 's' ], { draft: { open: async ( h ) => ran.push( `open ${ h.side }` ) }, live: { open: async ( h ) => ran.push( `open ${ h.side }` ) } } );
	const st = { name: 's', state: { name: 's', draft: async ( h ) => ran.push( `state ${ h.side }` ), live: async ( h ) => {
		ran.push( `state ${ h.side }` );
		h.log.push( { type: 'click', target: '/Details/', hit: false } );
		h.log.push( { type: 'click', target: '/Optional/', hit: false, optional: true } );
	} } };
	// A surface that is not an overlay: the state's action runs on its side, the surface's own `open` does not run.
	assert.equal( isOverlay( cfg ), true );
	const notOverlay = { ...cfg, live: {}, draft: cfg.draft };
	assert.deepEqual( await stateAct( { cfg: notOverlay, st, side: 'draft' } )( page ), { log: [], missed: [] } );
	assert.deepEqual( ran, [ 'state draft' ] );
	ran.length = 0;
	const missed = await stateAct( { cfg: notOverlay, st, side: 'live' } )( page );
	assert.deepEqual( missed.missed, [ '/Details/' ] );
	assert.equal( waits.length, 2, 'a state whose first click found nothing is run again twice, then reported' );
	// An overlay opens first, on the side that acts, then runs its state.
	ran.length = 0;
	await stateAct( { cfg, st, side: 'draft' } )( page );
	assert.deepEqual( ran, [ 'open draft', 'state draft' ] );
	ran.length = 0;
	await stateAct( { cfg, st: { name: OPEN, state: null }, side: 'live' } )( page );
	assert.deepEqual( ran, [ 'open live' ] );
} );

test( 'stateOnly: a row the rest read shows with the same draft and live values is the page\'s, a row the state changes or adds is the state\'s', () => {
	const row = ( over = {} ) => ( { id: '3:', key: 'color', width: 1440, draft: 'a', live: 'b', ...over } );
	const base = [ row(), row( { id: '4:' } ) ];
	const { rows, shared } = stateOnly( [ row(), row( { id: '4:', live: 'c' } ), row( { id: '5:' } ), row( { width: 375 } ), row( { state: 'hover' } ) ], base );
	assert.equal( shared, 1 );
	assert.deepEqual( rows.map( ( r ) => [ r.id, r.live, r.width, r.state ?? null ] ), [ [ '4:', 'c', 1440, null ], [ '5:', 'b', 1440, null ], [ '3:', 'b', 375, null ], [ '3:', 'b', 1440, 'hover' ] ] );
	assert.deepEqual( stateOnly( [], base ), { rows: [], shared: 0 } );
	assert.deepEqual( stateOnly( [ row() ], [] ).rows.length, 1 );
} );

test( 'in Chromium: readPage runs `act` after the page loads and scrolls, so an opened overlay is read; without it the overlay is not there', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	const html = '<style>.p{display:none}.p.on{display:block;width:100px;height:40px;background:#123}</style><button id="b" onclick="document.querySelector(\'.p\').classList.add(\'on\')">open</button><div class="p wp-block-sgs-x">panel</div><div style="height:3000px"></div><script>window.__scrolled=0;addEventListener("scroll",()=>{window.__scrolled++})</script>';
	const server = http.createServer( ( req, res ) => {
		res.setHeader( 'content-type', 'text/html' );
		res.end( html );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const url = `http://127.0.0.1:${ server.address().port }/`;
	try {
		const items = [ { n: 0, finder: '.p' } ];
		const shut = await readPage( browser, url, 800, items, { settleMs: 50, actSettleMs: 50 } );
		assert.equal( true === shut[ 0 ]?.shown, false, 'without act the panel is closed' );
		let sawScroll = null;
		const act = async ( page ) => {
			// The scroll pass has run and the page is back at the top before the state is entered.
			sawScroll = await page.evaluate( () => [ window.__scrolled, window.scrollY ] );
			await page.click( '#b' );
			return { missed: [] };
		};
		const open = await readPage( browser, url, 800, items, { settleMs: 50, actSettleMs: 50, act } );
		assert.equal( open[ 0 ].shown, true );
		assert.equal( open[ 0 ].snap.box.w, 100 );
		assert.deepEqual( open[ 0 ].blocks, [ 'wp-block-sgs-x' ] );
		assert.ok( sawScroll[ 0 ] > 0 && 0 === sawScroll[ 1 ], `act ran after the scroll pass and back at the top: ${ JSON.stringify( sawScroll ) }` );
		assert.deepEqual( open.__act, { missed: [] } );
	} finally {
		await browser.close();
		await new Promise( ( r ) => server.close( r ) );
	}
} );

test( 'in Chromium: readPage sends the live side\'s prime entries before the page loads', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	const seen = [];
	const server = http.createServer( ( req, res ) => {
		seen.push( `${ req.method } ${ req.url }` );
		if ( 'POST' === req.method ) {
			let body = '';
			req.on( 'data', ( c ) => ( body += c ) );
			req.on( 'end', () => {
				res.setHeader( 'set-cookie', 'basket=1; Path=/' );
				res.end( 'ok' );
			} );
			return;
		}
		if ( req.url.startsWith( '/?rest_route=' ) ) {
			res.setHeader( 'content-type', 'application/json' );
			res.end( JSON.stringify( { items_count: 1 } ) );
			return;
		}
		res.setHeader( 'content-type', 'text/html' );
		res.end( `<div id="c">${ /basket=1/.test( req.headers.cookie || '' ) ? 'full' : 'empty' }</div>` );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	try {
		const items = [ { n: 0, finder: '#c' } ];
		const bare = await readPage( browser, `${ origin }/checkout/`, 800, items, { settleMs: 50 } );
		assert.equal( bare[ 0 ].snap.text, 'empty' );
		const primed = await readPage( browser, `${ origin }/checkout/`, 800, items, { settleMs: 50, prime: [ { url: '/product/x/', form: { 'add-to-cart': '1' } } ] } );
		assert.equal( primed[ 0 ].snap.text, 'full' );
		assert.ok( seen.indexOf( 'POST /product/x/' ) < seen.lastIndexOf( 'GET /checkout/' ), 'the add-to-cart post came before the page load' );
	} finally {
		await browser.close();
		await new Promise( ( r ) => server.close( r ) );
	}
} );

test( 'default hover plan: a paired target no setting hovers gets the usual hover properties, a target a setting hovers keeps its own', () => {
	const targets = [ { draftFinder: { tpl: 'a' } }, { draftFinder: { tpl: 'b' } }, { draftFinder: null } ];
	const plan = new Map( [ [ 0, { props: [ 'color' ], pseudo: {} } ] ] );
	const d = defaultHoverPlan( targets, plan );
	assert.deepEqual( [ ...d.keys() ], [ 1 ] );
	assert.deepEqual( d.get( 1 ), { props: HOVER_PROPS, pseudo: {}, self: true } );
	assert.ok( HOVER_PROPS.includes( 'background-color' ) && HOVER_PROPS.includes( 'box-shadow' ) );
} );

test( 'in Chromium: a default hover reaches an element only by a :hover rule of its own, and an element not drawn is never hovered', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<style>.card:hover{color:red}.card:hover .t{color:blue}.gone{display:none}.gone:hover{color:red}#own:hover{background:#000}</style><div class="card"><span id="inner">in</span><b class="t" id="t">t</b></div><div id="own">own</div><div class="gone" id="gone">x</div>' );
		await page.evaluate( () => {
			[ 'inner', 't', 'own', 'gone' ].forEach( ( id, n ) => document.getElementById( id ).setAttribute( 'data-ledger-n', String( n ) ) );
		} );
		const items = ( self ) => [ 0, 1, 2, 3 ].map( ( n ) => ( { n, props: [ 'color', 'background-color' ], pseudo: {}, ...( self ? { self: true } : {} ) } ) );
		const reach = await page.evaluate( hoverLookInPage, [ items( false ), true ] );
		assert.deepEqual( [ 0, 1, 2 ].map( ( n ) => reach[ n ].ruled ), [ true, true, true ], 'an ancestor\'s rule reaches the span unless the item hovers itself only' );
		const own = await page.evaluate( hoverLookInPage, [ items( true ), true ] );
		assert.deepEqual( [ 0, 1, 2 ].map( ( n ) => own[ n ].ruled ), [ false, true, true ], 'self: the span has no rule of its own, .card:hover .t and #own:hover do' );
		assert.equal( own[ 3 ].shown, false );
		assert.equal( own[ 2 ].shown, true );
		const out = await readHover( page, items( true ) );
		assert.equal( out[ 3 ].hover, undefined, 'a hidden element is not hovered: its rest look stands' );
		assert.equal( out[ 3 ].why, undefined );
		assert.equal( out[ 2 ].hover[ 'background-color' ], 'rgb(0, 0, 0)' );
	} finally {
		await browser.close();
	}
} );

test( 'stateAct: a first click that found nothing is run again and a control drawn late is pressed; a miss after a hit is never run again', async () => {
	const waits = [];
	// The wait after an action is run on the page's own clock (settleAfter), so the planted page records the dwell it is asked for.
	const page = { on() {}, evaluate: async ( fn, arg ) => ( 'number' === typeof arg ? waits.push( arg ) : undefined ) };
	const cfg = { states: [ { name: 'default' }, { name: 's' } ] };
	// MUST FAIL: the control is drawn on the third try, so the state is read with nothing missed.
	let tries = 0;
	const late = { name: 's', draft: async ( h ) => {
		tries += 1;
		h.log.push( { type: 'click', target: '/Sign in/', hit: tries >= 3 } );
	} };
	const r = await stateAct( { cfg, st: { name: 's', state: late }, side: 'draft', retryWaitMs: 7 } )( page );
	assert.deepEqual( r.missed, [] );
	assert.equal( tries, 3 );
	assert.deepEqual( waits, [ 7, 7 ] );
	// MUST FAIL: a control that never appears is reported after the retries, not retried for ever.
	tries = 0;
	const never = { name: 's', draft: async ( h ) => {
		tries += 1;
		h.log.push( { type: 'click', target: '/Gone/', hit: false } );
	} };
	const r2 = await stateAct( { cfg, st: { name: 's', state: never }, side: 'draft', retries: 1, retryWaitMs: 1 } )( page );
	assert.deepEqual( r2.missed, [ '/Gone/' ] );
	assert.equal( tries, 2 );
	// Negative control: a state whose first click hit and a later one missed runs once (running it again would press the first twice).
	tries = 0;
	const partial = { name: 's', draft: async ( h ) => {
		tries += 1;
		h.log.push( { type: 'click', target: '/First/', hit: true } );
		h.log.push( { type: 'click', target: '/Second/', hit: false } );
	} };
	const r3 = await stateAct( { cfg, st: { name: 's', state: partial }, side: 'draft', retryWaitMs: 1 } )( page );
	assert.equal( tries, 1 );
	assert.deepEqual( r3.missed, [ '/Second/' ] );
	// Negative control: a state that hits first time waits for nothing.
	waits.length = 0;
	const ok = { name: 's', draft: async ( h ) => h.log.push( { type: 'click', target: '/Ok/', hit: true } ) };
	await stateAct( { cfg, st: { name: 's', state: ok }, side: 'draft' } )( page );
	assert.deepEqual( waits, [] );
} );

test( 'in Chromium: an endless animation is read at its first frame, so two reads of a marquee agree; a finite one is left to finish', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	const server = http.createServer( ( req, res ) => {
		res.setHeader( 'content-type', 'text/html' );
		res.end( '<style>@keyframes m{from{transform:translateX(0)}to{transform:translateX(-300px)}}#m{width:50px;height:20px;background:#123;animation:m 3s linear infinite}#f{width:50px;height:20px;background:#321;animation:m 100ms linear 1 forwards}</style><div id="m"></div><div id="f"></div>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const url = `http://127.0.0.1:${ server.address().port }/`;
	try {
		const items = [ { n: 0, finder: '#m' }, { n: 1, finder: '#f' } ];
		const a = await readPage( browser, url, 800, items, { settleMs: 400 } );
		const b = await readPage( browser, url, 800, items, { settleMs: 900 } );
		assert.equal( a[ 0 ].snap.box.x, 8, 'the marquee is read at its first frame (the body margin only)' );
		assert.equal( b[ 0 ].snap.box.x, a[ 0 ].snap.box.x, 'two reads taken at different times agree' );
		assert.equal( a[ 1 ].snap.box.x, -292, 'a finite animation is read where it ends' );
		// Negative control: with nothing endless on the page the hold changes nothing.
		const page = await ( await browser.newContext() ).newPage();
		await page.setContent( '<div id="p"></div>' );
		assert.equal( await page.evaluate( holdEndlessAnimations ), 0 );
	} finally {
		await browser.close();
		await new Promise( ( r ) => server.close( r ) );
	}
} );

test( 'in Chromium: a hover a script applies a moment late is read; an element whose hover never changes is read as unchanged', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<style>.late:hover{outline:1px solid red}.late.h{background-color:rgb(0,0,0)}.still:hover{outline:1px solid red}</style><div id="a" class="late" onmouseenter="setTimeout(()=>this.classList.add(\'h\'),100)">a</div><div id="b" class="still">b</div>' );
		await page.evaluate( () => [ 'a', 'b' ].forEach( ( id, n ) => document.getElementById( id ).setAttribute( 'data-ledger-n', String( n ) ) ) );
		const items = [ 0, 1 ].map( ( n ) => ( { n, props: [ 'color', 'background-color' ], pseudo: {}, self: true } ) );
		const out = await readHover( page, items );
		assert.equal( out[ 0 ].hover[ 'background-color' ], 'rgb(0, 0, 0)', 'the class a script added 100ms after the mouse arrived is in the hover look' );
		assert.equal( out[ 1 ].hover[ 'background-color' ], out[ 1 ].rest[ 'background-color' ], 'negative control: a background nothing changes stays the rest value' );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: readPage waits for the fonts before reading, so a length that depends on the font is the settled one', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	const server = http.createServer( ( req, res ) => {
		res.setHeader( 'content-type', 'text/html' );
		// document.fonts.ready is replaced by one that resolves after the page's "font" has arrived and changed the text.
		res.end( '<div id="t">before</div><script>Object.defineProperty(document,"fonts",{value:{size:0,ready:new Promise(r=>setTimeout(()=>{document.getElementById("t").textContent="after";r()},2600))}})</script>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	try {
		const out = await readPage( browser, `http://127.0.0.1:${ server.address().port }/`, 800, [ { n: 0, finder: '#t' } ], { settleMs: 50 } );
		assert.equal( out[ 0 ].snap.text, 'after' );
	} finally {
		await browser.close();
		await new Promise( ( r ) => server.close( r ) );
	}
} );

test( 'in Chromium: a held animation stays at its first frame while time passes, and a script-made endless animation is held like a CSS one', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<style>@keyframes m{from{transform:translateX(0)}to{transform:translateX(-300px)}}#c{width:50px;height:20px;animation:m 2s linear infinite}#s{width:50px;height:20px}</style><div id="c"></div><div id="s"></div>' );
		await page.evaluate( () => document.getElementById( 's' ).animate( [ { transform: 'translateX(0)' }, { transform: 'translateX(-300px)' } ], { duration: 2000, iterations: Infinity } ) );
		await page.waitForTimeout( 500 );
		assert.equal( await page.evaluate( holdEndlessAnimations ), 2, 'the CSS one and the script-made one' );
		await page.waitForTimeout( 400 );
		const xs = await page.evaluate( () => [ 'c', 's' ].map( ( id ) => document.getElementById( id ).getBoundingClientRect().x ) );
		assert.deepEqual( xs, [ 8, 8 ], 'both are still at the first frame after time has passed' );
	} finally {
		await browser.close();
	}
} );

test( 'expander roots: the walker config\'s root, else the page header for a site header, else the whole page', () => {
	assert.deepEqual( expanderRootsOf( { auto: { root: { draft: '#d', live: '#l' } } }, 'trees/sgs_header/site-header' ), { draft: '#d', live: '#l' }, 'a configured root wins' );
	assert.deepEqual( expanderRootsOf( null, 'trees/sgs_header/site-header' ), { draft: HEADER_ROOT, live: HEADER_ROOT }, 'a header with no root is looked for in the page header, not in the products and links below it' );
	assert.deepEqual( expanderRootsOf( { auto: { root: { draft: '#d' } } }, 'trees/sgs_header/h' ), { draft: '#d', live: HEADER_ROOT }, 'a side with no root takes the header' );
	assert.deepEqual( expanderRootsOf( null, 'trees/page/cart.json' ), { draft: null, live: null }, 'negative control: a page is looked at whole' );
	assert.deepEqual( expanderRootsOf( null, undefined ), { draft: null, live: null } );
} );
