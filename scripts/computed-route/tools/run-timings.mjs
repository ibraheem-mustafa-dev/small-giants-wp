#!/usr/bin/env node
// Times the stages of site runs and records the machine's load beside them (lib/run-timings.mjs).
//   node tools/run-timings.mjs sample --out <samples.jsonl> [--every 10]
//        appends one line every <every> seconds until stopped: { at, cpuBusy, freeMemGb, freeCGb, slots } (slots: the heavy runs holding a slot)
//   node tools/run-timings.mjs report --run "<label>=<site-run folder>" [--run ...] [--samples <samples.jsonl>] [--compare "<label a>=<label b>" ...] [--out <report.md>]
//        a folder holds the run's status.json, and its run.json where the run wrote one; --compare sets the surfaces two runs share side by side
// Reads files and the machine's counters only; reaches no site. Exit 0 done, 1 a file that cannot be read, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLOT_DIR, NORMAL_SLOTS, OVERFLOW_SLOT, isStale, machineLoad, readOwner } from '../lib/heavy-slot.mjs';
import { compareShared, summarise, timingsMarkdown } from '../lib/run-timings.mjs';

const GB = 1024 ** 3;
const values = ( argv, name ) => argv.flatMap( ( a, i ) => ( a === name && undefined !== argv[ i + 1 ] ? [ argv[ i + 1 ] ] : [] ) );
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );

// "<label>=<value>" split at the first equals sign, or null when either side is empty.
export function pairOf( text ) {
	const at = String( text ).indexOf( '=' );
	return at > 0 && at < text.length - 1 ? [ text.slice( 0, at ), text.slice( at + 1 ) ] : null;
}

// The samples file's lines; a line cut short by a stopped recorder is left out.
export function parseSamples( text ) {
	return text.split( /\r?\n/ ).flatMap( ( l ) => {
		try {
			return l.trim() ? [ JSON.parse( l ) ] : [];
		} catch {
			return [];
		}
	} );
}

async function sample( argv ) {
	const out = values( argv, '--out' )[ 0 ];
	const every = Number( values( argv, '--every' )[ 0 ] ?? 10 );
	if ( ! out || ! ( every > 0 ) ) {
		return 2;
	}
	fs.mkdirSync( path.dirname( path.resolve( out ) ), { recursive: true } );
	for ( ;; ) {
		const load = await machineLoad( every * 1000 );
		const slots = [ ...NORMAL_SLOTS, OVERFLOW_SLOT ].map( ( n ) => path.join( SLOT_DIR, n ) ).filter( ( p ) => fs.existsSync( p ) && ! isStale( p ) ).map( ( p ) => readOwner( p )?.label ).filter( Boolean );
		fs.appendFileSync( out, `${ JSON.stringify( { at: Date.now(), cpuBusy: load.cpuBusy, freeMemGb: load.freeMem / GB, freeCGb: load.freeC / GB, slots } ) }\n` );
	}
}

export function report( argv, log = console.log ) {
	const runs = values( argv, '--run' ).map( pairOf );
	const wanted = values( argv, '--compare' ).map( pairOf );
	const labels = new Set( runs.filter( Boolean ).map( ( r ) => r[ 0 ] ) );
	if ( ! runs.length || runs.includes( null ) || labels.size !== runs.length || wanted.some( ( w ) => ! w || ! labels.has( w[ 0 ] ) || ! labels.has( w[ 1 ] ) ) ) {
		return 2;
	}
	const file = values( argv, '--samples' )[ 0 ];
	const samples = file ? parseSamples( fs.readFileSync( file, 'utf8' ) ) : [];
	const loaded = runs.map( ( [ label, dir ] ) => {
		const runFile = path.join( dir, 'run.json' );
		return { label, status: readJson( path.join( dir, 'status.json' ) ), run: fs.existsSync( runFile ) ? readJson( runFile ) : null };
	} );
	const windowOf = ( r ) => ( r.run?.startedAt && r.run?.endedAt ? [ [ Date.parse( r.run.startedAt ), Date.parse( r.run.endedAt ) ] ] : [] );
	const text = timingsMarkdown( {
		runs: loaded.map( ( r ) => summarise( { ...r, samples, others: loaded.filter( ( o ) => o !== r ).flatMap( windowOf ) } ) ),
		comparisons: wanted.map( ( [ a, b ] ) => ( { a, b, rows: compareShared( loaded.find( ( r ) => r.label === a ).status, loaded.find( ( r ) => r.label === b ).status ) } ) ),
	} );
	const out = values( argv, '--out' )[ 0 ];
	out ? fs.writeFileSync( out, text ) : log( text );
	return 0;
}

export async function main( argv ) {
	const code = 'sample' === argv[ 0 ] ? await sample( argv ) : 'report' === argv[ 0 ] ? report( argv ) : 2;
	2 === code && console.error( 'usage: run-timings.mjs sample --out <file> [--every <seconds>] | report --run "<label>=<folder>" [--run ...] [--samples <file>] [--compare "<a>=<b>"] [--out <file>]' );
	return code;
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	main( process.argv.slice( 2 ) ).then( ( code ) => {
		process.exitCode = code;
	}, ( e ) => {
		console.error( e.message );
		process.exitCode = 1;
	} );
}
