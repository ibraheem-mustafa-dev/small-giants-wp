// What a `--surfaces` intake run must know before it takes the palette and the draft defects from the saved intake.json instead of
// reading them again (lib/intake-run.mjs::rereadPlan): the widths those stages ran at and a hash of the code that produced them.
// intake.json's `rereadBasis` holds both; a run takes the saved results only when both equal this run's. The draft-defect stage's code is
// intake-defects-store.mjs::codeHash over its own roots (the key its saved result is judged by), the palette stage's is the same hash over
// the modules it reads plus the stage's own body in lib/intake-run-stages.mjs. The route's commit is not part of it: every commit would
// defeat the reuse.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { codeHash, stageRoots } from './intake-defects-store.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
// The modules the palette stage calls (lib/intake-run-stages.mjs, stage `tokens and palette`), each followed through its imports.
export const PALETTE_ROOTS = Object.freeze( [ 'tokens.mjs', 'intake-palette.mjs', 'intake-reading.mjs', 'intake-palette-grounds.mjs', 'intake-run-collapse.mjs' ] );
const sha = ( text ) => crypto.createHash( 'sha256' ).update( text ).digest( 'hex' );

// The source of the palette stage inside lib/intake-run-stages.mjs (from its entry to the next stage's), line endings as LF; the whole
// file when the markers are not found, so a layout change hashes more, never less.
export function paletteStageSource( lib = HERE ) {
	const text = fs.readFileSync( path.join( lib, 'intake-run-stages.mjs' ), 'utf8' ).replace( /\r\n/g, '\n' );
	const from = text.indexOf( "\t[ 'tokens and palette', " );
	const to = from < 0 ? -1 : text.indexOf( "\t[ 'site info', ", from );
	return from < 0 || to < 0 ? text : text.slice( from, to );
}

// The hash of the code behind the palette and the draft defects.
export function rereadCode( lib = HERE ) {
	return sha( JSON.stringify( [ codeHash( stageRoots( lib ), path.dirname( lib ) ).hash, codeHash( PALETTE_ROOTS.map( ( f ) => path.join( lib, f ) ), path.dirname( lib ) ).hash, sha( paletteStageSource( lib ) ) ] ) );
}

// intake.json's `rereadBasis` for a run at `widths`.
export const rereadBasis = ( widths, lib = HERE ) => ( { widths: [ ...widths ], code: rereadCode( lib ) } );

// Why a saved basis is not this run's, or null when it is.
export function basisProblem( saved, now ) {
	if ( ! saved || ! Array.isArray( saved.widths ) || 'string' !== typeof saved.code ) {
		return 'the saved intake.json records no widths and code hash for its palette and draft defects (taken before they were recorded)';
	}
	if ( JSON.stringify( saved.widths ) !== JSON.stringify( now.widths ) ) {
		return `the saved palette and draft defects were read at widths ${ saved.widths.join( ',' ) }, this run reads ${ now.widths.join( ',' ) }`;
	}
	return saved.code === now.code ? null : 'the code that reads the palette and the draft defects changed since the saved intake.json';
}
