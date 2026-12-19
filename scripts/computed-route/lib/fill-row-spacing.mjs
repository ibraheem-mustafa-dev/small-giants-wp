// The space between a header row the block draws and the box it heads (Spec 48 FR-48-8; a pinned timeline's counter row and its
// track). The draft puts the distance on the box's own top margin, and the skeleton reads that box as the block's root and as its
// list at once, so the generic resolver wrote the distance on the root, above the whole block, and read the row's own bottom margin
// (0) into the setting that holds the distance between the row and the box. This pass, made on the draft reads before Fill resolves
// anything (fill.mjs, beside foldSpaceAfter), finds a part of the block whose draft element is the sibling drawn straight before
// the block's own element and whose calibrated setting paints `margin-bottom`, and at each width where both are drawn it reads the
// rendered distance between the two boxes as the row's bottom margin and the box's top margin as 0. The generic resolver then writes
// the row's own setting. Solve and the walker compare each element with its own draft element, so the values Fill deliberately
// writes that differ from them are named in the divergence ledger (the box's top margin 0 and the row's bottom margin).
// Mutates `reads`; returns { lines, ledger }.
import { candidates } from './db.mjs';
import { LOOSE } from './resolve.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { nextId } from './ledger.mjs';

export const HOW = 'row-spacing';

const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};
const round2 = ( n ) => Math.round( n * 100 ) / 100;
const drawn = ( s ) => !! s && ! s.missing && false !== s.inFlow && !! ( s.layoutRect || s.rect );
const boxOf = ( s ) => s.layoutRect || s.rect;
// The walk widths each read width stands for (the walker also reads 1920, which no tier sets apart from 1440).
const WALKED = { 1440: [ 1440, 1920 ] };

// Whether the element at place `a` is the sibling drawn straight before the one at place `b` (a place is the index at each level,
// joined by dots).
export function straightBefore( a, b ) {
	if ( 'string' !== typeof a || 'string' !== typeof b ) {
		return false;
	}
	const x = a.split( '.' );
	const y = b.split( '.' );
	return x.length === y.length && x.slice( 0, -1 ).join( '.' ) === y.slice( 0, -1 ).join( '.' ) && Number( y[ y.length - 1 ] ) - Number( x[ x.length - 1 ] ) === 1;
}

// The distance between a row's box and the box straight after it at one width, or null when either is not drawn in the flow, the
// box adds no top margin, or the distance is no more than the row's own bottom margin.
export function rowSpaceAt( row, box ) {
	if ( ! drawn( row ) || ! drawn( box ) || px( box.styles?.[ 'margin-top' ] ) <= PX_TOL ) {
		return null;
	}
	const a = boxOf( row );
	const gap = round2( boxOf( box ).y - ( a.y + a.h ) );
	return gap > px( row.styles?.[ 'margin-bottom' ] ) + PX_TOL ? gap : null;
}

// The part targets of a node whose calibrated setting paints margin-bottom: [ target ] (not the root, no state).
function rowTargets( { rec, db, cal } ) {
	const attrs = candidates( db, rec.name, 'margin-bottom' ).map( ( r ) => r.attr_name );
	const slots = attrs.flatMap( ( a ) => {
		const c = cal?.settings?.[ a ];
		return c ? ( c.slots || ( undefined !== c.slot ? [ c.slot ] : [] ) ) : [];
	} ).filter( ( s ) => 'string' === typeof s && '' !== s );
	return rec.targets.filter( ( t ) => ! t.state && '' !== ( t.slot ?? '' ) && slots.some( ( s ) => LOOSE( s ) === LOOSE( t.slot ) ) );
}

function ledgerRows( { node, path, property, value, widths, scope, entries, date } ) {
	const stated = [ ...new Set( widths.flatMap( ( w ) => WALKED[ w ] ?? [ w ] ) ) ].sort( ( a, b ) => a - b );
	const same = ( e ) => e.scope === scope && e.node === node && ( e.path ?? '' ) === path && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( stated );
	return entries.some( same ) ? [] : [ { id: nextId( entries ), scope, node, path, state: '*', property, widths: stated, expected: { value }, reason: 'the draft puts the space between the block\'s header row and its box on the box\'s own top margin; the block holds it as the row\'s bottom margin', decided: `${ date } FR-48-8` } ];
}

// db: the framework DB; calFor( block, rec ): the node's calibration; refOf( flatNode ): the node's ref; flat: the node list;
// scope: the surface; entries: the divergence ledger's; date. Returns { lines, ledger }.
export function foldRowSpacing( { reads, nodes, flat, refOf, db, calFor, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { lines: [], ledger: [] };
	for ( const rec of nodes ) {
		const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
		let cal = null;
		try {
			cal = root ? calFor( rec.name, rec ) : null;
		} catch {
			cal = null;
		}
		if ( ! root || ! cal ) {
			continue;
		}
		for ( const row of rowTargets( { rec, db, cal } ) ) {
			const folded = [];
			for ( const w of Object.keys( reads?.widths || {} ).map( Number ) ) {
				const at = reads.widths[ w ];
				const own = at?.[ row.id ];
				const box = at?.[ root.id ];
				if ( ! straightBefore( own?.el, box?.el ) ) {
					continue;
				}
				const gap = rowSpaceAt( own, box );
				if ( null === gap ) {
					continue;
				}
				own.styles[ 'margin-bottom' ] = `${ gap }px`;
				box.styles[ 'margin-top' ] = '0px';
				const declared = reads.declared?.[ w ];
				declared?.[ row.id ] && ( declared[ row.id ][ 'margin-bottom' ] = `${ gap }px` );
				declared?.[ root.id ] && ( declared[ root.id ][ 'margin-top' ] = '0px' );
				folded.push( { w, gap } );
			}
			if ( ! folded.length ) {
				continue;
			}
			// The 16px sweep holds no distance between two boxes: both margins have no sweep where they were folded.
			reads.sweep?.[ row.id ] && delete reads.sweep[ row.id ][ 'margin-bottom' ];
			reads.sweep?.[ root.id ] && delete reads.sweep[ root.id ][ 'margin-top' ];
			const node = refOf( flat[ rec.index ] );
			for ( const gap of [ ...new Set( folded.map( ( f ) => f.gap ) ) ] ) {
				const widths = folded.filter( ( f ) => f.gap === gap ).map( ( f ) => f.w );
				const taken = [ ...entries, ...out.ledger ];
				out.ledger.push( ...ledgerRows( { node, path: '', property: 'margin-top', value: '0px', widths, scope, entries: taken, date } ) );
				out.ledger.push( ...ledgerRows( { node, path: row.slot, property: 'margin-bottom', value: `${ gap }px`, widths, scope, entries: [ ...entries, ...out.ledger ], date } ) );
			}
			out.lines.push( `node ${ rec.index } ${ rec.name }: the space between ${ row.slot } and the box after it is read as ${ row.slot }'s margin-bottom at ${ folded.map( ( f ) => `${ f.w }: ${ f.gap }px` ).join( ', ' ) }` );
		}
	}
	return out;
}
