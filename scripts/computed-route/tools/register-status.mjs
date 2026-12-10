#!/usr/bin/env node
// Marks each open register item fixed, still, not-in-ledger or unreadable from a ledger run and the client's register map.
//   node scripts/computed-route/tools/register-status.mjs <ledger run dir> --map <register-map.json> [--out <file stem>]
//        [--baseline <earlier status .json>] [--include-judged-equal]
// <ledger run dir>: one <surface>/ledger.json per surface (tools/clone-ledger.mjs --out <dir>/<surface>). The map is
// sites/<client>/build/qa/register-map.json: { items: { <id>: { rows: [ { surface, draftKey, part?, property, state?, widths? } ] } | { notInLedger: <why> } } }.
// An item is fixed when every row it names is gone from the run (a row the ledger judges equal counts as gone), still when any
// remains. --baseline names an earlier status .json to print the change per item (newly fixed, regression). Writes <stem>.json and
// <stem>.md (default stem: register-status). Exit 0 whenever it ran, 2 on usage or an unreadable file.
import fs from 'fs';
import { readLedgerDir } from '../lib/ledger-dir.mjs';
import { statusOf, statusChange, statusMarkdown } from '../lib/register-status.mjs';

const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const dir = argv.find( ( a, i ) => ! a.startsWith( '--' ) && ! [ '--map', '--out', '--baseline' ].includes( argv[ i - 1 ] ) );
if ( ! dir || ! flag( '--map' ) ) {
	console.error( 'usage: register-status.mjs <ledger run dir> --map <register-map.json> [--out <file stem>] [--baseline <status.json>] [--include-judged-equal]' );
	process.exit( 2 );
}
try {
	const result = statusOf( JSON.parse( fs.readFileSync( flag( '--map' ), 'utf8' ) ), readLedgerDir( dir ), { includeEqual: argv.includes( '--include-judged-equal' ) } );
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
