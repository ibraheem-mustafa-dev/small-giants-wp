#!/usr/bin/env node
// Marks each register item fixed, fixed-live, still, noisy, not-in-ledger, unreadable or closed from a ledger run, the client's
// register map and (with --register) the review page's outcomes.
//   node scripts/computed-route/tools/register-status.mjs <ledger run dir> --map <register-map.json> [--out <file stem>]
//        [--baseline <earlier status .json>] [--recheck <a.json,b.json>] [--register <reviewed.json>] [--include-judged-equal]
// <ledger run dir>: one <surface>/ledger.json per surface (tools/clone-ledger.mjs --out <dir>/<surface>). The map is
// sites/<client>/build/qa/register-map.json: { items: { <id>: { rows: [ { surface, draftKey, part?, property, state?, widths? } ] } | { notInLedger: <why> } } }.
// An item is fixed when every row it names is gone from the run (a row the ledger judges equal counts as gone), still when any
// remains. --baseline names an earlier status .json to print the change per item (newly fixed, regression). Writes <stem>.json and
// <stem>.md (default stem: register-status). Every run also says whether the map was built on an older run than this one (its
// not-in-ledger reasons then need re-judging); --recheck names per-item reads ({ id: { verdict, draft, clone, widths } }) to list
// the not-in-ledger items a row of this run now holds the draft and clone values of (lib/register-status.mjs::staleness).
// --register names the review page's outcomes ({ id: { outcome } }): an item it closed, merged or ruled not a fault reads closed,
// and its open items the map lacks are listed. Exit 0 whenever it ran, 2 on usage or an unreadable file.
import fs from 'fs';
import { readLedgerDir } from '../lib/ledger-dir.mjs';
import { statusOf, statusChange, statusMarkdown, staleness } from '../lib/register-status.mjs';

const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const bare = [ '--map', '--out', '--baseline', '--recheck', '--register' ].filter( ( n ) => argv.includes( n ) && ( ! flag( n ) || flag( n ).startsWith( '--' ) ) );
if ( bare.length ) {
	console.error( `${ bare.join( ', ' ) } needs a value` );
	process.exit( 2 );
}
const dir = argv.find( ( a, i ) => ! a.startsWith( '--' ) && ! [ '--map', '--out', '--baseline', '--recheck', '--register' ].includes( argv[ i - 1 ] ) );
if ( ! dir || ! flag( '--map' ) ) {
	console.error( 'usage: register-status.mjs <ledger run dir> --map <register-map.json> [--out <file stem>] [--baseline <status.json>] [--recheck <a.json,b.json>] [--register <reviewed.json>] [--include-judged-equal]' );
	process.exit( 2 );
}
try {
	const map = JSON.parse( fs.readFileSync( flag( '--map' ), 'utf8' ) );
	const ledgers = readLedgerDir( dir );
	const recheck = flag( '--recheck' ) ? Object.assign( {}, ...flag( '--recheck' ).split( ',' ).map( ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) ) ) ) : null;
	const register = flag( '--register' ) ? JSON.parse( fs.readFileSync( flag( '--register' ), 'utf8' ) ) : null;
	const result = { ...statusOf( map, ledgers, { includeEqual: argv.includes( '--include-judged-equal' ), register } ), staleness: staleness( map, ledgers, recheck, register ) };
	const change = flag( '--baseline' ) ? statusChange( JSON.parse( fs.readFileSync( flag( '--baseline' ), 'utf8' ) ), result ) : null;
	const stem = flag( '--out', 'register-status' );
	const md = statusMarkdown( result, change );
	fs.writeFileSync( `${ stem }.json`, `${ JSON.stringify( { ledger: dir, map: flag( '--map' ), ...result, ...( change ? { change } : {} ) }, null, '\t' ) }\n` );
	fs.writeFileSync( `${ stem }.md`, md );
	process.stdout.write( md );
	console.log( `\nwritten: ${ stem }.json, ${ stem }.md` );
} catch ( e ) {
	console.error( e.message );
	process.exit( 2 );
}
