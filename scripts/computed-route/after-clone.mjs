#!/usr/bin/env node
// The check after a clone: every visible difference between the finished clone and its draft, each once, on the thing whose own value is
// wrong; which register items are matched; what got worse since the last clone; what could not be checked; and which stages of the run
// crashed, were refused or never ran. The last stage of site-run.mjs, and a command of its own on a finished clone (README.md).
//
//   node scripts/computed-route/after-clone.mjs <client> --out <folder> [--repo <checkout that ran the clone>] [--was <last result folder>]
//        [--open <address of the clone>] [--surfaces a,b] [--widths 375,768,1440] [--rest] [--signed-in <cookie file>] [--jobs n|auto]
//        [--run <run stamp>] [--rejudge]
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { playwrightIndex } from '../parity/lib/playwright-path.mjs';
import { jobsFlag, workerCeiling, workerPool } from './lib/worker-pool.mjs';
import { readView, saveView, siteSurfaces } from './lib/after-clone-site.mjs';
import { jobsOf, ownWidths, runJob, WIDTHS } from './lib/after-clone-surface.mjs';
import { agreed, oneEach, viewFaults } from './lib/after-clone-judge.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..' );
const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
const writeJson = ( f, v ) => fs.writeFileSync( f, `${ JSON.stringify( v, null, '\t' ) }\n` );

export function argsOf( argv ) {
	const a = { client: null, repo: REPO, out: null, was: null, open: null, surfaces: null, widths: WIDTHS, rest: false, signedIn: null, jobs: null, run: null, rejudge: false };
	for ( let i = 0; i < argv.length; i++ ) {
		const v = argv[ i ];
		const next = () => argv[ ++i ] ?? ( () => {
			throw new Error( `${ v } needs a value` );
		} )();
		if ( ! v.startsWith( '--' ) ) {
			a.client = v;
		} else if ( '--rest' === v || '--rejudge' === v ) {
			a[ v.slice( 2 ) ] = true;
		} else if ( '--surfaces' === v ) {
			a.surfaces = next().split( ',' );
		} else if ( '--widths' === v ) {
			a.widths = next().split( ',' ).map( Number );
		} else if ( '--jobs' === v ) {
			a.jobs = jobsFlag( next() );
		} else if ( '--signed-in' === v ) {
			a.signedIn = next();
		} else if ( [ '--repo', '--out', '--was', '--open', '--run' ].includes( v ) ) {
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

// A cookie file holds one `NAME<TAB>value` line per cookie; its contents are never printed.
const cookiesOf = ( file, origin ) => fs.readFileSync( file, 'utf8' ).split( /\r?\n/ ).filter( Boolean ).map( ( l ) => l.split( '\t' ) ).filter( ( l ) => 2 === l.length ).map( ( [ name, value ] ) => ( { name, value, url: origin } ) );

export async function read( args, log = console.log ) {
	const started = Date.now();
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: HERE } ) ) ).then( ( m ) => m.default ?? m );
	const site = await siteSurfaces( { repo: args.repo, client: args.client, origin: args.open, only: args.surfaces } );
	const cookies = args.signedIn ? cookiesOf( args.signedIn, site.home ) : null;
	site.surfaces.forEach( ( s ) => ( s.cookies = cookies && /account|header/.test( `${ s.key } ${ s.liveUrl }` ) ? cookies : null ) );
	const own = ownWidths( readJson( path.join( args.repo, 'sites', args.client, 'build', 'intake', 'intake.json' ) ) );
	const missing = [ ...site.missing ];
	const jobs = [];
	for ( const s of site.surfaces ) {
		const j = jobsOf( { key: s.key, cfg: s.cfg, widths: args.widths, own, act: ! args.rest } );
		jobs.push( ...j.jobs );
		missing.push( ...j.missing );
	}
	const RANK = { press: 0, point: 1, state: 2, rest: 3 };
	jobs.sort( ( a, b ) => RANK[ a.kind ] - RANK[ b.kind ] );
	const views = path.join( args.out, 'views' );
	fs.mkdirSync( views, { recursive: true } );
	const index = [];
	const rows = [];
	const times = [];
	let most = 0;
	const browsers = [];
	// One browser for every eight pages: a crash takes few of them with it.
	const browserFor = async ( n ) => ( browsers[ Math.floor( n / 4 ) ] ??= chromium.launch() );
	let turn = 0;
	log( `${ site.surfaces.length } surfaces, ${ jobs.length } openings, widths ${ [ ...args.widths, ...own ].sort( ( a, b ) => a - b ).join( ', ' ) }, up to ${ workerCeiling() } at once` );
	await workerPool( jobs, async ( job ) => {
		const at = Date.now();
		const s = site.surfaces.find( ( x ) => x.key === job.key );
		const got = await runJob( await browserFor( turn++ % Math.max( 4, workerCeiling() ) ), s, job );
		got.views.forEach( ( v, i ) => {
			const file = `${ job.key }.${ job.width }.${ job.kind }${ job.part ?? '' }${ job.state ? `-${ job.state.replace( /[^\w-]+/g, '-' ) }` : '' }.${ i }`;
			saveView( views, file, v );
			index.push( { file, surface: job.key, width: job.width, state: v.state, kind: job.kind, sign: v.sign } );
		} );
		rows.push( ...got.rows.map( ( r ) => ( { ...r, surface: job.key, width: job.width } ) ) );
		missing.push( ...got.missing );
		times.push( { surface: job.key, kind: job.kind, width: job.width, state: job.state, seconds: Math.round( ( Date.now() - at ) / 100 ) / 10, views: got.views.length, pressed: got.pressed } );
	}, { jobs: args.jobs, failed: ( job, e ) => missing.push( { surface: job.key, state: job.state ?? job.kind, width: job.width, why: `the reading failed: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` } ), grew: ( n ) => ( most = Math.max( most, n ) ) } );
	await Promise.all( browsers.map( async ( b ) => ( await b )?.close() ) );
	await site.close();
	const seconds = Math.round( ( Date.now() - started ) / 1000 );
	writeJson( path.join( args.out, 'read.json' ), { client: args.client, site: site.home, repo: args.repo, when: new Date( started ).toISOString(), seconds, workers: most || args.jobs || 3, surfaces: site.surfaces.map( ( s ) => s.key ), index, rows, missing, times } );
	log( `read in ${ seconds } s, ${ index.length } views, at most ${ most || 3 } pages at once` );
}

