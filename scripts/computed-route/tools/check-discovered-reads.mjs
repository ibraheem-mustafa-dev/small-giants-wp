#!/usr/bin/env node
// The detector for the discovered-record read shape (card R037; migration-method): every reader of a discovered setting's per-value reads
// goes through lib/discovered-reads.mjs, so the record may keep one read per slot (`values[ value ][ slot ] = { width: read }`) and an old
// record (`values[ value ] = { width: read }`) still answers. A file that reads the discovered record and reaches into `.values` itself
// would read the wrong level of a per-slot record.
//
//   node tools/check-discovered-reads.mjs --survey      lists every raw `.values` access in the files that read the record, with the line
//   node tools/check-discovered-reads.mjs --check       exits 1 when any is left (the gate)
//   node tools/check-discovered-reads.mjs --self-test   runs the detector over strings it must flag and strings it must not
//
// The files that read the record: any file under lib/ or tools/ that names `discovered`. `Object.values( x )` and a Map's `.values()` are not entry reads and are never flagged. A line that reads
// the entry on purpose (the helper itself) is the module lib/discovered-reads.mjs, which is exempt as a whole.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROOT = path.resolve( HERE, '..' );
const EXEMPT = new Set( [ 'lib/discovered-reads.mjs', 'tools/check-discovered-reads.mjs' ] );
// `.values` as a property access on something (not `Object.values(`, not a call `.values()`), followed by an index or iteration.
const RAW = /(?<!Object)\.values\b(?!\s*\()/;
const READS_RECORD = ( text ) => /discovered/.test( text );

// The raw accesses of one file's text: [ { line, text } ].
export function rawAccesses( text ) {
	if ( ! READS_RECORD( text ) ) {
		return [];
	}
	return text.split( '\n' ).map( ( t, i ) => ( { line: i + 1, text: t } ) ).filter( ( l ) => ! /^\s*(\/\/|\*)/.test( l.text ) && RAW.test( l.text.replace( /\/\/.*$/, '' ) ) );
}

function files() {
	const out = [];
	for ( const dir of [ 'lib', 'tools' ] ) {
		const walk = ( d ) => fs.readdirSync( d, { withFileTypes: true } ).forEach( ( e ) => ( e.isDirectory() ? walk( path.join( d, e.name ) ) : e.name.endsWith( '.mjs' ) && out.push( path.join( d, e.name ).replace( /\\/g, '/' ) ) ) );
		walk( path.join( ROOT, dir ) );
	}
	return out.map( ( f ) => path.relative( ROOT, f ).replace( /\\/g, '/' ) ).filter( ( f ) => ! EXEMPT.has( f ) );
}

export function survey() {
	return files().flatMap( ( f ) => rawAccesses( fs.readFileSync( path.join( ROOT, f ), 'utf8' ) ).map( ( a ) => ( { file: f, ...a } ) ) );
}

export function selfTest() {
	const reader = ( line ) => `const x = cal.discovered[ a ];\nconst s = d.slots;\n${ line }\n`;
	const must = [ 'const r = e.values?.[ value ]?.[ w ];', 'const r = e.values[ value ][ w ];', 'for ( const [ v, r ] of Object.entries( d.values || {} ) ) {}', 'const n = Object.keys( entry.values ).length;' ];
	const mustNot = [ 'const r = readAt( e, value, slot )?.[ w ];', 'const all = Object.values( perWidth );', 'const m = map.values();', '// e.values[ value ] in a comment', 'const t = Object.values( cal?.discovered || {} );' ];
	const missed = must.filter( ( l ) => 0 === rawAccesses( reader( l ) ).length );
	const wrong = mustNot.filter( ( l ) => 0 !== rawAccesses( reader( l ) ).length );
	const notReader = rawAccesses( 'const r = layer.values[ k ];\n' );
	return { ok: ! missed.length && ! wrong.length && ! notReader.length, missed, wrong, notReader: notReader.length };
}

function main( argv ) {
	if ( argv.includes( '--self-test' ) ) {
		const r = selfTest();
		process.stdout.write( r.ok ? 'self-test ok\n' : `self-test FAILED ${ JSON.stringify( r ) }\n` );
		return r.ok ? 0 : 1;
	}
	const found = survey();
	if ( argv.includes( '--survey' ) ) {
		found.forEach( ( f ) => process.stdout.write( `${ f.file }:${ f.line }: ${ f.text.trim() }\n` ) );
		process.stdout.write( `${ found.length } raw \`.values\` access(es) in ${ new Set( found.map( ( f ) => f.file ) ).size } file(s)\n` );
		return 0;
	}
	if ( argv.includes( '--check' ) ) {
		found.forEach( ( f ) => process.stderr.write( `${ f.file }:${ f.line }: reads a discovered record's \`.values\` itself, use lib/discovered-reads.mjs\n` ) );
		return found.length ? 1 : 0;
	}
	process.stderr.write( 'usage: check-discovered-reads.mjs --survey | --check | --self-test\n' );
	return 2;
}

if ( process.argv[ 1 ] && fileURLToPath( import.meta.url ) === path.resolve( process.argv[ 1 ] ) ) {
	process.exitCode = main( process.argv.slice( 2 ) );
}
