// Joins the walk's computed values (parity/draft-live-walk.mjs, one report per surface) to what a visitor sees. A value that differs on a
// thing the page comparison already faults is that fault's proof; one that differs where nothing was seen to differ is a dropped value of
// its own, listed once per block, part and change; a box the walk measured elsewhere is only a knock-on measure, and is counted.
import { openIssueRows } from './site-run-rank.mjs';
import { PROPERTIES } from './after-clone-judge.mjs';

const plain = ( ref ) => String( ref ?? '' ).replace( /^cr-ref-/, '' );
const path = ( p ) => String( p ?? '' ).replace( /:nth-[a-z-]+\([^)]*\)/g, '' ).replace( /\s+/g, ' ' ).trim();
const RANKED = 4;
const LIST = /^(missing on the clone|not in the draft)$/;
// A size follows from what fills it, and a gap is set on one box and drawn between the things another lays out: the page comparison measures the
// space drawn between the things themselves, so where it saw no difference, another width, height or gap is only how it was reached.
const MEASURE = /^(width|height|inline-size|block-size|top|left|right|bottom|gap|row-gap|column-gap)$/;
const NONE = /^(|none|0|0s|0px|normal|auto|missing|ease|""|rgba\(0, 0, 0, 0\))$/;
const ORDER = [ 'dropped', 'changed', 'added' ];
const TIMED = /^(transition|animation)-/;
const once = ( v ) => [ ...new Set( String( v ?? '' ).split( /,\s*(?![^(]*\))/ ) ) ].join( ', ' );
// What became of the draft's value: dropped (the clone has none), added (the draft has none) or changed.
const became = ( d, c ) => ( NONE.test( once( d ) ) ? 'added' : NONE.test( once( c ) ) ? 'dropped' : 'changed' );

// `faults`: the list of after-clone-judge.mjs::oneEach (each gains `computed`); `walks`: { surface: report }.
// Returns { unseen: [ { change: 'dropped' | 'changed' | 'added', kind, key, block, path, draft, clone, count, surfaces, widths, states, ref } ], tied, measures, rows }.
export function joinWalk( faults, walks ) {
	const byRef = new Map();
	for ( const f of faults ) {
		for ( const ref of new Set( [ ...( f.refs ?? [ f.ref ] ), ...f.places.map( ( p ) => p.ref ) ].filter( Boolean ).map( plain ) ) ) {
			( byRef.get( ref ) ?? byRef.set( ref, [] ).get( ref ) ).push( f );
		}
	}
	const unseen = new Map();
	const count = { tied: 0, measures: 0, rows: 0 };
	for ( const [ surface, report ] of Object.entries( walks ) ) {
		for ( const r of openIssueRows( report ) ) {
			count.rows++;
			const refs = [ r.ref, ...( r.owners ?? [] ).map( ( o ) => o.ref ) ].filter( Boolean ).map( plain );
			const f = refs.flatMap( ( ref ) => byRef.get( ref ) ?? [] ).find( ( x ) => ( PROPERTIES[ x.what ] ?? [] ).includes( r.key ) || ( 'part' === r.kind && LIST.test( x.what ) ) );
			if ( f ) {
				count.tied++;
				const said = { kind: r.kind, key: r.key, draft: r.draft, clone: r.live, state: r.state, width: r.width, surface };
				const list = ( f.computed ??= [] );
				list.length < RANKED && ! list.some( ( c ) => c.key === said.key && c.clone === said.clone && c.draft === said.draft ) && list.push( said );
				continue;
			}
			// A list that says one time for each of more properties says the same thing, and a value nothing has on either side says none.
			if ( 'box' === r.kind || MEASURE.test( r.key ) || ( TIMED.test( r.key ) && once( r.draft ) === once( r.live ) ) || ( ! r.live && NONE.test( once( r.draft ) ) ) ) {
				count.measures++;
				continue;
			}
			const k = [ r.kind, r.key, r.block ?? '', path( r.path ), r.part ?? '', r.draft ?? '', r.live ?? '' ].join( '|' );
			const u = unseen.get( k ) ?? unseen.set( k, { change: 'presence' === r.kind ? ( 'missing' === r.live ? 'dropped' : 'added' ) : became( r.draft, r.live ), kind: r.kind, key: r.key, block: r.block ?? '', path: path( r.path ), part: r.part ?? '', draft: r.draft ?? '', clone: r.live ?? '', count: 0, area: 0, surfaces: [], widths: [], states: [], refs: [] } ).get( k );
			u.count++;
			u.area = Math.max( u.area, r.area || 0 );
			for ( const [ list, v ] of [ [ u.surfaces, surface ], [ u.widths, r.width ], [ u.states, r.state ], [ u.refs, plain( r.ref ) ] ] ) {
				v && ! list.includes( v ) && list.length < 60 && list.push( v );
			}
		}
	}
	return { unseen: [ ...unseen.values() ].sort( ( a, b ) => ORDER.indexOf( a.change ) - ORDER.indexOf( b.change ) || b.surfaces.length - a.surfaces.length || b.count - a.count || b.area - a.area ), ...count };
}
