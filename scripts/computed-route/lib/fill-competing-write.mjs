// One setting reaches several parts of a block (itemMotionDuration times the row link, its number and its caret), so it holds one
// value for all of them. When the draft's parts read different values, the value read at the setting's own part (the first slot its
// calibration names) is the setting's; a different value read at another part it reaches is reported, never written over it. Where
// no write came from the setting's own part, the first write stands and a later, different one is reported. Tier objects merge
// across widths and are no competition; only plain values are compared. An inherited property (a font, a colour) read at a part and
// again at the text inside it is one value seen twice: the inner read, where the value shows, stands, and the outer one is reported.
import { LOOSE } from './resolve.mjs';

const plain = ( v ) => null !== v && undefined !== v && 'object' !== typeof v;
const same = ( a, b ) => LOOSE( a ?? '' ) === LOOSE( b ?? '' );

// writes: the run's earlier writes ({ node, attr, prop, slot, after }); returns { write: boolean, lost: the earlier write the new one
// replaces or null }. `slot` is where the new value was read; `own` is the setting's own slot (cal.settings[ attr ].slot).
// The `unmapped` row a refused or replaced read leaves: { node, block, slot, property, value, reason }.
export function rivalRow( { rival, node, block, attr, prop, value, slot } ) {
	const at = ( s ) => s || 'the block\'s own element';
	const json = ( v ) => JSON.stringify( v );
	return rival.write
		? { node, block, slot: rival.lost.slot, property: prop, value: json( rival.lost.after ), reason: `a replaced read: ${ attr } is one value for every part it reaches, and the draft reads ${ json( value ) } at the setting's own part (${ at( slot ) })` }
		: { node, block, slot, property: prop, value: json( value ), reason: `a rival read: ${ attr } is one value for every part it reaches, and holds ${ json( rival.holder.after ) } from ${ at( rival.holder.slot ) }; this part reads ${ json( value ) }` };
}

export function competingWrite( { writes, node, attr, value, slot, own, inherited = false } ) {
	if ( ! plain( value ) ) {
		return { write: true, lost: null };
	}
	const prior = [ ...writes ].reverse().find( ( w ) => w.node === node && w.attr === attr && ! String( w.prop ?? '' ).startsWith( '(' ) );
	if ( ! prior || ! plain( prior.after ) || String( prior.after ) === String( value ) || same( prior.slot, slot ) ) {
		return { write: true, lost: null };
	}
	if ( inherited ) {
		return { write: true, lost: prior };
	}
	return own && same( slot, own ) && ! same( prior.slot, own ) ? { write: true, lost: prior } : { write: false, lost: null, holder: prior };
}
