// A client's saved stylesheet, sites/<client>/theme-snapshot.json, is the extractor's answer plus the values set by hand in
// theme-snapshot.hand.json (plugins/sgs-blocks/scripts/theme-extractor/hand_values.py). Three questions the route asks of it:
// which two inputs it must be made from (the foundation's tokens step), whether it still is (the run's input check), and which
// stylesheet a Fill read (the Fill's origin file, read back by the input check).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath( new URL( '../../../plugins/sgs-blocks/scripts/theme-extractor/hand_values.py', import.meta.url ) );
const sheetFile = ( repo, client ) => path.join( repo, 'sites', client, 'theme-snapshot.json' );

export const hasHandFile = ( repo, client ) => fs.existsSync( path.join( repo, 'sites', client, 'theme-snapshot.hand.json' ) );

const ask = ( repo, client, ...args ) => execFileSync( 'python', [ TOOL, ...args, '--client', client, '--repo', repo ], { encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'pipe' ] } ).trim();

// What besides the draft decides the stylesheet: a mark of the extractor and of the hand file. Empty for a client with no hand file.
export const stylesheetInputs = ( repo, client ) => ( hasHandFile( repo, client ) ? [ ask( repo, client, '--fingerprint' ) ] : [] );

// Why the saved stylesheet was not made by this checkout's extractor from this hand file, or null. Its own values are not
// compared here: a run lays the site-wide values it read over the file (lib/site-run-settings.mjs).
export function stylesheetStale( repo, client ) {
	if ( ! hasHandFile( repo, client ) ) {
		return null;
	}
	try {
		ask( repo, client, '--check', '--inputs-only' );
		return null;
	} catch ( e ) {
		return String( e.stdout || e.message ).trim().split( '\n' )[ 0 ];
	}
}

const sorted = ( v ) => ( Array.isArray( v ) ? v.map( sorted ) : v && 'object' === typeof v ? Object.fromEntries( Object.keys( v ).sort().map( ( k ) => [ k, sorted( v[ k ] ) ] ) ) : v );

// The mark of a stylesheet's values, whatever its layout: every key but the extractor's own stamp.
export function sheetMark( snapshot ) {
	const { _sgsExtractor, ...values } = snapshot;
	return crypto.createHash( 'sha256' ).update( JSON.stringify( sorted( values ) ) ).digest( 'hex' ).slice( 0, 16 );
}

// The mark of the client's saved stylesheet, null when it has none.
export const savedSheetMark = ( repo, client ) => ( fs.existsSync( sheetFile( repo, client ) ) ? sheetMark( JSON.parse( fs.readFileSync( sheetFile( repo, client ), 'utf8' ) ) ) : null );

// Whether a Fill's origin names another stylesheet than `mark`. An entry that names none is not checked.
export const filledUnderAnother = ( origin, mark ) => Boolean( mark ) && Object.values( origin || {} ).some( ( o ) => o?.sheet && o.sheet !== mark );
