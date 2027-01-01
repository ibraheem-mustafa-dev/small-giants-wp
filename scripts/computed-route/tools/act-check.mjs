#!/usr/bin/env node
// What a press and a scroll do, what a control paints and how wide a line is declared, draft against clone (lib/act-checks.mjs). Run beside the group
// sweep (tools/sweep-matrix.mjs, which lists its rows), or alone while one of these is being mended:
//   node scripts/computed-route/tools/act-check.mjs <client> --site <scratch copy | url> --records <build dir> --out <dir>
//        [--only stays,basket,paint,lines] [--check]
// stays: the drawer's foot bar with a section open and everything scrolled (375, 768); basket: the first basket open with the server held, and "Add to basket" on the product page (375, 1440; only on a clone served
// from this machine, never a live shop); paint: each header control's painted ground and ink inside its shape, at rest and hovered (375, 768, 1440);
// lines: declared border and outline widths and styles on a sharp screen, at rest and with the drawer and the basket open (375, 1440). No request that
// is not a read leaves the browser: an add is answered there, so nothing is written to any site. Writes <out>/act.json and <out>/ACT.md, both marked NOT
// COMPLETE while it runs. Exit 0; with --check 1 when a row is not on the client's accepted list (lib/sweep-verdict.mjs) or a part could not be read;
// 2 usage. About a minute; the parts can be run side by side with --only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium } from '../lib/fill-read.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { applyStateRoute } from '../lib/state-route.mjs';
import { readTargets, targetOf, siteUrl } from '../lib/site-targets.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { cartMock, mockCartOn, basketLinesInPage, isCartRead, BASKET_CONTROL } from '../lib/ledger-cart.mjs';
import { collectInPage, compareVisible } from '../lib/sweep-visible.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';
import { beginSweep } from '../lib/sweep-files.mjs';
import { acceptedSeen, motionLine } from '../lib/sweep-verdict.mjs';
import * as act from '../lib/act-checks.mjs';
import { loadDraft } from '../lib/draft-boot.mjs';
import { onClock } from '../lib/page-clock.mjs';
import { serveInternet } from '../lib/draft-internet.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const client = argv[ 0 ] && ! argv[ 0 ].startsWith( '--' ) ? argv[ 0 ] : null;
const PARTS = [ 'basket', 'stays', 'paint', 'lines' ];
const only = flag( '--only' )?.split( ',' ) ?? PARTS;
if ( ! client || ! flag( '--site' ) || ! flag( '--records' ) || ! flag( '--out' ) || only.some( ( p ) => ! PARTS.includes( p ) ) ) {
	console.error( `usage: act-check.mjs <client> --site <scratch copy | url> --records <build dir> --out <dir> [--only ${ PARTS.join( ',' ) }] [--check]` );
	process.exit( 2 );
}
const records = path.resolve( flag( '--records' ) );
const out = path.resolve( flag( '--out' ) );
const site = flag( '--site' );
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const maybe = ( f ) => ( fs.existsSync( f ) ? readJson( f ) : null );
const manifest = readJson( path.join( records, 'surfaces.json' ) );
const header = Object.values( manifest ).find( ( s ) => String( s.tree ?? '' ).startsWith( 'trees/sgs_header/' ) );
if ( ! header ) {
	console.error( `${ path.join( records, 'surfaces.json' ) } names no header surface` );
	process.exit( 2 );
}
const base = ( /^https?:\/\//.test( site ) ? site : siteUrl( targetOf( site, readTargets() ), REPO ) ).replace( /\/+$/, '' ) + '/';
// A press that adds to a basket is made only on a clone served from this machine.
const LOCAL = [ 'localhost', '127.0.0.1' ].includes( new URL( base ).hostname );

const started = Date.now();
beginSweep( out, `${ client } press, scroll, paint and lines`, 'act' );
const served = await serveDraft( path.join( records, '..', '..', '..', header.draftDir ), { index: header.draftIndex } );
const urls = { draft: served.url, live: base };
const product = act.productPages( manifest, ( f ) => ( fs.existsSync( path.join( records, f ) ) ? fs.readFileSync( path.join( records, f ), 'utf8' ) : null ), { base, draftUrl: served.url } );
const { chromium } = await loadChromium();
const browser = await chromium.launch( { args: [ '--hide-scrollbars' ] } );
const rows = [];
const unread = [];
// What this client's draft does not draw: listed, and no failure.
const skipped = [];
const sleep = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );
const MENU = '\\bmenu\\b|navigation';

