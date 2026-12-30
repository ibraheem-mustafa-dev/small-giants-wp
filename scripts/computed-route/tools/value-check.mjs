#!/usr/bin/env node
// The check before a clone: every value a change to the route alters in what Fill writes, on every page and site part of every client whose records are
// frozen, against what the change says it is for. Offline: no site, no write outside the store (lib/value-run.mjs). Comparison: lib/fill-diff.mjs.
//   node tools/value-check.mjs [--before <commit>] [--after <commit>] [--intent <file>] [--only <client>/<surface>,...] [--out <dir>] [--jobs N] [--fresh] [--lines N]
//   node tools/value-check.mjs --freeze <client>:<checkout that ran its clone> ...
// --before: the commit the change starts from (default: HEAD when the working folder is the after side, else the parent of --after).
// --after: the commit the change ends at; left out, the working folder with its uncommitted files.
// --intent: { "changes": [ { "why", "surfaces", "blocks", "settings", "values", "nodes", "kinds" } ] } (lib/fill-diff.mjs::readIntent). Left out, every change is unexplained.
// --fresh: Fills every surface of both sides again, saved results or not. --out: where the full list goes (default <store>/last).
// Exit 0: every change is inside the intent, or nothing changed. 1: a change is unexplained, or a surface could not be compared. 2: usage.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTempOffC } from '../lib/temp-guard.mjs';
import { machineLoad } from '../lib/machine-load.mjs';
import { compareFills, readIntent, intentOf, changeLine, formatResult } from '../lib/fill-diff.mjs';
import { REPO, storeDir, freezeRecords, recordsOf, surfacesOf, makeSide, pruneSides, prepareSideLooks, fillSides, unseenOf } from '../lib/value-run.mjs';

const USAGE = 'usage: value-check.mjs [--before <commit>] [--after <commit>] [--intent <file>] [--only <client>/<surface>,...] [--out <dir>] [--jobs N] [--fresh] [--lines N]  |  --freeze <client>:<checkout>...';

export function parseArgs( argv ) {
	const value = [ '--before', '--after', '--intent', '--only', '--out', '--jobs', '--lines', '--repo' ];
	const o = { freeze: [], fresh: false };
	for ( let i = 0; i < argv.length; i++ ) {
		const a = argv[ i ];
		if ( '--freeze' === a ) {
			while ( argv[ i + 1 ] && ! argv[ i + 1 ].startsWith( '--' ) ) {
				o.freeze.push( argv[ ++i ] );
			}
			if ( ! o.freeze.length ) {
				return { error: USAGE };
			}
		} else if ( '--fresh' === a ) {
			o.fresh = true;
		} else if ( value.includes( a ) && argv[ i + 1 ] && ! argv[ i + 1 ].startsWith( '--' ) ) {
			o[ a.slice( 2 ) ] = argv[ ++i ];
		} else {
			return { error: `${ a }: not known, or its value is missing\n${ USAGE }` };
		}
	}
	for ( const n of [ 'jobs', 'lines' ] ) {
		if ( undefined !== o[ n ] && ! ( Number.isInteger( o[ n ] = Number( o[ n ] ) ) && o[ n ] > 0 ) ) {
			return { error: `--${ n } is a whole number above 0\n${ USAGE }` };
		}
	}
	return o;
}

// The two sides' records compared, each change with the intent it falls under. A surface one side could not Fill is named, never compared.
export function judge( { before, after, intents } ) {
	const surfaces = {};
	const failed = [];
	for ( const key of Object.keys( after ) ) {
		const bad = [ [ 'before', before[ key ] ], [ 'after', after[ key ] ] ].filter( ( [ , r ] ) => ! r?.ok );
		if ( bad.length ) {
			bad.forEach( ( [ side, r ] ) => failed.push( { key, side, error: r?.error ?? 'no result' } ) );
			continue;
		}
		const r = compareFills( before[ key ].values, after[ key ].values );
		surfaces[ key ] = { reasons: r.reasons, changes: r.changes.map( ( c ) => ( { ...c, intent: intentOf( intents, key, c )?.why ?? null } ) ) };
	}
	const unused = intents.filter( ( e ) => ! Object.values( surfaces ).some( ( s ) => s.changes.some( ( c ) => c.intent === e.why ) ) ).map( ( e ) => e.why );
	const loose = Object.values( surfaces ).reduce( ( n, s ) => n + s.changes.filter( ( c ) => ! c.intent ).length, 0 );
	return { surfaces, failed, unused, loose, ok: ! loose && ! failed.length };
}

