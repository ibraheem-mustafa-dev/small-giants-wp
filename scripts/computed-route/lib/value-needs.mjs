// What a change touches that the check before a clone (tools/value-check.mjs) cannot see by comparing what Fill writes: the later stages' own code, how a
// draft is read, the site's foundation, block and theme code, the framework database and the clone records. Each comes back as a need with its files and
// the check that settles it, and a run with a need left is NOT JUDGED, never a pass.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha } from './foundation-plan.mjs';
import { readerCode } from './fill-read-reach.mjs';
import { git, ROOTS } from './value-run.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const ROUTE_IN = 'scripts/computed-route';
// Each stage's commands. Fill's own code is judged by its values, so it is no stage here. The walker belongs to Apply, which works from its report; the
// foundation's are the ones its plan starts (lib/foundation-plan.mjs), its site build aside. stageCode() adds `fill`, told apart only so that no file it runs reads as idle.
const STAGES = {
	foundation: [ 'build-foundation.mjs', 'handoff-check.mjs', 'manifest.mjs', 'media-upload.mjs', 'shop-fixtures.mjs' ],
	reread: [ 'intake.mjs' ],
	build: [ 'site-run.mjs', 'site-build.mjs', 'toast-read.mjs' ],
	solve: [ 'solve.mjs' ],
	apply: [ 'apply.mjs', '../parity/draft-live-walk.mjs' ],
};
export const PAGE_STAGES = [ 'build', 'solve', 'apply' ];
const isTest = ( f ) => /(^|\/)(tests?|__tests__|fixtures)\//.test( f );

// The code each stage runs on one side: { <stage>: { '<file> <declaration>': hash } }, the imports followed from each command; kept in the side's folder,
// since a side's files never change.
export function stageCode( side ) {
	const saved = path.join( side.dir, `STAGES-${ sha( [ 'lib/value-needs.mjs', 'lib/fill-read-reach.mjs' ].map( ( f ) => fs.readFileSync( path.join( ROUTE, f ), 'utf8' ) ).join( '\n' ) ).slice( 0, 8 ) }.json` );
	if ( ! fs.existsSync( saved ) ) {
		const route = path.join( side.dir, ROUTE_IN );
		fs.writeFileSync( saved, JSON.stringify( Object.fromEntries( Object.entries( STAGES ).map( ( [ stage, files ] ) => [ stage, readerCode( files.filter( ( f ) => fs.existsSync( path.join( route, f ) ) ).map( ( f ) => [ f, '*' ] ), { route, parts: true } ).parts ] ).concat( [ [ 'fill', readerCode( ROOTS, { route, parts: true } ).parts ] ] ) ) ) );
	}
	return JSON.parse( fs.readFileSync( saved, 'utf8' ) );
}

