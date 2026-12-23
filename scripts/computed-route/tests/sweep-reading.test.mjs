// The group sweep's reading (tools/clone-ledger.mjs): what it may leave unread and still answer alike, the noise a visitor cannot see, the
// hovers it compares below the pointer widths, the pages it holds open and the waits it replaced.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadChromium } from '../lib/fill-read.mjs';
import { stateTimings, easeAsTimed } from '../lib/leftovers-visible.mjs';
import { lookOfTimings, pointerLooks } from '../lib/sweep-pointer.mjs';
import { lookDiffs } from '../lib/sweep-visible.mjs';
import { readHover, hoverDiffs } from '../lib/ledger-hover.mjs';
import { declaredStates } from '../lib/ledger-states.mjs';
import { pageSlots, pageCeiling } from '../lib/page-slots.mjs';
import { quietAfter } from '../../parity/lib/devtools.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( () => browser?.close() );

const opened = async ( html, width = 1440 ) => {
	const page = await browser.newPage( { viewport: { width, height: 700 } } );
	await page.setContent( html );
	return page;
};
const looksOf = async ( html, q, mode = 'hover' ) => {
	const page = await opened( html );
	try {
		return lookOfTimings( await stateTimings( page, q, { modes: [ mode ], detail: true } ) )[ mode ] ?? {};
	} finally {
		await page.close();
	}
};

const BUTTON = '<style>button{border:0;background:#fff;color:#000;width:40px;height:40px;transition:color .2s ease}button:hover{color:#f00}';

test( 'MUST FAIL: a pseudo element\'s inherited colour is its owner\'s change, not a second change at once', async () => {
	const look = await looksOf( `${ BUTTON }button::after{content:"x"}</style><button>a</button>`, 'button' );
	assert.deepEqual( look.color.timed, [ '0.2s 0s cubic-bezier(.25,.1,.25,1)' ] );
} );

test( 'MUST FAIL: a paint in currentColor is timed where the colour is changed; one with its own colour is timed on its own', async () => {
	// Reported case (a burger bar's ground), a second (a shape's stroke), the case that does the opposite (a ground of its own).
	const bar = await looksOf( `${ BUTTON }i{display:block;width:20px;height:2px;background:currentColor}</style><button><i></i>a</button>`, 'button' );
	assert.deepEqual( bar[ 'background-color' ].timed, [ '0.2s 0s cubic-bezier(.25,.1,.25,1)' ] );
	const icon = await looksOf( `${ BUTTON }</style><button><svg width="20" height="20"><path d="M0 0L20 20" stroke="currentColor"/></svg>a</button>`, 'button' );
	assert.deepEqual( icon.stroke.timed, [ '0.2s 0s cubic-bezier(.25,.1,.25,1)' ] );
	// The icon that is handed the new colour itself, and eases it there.
	const eased = await looksOf( '<style>button{border:0;background:#fff;color:#000;width:40px;height:40px}svg{color:#000;transition:color .2s ease}button:hover svg{color:#f00}</style><button><svg width="20" height="20"><path d="M0 0L20 20" stroke="currentColor"/></svg>a</button>'.replace( '<svg ', '<svg stroke="currentColor" ' ), 'button' );
	assert.deepEqual( eased.stroke.timed, [ '0.2s 0s cubic-bezier(.25,.1,.25,1)' ] );
	const own = await looksOf( `${ BUTTON }i{display:block;width:20px;height:2px;background:#00f}button:hover i{background:#0f0}</style><button><i></i>a</button>`, 'button' );
	assert.deepEqual( own[ 'background-color' ].timed, [ 'untimed' ] );
} );