// Every request that is not a read is answered here, so no press writes to a site: an add is told it worked and is given a basket of one.
async function guard( page, state = { held: false, added: false } ) {
	await page.route( '**/*', async ( route ) => {
		const r = route.request();
		const url = new URL( r.url() );
		const adds = url.searchParams.has( 'add-to-cart' ) || 'add_to_cart' === url.searchParams.get( 'wc-ajax' );
		if ( state.held ) {
			await sleep( act.HELD_MS );
		}
		if ( 'GET' !== r.method() ) {
			const shop = /cart|batch|add_to_cart/.test( r.url() );
			state.added ||= shop;
			const cart = cartMock( 1 );
			return route.fulfill( { status: shop ? 200 : 204, contentType: 'application/json', headers: { Nonce: 'act-check' }, body: shop ? JSON.stringify( r.url().includes( 'batch' ) ? { responses: [ { status: 200, body: cart, headers: {} } ] } : cart ) : '' } ).catch( () => {} );
		}
		if ( adds ) {
			return route.abort( 'blockedbyclient' ).catch( () => {} );
		}
		if ( state.added && isCartRead( 'GET', r.url() ) ) {
			return route.fulfill( { status: 200, contentType: 'application/json', body: JSON.stringify( cartMock( 1 ) ) } ).catch( () => {} );
		}
		return route.fallback().catch( () => {} );
	} );
	return state;
}

// A fresh page of one side at one size, loaded and settled; `use` reads it.
async function on( side, width, use, { height = 900, using = browser, before = null, state = undefined, url = urls[ side ] } = {} ) {
	const ctx = await using.newContext( { viewport: { width, height } } );
	'draft' === side && await serveInternet( ctx );
	try {
		const page = await ctx.newPage();
		page.setDefaultTimeout( 45000 );
		await before?.( page );
		const held = await guard( page, state );
		const load = async () => {
			await page.goto( url, { waitUntil: 'domcontentloaded', timeout: 60000 } );
			// A script a draft loads from elsewhere may never answer: the page is read as it stands after half a minute.
			await page.waitForLoadState( 'load', { timeout: 30000 } ).catch( () => {} );
		};
		// A draft whose runtime did not start would answer every check with nothing there.
		await onClock( page );
		await ( 'draft' === side ? loadDraft( page, load, { what: `act-check draft ${ width }px`, log: console.log } ) : load() );
		'draft' === side && await page.waitForFunction( () => ( document.body.innerText || '' ).trim().length > 200 && document.querySelector( 'header' ), null, { timeout: 45000 } ).catch( () => {} );
		// A draft whose router is its own logic is put on the page the address names (lib/state-route.mjs); any other page is untouched.
		'draft' === side && await applyStateRoute( page );
		await settleAfter( page, 1200 );
		return await use( page, held );
	} finally {
		await ctx.close();
	}
}

const press = async ( page, source, wait = 1200 ) => {
	const at = await page.evaluate( act.controlByNameInPage, [ source ] );
	if ( ! at ) {
		return false;
	}
	await page.mouse.click( at.x, at.y );
	await page.waitForTimeout( wait );
	return true;
};

