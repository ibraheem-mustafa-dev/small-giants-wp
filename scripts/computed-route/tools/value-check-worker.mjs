#!/usr/bin/env node
// One piece of the check before a clone (tools/value-check.mjs starts it, one process each):
//   value-check-worker.mjs looks <side> <client>                      builds the default look of every block; the last line printed is { missed }
//   value-check-worker.mjs fill <side> <client> <surface> <out file>  proposes and Fills one surface with the side's own code, no site; writes <out file>.tmp
import fs from 'node:fs';
import path from 'node:path';
import { fillValues } from '../lib/fill-diff.mjs';
import { importFrom } from '../lib/value-run.mjs';

const readJson = ( file, fallback = null ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : fallback );
const [ mode, dir, client, surface, outFile ] = process.argv.slice( 2 );
const build = path.join( dir, 'sites', client, 'build' );

async function looks() {
	const [ { prepareLooks }, { openDb } ] = await Promise.all( [ importFrom( dir, 'lib/setting-record.mjs' ), importFrom( dir, 'lib/db.mjs' ) ] );
	const db = openDb();
	const blocks = db.prepare( "SELECT slug FROM blocks WHERE slug LIKE 'sgs/%' ORDER BY slug" ).all().map( ( r ) => r.slug );
	db.close();
	const missed = prepareLooks( blocks, client, { build: true, log: ( m ) => console.error( m ) } );
	console.log( `\n${ JSON.stringify( { missed: missed.map( ( m ) => m.block ?? m ) } ) }` );
}

// The propose, with the allowed missing paint growing as the paint gate names blocks (the site run passes them by hand).
async function propose( allowed ) {
	const { proposeSurface } = await importFrom( dir, 'skeleton.mjs' );
	for ( ;; ) {
		try {
			return proposeSurface( { client, surface, repo: dir, allowMissingPaint: allowed } );
		} catch ( e ) {
			const named = /--allow-missing-paint (\S+) to resolve/.exec( String( e.message ) )?.[ 1 ]?.split( ',' ).filter( ( x ) => ! allowed.includes( x ) ) ?? [];
			if ( ! named.length ) {
				throw e;
			}
			allowed.push( ...named );
		}
	}
}

async function fill() {
	const [ { fillSurface }, { surfaceReach }, { serveDraft, assertDraftPage } ] = await Promise.all( [ importFrom( dir, 'fill.mjs' ), importFrom( dir, 'site-run.mjs' ), importFrom( dir, 'lib/draft.mjs' ) ] );
	const entry = readJson( path.join( build, 'surfaces.json' ) )[ surface ];
	const intake = readJson( path.join( build, 'intake', 'intake.json' ) );
	const siteFile = path.join( build, 'page-map.site' );
	const site = fs.existsSync( siteFile ) ? fs.readFileSync( siteFile, 'utf8' ).trim() : entry.site;
	const allowed = [ 'sgs/whatsapp-cta', 'sgs/product-card' ];
	const t = Date.now();
	let stopped = null;
	try {
		const p = await propose( allowed );
		fs.writeFileSync( `${ outFile }.propose`, JSON.stringify( p.problems ) );
	} catch ( e ) {
		stopped = `propose: ${ String( e.message ) }`;
	}
	const proposeMs = Date.now() - t;
	const problems = readJson( `${ outFile }.propose`, [] );
	fs.rmSync( `${ outFile }.propose`, { force: true } );
	const reach = surfaceReach( { key: surface, entry, skel: intake.skeletons?.[ entry.intakeSurface ], rows: readJson( path.join( build, 'page-map.json' ), [] ), withContent: true, routing: intake.routing ?? null } );
	const served = await serveDraft( assertDraftPage( path.join( dir, 'sites', client, 'handoff' ), entry.draftIndex ), { index: entry.draftIndex } );
	const stamp = new Date().toISOString().slice( 0, 19 ).replace( /:/g, '-' );
	const out = path.join( build, 'qa', 'fill', surface, stamp );
	const reads = [];
	const allow = [ ...allowed ];
	for ( ;; ) {
		try {
			await fillSurface( {
				client, surface, skeleton: path.join( build, 'skeleton', `${ surface }.skeleton.json` ), draftUrl: `${ served.url }${ reach.hash }`, draftIndex: entry.draftIndex, liveUrl: 'http://127.0.0.1/', external: true, site, out, repo: dir, allowMissingPaint: allow,
				log: ( m ) => /read fresh|reused the read/.test( m ) && reads.push( String( m ).slice( 0, 160 ) ),
			} );
		} catch ( e ) {
			const named = /--allow-missing-paint (\S+) to resolve/.exec( String( e.message ) )?.[ 1 ]?.split( ',' ).filter( ( x ) => ! allow.includes( x ) ) ?? [];
			if ( named.length ) {
				allow.push( ...named );
				continue;
			}
			// Fill writes every output before it refuses a surface: what it wrote is compared, and its refusal is a problem line.
			if ( ! fs.existsSync( path.join( out, 'filled.tree.json' ) ) ) {
				throw e;
			}
			stopped = [ stopped, `Fill: ${ String( e.message ) }` ].filter( Boolean ).join( ' | ' );
		}
		break;
	}
	await served.close();
	const values = fillValues( {
		tree: readJson( path.join( out, 'filled.tree.json' ) ), report: readJson( path.join( out, 'fill-report.json' ), {} ), origin: readJson( path.join( build, `${ surface }.origin.json` ), {} ),
		siteOptions: readJson( path.join( out, 'site-options.json' ) ), stopped,
	} );
	problems.forEach( ( line ) => values.problems.push( [ 'propose', '', '', String( line ) ] ) );
	fs.writeFileSync( `${ outFile }.tmp`, JSON.stringify( { ok: true, ms: Date.now() - t, proposeMs, reads, allowed: allow, values } ) );
}

try {
	await ( 'looks' === mode ? looks() : fill() );
	process.exit( 0 );
} catch ( e ) {
	console.error( e.stack || e );
	process.exit( 1 );
}
