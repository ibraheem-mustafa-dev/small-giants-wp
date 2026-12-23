// The files of a sweep folder, so a sweep that stops partway can never pass for a finished one (tools/sweep-matrix.mjs, tools/act-check.mjs). An earlier
// complete result is renamed beside it (*.previous.*), never deleted or written over.
import fs from 'node:fs';
import path from 'node:path';

export const NOT_COMPLETE = 'NOT COMPLETE';

const complete = ( file ) => {
	const head = fs.existsSync( file ) ? fs.readFileSync( file, 'utf8' ).slice( 0, 400 ) : '';
	return !! head && ! head.includes( NOT_COMPLETE ) && ! /^\s*\{\s*"complete":\s*false/.test( head );
};
// name.ext becomes name.previous.ext; one already there is first given its own time, so no result is written over.
export function setAside( file ) {
	const as = file.replace( /(\.\w+)$/, '.previous$1' );
	fs.existsSync( as ) && fs.renameSync( as, as.replace( /(\.\w+)$/, `-${ Math.round( fs.statSync( as ).mtimeMs ) }$1` ) );
	fs.renameSync( file, as );
}
const keep = ( file ) => complete( file ) && setAside( file );

// Marks `out` as holding an unfinished run of `what`: <name>.md and <name>.json say so until the run writes its result over them.
export function beginSweep( out, what, name = 'matrix' ) {
	fs.mkdirSync( out, { recursive: true } );
	const [ md, json ] = [ path.join( out, `${ 'matrix' === name ? 'MATRIX' : name.toUpperCase() }.md` ), path.join( out, `${ name }.json` ) ];
	keep( md );
	keep( json );
	const started = new Date().toISOString();
	fs.writeFileSync( md, `# ${ NOT_COMPLETE }: ${ what }\n\nStarted ${ started }. This file is replaced when the run ends: while it says this, the run is still going or it stopped partway, and nothing here is a result.\n` );
	fs.writeFileSync( json, JSON.stringify( { complete: false, started, what } ) );
}

// Sets the ledgers of an earlier run aside before a new run of the same folder, so a surface whose new read fails is not judged on the old one.
export function setAsideLedgers( dirs, surfaces ) {
	for ( const dir of dirs ) {
		for ( const file of [ ...surfaces.map( ( s ) => path.join( dir, s, 'ledger.json' ) ), path.join( dir, 'act.json' ) ] ) {
			fs.existsSync( file ) && setAside( file );
		}
	}
}
