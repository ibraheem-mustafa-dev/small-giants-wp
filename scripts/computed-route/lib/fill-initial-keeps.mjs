// A CSS initial value never removes a declared size (Spec 48 FR-48-8). Fill judges one slot and one property at a time, so
// a write of `auto` or `none` read from one element can undo a size the same setting holds elsewhere, or a floor the block
// draws the box with. Such a write is taken back, and recorded as settled `initial-kept`, where:
//   - the setting also paints another slot of the node that was settled as already showing a declared value of the same
//     property (a tile's square held on the item while the picture inside it reads `auto`); or
//   - it is a `min-height` and the draft's box is at least as tall as the block's default floor at every width written
//     (a 48px arrow button: `min-height: auto` would let it shrink to its one line).
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { initialOf } from './css-families.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { snapsOf } from './fill-resolve-state.mjs';
import { LOOSE } from './resolve.mjs';
import { refOf } from './tree.mjs';

const WIDTH_OF = { desktop: '1440', tablet: '768', mobile: '375' };
const json = ( v ) => JSON.stringify( v );
const isInitial = ( prop, value ) => {
	const initial = initialOf( prop );
	const values = value && 'object' === typeof value ? Object.values( value ) : [ value ];
	// A gap's `normal` computes to 0 between a box's items, so a read of 0px is its initial value too.
	const gap = /(^|-)gap$/.test( prop );
	return !! initial && values.length > 0 && values.every( ( v ) => String( v ).trim() === initial || ( gap && '0px' === String( v ).trim() ) );
};

// The settled row showing that the written setting already holds a declared value of the property on another slot, or null.
function heldElsewhere( st, cal, w ) {
	const slots = ( cal?.settings?.[ w.attr ]?.slots || [] ).map( LOOSE );
	return ( st.out.settled ?? [] ).find( ( r ) => r.node === w.node && r.property === w.prop && 'equal' === r.reason && ! r.state
		&& LOOSE( r.slot ?? '' ) !== LOOSE( w.slot ?? '' ) && slots.includes( LOOSE( r.slot ?? '' ) ) && ! isInitial( w.prop, String( r.value ) ) ) ?? null;
}

// The block's default min-height the written value would remove, where the draft's box is at least that tall at every width
// written; null otherwise.
function floorKept( st, rec, cal, w ) {
	if ( 'min-height' !== w.prop ) {
		return null;
	}
	const target = rec.targets.find( ( t ) => ( t.slot ?? '' ) === ( w.slot ?? '' ) );
	const snaps = target ? snapsOf( st, target.id ) : {};
	const widths = w.widths?.length ? w.widths : Object.keys( w.after || {} ).map( ( tier ) => WIDTH_OF[ tier ] );
	const floors = widths.map( ( width ) => {
		const floor = parseFloat( defaultPaint( cal, w.slot ?? '', Number( width ), 'min-height' ) );
		return floor > 0 && snaps[ width ]?.rect?.h >= floor - PX_TOL ? floor : null;
	} );
	return floors.length && floors.every( ( f ) => null !== f ) ? Math.max( ...floors ) : null;
}

// Takes back each such write from the tree and st.out.writes. Returns the number taken back.
export function initialKeeps( st ) {
	let undone = 0;
	for ( const rec of st.nodes ) {
		const ref = refOf( st.flat[ rec.index ] );
		const rows = st.out.writes.filter( ( w ) => w.node === ref && ! w.state && isInitial( w.prop, w.after ) );
		for ( const w of rows ) {
			const cal = st.calFor( rec.name, rec );
			const held = heldElsewhere( st, cal, w );
			const floor = held ? null : floorKept( st, rec, cal, w );
			// A setting another write also fills keeps what that write put in it.
			if ( ( ! held && null === floor ) || st.out.writes.some( ( x ) => x !== w && x.node === ref && x.attr === w.attr ) ) {
				continue;
			}
			const node = st.flat[ rec.index ];
			if ( null === w.before || undefined === w.before ) {
				delete node.attributes[ w.attr ];
			} else {
				node.attributes[ w.attr ] = structuredClone( w.before );
			}
			st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
			( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: w.slot ?? '', property: w.prop, value: json( w.after ), widths: w.widths, reason: 'initial-kept', detail: held
				? `${ w.attr } already shows the draft's ${ held.value } on "${ held.slot }", which ${ w.prop }: ${ initialOf( w.prop ) } would remove`
				: `the draft's box is at least the ${ floor }px the block holds it at, which ${ w.prop }: ${ initialOf( w.prop ) } would remove` } );
			undone++;
		}
	}
	return undone;
}