// The code files of a side whose text writes the name of `file` (an import, a command started by name, a table read by name).
const named = new Map();
export function namedIn( side, file ) {
	if ( ! named.has( side.dir ) ) {
		const all = new Map();
		for ( const f of Object.keys( side.files ).filter( ( x ) => /^(scripts|plugins\/sgs-blocks\/scripts)\/.*\.(mjs|js|cjs|py|sh)$/.test( x ) && ! isTest( x ) ) ) {
			for ( const m of new Set( [ ...fs.readFileSync( path.join( side.dir, f ), 'utf8' ).matchAll( /['"`/ ]([\w-]+(?:\.[\w-]+)*\.(?:mjs|js|py|sh|php|json|css|cjs))['"`]/g ) ].map( ( x ) => x[ 1 ] ) ) ) {
				all.set( m, [ ...( all.get( m ) ?? [] ), f ] );
			}
		}
		named.set( side.dir, all );
	}
	return ( named.get( side.dir ).get( path.posix.basename( file ) ) ?? [] ).filter( ( f ) => f !== file );
}

const fileOf = ( part ) => part.slice( 0, part.indexOf( ' ' ) );
// Which stages a changed file acts in: { <file>: [ stages ] }. A module counts where a declaration the stage runs differs. A file no stage imports (a table,
// a command started by name) counts in the stages that run a file naming it, followed upwards. namers( file ): the files that name it on either side.
export function stagesTouched( changed, before, after, namers = () => [] ) {
	const stages = Object.keys( after );
	const files = {};
	const moved = {};
	for ( const s of stages ) {
		const parts = [ ...new Set( [ ...Object.keys( before[ s ] ), ...Object.keys( after[ s ] ) ] ) ];
		files[ s ] = new Set( parts.map( fileOf ) );
		moved[ s ] = new Set( parts.filter( ( p ) => before[ s ][ p ] !== after[ s ][ p ] ).map( fileOf ) );
	}
	return Object.fromEntries( changed.map( ( f ) => {
		if ( stages.some( ( s ) => files[ s ].has( f ) ) ) {
			return [ f, stages.filter( ( s ) => moved[ s ].has( f ) ) ];
		}
		const seen = new Set( [ f ] );
		const found = new Set();
		for ( const at of seen ) {
			const mine = at === f ? [] : stages.filter( ( s ) => files[ s ].has( at ) );
			mine.forEach( ( s ) => found.add( s ) );
			mine.length || namers( at ).forEach( ( x ) => seen.add( x ) );
		}
		return [ f, stages.filter( ( s ) => found.has( s ) ) ];
	} ) );
}

const REGISTER = /^sites\/([^/]+)\/build\/qa\/divergences\.json$/;
// The committed files under the clients' folders that differ: { records: [ files ], registers: [ clients ] }.
export function changedRecords( { repo, before, after, clients } ) {
	const dirs = clients.map( ( c ) => `sites/${ c }` );
	const list = git( repo, [ 'diff', '--name-only', '-z', before, ...( after ? [ after ] : [] ), '--', ...dirs ] ).split( '\0' );
	after || list.push( ...git( repo, [ 'ls-files', '-o', '--exclude-standard', '-z', '--', ...dirs ] ).split( '\0' ) );
	const files = [ ...new Set( list.filter( ( f ) => f && ! f.endsWith( '.md' ) ) ) ].sort();
	return { records: files.filter( ( f ) => ! REGISTER.test( f ) ), registers: files.map( ( f ) => REGISTER.exec( f )?.[ 1 ] ).filter( Boolean ) };
}
export function registerAt( { repo, ref, client } ) {
	const file = `sites/${ client }/build/qa/divergences.json`;
	if ( null === ref ) {
		return fs.existsSync( path.join( repo, file ) ) ? JSON.parse( fs.readFileSync( path.join( repo, file ), 'utf8' ) ) : [];
	}
	return git( repo, [ 'ls-tree', '--name-only', ref, '--', file ] ).trim() ? JSON.parse( git( repo, [ 'show', `${ ref }:${ file }` ] ) ) : [];
}

const PAGES = 'the pages step: these stages run again on a copy site before and after the change and the pages compared; hand its answer back with --pages <file>';
// The needs of a change, and the changed files nothing in a clone runs: { needs: [ { kind, what, files, check, stages? } ], idle: [ files ] }.
//   changed   the code files that differ     touched   stagesTouched() of those under scripts/
//   records   changedRecords().records       settled   { reread, database } whose own side runs settle them, pages: the pages step's answer
export function needsOf( { changed, touched, records = [], settled = {}, before = null, after = null, surfaces = [] } ) {
	const needs = [];
	const add = ( kind, what, files, check, more = {} ) => files.length && needs.push( { kind, what, files, check, ...more } );
	const inStage = ( list ) => Object.keys( touched ).filter( ( f ) => touched[ f ].some( ( s ) => list.includes( s ) ) );
	const stages = PAGE_STAGES.filter( ( s ) => inStage( [ s ] ).length );
	const left = pagesFault( { answer: settled.pages, stages, before, after, surfaces } );
	stages.length && left && add( 'pages', `code the later stages run (${ stages.join( ', ' ) })`, inStage( PAGE_STAGES ), settled.pages ? `${ PAGES }. The answer given does not settle it: ${ left }` : PAGES, { stages } );
	settled.reread || add( 'reread', 'code that reads a draft', inStage( [ 'reread' ] ), 'this check again with --reread: each side then reads every draft with its own intake' );
	const plugin = changed.filter( ( f ) => /^plugins\/sgs-blocks\//.test( f ) && ! isTest( f ) );
	const drawn = plugin.filter( ( f ) => ! /^plugins\/sgs-blocks\/scripts\//.test( f ) ).concat( changed.filter( ( f ) => /^theme\//.test( f ) && ! isTest( f ) ) );
	const seeded = plugin.filter( ( f ) => /^plugins\/sgs-blocks\/(src\/|includes\/|scripts\/(dbschema\/|behavioural-analyser\/|sgs-update))/.test( f ) );
	settled.database || add( 'database', 'files the framework database is seeded from', seeded, 'copy the database, seed the copy from the changed code (sgs-update-v2.py --db <copy>), then this check again with --db-after <copy>' );
	add( 'render', 'what a block or the theme draws', drawn, 'scripts/render-scope/render-scope.py for the pages it can reach, then scripts/render-check/render-check.py before and after on them' );
	add( 'records', 'the site\'s foundation, built before any page (tokens, catalogue, looks)', [ ...new Set( [ ...inStage( [ 'foundation' ] ), ...plugin.filter( ( f ) => /^plugins\/sgs-blocks\/scripts\/(theme-extractor|site-look)\//.test( f ) ) ] ) ], 'rebuild the foundation with build-foundation.mjs --force <step>, then --freeze from that checkout' );
	add( 'records', 'clone records or drafts under sites/', records, 'both sides read the frozen records: --freeze from a checkout that holds the new ones and compare the two stores' );
	const told = new Set( needs.flatMap( ( n ) => n.files ) );
	return { needs, stages, idle: changed.filter( ( f ) => ! told.has( f ) && ! touched[ f ]?.length && ! isTest( f ) ) };
}

// Why a pages step's answer does not settle this change, or null when it does. answer: { format, before, after, stages, surfaces: [ { client, surface, ok, differences, error } ] }.
export function pagesFault( { answer, stages, before, after, surfaces } ) {
	if ( ! answer ) {
		return 'none given';
	}
	if ( 1 !== answer.format || answer.before !== before || answer.after !== after ) {
		return 'it is of another change (its code ids are not this run\'s)';
	}
	const missing = stages.filter( ( s ) => ! answer.stages?.includes( s ) );
	if ( missing.length ) {
		return `it did not run ${ missing.join( ', ' ) }`;
	}
	const ran = answer.surfaces ?? [];
	const absent = surfaces.filter( ( k ) => ! ran.some( ( s ) => k === `${ s.client }/${ s.surface }` ) );
	const bad = ran.filter( ( s ) => ! s.ok || s.error );
	return ! ran.length ? 'it compared no page' : absent.length ? `it left out ${ absent.join( ', ' ) }` : bad.length ? `${ bad.map( ( s ) => `${ s.client }/${ s.surface }: ${ s.error ?? 'not ok' }` ).join( '; ' ) }` : null;
}