async function stays( width ) {
	const read = ( side ) => on( side, width, async ( page ) => {
		if ( ! await press( page, MENU ) ) {
			return { why: 'no control named menu or navigation' };
		}
		const words = () => page.evaluate( act.panelWordsInPage, [ act.openLayerSrc.toString() ] );
		if ( ! await words() ) {
			return { why: 'pressing it opened no panel' };
		}
		// One section is opened, so the panel holds more than the screen does. A control that leaves the panel instead is passed over.
		for ( let i = 0; i < 8 && await page.evaluate( act.pressSectionInPage, [ act.openLayerSrc.toString() ] ); i++ ) {
			await page.waitForTimeout( 600 );
			if ( ! await words() ) {
				await press( page, MENU );
			} else if ( await page.evaluate( act.sectionOpenedInPage ) ) {
				break;
			}
		}
		const before = await words();
		if ( ! before ) {
			return { why: 'the panel closed when its sections were pressed' };
		}
		await page.evaluate( act.scrollPanelInPage, [ act.openLayerSrc.toString() ] );
		await page.waitForTimeout( 900 );
		return { before, after: await words() };
	}, { height: 600 } );
	const [ draft, live ] = await Promise.all( [ read( 'draft' ), read( 'live' ) ] );
	if ( draft.why ) {
		// A width where the draft has no drawer has nothing to hold the clone to.
		return;
	}
	if ( live.why ) {
		rows.push( { part: 'stays', width, label: 'the drawer', draft: 'opens', live: live.why } );
		return;
	}
	rows.push( ...act.judgeStays( draft, live ).map( ( r ) => ( { ...r, width } ) ) );
}

async function basket( width ) {
	if ( ! LOCAL ) {
		unread.push( { part: 'basket', width, reason: `${ base } is not served from this machine: a basket is pressed on a clone only` } );
		return;
	}
	const firstOpen = ( side ) => on( side, width, async ( page, state ) => {
		// The page has sat for a while (whatever it loads when idle is in) before the visitor heads for the basket.
		await page.waitForTimeout( 2500 );
		const at = await page.evaluate( act.controlByNameInPage, [ BASKET_CONTROL ] );
		if ( ! at ) {
			return null;
		}
		state.held = true;
		await page.mouse.click( at.x, at.y );
		return page.evaluate( act.untilContentsInPage, [ act.openLayerSrc.toString(), act.OPEN_LIMIT_MS ] );
	} );
	const add = ( side ) => on( side, width, async ( page ) => {
		// A page that draws the control late, or moves it as the rest loads, is read again where it settled.
		await page.waitForTimeout( 800 );
		const at = await page.evaluate( act.controlByNameInPage, [ act.ADD_TO_BASKET ] );
		if ( ! at ) {
			return null;
		}
		await page.evaluate( act.changesInPage, { mode: 'mark' } );
		const from = page.url();
		await page.mouse.click( at.x, at.y );
		await page.waitForTimeout( 2500 );
		return act.pressResult( page.url().split( '#' )[ 0 ] !== from.split( '#' )[ 0 ] ? { navigated: true } : await page.evaluate( act.changesInPage, { mode: 'fresh' } ) );
	}, { url: product[ side ] } );
	const [ d, l ] = [ await firstOpen( 'draft' ), await firstOpen( 'live' ) ];
	const [ pd, pl ] = product && ! product.why ? await Promise.all( [ add( 'draft' ), add( 'live' ) ] ) : [ null, null ];
	// A side the draft does not draw has nothing to hold the clone to; a control only the clone has means the draft's was not found.
	const gate = ( drawn, cloned, what ) => {
		if ( null !== drawn ) {
			return true;
		}
		( null === cloned ? skipped : unread ).push( { part: 'basket', width, reason: null === cloned ? `no ${ what } on either side` : `no ${ what } found on the draft, though the clone has one` } );
		return false;
	};
	const opens = gate( d, l, 'basket control' );
	product?.why && opens && unread.push( { part: 'basket', width, reason: product.why } );
	const adds = ! product?.why && gate( pd, pl, '"Add to basket" control on a product page' );
	rows.push( ...act.judgeBasket( { open: opens ? { draft: d, live: l ?? act.OPEN_LIMIT_MS } : null, press: adds ? { draft: pd, live: pl ?? 'no "Add to basket" control' } : null } ).map( ( r ) => ( { ...r, width } ) ) );
	console.error( `basket ${ width }: first open draft ${ d ?? '-' }ms, clone ${ l ?? '-' }ms; "Add to basket" draft ${ pd ?? '-' }, clone ${ pl ?? '-' }` );
}