test( 'MUST FAIL: a movement a box takes from a custom property another box eases is timed there; one it states itself is not', async () => {
	const shell = '<style>@property --tx{syntax:"<length>";inherits:false;initial-value:0px}button{border:0;width:80px;height:40px}span{display:inline-block;--gx:var(--tx);transition:--tx .3s linear}button:hover span{--tx:4px}';
	const svg = '<button><span><svg width="10" height="10"><path d="M0 0L9 9" stroke="#000"/></svg></span></button>';
	// Reported case (an arrow glyph), an invented one (words), the case that does the opposite (a move of the child's own, stated at once).
	const glyph = await looksOf( `${ shell }svg{translate:var(--gx) 0}</style>${ svg }`, 'button' );
	assert.deepEqual( glyph.transform.timed, [ '0.3s 0s cubic-bezier(0,0,1,1)' ] );
	const words = await looksOf( `${ shell }b{display:inline-block;transform:translateX(var(--gx))}</style><button><span><b>go</b></span></button>`, 'button' );
	assert.deepEqual( words.transform.timed, [ '0.3s 0s cubic-bezier(0,0,1,1)' ] );
	const own = await looksOf( `${ shell }svg{translate:0 0}button:hover svg{translate:0 3px}</style>${ svg }`, 'button' );
	assert.ok( own.transform.timed.includes( 'untimed' ) );
} );

test( 'MUST FAIL: a layer that only follows its box\'s new size adds no change at once; a move the hover states at once still does', async () => {
	const shell = '<style>a{position:relative;display:inline-block;width:100px;height:30px;background:#eee;transition:transform .2s ease}a span{position:absolute;left:50%;top:0;width:10px;height:10px;background:#000}';
	const grown = await looksOf( `${ shell }a:hover{width:140px;transform:translateY(-2px)}</style><a href="#"><span></span></a>`, 'a' );
	assert.deepEqual( grown[ 'ground movement' ].timed, [ '0.2s 0s cubic-bezier(.25,.1,.25,1)' ] );
	const nudged = await looksOf( `${ shell }a:hover span{left:70%}</style><a href="#"><span></span></a>`, 'a' );
	assert.deepEqual( nudged[ 'ground movement' ].timed, [ 'untimed' ] );
} );

