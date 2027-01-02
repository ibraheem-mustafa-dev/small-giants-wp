#!/usr/bin/env node
// The check after a clone: every visible difference between the finished clone and its draft, each once, on the thing whose own value is
// wrong; which register items are matched; what got worse since the last clone; what could not be checked; and which stages of the run
// crashed, were refused or never ran. The stage of site-run.mjs before its site check, and a command of its own on a finished clone (README.md).
//
//   node scripts/computed-route/after-clone.mjs <client> --out <folder> [--repo <checkout that ran the clone>] [--was <last result folder>]
//        [--open <address of the clone>] [--surfaces a,b] [--widths 375,768,1440] [--rest] [--signed-in <cookie file>] [--jobs n|auto]
//        [--at <page>=<address on the clone>] [--reference <result folder>] [--run <run stamp>] [--within] [--rejudge] [--moves]
//
// --was compares with the last clone's result, --reference with one kept fixed, so a thing that got worse is still said after the clone it
// first got worse in. --at opens a page at another address than the one recorded (a thank-you page whose order is not on this copy), signed in where
// a sign-in is given. --run answers for one run's stages (--within: that run is still going, this being one of its stages); without it, for the
// newest whole run and every run since. --rejudge judges the saved views again, without a browser. --moves reads only what moves
// on each page (moves.json) and leaves the rest of the result as it is: for a result made before movements were read. Exit 0: the check
// worked and answers for the whole run, whatever it found. Exit 3: it worked, and part of the run or of the pages has no answer (`partly`: a stage
// that crashed, was refused or never ran, a view that was not compared). Exit 2: it could compare too little to say anything (`broken`), or a page with product filters
// reloads whole on every filter press (`stopped`).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { playwrightIndex } from '../parity/lib/playwright-path.mjs';
import { jobsFlag, liveList, workerCeiling, workerPool } from './lib/worker-pool.mjs';
import { reloadsPage } from './lib/swap-safe.mjs';
import { readView, saveView, siteSurfaces } from './lib/after-clone-site.mjs';
import { jobsOf, ownWidths, runJob, WIDTHS } from './lib/after-clone-surface.mjs';
import { agreedOn, everywhere, leftOut, ofSite, partsOut } from './lib/after-clone-agreed.mjs';
import { everySite } from './lib/ledger.mjs';
import { againIfLost, browserSet } from './lib/after-clone-browsers.mjs';
import { agreed, drifts, noteGrowth, oneEach, viewFaults } from './lib/after-clone-judge.mjs';
import { runHealth, runsOf } from './lib/after-clone-health.mjs';
import { joinWalk } from './lib/after-clone-walk.mjs';
import { gotWorse } from './lib/after-clone-worse.mjs';
import { movementOf } from './lib/after-clone-motion.mjs';
import { kindsOf, neverSeen, outOfSight, restApart, standInFonts, unfit, viewKey } from './lib/after-clone-fit.mjs';
import { absentViews, landedOn, leftBy, limitsOf, notCompared, readAs, showing, toCheck } from './lib/after-clone-reach.mjs';
import { isLook, ledApart, startOf, startsOf } from './lib/after-clone-scene.mjs';
import { listOf } from './lib/after-clone-list.mjs';
import { gapLines, gaps, noteAgreed, noteGaps, placesOf, stretchedSaid } from './lib/after-clone-gaps.mjs';
import { gather, itemsFor, judgeItems, leftOpen, unanswered } from './lib/after-clone-register.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..' );
// Which rules judged the presses: they are judged while they are read, so two runs with other rules cannot be set side by side there.
const versionOf = ( ...f ) => crypto.createHash( 'sha1' ).update( fs.readFileSync( path.join( HERE, ...f ), 'utf8' ).replace( /\r/g, '' ) ).digest( 'hex' ).slice( 0, 12 );
const PRESS_RULES = versionOf( 'lib', 'after-clone-act.mjs' );
// Which reader read the pages: two readers see another number of things on one unchanged page.
const READ_BY = [ ...[ 'read', 'surface', 'count', 'reach', 'looks', 'site', 'browsers' ].map( ( n ) => [ 'lib', `after-clone-${ n }.mjs` ] ), ...[ 'steps', 'read' ].map( ( n ) => [ '..', 'parity', 'lib', `visitor-${ n }.mjs` ] ) ];
export const stampOf = ( files, version = versionOf ) => crypto.createHash( 'sha1' ).update( files.map( ( f ) => version( ...f ) ).join() ).digest( 'hex' ).slice( 0, 12 );
const READER = stampOf( READ_BY );
const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
const writeJson = ( f, v ) => fs.writeFileSync( f, `${ JSON.stringify( v, null, '\t' ) }\n` );

