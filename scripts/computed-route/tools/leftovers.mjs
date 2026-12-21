#!/usr/bin/env node
// The completeness check of Fill runs (Spec 48 FR-48-122): every leftover of each run is accepted by data/accepted-leftovers.json or named.
//   node tools/leftovers.mjs <run dir>... [--surfaces <surfaces.json>] [--check] [--json <file>] [--table]
// A run dir holds fill-report.json. --surfaces adds the states surfaces.json names for the run's surface. --check exits 1 while a leftover is
// open. --table prints the cause table of all the runs; --json writes every leftover.
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { causeTable, leftoverLine, leftoversOf, loadAccepted, openLeftovers } from '../lib/leftovers.mjs';

const args = process.argv.slice( 2 );
const flag = ( f ) => ( args.includes( f ) ? args[ args.indexOf( f ) + 1 ] : null );
const dirs = args.filter( ( a, i ) => ! a.startsWith( '--' ) && ! [ '--surfaces', '--json' ].includes( args[ i - 1 ] ) );
if ( ! dirs.length ) {
	console.error( 'usage: node tools/leftovers.mjs <run dir>... [--surfaces <surfaces.json>] [--check] [--json <file>] [--table]' );
	process.exit( 2 );
}
const db = openDb();
const accepted = loadAccepted();
const surfaces = flag( '--surfaces' ) ? JSON.parse( fs.readFileSync( flag( '--surfaces' ), 'utf8' ) ) : null;
const runs = dirs.map( ( dir ) => {
	const report = JSON.parse( fs.readFileSync( path.join( dir, 'fill-report.json' ), 'utf8' ) );
	const all = leftoversOf( { report, states: ( surfaces?.surfaces ?? surfaces )?.[ report.surface ]?.states, db } );
	return { name: `${ report.client }/${ report.surface }`, dir, leftovers: openLeftovers( all, accepted ), accepted: all.length };
} );
if ( args.includes( '--table' ) ) {
	for ( const r of causeTable( runs ) ) {
		console.log( `${ String( r.count ).padStart( 5 ) }  ${ r.cause } | ${ r.stage } | existing: ${ r.existing } | ${ Object.keys( r.surfaces ).length } surfaces | ${ r.examples.join( '; ' ) }` );
	}
} else {
	for ( const r of runs ) {
		console.log( `${ r.name }: ${ r.leftovers.length } open of ${ r.accepted }` );
		r.leftovers.forEach( ( l ) => console.log( `  ${ leftoverLine( l ) }` ) );
	}
}
flag( '--json' ) && fs.writeFileSync( flag( '--json' ), JSON.stringify( runs, null, 1 ) );
db.close?.();
process.exit( args.includes( '--check' ) && runs.some( ( r ) => r.leftovers.length ) ? 1 : 0 );