export function writeResult( out, result, text ) {
	fs.mkdirSync( out, { recursive: true } );
	fs.writeFileSync( path.join( out, 'changes.json' ), `${ JSON.stringify( result, null, 1 ) }\n` );
	const lines = Object.entries( result.surfaces ).flatMap( ( [ key, s ] ) => s.changes.map( ( c ) => `${ c.intent ? 'intended   ' : 'UNEXPLAINED' } | ${ changeLine( key, c ) }` ) );
	fs.writeFileSync( path.join( out, 'changes.txt' ), `${ lines.join( '\n' ) }\n` );
	fs.writeFileSync( path.join( out, 'SUMMARY.txt' ), text );
}

async function run( o ) {
	const t0 = Date.now();
	const store = storeDir();
	const log = ( m ) => console.log( m );
	if ( o.freeze.length ) {
		for ( const spec of o.freeze ) {
			const [ client, from ] = spec.split( /:(?![\\/])/ );
			const r = freezeRecords( { store, client, from: path.resolve( from ) } );
			log( `froze ${ client }: ${ r.files } files (${ r.hash.slice( 0, 12 ) })` );
		}
		return 0;
	}
	const clients = Object.keys( recordsOf( store ) );
	if ( ! clients.length ) {
		throw new Error( `${ store } holds no frozen records: run --freeze <client>:<checkout that ran its clone> first` );
	}
	const repo = path.resolve( o.repo ?? REPO );
	const intents = o.intent ? readIntent( JSON.parse( fs.readFileSync( o.intent, 'utf8' ) ) ) : [];
	const refBefore = o.before ?? ( o.after ? `${ o.after }^` : 'HEAD' );
	fs.mkdirSync( path.join( store, 'sides' ), { recursive: true } );
	const before = makeSide( { repo, store, ref: refBefore, log } );
	const after = makeSide( { repo, store, ref: o.after ?? null, log } );
	pruneSides( store, [ before.id, after.id ] );
	const out = path.resolve( o.out ?? path.join( store, 'last' ) );
	const all = Object.fromEntries( clients.map( ( c ) => [ c, surfacesOf( store, c ) ] ) );
	const only = o.only?.split( ',' );
	const items = Object.fromEntries( clients.map( ( c ) => [ c, all[ c ].keys.filter( ( k ) => ! only || only.includes( `${ c }/${ k }` ) || only.includes( `${ c }/*` ) ) ] ) );
	const count = Object.values( items ).flat().length;
	if ( ! count ) {
		throw new Error( `--only ${ o.only } names no surface with a draft reading` );
	}
	const unseen = unseenOf( { before, after, unread: clients.flatMap( ( c ) => all[ c ].unread ), only: only ? count : null } );
	if ( before.code.hash === after.code.hash && ! o.fresh ) {
		const text = `NOTHING CHANGED: no code that a propose or a Fill can run differs between ${ refBefore } and ${ o.after ?? 'the working folder' }, so every value Fill writes is the same\n${ formatResult( { surfaces: {}, unseen } ) }`;
		writeResult( out, { surfaces: {}, failed: [], unseen }, text );
		log( `${ text }${ Math.round( ( Date.now() - t0 ) / 1000 ) }s` );
		return 0;
	}
	for ( const side of [ before, after ] ) {
		await prepareSideLooks( { store, side, clients, log } );
	}
	const load = await machineLoad();
	const t1 = Date.now();
	const { results, stats } = await fillSides( { store, sides: [ { name: 'before', side: before }, { name: 'after', side: after } ], items, jobs: o.jobs ?? null, fresh: o.fresh, log } );
	const j = judge( { ...results, intents } );
	const freshReads = Object.entries( results.after ).filter( ( [ , r ] ) => r.reads?.some( ( l ) => /read fresh/.test( l ) ) ).length;
	const result = { before: refBefore, after: o.after ?? 'the working folder', ...j, unseen, filled: count - new Set( j.failed.map( ( f ) => f.key ) ).size };
	const text = `${ formatResult( result, { lines: o.lines ?? 12 } ) }${ j.unused.length ? `\nIntent that no change matched: ${ j.unused.join( '; ' ) }\n` : '' }
${ j.ok ? 'PASS' : 'FAIL' }. ${ stats.filled } Fill(s) run and ${ stats.reused } reused in ${ Math.round( ( Date.now() - t1 ) / 1000 ) }s, at most ${ stats.most || o.jobs || 'the first' } at once (processor ${ Math.round( load.cpuBusy * 100 ) }% busy at the start); ${ freshReads } surface(s) read their draft afresh. Whole check ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s.
Every change: ${ path.join( out, 'changes.txt' ) }
`;
	writeResult( out, result, text );
	process.stdout.write( `\n${ text }` );
	return j.ok ? 0 : 1;
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	assertTempOffC( 'value-check' );
	const o = parseArgs( process.argv.slice( 2 ) );
	if ( o.error ) {
		process.stderr.write( `${ o.error }\n` );
		process.exit( 2 );
	}
	try {
		process.exitCode = await run( o );
	} catch ( e ) {
		console.error( e.stack || e );
		process.exit( 1 );
	}
}