export function argsOf( argv ) {
	const a = { client: null, repo: REPO, out: null, was: null, open: null, surfaces: null, widths: WIDTHS, rest: false, signedIn: null, jobs: null, run: null, rejudge: false, moves: false, within: false, reference: null, asked: null, at: {} };
	for ( let i = 0; i < argv.length; i++ ) {
		const v = argv[ i ];
		const next = () => argv[ ++i ] ?? ( () => {
			throw new Error( `${ v } needs a value` );
		} )();
		if ( ! v.startsWith( '--' ) ) {
			a.client = v;
		} else if ( [ '--rest', '--rejudge', '--within', '--moves' ].includes( v ) ) {
			a[ v.slice( 2 ) ] = true;
		} else if ( '--surfaces' === v ) {
			a.surfaces = next().split( ',' );
		} else if ( '--widths' === v ) {
			a.widths = next().split( ',' ).map( Number );
		} else if ( '--jobs' === v ) {
			const n = next();
			a.jobs = 'auto' === n ? null : jobsFlag( n );
		} else if ( '--at' === v ) {
			const [ , key, to ] = next().match( /^([^=]+)=(.+)$/ ) ?? [];
			a.at[ key ] = to;
		} else if ( '--signed-in' === v ) {
			a.signedIn = next();
		} else if ( [ '--repo', '--out', '--was', '--open', '--run', '--reference' ].includes( v ) ) {
			a[ v.slice( 2 ) ] = next();
		} else {
			throw new Error( `unknown flag ${ v }` );
		}
	}
	if ( ! a.client || ! a.out ) {
		throw new Error( 'name the client and --out <folder>' );
	}
	return a;
}

// A cookie file holds one `NAME<TAB>value` line per cookie, and may hold `order<TAB><address>`, the thank-you page of that customer's own order;
// its contents are never printed.
export const emptyMain = ( html ) => ! ( /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec( html.replace( /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '' ) )?.[ 1 ] ?? '' ).replace( /<[^>]+>/g, '' ).trim();
const linesOf = ( file ) => fs.readFileSync( file, 'utf8' ).split( /\r?\n/ ).filter( Boolean ).map( ( l ) => l.split( '\t' ) ).filter( ( l ) => 2 === l.length );
const cookiesOf = ( file, origin ) => linesOf( file ).filter( ( [ name ] ) => 'order' !== name ).map( ( [ name, value ] ) => ( { name, value, url: origin } ) );