export async function judge( args, log = console.log ) {
	const got = readJson( path.join( args.out, 'read.json' ) );
	const site = path.join( args.repo, 'sites', args.client, 'build' );
	const entries = readJson( path.join( site, 'qa', 'divergences.json' ) ) ?? [];
	const all = got.rows.map( ( r ) => ( { ...r, rest: false } ) );
	let knockOn = 0;
	for ( const v of got.index ) {
		const f = viewFaults( readView( path.join( args.out, 'views', `${ v.file }.json.gz` ) ) );
		knockOn += f.knockOn;
		all.push( ...f.rows.map( ( { box, ...r } ) => ( { ...r, surface: v.surface, width: v.width, state: v.state } ) ) );
	}
	const used = new Map();
	const open = all.filter( ( r ) => {
		const e = agreed( entries.filter( ( x ) => ! x.surfaces || x.surfaces.includes( r.surface ) ), r, r );
		if ( e ) {
			const u = used.get( e.id ) ?? used.set( e.id, { id: e.id, reason: e.reason, rows: 0, pages: {}, examples: [] } ).get( e.id );
			u.rows++;
			u.pages[ r.surface ] = ( u.pages[ r.surface ] ?? 0 ) + 1;
			const said = `${ r.name.slice( 0, 40 ) }: ${ r.what } ${ r.draft } -> ${ r.clone }`;
			u.examples.length < 4 && ! u.examples.includes( said ) && u.examples.push( said );
		}
		return ! e;
	} );
	const faults = oneEach( open );
	const result = { client: args.client, site: got.site, when: got.when, seconds: got.seconds, workers: got.workers, counts: { faults: faults.length, seenRows: all.length, knockOn, agreed: all.length - open.length, notChecked: got.missing.length, views: got.index.length }, faults, agreed: [ ...used.values() ].sort( ( a, b ) => b.rows - a.rows ), notChecked: got.missing };
	writeJson( path.join( args.out, 'after-clone.json' ), result );
	log( `${ faults.length } faults (${ all.length } readings of them, ${ all.length - open.length } agreed, ${ knockOn } knock-on changes left out), ${ got.missing.length } things not checked` );
	return result;
}

const run = process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url );
if ( run ) {
	const args = argsOf( process.argv.slice( 2 ) );
	args.rejudge || await read( args );
	await judge( args );
	process.exit( 0 );
}
