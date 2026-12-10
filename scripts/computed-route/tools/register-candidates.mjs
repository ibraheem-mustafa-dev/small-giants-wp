#!/usr/bin/env node
// Suggests the ledger rows each open register item may be, from the item's own measured draft and clone values.
//   node scripts/computed-route/tools/register-candidates.mjs --ledger <run dir> --recheck <a.json,b.json> [--only EC-001,EC-002]
//        [--top 6] [--out <file stem>]
// --recheck: JSON files keyed by item id, each { verdict, draft, clone, widths, ... } (the recheck's per-item reads); an item whose
// verdict is `fixed` is skipped. Writes <stem>.json and <stem>.md; the register map (sites/<client>/build/qa/register-map.json) is
// built from these by judgement. Exit 0.
import fs from 'fs';
import { readLedgerDir } from '../lib/ledger-dir.mjs';
import { candidatesFor } from '../lib/register-candidates.mjs';

const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
if ( ! flag( '--ledger' ) || ! flag( '--recheck' ) ) {
	console.error( 'usage: register-candidates.mjs --ledger <run dir> --recheck <a.json,b.json> [--only ids] [--top n] [--out stem]' );
	process.exit( 2 );
}
const ledgers = readLedgerDir( flag( '--ledger' ) );
const only = flag( '--only' )?.split( ',' );
const items = Object.assign( {}, ...flag( '--recheck' ).split( ',' ).map( ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) ) ) );
const out = {};
const md = [];
for ( const [ id, item ] of Object.entries( items ) ) {
	if ( 'fixed' === item.verdict || ( only && ! only.includes( id ) ) ) {
		continue;
	}
	const c = candidatesFor( ledgers, { ...item, text: `${ item.cause ?? '' } ${ item.note ?? '' } ${ item.section ?? '' }` }, { top: Number( flag( '--top', 6 ) ) } );
	out[ id ] = { verdict: item.verdict, draft: item.draft, clone: item.clone, widths: item.widths, candidates: c.map( ( x ) => ( { score: x.score, surface: x.entry.surface, draftKey: x.entry.draftKey, ref: x.entry.ref, part: x.entry.part, property: x.entry.property, state: x.entry.state, widths: x.widths, draft: x.entry.draft, live: x.entry.live, stage: x.entry.stage, block: x.entry.block } ) ) };
	md.push( `## ${ id } (${ item.verdict })`, '', `Draft: ${ item.draft }`, '', `Clone: ${ item.clone }`, '', ...( c.length ? [ '| Score | Surface | Draft element | Part | Property | Widths | Draft | Clone | Stage |', '|---|---|---|---|---|---|---|---|---|', ...c.map( ( x ) => `| ${ x.score } | ${ x.entry.surface } | ${ x.entry.draftKey ?? x.entry.ref } | ${ x.entry.part } | ${ x.entry.property }${ 'rest' === x.entry.state ? '' : ` (${ x.entry.state })` } | ${ x.widths.join( '/' ) } | ${ String( x.entry.draft ).slice( 0, 30 ) } | ${ String( x.entry.live ).slice( 0, 30 ) } | ${ x.entry.stage } |` ) ] : [ 'No candidate row.' ] ), '' );
}
const stem = flag( '--out', 'register-candidates' );
fs.writeFileSync( `${ stem }.json`, `${ JSON.stringify( out, null, '\t' ) }\n` );
fs.writeFileSync( `${ stem }.md`, `${ md.join( '\n' ) }\n` );
const some = Object.values( out ).filter( ( x ) => x.candidates.length ).length;
console.log( `${ Object.keys( out ).length } items, ${ some } with a candidate row; written ${ stem }.json, ${ stem }.md` );
