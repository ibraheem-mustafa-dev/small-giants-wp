// A colour one copy of a repeated part shows that the setting every copy shares was written with another value for is no "equal" row.
// Fill judges each element in turn: a copy whose colour matches the setting's default (the pink chip on a menu whose chip colour is
// unset) is settled equal, and a later copy then writes the setting (the yellow chip), so the shared setting paints the first copy in
// the later copy's colour. After every element is judged, each colour row settled equal against the block's calibrated default is asked
// again as the resolver would answer it with no baseline: where that answer is a value of a setting another element wrote with a
// different value, the row is an UNMAPPED conflict naming both (as a write that loses to another element's is, fill-resolve-element.mjs::ownerKeeps),
// never silently equal. A copy a tone setting of the block holds (rule badgeTones: its colour is a tone's own) is no conflict.
// Returns { unmapped: [ rows ], dropped: [ the settled rows now unmapped ] }.
import { reresolve } from './fill-regap.mjs';
import { ownerOf, clashes } from './fill-resolve-element.mjs';
import { toneRule } from './fill-item-tones.mjs';

const COLOUR = /^(color|background-color|border-(top|right|bottom|left)-color|outline-color|text-decoration-color|fill|stroke)$/;
const json = ( v ) => JSON.stringify( v );

export function equalCopyConflicts( { settled, nodes, flat, refOf, reads, db, calFor, snapshot = null, rule = toneRule(), resolver = undefined } ) {
	const out = { unmapped: [], dropped: [] };
	const byRef = new Map( nodes.map( ( rec ) => [ refOf( flat[ rec.index ] ), rec ] ) );
	for ( const row of settled ) {
		if ( 'equal' !== row.reason || 'calibrated-default' !== row.baseline || ! COLOUR.test( row.property ?? '' ) || ! row.slot ) {
			continue;
		}
		const rec = byRef.get( row.node );
		const node = rec && flat[ rec.index ];
		const target = rec?.targets.find( ( t ) => t.slot === row.slot );
		if ( ! target ) {
			continue;
		}
		const draft = Object.fromEntries( ( row.widths || [] ).map( ( w ) => [ w, reads.widths?.[ w ]?.[ target.id ]?.styles?.[ row.property ] ] ).filter( ( [ , v ] ) => v ) );
		if ( ! Object.keys( draft ).length ) {
			continue;
		}
		const res = reresolve( { rec, node, target, slot: row.slot, prop: row.property, draft, ctx: { calFor, reads, db, snapshot }, ...( resolver ? { resolver } : {} ) } );
		const tones = Object.values( rule?.block === rec.name ? rule.tones ?? {} : {} ).flatMap( ( t ) => Object.values( t ) );
		const clash = ( res.writes || [] ).find( ( w ) => {
			const owner = ownerOf( node, w.attr );
			return owner && owner.from !== row.slot && clashes( node.attributes?.[ w.attr ], w.value ).length > 0 && ! tones.some( ( a ) => json( node.attributes?.[ a ] ) === json( w.value ) );
		} );
		if ( clash ) {
			const owner = ownerOf( node, clash.attr );
			out.unmapped.push( { node: row.node, block: rec.name, slot: row.slot, property: row.property, value: row.value, widths: row.widths, reason: `conflict: ${ clash.attr } (one setting, two elements): ${ row.property } ${ row.value } read on ${ row.slot } differs from ${ owner.prop } ${ json( owner.value ) } read on ${ owner.from }; the setting keeps the value written from ${ owner.from }, so this element does not show its own` } );
			out.dropped.push( row );
		}
	}
	return out;
}
