#!/usr/bin/env node
// Lists every wording a client's draft can say and which of them no saved setting holds (lib/draft-wordings.mjs), the report
// site-run.mjs writes at the end of a run. Reads files only.
//
//   node scripts/computed-route/wordings.mjs <client> [--out <path without extension>] [--repo <checkout>]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWordingReport } from './lib/draft-wordings.mjs';

const args = process.argv.slice( 2 );
const flag = ( name ) => ( args.includes( name ) ? args[ args.indexOf( name ) + 1 ] : null );
const client = args.find( ( a, i ) => ! a.startsWith( '--' ) && ! String( args[ i - 1 ] ).startsWith( '--' ) );
if ( ! client ) {
	console.error( 'usage: wordings.mjs <client> [--out <path without extension>] [--repo <checkout>]' );
	process.exit( 2 );
}
const repo = path.resolve( flag( '--repo' ) ?? path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' ) );
console.log( writeWordingReport( { repo, client, ...( flag( '--out' ) ? { out: path.resolve( flag( '--out' ) ) } : {} ) } ) );
