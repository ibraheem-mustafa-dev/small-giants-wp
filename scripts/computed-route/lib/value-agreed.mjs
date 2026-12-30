// What a change to a client's agreed differences (sites/<client>/build/qa/divergences.json) excuses: every difference the clone's own last comparison
// saved, judged again with the entries before the change and with those after it (scripts/parity/lib/divergences.mjs::judgeDivergence, the walker's own rule).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { judgeDivergence } from '../../parity/lib/divergences.mjs';

// The walker's own tolerances (compare-state's defaults).
const TOL = { px: PX_TOL, box: 2 };
const byEntry = ( accepted ) => /^\S+ \((value |[\w-]+\):)/.test( String( accepted ) );

// The saved differences of one client's walks, one row each: { surface, state, width, kind, key, ref, block, path, part, owners, pseudo, draft, live, id }.
// A row the walker accepts for a reason of its own is left out: no entry decides it. out: the folder of `<surface>/report.json`.
export function savedRows( out ) {
	const rows = [];
	for ( const surface of fs.existsSync( out ) ? fs.readdirSync( out ).sort() : [] ) {
		const file = path.join( out, surface, 'report.json' );
		for ( const run of fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).runs : [] ) {
			for ( const d of Object.values( run.pairs || {} ).flatMap( ( p ) => p.diffs || [] ) ) {
				if ( ! d.accepted || byEntry( d.accepted ) ) {
					rows.push( { surface, state: run.state, width: run.width, ...Object.fromEntries( [ 'kind', 'key', 'ref', 'block', 'path', 'part', 'owners', 'pseudo', 'draft', 'live' ].filter( ( k ) => undefined !== d[ k ] ).map( ( k ) => [ k, d[ k ] ] ) ) } );
				}
			}
		}
	}
	return rows;
}

// One side's entries for one client: the committed ones, and Fill's own (`by: 'fill'`), which each Fill writes afresh: the record of a surface it was run
// on, else the frozen ones. Fill numbers its entries by run, so theirs are known by what they say. records: { '<client>/<surface>': { agreed } }.
export function entriesOf( { committed, frozen, client, records = {} } ) {
	const byFill = ( e ) => 'fill' === e.by;
	const own = [ ...new Set( [ ...frozen.filter( byFill ).map( ( e ) => e.scope ), ...Object.keys( records ).filter( ( k ) => k.startsWith( `${ client }/` ) ).map( ( k ) => k.slice( client.length + 1 ) ) ] ) ].flatMap( ( s ) => records[ `${ client }/${ s }` ]?.agreed ?? frozen.filter( ( e ) => byFill( e ) && s === e.scope ) );
	return [ ...committed.filter( ( e ) => ! byFill( e ) ), ...own.map( ( { id, decided, ...e } ) => ( { ...e, id: `fill:${ e.scope }:${ createHash( 'sha256' ).update( JSON.stringify( e ) ).digest( 'hex' ).slice( 0, 8 ) }` } ) ) ];
}

// The place of an entry that names no page: no intent can name it, so such an entry is always put to a person.
export const EVERY = 'every surface';
const held = ( entries, row ) => {
	const { surface, state, width, ...diff } = row;
	const mine = entries.filter( ( e ) => ! e.surfaces || e.surfaces.includes( surface ) );
	return judgeDivergence( mine, { state, width }, diff, TOL.px, TOL.box ) ? { id: diff.decided.id, reason: mine.find( ( e ) => e.id === diff.decided.id ).reason } : null;
};

