// The space between the rows of a list whose links the draft lays out beside their heading, with no element of their own round them
// (Spec 48 FR-48-8; a shop's footer columns). The list block's draft element is then its first link (lib/skeleton-write-units.mjs::
// buildList with no host), so nothing reads the gap of the box the links sit in: the heading takes it as the space below itself and the
// rows touched. The list's own gap setting takes that box's row gap, per device. Solve and the walker compare the list with that first
// link, whose own gap is none, so the value is named in the divergence ledger, or Solve would set it back to 0.
import { WIDTHS, commit, reresolve } from './fill-regap.mjs';
import { nextId } from './ledger.mjs';

export const HOW = 'list-gap';

// Whether a node is a list standing on its own first item: its root and a part of its first item are read at one draft element.
export const onFirstItem = ( rec ) => {
	const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const key = root && JSON.stringify( root.finder );
	return !! root && rec.targets.some( ( t ) => t !== root && /__item[\w-]*:nth-of-type\(1\)/.test( t.slot ?? '' ) && JSON.stringify( t.finder ) === key );
};

// The row gap of the box the first item sits in, per width, or null where that box is no column (or grid) or was not read.
function gapRound( { nodes, rec, reads } ) {
	const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const above = nodes.find( ( n ) => n.index === rec.parent )?.targets.filter( ( t ) => '' === ( t.slot ?? '' ) ) ?? [];
	const out = {};
	for ( const w of WIDTHS ) {
		const at = reads.widths?.[ w ];
		// `el` is an element's place in the page (the index at each level, joined by dots): the box is the item's own parent.
		const place = at?.[ root.id ]?.el;
		const box = above.map( ( t ) => at?.[ t.id ] ).find( ( b ) => undefined !== b?.el && place?.startsWith( `${ b.el }.` ) && ! place.slice( b.el.length + 1 ).includes( '.' ) );
		const s = box?.styles ?? {};
		const column = /^(inline-)?grid$/.test( s.display ?? '' ) || ( /^(inline-)?flex$/.test( s.display ?? '' ) && /^column/.test( s[ 'flex-direction' ] ?? '' ) );
		if ( ! column ) {
			return null;
		}
		out[ w ] = /px$/.test( s[ 'row-gap' ] ?? '' ) ? s[ 'row-gap' ] : '0px';
	}
	return out;
}

// The walk widths each read width stands for (the walker also reads 1920, which no tier sets apart from 1440).
const WALKED = { 375: [ 375 ], 768: [ 768 ], 1440: [ 1440, 1920 ] };

// The ledger's entries for one list: its gap and row gap at each value it holds.
function ledgerRows( { node, draft, scope, entries, date } ) {
	const rows = [];
	const values = [ ...new Set( WIDTHS.map( ( w ) => draft[ w ] ) ) ];
	for ( const property of [ 'row-gap', 'gap' ] ) {
		for ( const value of values ) {
			const widths = values.length > 1 ? { widths: WIDTHS.filter( ( w ) => draft[ w ] === value ).flatMap( ( w ) => WALKED[ w ] ).sort( ( a, b ) => a - b ) } : {};
			const same = ( e ) => e.scope === scope && e.node === node && '' === e.path && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( widths.widths );
			if ( ! entries.some( same ) ) {
				rows.push( { id: nextId( [ ...entries, ...rows ] ), scope, node, path: '', state: '*', property, ...widths, expected: { value }, reason: 'the list stands on its first link, which has no gap; its rows take the gap of the draft\'s column round them', decided: `${ date } FR-48-8` } );
			}
		}
	}
	return rows;
}

// scope: the surface; entries: the divergence ledger's; date. Returns { writes, notes, ledger }.
export function listGapWrites( { nodes, flat, refOf, reads, db, calFor, snapshot = null, resolver, scope, entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], ledger: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		if ( ! ( node.attributes?.items?.length > 1 ) || ! onFirstItem( rec ) ) {
			continue;
		}
		const draft = gapRound( { nodes, rec, reads } );
		if ( ! draft || Object.values( draft ).every( ( v ) => 0 === parseFloat( v ) ) ) {
			continue;
		}
		const target = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
		const res = reresolve( { rec, node, target, slot: '', prop: 'row-gap', draft, ctx: { reads, db, calFor, snapshot }, ...( resolver ? { resolver } : {} ) } );
		if ( 'written' === res.status && commit( out, { rec, node, row: { node: refOf( node ), slot: '' }, prop: 'row-gap', res, how: HOW } ) ) {
			out.ledger.push( ...ledgerRows( { node: refOf( node ), draft, scope, entries: [ ...entries, ...out.ledger ], date } ) );
			out.notes.push( `${ refOf( node ) } ${ rec.name }: its rows sit in the draft's column beside their heading, so the list takes that column's ${ draft[ 1440 ] } row gap` );
		} else if ( 'written' !== res.status && 'equal' !== res.status ) {
			out.notes.push( `${ refOf( node ) } ${ rec.name }: the ${ draft[ 1440 ] } gap between its rows has no setting (${ res.detail ?? res.gap ?? res.status })` );
		}
	}
	return out;
}