async function paint( width ) {
	const read = ( side ) => on( side, width, async ( page ) => {
		const controls = await page.evaluate( act.headerControlsInPage );
		const found = [];
		for ( const c of controls ) {
			const name = c.name;
			const key = new RegExp( BASKET_CONTROL, 'i' ).test( name ) ? 'basket' : new RegExp( MENU, 'i' ).test( name ) ? 'menu' : act.nameKey( name );
			if ( ! key || found.some( ( f ) => f.key === key ) ) {
				continue;
			}
			const read = async () => page.evaluate( act.paintInPage, [ ( await page.screenshot( { clip: c.box, animations: 'disabled' } ) ).toString( 'base64' ), c.radius, act.PAINT_SRC ] );
			await page.mouse.move( width - 1, 899 );
			await page.waitForTimeout( 350 );
			const rest = await read();
			await page.mouse.move( c.box.x + c.box.width / 2, c.box.y + c.box.height / 2, { steps: 3 } );
			await page.waitForTimeout( 650 );
			found.push( { key, name, picture: c.picture, rest, hover: await read() } );
		}
		return found;
	} );
	const [ draft, live ] = await Promise.all( [ read( 'draft' ), read( 'live' ) ] );
	const paired = draft.filter( ( d ) => live.some( ( l ) => l.key === d.key ) ).length;
	! paired && unread.push( { part: 'paint', width, reason: `no header control of the draft's ${ draft.length } pairs by name with one of the clone's ${ live.length }` } );
	console.error( `paint ${ width }: ${ paired } controls read on both sides (draft ${ draft.map( ( c ) => c.key ).join( ', ' ) }; clone ${ live.map( ( c ) => c.key ).join( ', ' ) })` );
	rows.push( ...act.judgePaint( draft, live ).map( ( r ) => ( { ...r, width } ) ) );
}

async function lines( width, sharp ) {
	const seen = async ( page ) => ( { things: ( await page.evaluate( collectInPage, { mode: 'surface', root: null, pxTol: PX_TOL } ) ).things, viewport: page.viewportSize() && { w: width, h: 900 } } );
	const compare = async ( state, draft, live ) => {
		console.error( `lines ${ width } ${ state }: ${ draft.things.length } draft things, ${ live.things.length } clone things` );
		rows.push( ...act.lineRows( compareVisible( draft, live, { strictLines: true } ) ).map( ( r ) => ( { ...r, width } ) ) );
	};
	const rest = ( side ) => on( side, width, seen, { using: sharp } );
	await compare( 'rest', ...await Promise.all( [ rest( 'draft' ), rest( 'live' ) ] ) );
	// The drawer and the basket, where the draft draws them: what each newly shows.
	const opened = async ( side, steps, lineList = null, url = urls[ side ] ) => on( side, width, async ( page ) => {
		await page.evaluate( collectInPage, { mode: 'mark', pxTol: PX_TOL } );
		// A step that finds no control is passed over: an add that opens the basket itself leaves its control covered.
		let pressed = false;
		for ( const source of steps ) {
			pressed = await press( page, source, 1500 ) || pressed;
		}
		if ( ! pressed ) {
			return null;
		}
		const things = ( await page.evaluate( collectInPage, { mode: 'fresh', root: null, pxTol: PX_TOL } ) ).things;
		return { things, viewport: { w: width, h: 900 }, lines: 'draft' === side ? await page.evaluate( basketLinesInPage ) : null };
	}, { using: sharp, url, ...( lineList?.length ? { before: ( page ) => mockCartOn( page, lineList ) } : {} ) } );
	if ( width < 1024 ) {
		const [ d, l ] = await Promise.all( [ opened( 'draft', [ MENU ] ), opened( 'live', [ MENU ] ) ] );
		d && l && await compare( 'drawer', d, l );
	}
	// The draft's basket is filled from its product page, and the clone's is given the same lines.
	const d = await opened( 'draft', [ act.ADD_TO_BASKET, BASKET_CONTROL ], null, product?.why ? undefined : product?.draft );
	const l = d && await opened( 'live', [ BASKET_CONTROL ], d.lines?.length ? d.lines : 2 );
	d && l && await compare( 'basket', d, l );
}