// rows: savedRows(); before, after: the entries of each side; tplOf( surface, ref ): the draft finder of a ref.
// Returns { changes: { <surface>: [ kind 'agreed' changes ] }, entries: [ { id, what, surfaces, rows, pages, examples } ] } for every entry added, removed or altered.
export function agreedChanges( { rows, before, after, tplOf = ( s, r ) => r } ) {
	const said = ( list ) => new Map( list.map( ( e ) => [ e.id, JSON.stringify( e ) ] ) );
	const [ was, is ] = [ said( before ), said( after ) ];
	const altered = [ ...new Set( [ ...was.keys(), ...is.keys() ] ) ].filter( ( id ) => was.get( id ) !== is.get( id ) );
	if ( ! altered.length ) {
		return { changes: {}, entries: [] };
	}
	const groups = new Map();
	const count = new Map( altered.map( ( id ) => [ id, [] ] ) );
	for ( const row of rows ) {
		const [ b, a ] = [ held( before, row ), held( after, row ) ];
		for ( const x of [ a, b ] ) {
			x && count.get( x.id )?.push( row );
		}
		if ( Boolean( b ) === Boolean( a ) ) {
			continue;
		}
		const key = JSON.stringify( [ row.surface, row.ref, row.block, row.path, row.part, row.pseudo, row.key, row.state, b?.id, a?.id ] );
		groups.has( key ) || groups.set( key, { row, b, a, widths: new Set() } );
		groups.get( key ).widths.add( row.width );
	}
	const changes = {};
	for ( const { row, b, a, widths } of groups.values() ) {
		( changes[ row.surface ] ??= [] ).push( {
			kind: 'agreed', node: tplOf( row.surface, row.ref ), block: String( row.block ?? '' ).replace( /^sgs-/, 'sgs/' ), path: `agreed ${ row.key }`, setting: row.key, state: row.state, tier: null, widths: [ ...widths ].sort( ( x, y ) => x - y ),
			before: b ? `agreed by ${ b.id }` : null, after: a ? `agreed by ${ a.id }` : null, reason: `${ row.path ? `${ row.path }: ` : '' }draft ${ row.draft }, clone ${ row.live }; ${ ( a ?? b ).reason }`, wasReason: b?.reason ?? null,
		} );
	}
	const entries = altered.map( ( id ) => {
		const mine = count.get( id );
		const e = after.find( ( x ) => x.id === id ) ?? before.find( ( x ) => x.id === id );
		return {
			id, what: ! was.has( id ) ? 'added' : is.has( id ) ? 'altered' : 'removed', covers: `${ e.node } ${ e.property }, ${ e.surfaces ? e.surfaces.join( ', ' ) : 'EVERY surface' }`,
			rows: new Set( mine ).size, pages: [ ...new Set( mine.map( ( r ) => r.surface ) ) ], examples: [ ...new Set( mine.map( ( r ) => `${ r.key } ${ r.draft } -> ${ r.live }` ) ) ].slice( 0, 4 ),
		};
	} );
	// A committed entry that decides none of the saved differences still changes what the next clone excuses: a change on every page it covers. (Fill's own are values of the page.)
	const flipped = new Set( [ ...groups.values() ].flatMap( ( { a, b } ) => [ a?.id, b?.id ] ) );
	for ( const e of altered.filter( ( id ) => ! id.startsWith( 'fill:' ) && ! flipped.has( id ) ).map( ( id ) => ( { id, old: before.find( ( x ) => id === x.id ), now: after.find( ( x ) => id === x.id ) } ) ) ) {
		const { node, block, part, property, state, widths = [], surfaces, reason } = e.now ?? e.old;
		const ref = /^cr-ref-([\w-]+)-\d+$/.exec( node );
		for ( const surface of surfaces ?? [ ref ? ref[ 1 ] : EVERY ] ) {
			( changes[ surface ] ??= [] ).push( {
				kind: 'agreed', node: ref ? tplOf( ref[ 1 ], node ) : node, block: block ?? ( node.includes( '/' ) ? node : 'any block' ), path: `agreed ${ property }`, setting: property, state: '*' === state ? null : state, tier: null, widths,
				before: e.old ? `agreed by ${ e.id }` : null, after: e.now ? `agreed by ${ e.id }${ e.old ? ', altered' : '' }` : null, reason: `${ part ? `part ${ part }; ` : '' }${ reason }; ${ count.get( e.id ).length } saved difference(s) match it`, wasReason: e.old?.reason ?? null,
			} );
		}
	}
	return { changes, entries };
}
