// What matched the draft on an earlier clone and no longer does, from two folders visitor-compare.mjs saved. Each saved page holds
// only its differences, so a difference with no row in the earlier page is one that was not there: the detail matched.
import fs from 'fs';
import path from 'path';
import { DRAWN_PX } from './visitor-diff.mjs';

const pageOf = ( p ) => [ p.page, p.width, p.step ?? 1 ].join( ' ' );
const read = ( p ) => !! p && ! p.error && p.paired > 0;
// One difference of a part. A part with no words of its own is told from its neighbours by what the draft gives it.
const rowKey = ( r ) => [ r.kind, r.region, r.name, r.what, r.name ? '' : r.draft ].join( '|' );
const partKey = ( r ) => [ r.kind, r.region, r.name ].join( '|' );

// How far a row's clone value is from its draft value, over every number in it; null where they are not numbers in the same places.
export function distance( r ) {
	const nums = ( v ) => String( v ).match( /-?\d+(?:\.\d+)?/g )?.map( Number ) ?? [];
	const [ a, b ] = [ nums( r.draft ), nums( r.clone ) ];
	return a.length && a.length === b.length ? a.reduce( ( sum, v, i ) => sum + Math.abs( v - b[ i ] ), 0 ) : null;
}

// was, now: the pages of two comparisons. Returns { lost, further, unread }: rows of now that the earlier page did not have, rows
// it had whose clone value has moved away from the draft's, and the pages with no earlier reading to hold them against.
export function lostSince( was, now ) {
	const before = new Map( was.map( ( p ) => [ pageOf( p ), p ] ) );
	const out = { lost: [], further: [], unread: [] };
	for ( const p of now ) {
		const old = before.get( pageOf( p ) );
		if ( ! read( old ) || ! read( p ) ) {
			out.unread.push( pageOf( p ) );
			continue;
		}
		const rows = new Map();
		old.rows.forEach( ( r ) => rows.set( rowKey( r ), [ ...( rows.get( rowKey( r ) ) ?? [] ), r ] ) );
		// A named part the earlier clone did not have at all never matched.
		const absent = new Set( old.rows.filter( ( r ) => r.name && 'only in the draft' === r.what ).map( partKey ) );
		for ( const r of p.rows ) {
			const place = { page: p.page, width: p.width, step: p.step ?? 1 };
			const same = rows.get( rowKey( r ) );
			if ( ! same?.length ) {
				if ( ! r.name || ! absent.has( partKey( r ) ) ) {
					out.lost.push( { ...place, ...r } );
				}
				continue;
			}
			// Several parts can share a name: each earlier row answers for one of them.
			const o = same.shift();
			const [ from, to ] = [ distance( o ), distance( r ) ];
			if ( null !== from && null !== to && to - from > DRAWN_PX ) {
				out.further.push( { ...place, ...r, was: o.clone } );
			}
		}
	}
	return out;
}

// Every page a comparison saved in a folder.
export const savedPages = ( folder ) => fs.readdirSync( folder ).filter( ( f ) => f.endsWith( '.json' ) ).map( ( f ) => JSON.parse( fs.readFileSync( path.join( folder, f ), 'utf8' ) ) );