test( 'MUST FAIL: an untimed draft hover takes the site\'s ease: that ease matches, any other timing is a row', () => {
	const ease = easeAsTimed( '250ms cubic-bezier(0.25, 0.1, 0.25, 1)' );
	assert.equal( ease, '0.25s 0s cubic-bezier(.25,.1,.25,1)' );
	assert.equal( easeAsTimed( '' ), null );
	const rows = ( look, live, at = ease, draft = 'untimed' ) => lookDiffs( { hover: { [ look ]: { to: [ '1px' ], timed: [ draft ] } } }, { hover: { [ look ]: { to: [ '1px' ], timed: [ live ] } } }, { ease: at } );
	assert.deepEqual( rows( 'color', ease ), [] );
	const slow = rows( 'color', '0.4s 0s ease-in' );
	assert.equal( slow.length, 1 );
	assert.match( slow[ 0 ].draft, /site's ease \(0\.25s/ );
	assert.equal( rows( 'color', 'untimed' )[ 0 ].live, 'at once' );
	// A look no ease can carry may change at once; a page with no ease of its own leaves any ease standing.
	assert.deepEqual( rows( 'width', 'untimed' ), [] );
	assert.deepEqual( rows( 'color', '0.4s 0s ease-in', null ), [] );
	// A stated timing is still compared as written.
	assert.equal( rows( 'color', ease, ease, 'at once' ).length, 1 );
} );

test( 'MUST FAIL: below the pointer widths a hover is compared only where the draft states one', () => {
	const colour = { color: { to: [ 'rgb(1, 2, 3)' ], timed: [ 'at once' ] } };
	assert.deepEqual( lookDiffs( {}, { hover: colour }, { narrow: true } ), [] );
	assert.equal( lookDiffs( {}, { hover: colour } ).length, 1 );
	assert.deepEqual( lookDiffs( { hover: colour }, {}, { narrow: true } ).map( ( r ) => r.prop ), [ 'hover color' ] );
	assert.deepEqual( lookDiffs( {}, { active: colour }, { narrow: true } ).map( ( r ) => r.prop ), [ 'active color' ] );
	const rest = { rest: { color: 'a' } };
	const same = ( p, a, b ) => a === b;
	assert.deepEqual( hoverDiffs( rest, { ...rest, hover: { color: 'b' } }, same, 'hover', { draftStates: true } ), [] );
	assert.equal( hoverDiffs( { ...rest, hover: { color: 'b' } }, rest, same, 'hover', { draftStates: true } ).length, 1 );
} );

test( 'MUST FAIL: the hover is read at a phone width, with the page\'s own ease', async () => {
	const page = await opened( '<style>:root{--wp--custom--transition--fast:200ms ease}a:hover{color:#f00}</style><a href="#" data-sweep-c="0">a</a>', 375 );
	const things = [ { c: 0, tag: 'a', label: 'a', box: { w: 10, h: 10 } } ];
	const ease = await pointerLooks( page, things );
	await page.close();
	assert.equal( ease, '0.2s 0s cubic-bezier(.25,.1,.25,1)' );
	assert.deepEqual( Object.keys( things[ 0 ].looks.hover ), [ 'color' ] );
} );

test( 'MUST FAIL: a later state takes the first read\'s answer only where the element stands as it did', async () => {
	const page = await opened( '<style>a{display:block;width:100px;color:#000}a:hover{color:#f00}.tint a:hover{color:#0f0}#cover{position:fixed;inset:0;background:#fff}</style><div id="box"><a href="#" data-ledger-n="0">a</a></div>' );
	const items = [ { n: 0, props: [ 'color' ], pseudo: {}, self: true } ];
	const cache = new Map();
	const first = await readHover( page, items, { cache, record: true } );
	assert.equal( first[ 0 ].hover.color, 'rgb(255, 0, 0)' );
	// The recorded answer stands for an unchanged element: a marked one comes back marked.
	cache.get( 'hover 0' ).result.hover.color = 'recorded';
	assert.equal( ( await readHover( page, items, { cache } ) )[ 0 ].hover.color, 'recorded' );
	// Another hover rule reaches it: read again, and a later state writes nothing.
	await page.evaluate( () => ( document.getElementById( 'box' ).className = 'tint' ) );
	assert.equal( ( await readHover( page, items, { cache } ) )[ 0 ].hover.color, 'rgb(0, 255, 0)' );
	assert.equal( cache.get( 'hover 0' ).result.hover.color, 'recorded' );
	// A layer now lies over it.
	await page.evaluate( () => {
		document.getElementById( 'box' ).className = '';
		document.body.insertAdjacentHTML( 'beforeend', '<div id="cover"></div>' );
	} );
	assert.notEqual( ( await readHover( page, items, { cache } ) )[ 0 ].hover?.color, 'recorded' );
	await page.close();
} );

test( 'MUST FAIL: an element that left with the panel the pointer held is given up at once, and the one read before it stands', async () => {
	const page = await opened( '<style>body{margin:0}button{display:block;width:100px;height:40px}.panel{display:none}.menu{margin:50px;width:100px}.menu:hover .panel{display:block}a{display:block;width:100px;height:40px;color:#000}a:hover{color:#f00}</style><div class="menu"><button>m</button><div class="panel"><a href="#" data-ledger-n="0">a</a><a href="#" data-ledger-n="1">b</a></div></div>' );
	await page.mouse.move( 70, 70 );
	const items = [ 0, 1 ].map( ( n ) => ( { n, props: [ 'color' ], pseudo: {}, self: true } ) );
	const started = Date.now();
	const out = await readHover( page, items );
	assert.equal( out[ 0 ].hover.color, 'rgb(255, 0, 0)' );
	assert.equal( out[ 1 ].hover, null );
	assert.ok( out[ 1 ].why );
	assert.ok( Date.now() - started < 5000, `${ Date.now() - started }ms` );
	await page.close();
} );

// A panel drawn anew on each opening, with new elements, that closes when the pointer leaves it, `after` milliseconds later.
const leavingPanel = async ( links, after ) => {
	const page = await opened( '<style>body{margin:0}#menu{margin:50px;width:100px}a{display:block;width:100px;height:40px;color:#000}a:hover{color:#f00}</style><div id="menu"></div>' );
	const reopen = () => page.evaluate( ( [ n, ms ] ) => {
		const menu = document.getElementById( 'menu' );
		menu.innerHTML = Array.from( { length: n }, ( _, i ) => `<a href="#" data-ledger-n="${ i }">x</a>` ).join( '' );
		const close = () => ( menu.innerHTML = '' );
		menu.onmouseleave = ms ? () => setTimeout( close, ms ) : close;
	}, [ links, after ] );
	await reopen();
	const items = Array.from( { length: links }, ( _, n ) => ( { n, props: [ 'color' ], pseudo: {}, self: true } ) );
	return { page, reopen, items };
};

test( 'MUST FAIL: a panel that closes when the pointer leaves it is opened again, so every item is read', async () => {
	const { page, reopen, items } = await leavingPanel( 3, 0 );
	const out = await readHover( page, items, { reopen } );
	assert.deepEqual( items.map( ( it ) => out[ it.n ].hover?.color ), [ 'rgb(255, 0, 0)', 'rgb(255, 0, 0)', 'rgb(255, 0, 0)' ] );
	await page.close();
} );

test( 'MUST FAIL: a panel that closes a moment after the pointer leaves is left open for the next read', async () => {
	const { page, reopen, items } = await leavingPanel( 1, 200 );
	await readHover( page, items, { reopen } );
	await page.waitForTimeout( 500 );
	assert.equal( await page.locator( 'a' ).count(), 1 );
	assert.equal( await page.locator( 'a:hover' ).count(), 0 );
	await page.close();
} );

test( 'MUST FAIL: an element taken away between the hover and the look is read again, not recorded as unreadable', async () => {
	// The hover rule changes nothing, so the reader looks twice; the panel goes between the two looks, once.
	const page = await opened( '<style>a{display:block;width:100px;height:40px;color:#000}a:hover{color:#000}</style><div id="menu"></div>' );
	const reopen = () => page.evaluate( () => {
		const menu = document.getElementById( 'menu' );
		menu.innerHTML = '<a href="#" data-ledger-n="0">a</a>';
		menu.firstChild.onmouseenter = () => window.went || ( window.went = setTimeout( () => ( menu.innerHTML = '' ), 120 ) );
	} );
	await reopen();
	const out = await readHover( page, [ { n: 0, props: [ 'color' ], pseudo: {}, self: true } ], { reopen } );
	assert.equal( out[ 0 ].hover?.color, 'rgb(0, 0, 0)' );
	await page.close();
} );

test( 'MUST FAIL: a held button lets no click through, so a panel a press outside would close stays open', async () => {
	// Held on the button and let go outside it, the click lands on the panel that holds both places.
	const page = await opened( '<style>body{margin:0}#panel{width:400px;height:400px}button{margin:100px;width:100px;height:40px;border:0;color:#000}button:active{color:#f00}</style><div id="panel"><button data-ledger-n="0">a</button></div>' );
	await page.evaluate( () => {
		window.pressed = 0;
		document.addEventListener( 'click', () => window.pressed++ );
	} );
	const out = await readHover( page, [ { n: 0, props: [ 'color' ], pseudo: {}, self: true } ], { mode: 'active' } );
	assert.equal( out[ 0 ].hover.color, 'rgb(255, 0, 0)' );
	assert.equal( await page.evaluate( () => window.pressed ), 0 );
	// A click once the button is up is the page's again.
	await page.locator( 'button' ).click();
	assert.equal( await page.evaluate( () => window.pressed ), 1 );
	await page.close();
} );

test( 'MUST FAIL: an element of an empty box or a hidden one is given up without a wait', async () => {
	const page = await opened( '<style>a{display:block;width:100px;height:40px}a:hover{color:#f00}#gone{width:0;height:0;overflow:hidden;display:block}#hid{visibility:hidden}</style><a id="gone" href="#" data-ledger-n="0"></a><a id="hid" href="#" data-ledger-n="1">b</a>' );
	const started = Date.now();
	const out = await readHover( page, [ 0, 1 ].map( ( n ) => ( { n, props: [ 'color' ], pseudo: {}, self: true } ) ) );
	assert.deepEqual( [ out[ 0 ].hover, out[ 1 ].hover ], [ null, null ] );
	assert.ok( out[ 0 ].why && out[ 1 ].why );
	assert.ok( Date.now() - started < 700, `${ Date.now() - started }ms` );
	await page.close();
} );

test( 'MUST FAIL: words that take their colour from a hovered control are read under the pointer; a ground of the control is its own', async () => {
	const items = [ { n: 0, props: [ 'color' ], pseudo: {}, self: true } ];
	const read = async ( rule ) => {
		const page = await opened( `<style>button{color:#000;background:#fff;border:0;padding:20px}button:hover{${ rule }}</style><button><span data-ledger-n="0">a</span></button>` );
		const out = await readHover( page, items );
		await page.close();
		return out[ 0 ];
	};
	assert.equal( ( await read( 'color:#f00' ) ).hover.color, 'rgb(255, 0, 0)' );
	assert.equal( ( await read( 'background:#000' ) ).hover, undefined );
} );

test( 'MUST FAIL: a current-page state names the draft address it is read at', () => {
	assert.equal( declaredStates( [ { name: 'current-page', live: '/about/', draftUrl: 'http://x/d#about' } ] )[ 0 ].draftUrl, 'http://x/d#about' );
} );

test( 'MUST FAIL: the pages open at once never pass the cap, and two holders of one folder share it', async () => {
	assert.equal( pageCeiling( { cores: 32, freeMem: 64 * ( 1024 ** 3 ) } ), 8 );
	assert.equal( pageCeiling( { cores: 32, freeMem: 1024 ** 3 } ), 2 );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'slots-' ) );
	for ( const shared of [ null, dir ] ) {
		const [ a, b ] = [ pageSlots( { max: 2, dir: shared } ), pageSlots( { max: 2, dir: shared } ) ];
		let open = 0;
		let peak = 0;
		const work = async () => {
			peak = Math.max( peak, ++open );
			await new Promise( ( r ) => setTimeout( r, 30 ) );
			open--;
		};
		await Promise.all( [ 0, 1, 2, 3, 4, 5 ].map( ( i ) => ( shared && i % 2 ? b : a )( work ) ) );
		assert.equal( peak, 2 );
	}
	// A slot left by a process that has gone is taken back.
	fs.writeFileSync( path.join( dir, 'slot-0' ), '999999999' );
	const taken = pageSlots( { max: 1, dir } )( async () => 'ran' );
	const first = await Promise.race( [ taken, new Promise( ( r ) => setTimeout( () => r( 'still held' ), 2000 ) ) ] );
	fs.rmSync( path.join( dir, 'slot-0' ), { force: true } );
	await taken;
	assert.equal( first, 'ran' );
	await assert.rejects( pageSlots( { max: 1, dir } )( async () => {
		throw new Error( 'no' );
	} ), /no/ );
	assert.deepEqual( fs.readdirSync( dir ), [] );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a slot Windows refuses while another process lets it go is waited for, not a failed read', async ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'slots-' ) );
	const write = fs.writeFileSync;
	let refused = 0;
	t.mock.method( fs, 'writeFileSync', ( ...args ) => {
		if ( ! refused++ ) {
			throw Object.assign( new Error( 'operation not permitted' ), { code: 'EPERM' } );
		}
		return write( ...args );
	} );
	assert.equal( await pageSlots( { max: 1, dir } )( async () => 'read' ), 'read' );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: the wait ends when the page is quiet, waits out a late change and never passes its ceiling', async () => {
	const page = await opened( '<p>x</p>' );
	const timed = async () => {
		const from = Date.now();
		await quietAfter( page, 3000, { quiet: 200 } );
		return Date.now() - from;
	};
	assert.ok( await timed() < 2000 );
	await page.evaluate( () => setTimeout( () => document.body.append( 'late' ), 120 ) );
	await timed();
	assert.match( await page.evaluate( () => document.body.textContent ), /late/ );
	await page.evaluate( () => setInterval( () => document.body.setAttribute( 'data-t', String( Math.random() ) ), 30 ) );
	const busy = await timed();
	assert.ok( busy >= 3000 && busy < 6000, String( busy ) );
	await page.close();
} );
