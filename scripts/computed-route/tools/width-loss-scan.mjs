#!/usr/bin/env node
// Read-only detector for the width loss of Fill rows (lib/fill-row-widths.mjs): a value Fill wrote at a width where the same Fill
// had already judged it to paint nothing. A `not-painted` settled row and a `residual-css` settled row on the same node, part,
// property and state that share a width are the loss: the row the residual pass wrote from said "every width" where it covered fewer.
//   node tools/width-loss-scan.mjs [--check] [--json] <fill-report.json | folder> ...
// A folder is searched for fill-report.json files (qa/fill/<surface>/<stamp>/); the newest stamp of each client and surface is
// read. Exit 0 always, unless --check: exit 1 when a value was written at a width judged not painted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// A state row (hover, focus) is another look from the resting one: a value judged not painted at rest says nothing of its hover.
const key = ( s ) => JSON.stringify( [ s.node, s.slot ?? '', s.property, s.state ?? null ] );

// The values a Fill report wrote at widths it judged to paint nothing: [ { node, block, slot, property, value, widths } ].
export function widthLoss( report ) {
	const inert = new Map();
	for ( const s of report?.settled ?? [] ) {
		if ( 'not-painted' === s.reason ) {
			const set = inert.get( key( s ) ) ?? new Set();
			( s.widths ?? [] ).forEach( ( w ) => set.add( Number( w ) ) );
			inert.set( key( s ), set );
		}
	}
	const hits = [];
	for ( const s of report?.settled ?? [] ) {
		if ( 'residual-css' !== s.reason ) {
			continue;
		}
		const widths = ( s.widths ?? [] ).map( Number ).filter( ( w ) => inert.get( key( s ) )?.has( w ) );
		widths.length && hits.push( { node: s.node, block: s.block ?? '', slot: s.slot || '(root)', property: s.property, value: String( s.value ).slice( 0, 40 ), widths } );
	}
	return hits;
}

// Every fill-report.json under a folder, the newest stamp of each (client, surface) only: { file, client, surface }.
export function newestReports( roots ) {
	const found = new Map();
	const visit = ( p ) => {
		for ( const d of fs.readdirSync( p, { withFileTypes: true } ) ) {
			const q = path.join( p, d.name );
			if ( d.isDirectory() ) {
				'node_modules' === d.name || '.git' === d.name || visit( q );
			} else if ( 'fill-report.json' === d.name ) {
				const parts = q.split( path.sep );
				const at = parts.lastIndexOf( 'fill' );
				const surface = parts[ at + 1 ] ?? '';
				const sites = parts.lastIndexOf( 'sites' );
				const client = sites >= 0 ? parts[ sites + 1 ] : '';
				const stamp = parts[ parts.length - 2 ];
				const k = `${ client }|${ surface }`;
				if ( at > 0 && ( ! found.has( k ) || stamp > found.get( k ).stamp ) ) {
					found.set( k, { file: q, client, surface, stamp } );
				}
			}
		}
	};
	for ( const r of roots ) {
		fs.statSync( r ).isDirectory() ? visit( r ) : found.set( r, { file: r, client: '', surface: path.basename( path.dirname( r ) ), stamp: '' } );
	}
	return [ ...found.values() ];
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	const argv = process.argv.slice( 2 );
	const roots = argv.filter( ( a ) => ! a.startsWith( '--' ) );
	if ( ! roots.length ) {
		console.error( 'usage: node tools/width-loss-scan.mjs [--check] [--json] <fill-report.json | folder> ...' );
		process.exit( 2 );
	}
	const all = [];
	const reports = newestReports( roots );
	for ( const r of reports ) {
		widthLoss( JSON.parse( fs.readFileSync( r.file, 'utf8' ) ) ).forEach( ( h ) => all.push( { client: r.client, surface: r.surface, ...h } ) );
	}
	if ( argv.includes( '--json' ) ) {
		console.log( JSON.stringify( all, null, 2 ) );
	} else {
		console.log( `${ reports.length } surfaces; ${ all.length } values written at widths the same Fill judged to paint nothing` );
		all.forEach( ( h ) => console.log( `${ h.client } | ${ h.surface } | ${ h.node } | ${ h.block } | ${ h.slot } | ${ h.property } | ${ h.value } | ${ h.widths.join( ',' ) }` ) );
	}
	process.exit( argv.includes( '--check' ) && all.length ? 1 : 0 );
}