export async function read( args, log = console.log ) {
	const started = Date.now();
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: HERE } ) ) ).then( ( m ) => m.default ?? m );
	const site = await siteSurfaces( { repo: args.repo, client: args.client, origin: args.open, only: args.surfaces } );
	const cookies = args.signedIn ? cookiesOf( args.signedIn, site.home ) : null;
	const isAccount = ( s ) => /account|sign-?in/.test( `${ s.key } ${ s.liveUrl }` );
	// The sign-in page of a site that also has an account page is not opened signed in: a signed-in customer never sees it.
	const mine = site.surfaces.filter( ( s ) => /account/.test( s.key ) );
	site.surfaces.forEach( ( s ) => ( s.cookies = ( mine.length ? mine.includes( s ) : isAccount( s ) ) ? cookies : null ) );
	for ( const s of site.surfaces.filter( ( x ) => args.at[ x.key ] ) ) {
		Object.assign( s, { liveUrl: new URL( args.at[ s.key ], site.home ).href, always: cookies } );
	}
	// A copy that does not hold the order the walker recorded draws an empty thank-you page: the signed-in customer's own order is read there.
	const order = args.signedIn && linesOf( args.signedIn ).find( ( [ name ] ) => 'order' === name )?.[ 1 ];
	for ( const s of order ? site.surfaces.filter( ( x ) => ! args.at[ x.key ] && /\/order-received\//.test( x.liveUrl ) ) : [] ) {
		if ( emptyMain( await fetch( s.liveUrl ).then( ( r ) => r.text(), () => '' ) ) ) {
			Object.assign( s, { liveUrl: new URL( order, site.home ).href, always: cookies } );
		}
	}
	const own = ownWidths( readJson( path.join( args.repo, 'sites', args.client, 'build', 'intake', 'intake.json' ) ) );
	const missing = [ ...site.missing ];
	const jobs = [];
	const rulings = [ ...everywhere(), ...ofSite( path.join( REPO, 'sites', args.client, 'build' ) ) ];
	for ( const s of site.surfaces.filter( ( x ) => ! leftOut( rulings, x.key ) ) ) {
		const part = partsOut( rulings, s.key, s.cfg );
		s.cfg = part.cfg;
		missing.push( ...part.missing );
		const j = jobsOf( { key: s.key, cfg: s.cfg, widths: args.widths, own, act: ! args.rest, account: isAccount( s ), member: !! s.cookies, signedOut: !! args.signedIn && ! s.cookies, bag: !! s.bag, records: s.records, inEvery: /(^|\/)sgs_(header|footer)\//.test( s.entry.tree ?? '' ) } );
		jobs.push( ...j.jobs );
		missing.push( ...j.missing );
	}
	args.moves && jobs.splice( 0, jobs.length, ...jobs.filter( ( j ) => 'moving' === j.kind ) );
	const RANK = { press: 0, bag: 0, member: 0, parts: 0, point: 1, moving: 2, state: 2, alone: 2, rest: 3 };
	jobs.sort( ( a, b ) => RANK[ a.kind ] - RANK[ b.kind ] );
	const views = path.join( args.out, 'views' );
	fs.mkdirSync( views, { recursive: true } );
	const index = [];
	const rows = [];
	const alone = [];
	const moves = [];
	const times = [];
	let most = 0;
	const browsers = browserSet( () => chromium.launch() );
	let turn = 0;
	log( `${ site.surfaces.length } surfaces, ${ jobs.length } openings, widths ${ [ ...args.widths, ...own ].sort( ( a, b ) => a - b ).join( ', ' ) }, up to ${ args.jobs ?? workerCeiling() } at once` );
	// A page with many buttons asks for further openings of itself while it is read.
	const queue = liveList();
	let open = 0;
	// Every opening asked for, and what each gave: a view that is in neither the index nor the list of what could not be read is known by name.
	const openings = [];
	const openingOf = ( { key, kind, width, state, part } ) => ( { surface: key, kind, width, state, part } );
	const known = new Set();
	const isNew = ( j ) => {
		const name = JSON.stringify( openingOf( j ) );
		return ! known.has( name ) && known.add( name );
	};
	const add = ( list ) => list.filter( isNew ).forEach( ( j ) => ( open++, openings.push( openingOf( j ) ), queue.push( j ) ) );
	const readJob = async ( job ) => {
		const at = Date.now();
		const s = site.surfaces.find( ( x ) => x.key === job.key );
		// An opening whose browser was lost while it was read is read again, whole, in another one, once.
		const got = await againIfLost( browsers, () => turn++ % Math.max( 4, workerCeiling() ), ( browser ) => runJob( browser, s, job, add ) );
		got.views.forEach( ( v, i ) => {
			const file = `${ job.key }.${ job.width }.${ job.kind }${ job.part ?? '' }${ job.state ? `-${ job.state.replace( /[^\w-]+/g, '-' ) }` : '' }.${ i }`;
			saveView( views, file, v );
			index.push( { file, surface: job.key, width: job.width, state: v.state, kind: job.kind, sign: v.sign } );
		} );
		rows.push( ...got.rows.map( ( r ) => ( { ...r, surface: job.key, width: job.width } ) ) );
		missing.push( ...got.missing );
		alone.push( ...got.alone );
		got.moves && moves.push( got.moves );
		times.push( { ...openingOf( job ), read: got.views.map( ( v ) => v.state ), seconds: Math.round( ( Date.now() - at ) / 100 ) / 10, views: got.views.length, pressed: got.pressed } );
	};
	add( jobs );
	jobs.length || queue.close();
	await workerPool( queue, ( job ) => readJob( job ).finally( () => --open || queue.close() ), { jobs: args.jobs, failed: ( job, e ) => missing.push( { surface: job.key, state: job.state ?? job.kind, width: job.width, why: `the reading failed: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` } ), grew: ( n ) => ( most = Math.max( most, n ) ) } );
	await browsers.close();
	await site.close();
	// In one order, whichever page finished first.
	index.sort( ( a, b ) => ( a.file < b.file ? -1 : 1 ) );
	const seconds = Math.round( ( Date.now() - started ) / 1000 );
	writeJson( path.join( args.out, 'moves.json' ), moves.sort( ( a, b ) => a.surface.localeCompare( b.surface ) || a.width - b.width ) );
	if ( args.moves ) {
		missing.filter( ( m ) => 'moving' === m.state ).forEach( ( m ) => log( `${ m.surface } at ${ m.width }: ${ m.why }` ) );
		return log( `what moves, read in ${ seconds } s on ${ moves.length } openings` );
	}
	// The pages with product filters that reload whole on every press, as the server sends them.
	const swapOff = ( await Promise.all( site.surfaces.map( async ( s ) => reloadsPage( await fetch( s.liveUrl ).then( ( r ) => r.text(), () => '' ) ) && s.key ) ) ).filter( Boolean );
	writeJson( path.join( args.out, 'read.json' ), { swapOff, rules: PRESS_RULES, reader: READER, client: args.client, site: site.home, repo: args.repo, when: new Date( started ).toISOString(), seconds, workers: most || args.jobs || 3, surfaces: site.surfaces.map( ( s ) => s.key ), baskets: site.surfaces.filter( ( s ) => s.basket ).map( ( s ) => s.key ), index, rows, alone, missing: [ ...new Map( missing.map( ( m ) => [ JSON.stringify( m ), m ] ) ).values() ], openings, times } );
	log( `read in ${ seconds } s, ${ index.length } views, at most ${ most || 3 } pages at once` );
}

// Two sides that hold different amounts, or baskets, still draw what both hold.
const STILL = /too different an amount|baskets are not the same/;

// The visible faults of the views saved in a folder, by the rules as they are now: { faults, agreed, counts, index, … }. `entries` are the
// site's agreed differences; the views each one accepted rows in are kept, so a rise can be told from a page read for the first time.
// A view that cannot be judged (`unfit`) is listed as not checked and leaves the index, so nothing in it is a fault, cured, or read.
// `sizesWas`: how much of each kind each view held in the runs this one is compared with.
export function judged( folder, entries, sizesWas = null, rulings = [] ) {
	const got = readJson( path.join( folder, 'read.json' ) );
	if ( ! got ) {
		return null;
	}
	const index = [];
	const sizes = new Map();
	const unread = new Set();
	// Every view that was not compared, whatever the reason: the ones the reader gave up here, the rest below as they are met.
	const blank = got.missing.filter( notCompared ).map( ( m ) => ( { ...leftOpen( m, m.why ), opening: true } ) );
	const seen = [];
	const far = new Map();
	const gone = gaps();
	const stretched = new Map();
	let knockOn = 0;
	let counted = false;
	const things = new Map();
	const used = new Map();
	const on = new Map();
	const rulesOn = ( surface ) => on.get( surface ) ?? on.set( surface, agreedOn( rulings, surface ) ).get( surface );
	const count = ( e, r ) => {
		const u = used.get( e.id ) ?? used.set( e.id, { id: e.id, reason: e.reason, ...( e.unchecked ? { unchecked: true } : {} ), rows: 0, pages: {}, taken: new Map(), views: {}, examples: [] } ).get( e.id );
		const view = `${ r.surface }|${ r.width }|${ r.state }`;
		u.rows++;
		noteAgreed( u.taken, r );
		u.pages[ r.surface ] = ( u.pages[ r.surface ] ?? 0 ) + 1;
		u.views[ view ] = ( u.views[ view ] ?? 0 ) + 1;
		const said = `${ r.name.slice( 0, 40 ) }: ${ r.what } ${ r.draft } -> ${ r.clone }`;
		u.examples.length < 4 && ! u.examples.includes( said ) && u.examples.push( said );
	};
	const fileOf = ( v ) => path.join( folder, 'views', `${ v.file }.json.gz` );
	const load = ( v ) => readView( fileOf( v ) );
	for ( const { whole, unopened, kind, ...v } of absentViews( got, ( v ) => fs.existsSync( fileOf( v ) ), ( x ) => ! leftOut( rulings, x ) ) ) {
		if ( whole && blank.some( ( m ) => m.opening && m.surface === v.surface && m.width === v.width && [ v.state, kind ].includes( m.state ) ) ) {
			continue;
		}
		unread.add( `${ viewKey( v ) }|absent ${ unread.size }` );
		blank.push( leftOpen( v, 'it was never read' ) );
		got.missing.push( { ...v, why: unopened ? 'this page is on the list of pages to read and nothing says it was ever opened' : whole ? 'this opening was asked for and nothing says it was read' : 'this view was read and is not in the reading' } );
	}
	got.index = got.index.filter( ( v ) => fs.existsSync( fileOf( v ) ) );
	const elsewhere = restApart( got.index, load );
	const starts = startsOf( got.index, load );
	const growth = new Map();
	const elsewhereRead = [];
	const said = new Map();
	const wordsIn = ( v ) => said.get( v.file ) ?? said.set( v.file, ( ( { draft, clone } ) => [ draft, clone ].map( ( s ) => new Set( s?.items ? showing( s ) : [] ) ) )( load( v ) ) ).get( v.file );
	for ( const v of got.index ) {
		const other = landedOn( v, got.index, wordsIn );
		if ( other ) {
			elsewhereRead.push( { surface: v.surface, state: v.state, width: v.width, as: other } );
			continue;
		}
		const view = load( v );
		const was = sizesWas?.get( viewKey( v ) );
		const led = unfit( view, was && { ...was, sameReader: was.reader === got.reader } ) ?? elsewhere( v ) ?? ledApart( view, starts.get( startOf( v ) ) );
		const why = 'string' === typeof led ? led : led?.why;
		if ( why ) {
			unread.add( viewKey( v ) );
			got.missing.push( { surface: v.surface, state: v.state, width: v.width, why } );
			blank.push( leftOpen( v, why, view ) );
			// Too much differs to say what is missing or moved, but how a thing both sides hold looks is still said.
			( led.row || STILL.test( why ) ) && seen.push( ...[ ...( led.row ? [ led.row ] : [] ), ...viewFaults( view, rulesOn( v.surface ).thing ).rows.filter( isLook ) ].map( ( { box, ...r } ) => ( { ...r, surface: v.surface, width: v.width, state: v.state } ) ) );
			continue;
		}
		index.push( v );
		noteGrowth( growth, v.surface, view );
		counted ||= !! ( view.draft?.count && view.clone?.count );
		sizes.set( viewKey( v ), { ...kindsOf( view ), reader: got.reader } );
		const f = viewFaults( view, rulesOn( v.surface ).thing );
		( f.left ?? [] ).forEach( ( { e, ...l } ) => count( e, { ...l, surface: v.surface, width: v.width, state: v.state } ) );
		outOfSight( far, v, f );
		noteGaps( gone, v, view, f );
		for ( const [ side, texts ] of Object.entries( f.unread ?? {} ) ) {
			texts.length && got.missing.push( { surface: v.surface, state: v.state, width: v.width, why: `not read on the ${ side }: still see-through after it was scrolled to and waited for, so neither compared nor called missing: ${ [ ...new Set( texts ) ].join( '; ' ) }` } );
		}
		knockOn += f.knockOn;
		for ( const s of f.stretched ?? [] ) {
			const k = JSON.stringify( [ v.surface, v.width, s ] );
			stretched.set( k, { surface: v.surface, width: v.width, ...s, states: [ ...( stretched.get( k )?.states ?? [] ), v.state ] } );
		}
		/^rest$|^the .+ record$|^form|^signed in|after pressing|searching/.test( v.state ) && gather( things, v, f.pairs, f.spaced );
		f.unsure?.length && got.missing.push( { surface: v.surface, state: v.state, width: v.width, why: `something agreed to be left out stood there, so a person says how the rest should stand: ${ [ ...new Set( f.unsure ) ].join( '; ' ) }` } );
		f.words?.length && got.missing.push( { surface: v.surface, state: v.state, width: v.width, why: `the customer signed in is not the same person on each side, so these words are for a person to read (draft -> clone): ${ f.words.join( '; ' ) }` } );
		seen.push( ...f.rows.map( ( { box, ...r } ) => ( { ...r, surface: v.surface, width: v.width, state: v.state } ) ) );
	}
	got.missing.push( ...neverSeen( far ), ...gapLines( gone ) );
	for ( const a of got.alone ?? [] ) {
		const as = readAs( a, index, load );
		as ? elsewhereRead.push( { surface: a.surface, state: a.state, as } ) : got.missing.push( { surface: a.surface, state: a.state, width: a.width, why: 'the walker switches this state on in the draft only, and no press led both sides to it' } );
	}
	// A page a ruling leaves out is named once, with the ruling, and is no gap for anybody to work through.
	const by = got.surfaces.map( ( surface ) => ( { surface, ruling: leftOut( rulings, surface ) } ) ).filter( ( x ) => x.ruling );
	got.missing = [ ...got.missing.filter( ( m ) => ! by.some( ( x ) => x.surface === m.surface ) ), ...by.map( ( x ) => ( { surface: x.surface, state: 'the whole page', width: null, agreed: x.ruling.id, why: `left out by a ruling: ${ x.ruling.reason }` } ) ) ];

	const standIn = standInFonts( seen, index );
	for ( const v of index.filter( ( x ) => standIn.has( viewKey( x ) ) ) ) {
		unread.add( viewKey( v ) );
		got.missing.push( { surface: v.surface, state: v.state, width: v.width, why: 'one side was drawn in a stand-in font, because its own had not come: nearly every word has another width here, and not at the page\'s other widths' } );
	}
	blank.push( ...index.filter( ( v ) => standIn.has( viewKey( v ) ) ).map( ( v ) => leftOpen( v, 'one side was drawn in a stand-in font', load( v ) ) ) );
	const lostViews = blank.filter( ( u ) => ! by.some( ( x ) => x.surface === u.surface ) );
	const kept = index.filter( ( v ) => ! standIn.has( viewKey( v ) ) );
	const all = [ ...got.rows.filter( ( r ) => ! unread.has( viewKey( r ) ) ).map( ( r ) => ( { ...r, rest: false } ) ), ...seen.filter( ( r ) => ! standIn.has( viewKey( r ) ) ) ].filter( ( r ) => ! by.some( ( x ) => x.surface === r.surface ) && ! drifts( growth, r ) );
	const ruled = [];
	const open = all.filter( ( r ) => {
		const e = agreed( entries.filter( ( x ) => ! x.surfaces || x.surfaces.includes( r.surface ) ), r, r ) ?? rulesOn( r.surface ).row( r );
		e && ( count( e, r ), ruled.push( { ...r, by: e.id } ) );
		return ! e;
	} );
	const faults = oneEach( open );
	// What the clone holds nothing to draw with yet is no agreed look: a person looks at it once it does.
	const byPage = ( u ) => [ ...u.taken ].map( ( [ surface, page ] ) => ( { surface, ...placesOf( page ) } ) );
	const waiting = [ ...used.values() ].filter( ( u ) => u.unchecked );
	waiting.forEach( ( u ) => byPage( u ).forEach( ( { surface, widths, text } ) => got.missing.push( { surface, state: u.id, width: null, widths, why: `content the clone does not hold yet, so its look is unchecked: ${ u.reason }: ${ text }` } ) ) );
	return { rules: got.rules, client: got.client, site: got.site, when: got.when, seconds: got.seconds, workers: got.workers, surfaces: got.surfaces, swapOff: got.swapOff ?? [], baskets: got.baskets ?? [], index: kept, sizes, things, ruled, stretched: [ ...stretched.values() ], blank: lostViews, notCompared: lostViews.map( ( { holds, ...u } ) => u ), counted, counts: { faults: faults.length, seenRows: all.length, knockOn, agreed: all.length - open.length, notChecked: got.missing.length, views: kept.length, viewsUnread: lostViews.length }, faults, agreed: [ ...used.values() ].filter( ( u ) => ! u.unchecked ).sort( ( a, b ) => b.rows - a.rows ).map( ( u ) => ( { ...u, taken: byPage( u ) } ) ), notChecked: got.missing, readAs: elsewhereRead };
}

// Why the check itself did not work, or null: a result that read nothing, or little of what it opened, says nothing about the clone.
export function brokenBy( { counts, surfaces }, index ) {
	const none = surfaces.filter( ( s ) => ! index.some( ( v ) => v.surface === s ) );
	return ! surfaces.length ? 'no page was found to read' : ! counts.views ? `none of the ${ counts.viewsUnread } readings of ${ surfaces.length } pages could be compared` : counts.viewsUnread > counts.views ? `only ${ counts.views } of ${ counts.views + counts.viewsUnread } readings could be compared` : none.length * 2 > surfaces.length ? `nothing could be compared on ${ none.length } of ${ surfaces.length } pages: ${ none.join( ', ' ) }` : null;
}

// Why the clone cannot be passed on whatever else it holds, or null.
export const stoppedBy = ( { swapOff = [] } ) => ( swapOff.length ? `every filter press reloads the whole page on ${ swapOff.join( ', ' ) }: a block inside its product list does not state it can be swapped in (supports.interactivity in block.json)` : null );

// What a result that worked still has no answer for, a line each: a clean exit says every stage ran and every view was compared.
export function partBy( { stages, counts, notCompared: gone } ) {
	const failed = ( stages?.rows ?? [] ).filter( ( r ) => 'no such stage' !== r.kind );
	const lost = [ ...new Set( ( gone ?? [] ).filter( ( m ) => m.opening ).map( ( m ) => `${ m.surface } at ${ m.width }` ) ) ];
	return [
		failed.length && `${ failed.length } ${ 1 === failed.length ? 'stage' : 'stages' } crashed, refused or never ran`,
		counts.viewsUnread && `${ counts.viewsUnread } of ${ counts.views + counts.viewsUnread } views were not compared`,
		lost.length && `nothing, or not everything, was read on ${ lost.length } ${ 1 === lost.length ? 'opening' : 'openings' }: ${ lost.slice( 0, 6 ).join( ', ' ) }`,
	].filter( Boolean );
}

// The clone of the last result beside the clone now, view by view, by the same rules that set draft beside clone (`gotWorse`).
function cloneThen( folder, was, out, index, sameRules ) {
	const files = ( list ) => new Map( list.map( ( v ) => [ viewKey( v ), v.file ] ) );
	const [ a, b ] = [ files( was.index ), files( index ) ];
	const open = ( dir, file ) => readView( path.join( dir, 'views', `${ file }.json.gz` ) );
	const changesIn = ( k ) => {
		const [ then, now ] = [ open( folder, a.get( k ) ), open( out, b.get( k ) ) ];
		const beside = ( x, y ) => ( { ...y, draft: x.clone, clone: y.clone } );
		return ! then.base === ! now.base ? viewFaults( { ...beside( then, now ), ...( now.base ? { base: beside( then.base, now.base ) } : {} ) } ).rows : null;
	};
	return { changesIn, sameRules };
}

// The site the newest run of the client wrote to.
function siteOf( buildDir ) {
	return runsOf( buildDir ).at( -1 )?.run.site ?? null;
}

// What moves on the clone beside the draft, and beside the last clone, or null where no result holds it.
export function moved( { out, was } ) {
	const of = ( dir ) => ( dir ? readJson( path.join( dir, 'moves.json' ) ) : null );
	return of( out ) ? movementOf( of( out ), of( was ) ) : null;
}
const movedSaid = ( m ) => ( m ? `movement (movement): ${ m.lost.length } the draft has and the clone lacks or makes smaller, ${ m.added.length } on the clone alone${ m.worse ? `, ${ m.worse.length } the last clone still had` : '' }, on ${ m.pages } openings` : 'movement: not read in this result (--moves reads it)' );

export async function judge( args, log = console.log ) {
	const site = path.join( args.repo, 'sites', args.client, 'build' );
	const entries = [ ...everySite( 'writing' ), ...( readJson( path.join( site, 'qa', 'divergences.json' ) ) ?? [] ) ];
	const rulings = [ ...everywhere(), ...ofSite( path.join( REPO, 'sites', args.client, 'build' ) ) ];
	const last = [ args.was, args.reference ].map( ( f ) => ( f ? judged( f, entries, null, rulings ) : null ) );
	const { index, things, ruled, blank, sizes, rules, counted, ...result } = judged( args.out, entries, new Map( last.flatMap( ( w ) => [ ...( w?.sizes ?? [] ) ] ) ), rulings );
	result.list = listOf( result.faults );
	result.counts.list = result.list.length;
	result.broken = brokenBy( { ...result, surfaces: result.surfaces.filter( ( s ) => ! leftOut( rulings, s ) ) }, index );
	const states = Object.fromEntries( result.surfaces.map( ( s ) => [ s, index.filter( ( v ) => v.surface === s ).map( ( v ) => v.state ) ] ) );
	result.items = unanswered( judgeItems( itemsFor( { root: REPO, client: args.client, build: site, surfaces: result.surfaces } ), { things: [ ...things.values() ], faults: result.faults, states, surfaces: result.surfaces, dropped: ruled, unanswered: blank } ), result.broken );
	// The run's own records: which stages it finished, and the walk reports those runs wrote (an older report answers for nothing).
	const runs = runsOf( site, { run: args.run, site: siteOf( site ), going: args.within } );
	const health = runHealth( runs, ( key ) => readJson( path.join( site, 'qa', 'parity', 'out', key, 'report.json' ) ) );
	const { walks, ...stages } = health;
	const walk = joinWalk( result.faults, walks );
	result.walk = { surfaces: Object.keys( walks ).length, rows: walk.rows, tied: walk.tied, measures: walk.measures };
	result.unseen = walk.unseen;
	result.stages = runs.length ? stages : { runs: [], rows: [ { surface: 'the whole run', stage: 'run', kind: 'never ran', why: `no run of this client is on record${ args.run ? ` under ${ args.run }` : '' }, so no stage can be answered for` } ], leftovers: [], done: {} };
	result.partly = partBy( result );
	result.stopped = stoppedBy( result );
	result.toCheck = toCheck( [ ...result.notChecked.filter( ( m ) => ! m.agreed ), ...leftBy( result ), ...limitsOf( counted ) ] );
	result.counts.toCheck = result.toCheck.length;
	for ( const [ name, folder, was ] of [ [ 'worse', args.was, last[ 0 ] ], [ 'worseThanReference', args.reference, last[ 1 ] ] ] ) {
		result[ name ] = was ? gotWorse( { ...was, from: folder }, { ...result, index }, cloneThen( folder, was, args.out, index, was.rules === rules ) ) : folder ? { unread: `${ folder } holds no result of this check` } : null;
	}
	result.movement = moved( args );
	writeJson( path.join( args.out, 'after-clone.json' ), result );
	const c = result.counts;
	result.stopped && log( `STOPPED: ${ result.stopped }` );
	result.broken && log( `THE CHECK DID NOT WORK: ${ result.broken }. Nothing below says how the clone looks` );
	! result.broken && result.partly.length && log( `PARTLY CHECKED: ${ result.partly.join( '; ' ) }. These have no answer below` );
	log( `${ c.list } things that look wrong, holding ${ c.faults } values (${ c.seenRows } readings of them, ${ c.agreed } agreed, ${ c.knockOn } knock-on changes left out), ${ c.toCheck } things for a person to check (toCheck)` );
	const of = ( v ) => result.items.filter( ( i ) => v === i.verdict ).length;
	log( stretchedSaid( result.stretched ) );
	log( movedSaid( result.movement ) );
	log( `register and lists: ${ of( 'cured' ) } cured, ${ of( 'partly' ) } partly, ${ of( 'not cured' ) } not cured, ${ of( 'could not be checked' ) } could not be checked` );
	log( `${ result.unseen.length } computed values differ where nothing was seen to (${ result.unseen.filter( ( u ) => 'dropped' === u.change ).length } dropped); stages: ${ result.stages.rows.filter( ( r ) => 'no such stage' !== r.kind ).length } crashed, refused or never ran` );
	for ( const [ said, w ] of [ [ 'the last clone', result.worse ], [ 'the fixed reference', result.worseThanReference ] ] ) {
		w && log( w.unread ? `against ${ said }: not compared, ${ w.unread }` : `against ${ said } (${ w.against.from }): ${ w.rows.length } new, worse or wrong in another way, ${ w.readingsCured } readings cured, ${ w.notTheSite.length } changed only in how they were read, ${ w.notCompared.length } not compared this time, ${ w.otherState.length } read in another state` );
	}
	return result;
}

const run = process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url );
if ( run ) {
	const args = argsOf( process.argv.slice( 2 ) );
	args.rejudge || await read( args );
	// Movements alone, with no result beside them to add to, are a file of their own.
	if ( args.moves && ! fs.existsSync( path.join( args.out, 'read.json' ) ) ) {
		writeJson( path.join( args.out, 'movement.json' ), moved( args ) );
		console.log( movedSaid( moved( args ) ) );
		process.exit( 0 );
	}
	// Differences on the clone never fail it; a check that did not work, or a page that reloads on every filter press, does.
	const { broken, partly, stopped } = await judge( args );
	process.exit( broken || stopped ? 2 : partly.length ? 3 : 0 );
}
