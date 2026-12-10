#!/usr/bin/env node
// Compares two runs of the clone difference ledger, so a merged batch shows what flipped.
//   node scripts/computed-route/tools/ledger-compare.mjs <before dir> <after dir> [--out <file stem>] [--include-judged-equal] [--keep-noise] [--max <n>]
// Each dir holds one <surface>/ledger.json per surface (tools/clone-ledger.mjs --out <dir>/<surface>), or is one surface's folder.
// A row is identified by surface + draftKey + part + property + pseudo + state + width (lib/ledger-compare.mjs), never by the clone's
// cr-ref number. Reports per surface: rows gone (fixed), rows new (regressions or new faults), rows still, and still-rows whose clone
// value moved nearer to or farther from the draft, with counts by stage. A row the stages judge equal is not a fault and is left
// out unless --include-judged-equal. A row gone and a row new that are one known noisy row (lib/ledger-noise.mjs) are listed as noisy,
// not as either, unless --keep-noise. Writes <stem>.json and <stem>.md (default stem: ledger-compare in the current folder).
// Exit 0 whenever it ran (the numbers are the output, not a gate), 2 on usage or an unreadable folder.
import fs from 'fs';
import { readLedgerDir } from '../lib/ledger-dir.mjs';
import { compareRuns, summaryMarkdown } from '../lib/ledger-compare.mjs';

const argv = process.argv.slice( 2 );
const flag = ( name, dflt = null ) => {
	const i = argv.indexOf( name );
	return -1 === i ? dflt : argv[ i + 1 ];
};
const dirs = argv.filter( ( a, i ) => ! a.startsWith( '--' ) && ! [ '--out', '--max' ].includes( argv[ i - 1 ] ) );
if ( 2 !== dirs.length ) {
	console.error( 'usage: ledger-compare.mjs <before dir> <after dir> [--out <file stem>] [--include-judged-equal] [--keep-noise] [--max <n>]' );
	process.exit( 2 );
}
let result;
try {
	result = compareRuns( readLedgerDir( dirs[ 0 ] ), readLedgerDir( dirs[ 1 ] ), { includeEqual: argv.includes( '--include-judged-equal' ), noise: ! argv.includes( '--keep-noise' ) } );
} catch ( e ) {
	console.error( e.message );
	process.exit( 2 );
}
const stem = flag( '--out', 'ledger-compare' );
const md = summaryMarkdown( result, { max: Number( flag( '--max', 25 ) ) } );
fs.writeFileSync( `${ stem }.json`, `${ JSON.stringify( { before: dirs[ 0 ], after: dirs[ 1 ], ...result }, null, '\t' ) }\n` );
fs.writeFileSync( `${ stem }.md`, md );
process.stdout.write( md );
console.log( `\nwritten: ${ stem }.json, ${ stem }.md` );
