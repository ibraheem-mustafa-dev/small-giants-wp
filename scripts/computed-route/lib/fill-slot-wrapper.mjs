// The look of an element round a slot's draft element, read at the slot (Spec 48 section 3.4, paint conservation).
//
// A block that draws its items paints each item's border on the item's link (`itemBorderWidth`, at the link), while the draft
// draws it on the element round the link (a row's `border-bottom: 1px` on the item div, the link inside it padded 16px): the
// item's box is the link's plus that border, so a clone that leaves the border out draws every row a pixel short. The skeleton
// names that element in the node's `draftSlotWrappers` ({ slot, ref, looks }, lib/skeleton-child-slots.mjs::childSlots), read as
// a target of its own (SLOT_WRAPPER_SLOT, lib/fill-skeleton.mjs). This pass, made on the draft reads before Fill resolves anything
// (fill.mjs, beside foldLinkRoot), gives the slot the element's properties of those looks (lib/skeleton-paint-conservation.mjs::
// lookOfProperty) at every width, in the 16px sweep and in the declared values, so the generic resolver writes them to the setting
// that paints them at the slot, and removes the element's reads and target. A slot that draws a look of its own (a border width
// at any width) keeps its own: the element's is then not the slot's to take. The slot's entry in `draftSlotWrappers` is marked
// `lifted` when it took a look, and the item-line writer (lib/fill-item-lines.mjs) then leaves that slot's border to the setting
// that paints it there: the item's box is the link's plus that border, which a line drawn flush inside the item would not add.
// Mutates `reads` and the records' targets; returns one line per slot folded.
import { SLOT_WRAPPER_SLOT } from './fill-skeleton.mjs';
import { lookOfProperty } from './skeleton-paint-conservation.mjs';

const WIDTH = /^border(?:-(?:top|right|bottom|left))?-width$/;
const nonZero = ( v ) => null != v && '' !== String( v ).trim() && ! /^0(?:px)?$/.test( String( v ).trim() );

// The targets of a node the item-line writer may read: those but a slot that took a look from the element round it (`lifted`).
export const targetsForItemLines = ( rec ) => rec.targets.filter( ( t ) => ! ( rec.node?.draftSlotWrappers || [] ).some( ( x ) => x.lifted && x.slot === t.slot ) );

export function foldSlotWrappers( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const list = Array.isArray( rec.node?.draftSlotWrappers ) ? rec.node.draftSlotWrappers : [];
		for ( const [ i, w ] of list.entries() ) {
			const wrapId = `${ rec.index }:${ SLOT_WRAPPER_SLOT }${ i }`;
			const slotId = `${ rec.index }:${ w.slot }`;
			if ( ! rec.targets.some( ( t ) => t.id === wrapId ) || ! rec.targets.some( ( t ) => t.id === slotId ) ) {
				continue;
			}
			const ours = ( p ) => w.looks.includes( lookOfProperty( p ) );
			const widths = Object.keys( reads?.widths || {} );
			// The slot's own border: any width it draws at any width of the slot's read.
			const own = widths.some( ( x ) => Object.entries( reads.widths[ x ]?.[ slotId ]?.styles || {} ).some( ( [ p, v ] ) => WIDTH.test( p ) && nonZero( v ) ) );
			const wrapped = widths.some( ( x ) => Object.entries( reads.widths[ x ]?.[ wrapId ]?.styles || {} ).some( ( [ p, v ] ) => ours( p ) && WIDTH.test( p ) && nonZero( v ) ) );
			const moved = new Set();
			const at = [];
			if ( wrapped && ! own ) {
				for ( const x of widths ) {
					const slot = reads.widths[ x ]?.[ slotId ]?.styles;
					const wrap = reads.widths[ x ]?.[ wrapId ]?.styles;
					if ( slot && wrap ) {
						Object.keys( slot ).filter( ours ).forEach( ( p ) => delete slot[ p ] );
						Object.keys( wrap ).filter( ours ).forEach( ( p ) => {
							slot[ p ] = wrap[ p ];
							moved.add( p );
						} );
						at.push( Number( x ) );
						w.lifted = true;
						const declared = reads.declared?.[ x ];
						if ( declared ) {
							const kept = Object.entries( declared[ slotId ] || {} ).filter( ( [ p ] ) => ! ours( p ) );
							const taken = Object.entries( declared[ wrapId ] || {} ).filter( ( [ p ] ) => ours( p ) );
							( kept.length || taken.length || declared[ slotId ] ) && ( declared[ slotId ] = Object.fromEntries( [ ...kept, ...taken ] ) );
						}
					}
				}
				const series = reads.sweep?.[ wrapId ];
				// A slot with no sweep of its own gets none made for it: one with only the border's series would read as a swept slot.
				if ( series && at.length && reads.sweep[ slotId ] ) {
					const slot = reads.sweep[ slotId ];
					Object.keys( slot ).filter( ours ).forEach( ( p ) => delete slot[ p ] );
					Object.keys( series ).filter( ours ).forEach( ( p ) => ( slot[ p ] = series[ p ] ) );
				}
			}
			for ( const x of widths ) {
				reads.widths[ x ] && delete reads.widths[ x ][ wrapId ];
				reads.declared?.[ x ] && delete reads.declared[ x ][ wrapId ];
			}
			reads.sweep && delete reads.sweep[ wrapId ];
			rec.targets = rec.targets.filter( ( t ) => t.id !== wrapId );
			lines.push( at.length ? `node ${ rec.index }: ${ [ ...moved ].sort().join( ', ' ) } read at "${ w.slot }" from the element round it (${ w.looks.join( ', ' ) }; ${ at.sort( ( a, b ) => a - b ).join( ', ' ) }px)` : `node ${ rec.index }: the element round "${ w.slot }" ${ own ? 'leaves the slot\'s own border' : 'draws no border' }, so the slot reads nothing from it` );
		}
	}
	return lines;
}
