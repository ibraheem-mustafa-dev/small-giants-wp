#!/usr/bin/env node
// Checks a client's register map against the recheck that measured its items, in a ledger run.
//   node scripts/computed-route/tools/register-agree.mjs <ledger run dir> --map <register-map.json> --recheck <a.json,b.json> [--out <file stem>] [--top 3] [--not-possible a,b]
// For each open item the map names rows for: the ledger's draft and live value at each row against the draft and clone the recheck read
// (lib/register-agree.mjs::agreeOf: agree, one-side, disagree, row-gone, unreadable). For each item the recheck called `fixed`: the rows
// that still hold both its old values (fixedLeftRows), which should be none. Writes <stem>.json and <stem>.md (default stem: register-agree).
// --not-possible: surfaces rebuilt since the recheck measured them (their items are not-possible, their rows are left out of the fixed check).
// Exit 0 whenever it ran, 2 on usage or an unreadable file.
import fs from 'fs';
import { readLedgerDir } from '../lib/ledger-dir.mjs';
import { agreeOf, fixedLeftRows, agreeMarkdown } from '../lib/register-agree.mjs';

const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const dir = argv.find( ( a, i ) => ! a.startsWith( '--' ) && ! [ '--map', '--recheck', '--out', '--top', '--not-possible' ].includes( argv[ i - 1 ] ) );
if ( ! dir || ! flag( '--map' ) || ! flag( '--recheck' ) ) {
	console.error( 'usage: register-agree.mjs <ledger run dir> --map <register-map.json> --recheck <a.json,b.json> [--out <file stem>] [--top n] [--not-possible a,b]' );
	process.exit( 2 );
}
try {
	const ledgers = readLedgerDir( dir );
	const recheck = Object.assign( {}, ...flag( '--recheck' ).split( ',' ).map( ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) ) ) );
	const notPossible = flag( '--not-possible', '' ).split( ',' ).filter( Boolean );
	const result = agreeOf( JSON.parse( fs.readFileSync( flag( '--map' ), 'utf8' ) ), ledgers, recheck, { notPossible } );
	const fixed = fixedLeftRows( ledgers, recheck, { top: Number( flag( '--top', 3 ) ), notPossible } );
	const stem = flag( '--out', 'register-agree' );
	const md = agreeMarkdown( result, fixed );
	fs.writeFileSync( `${ stem }.json`, `${ JSON.stringify( { ledger: dir, map: flag( '--map' ), ...result, fixedLeft: fixed }, null, '\t' ) }\n` );
	fs.writeFileSync( `${ stem }.md`, md );
	process.stdout.write( md );
	console.log( `written: ${ stem }.json, ${ stem }.md` );
} catch ( e ) {
	console.error( e.message );
	process.exit( 2 );
}