const guardWidth = ( part, fn ) => async ( width, ...rest ) => {
	try {
		await fn( width, ...rest );
	} catch ( e ) {
		unread.push( { part, width, reason: String( e.message || e ).split( '\n' )[ 0 ].slice( 0, 200 ) } );
	}
	console.error( `${ part } ${ width } done at ${ Math.round( ( Date.now() - started ) / 1000 ) }s` );
};
let sharp = null;
try {
	// Timed first, on a quiet browser; the other parts then run side by side.
	if ( only.includes( 'basket' ) ) {
		for ( const w of [ 375, 1440 ] ) {
			await guardWidth( 'basket', basket )( w );
		}
	}
	only.includes( 'lines' ) && ( sharp = await chromium.launch( { args: [ '--hide-scrollbars', '--force-device-scale-factor=2' ] } ) );
	await Promise.all( [
		...( only.includes( 'stays' ) ? [ 375, 768 ].map( ( w ) => guardWidth( 'stays', stays )( w ) ) : [] ),
		...( only.includes( 'paint' ) ? [ 375, 768, 1440 ].map( ( w ) => guardWidth( 'paint', paint )( w ) ) : [] ),
		...( only.includes( 'lines' ) ? [ 375, 1440 ].map( ( w ) => guardWidth( 'lines', lines )( w, sharp ) ) : [] ),
	] );
} finally {
	await browser.close();
	await sharp?.close();
	served.close?.();
}

const found = act.byWidth( rows );
const accepted = maybe( path.join( records, 'qa', 'divergences.json' ) ) ?? [];
const open = found.filter( ( r ) => ! acceptedSeen( accepted, r ) );
const seconds = Math.round( ( Date.now() - started ) / 1000 );
const line = open.length || unread.length ? `CHECK FAILED: ${ open.length } difference${ 1 === open.length ? '' : 's' } not on the accepted list, ${ unread.length } read${ 1 === unread.length ? '' : 's' } not made.` : 'CHECK PASSED: every part was read and no difference is outside the accepted list.';
fs.writeFileSync( path.join( out, 'act.json' ), JSON.stringify( { complete: true, client, site: base, parts: only, seconds, rows: found, unread, skipped }, null, 1 ) );
fs.writeFileSync( path.join( out, 'ACT.md' ), [ `# Press, scroll, paint and lines: ${ client }`, '', `**${ line }**`, '', `Parts: ${ only.join( ', ' ) }. Site ${ base }. ${ seconds }s.`, '', `## Differences (${ open.length })`, '', ...open.map( motionLine ), '', `## Accepted by a ruling (${ found.length - open.length })`, '', ...found.filter( ( r ) => ! open.includes( r ) ).map( motionLine ), '', `## Not read (${ unread.length })`, '', ...unread.map( ( u ) => `- ${ u.part } @ ${ u.width }: ${ u.reason }` ), '', `## Not drawn by the draft (${ skipped.length })`, '', ...skipped.map( ( u ) => `- ${ u.part } @ ${ u.width }: ${ u.reason }` ), '' ].join( '\n' ) );
console.log( `${ client }: ${ open.length } difference${ 1 === open.length ? '' : 's' }, ${ unread.length } not read, ${ seconds }s; ${ path.join( out, 'ACT.md' ) }\n${ line }` );
process.exit( argv.includes( '--check' ) && ( open.length || unread.length ) ? 1 : 0 );
