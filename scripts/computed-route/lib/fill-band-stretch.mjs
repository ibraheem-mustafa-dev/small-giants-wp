// A container whose draft element is itself the grid or flex box, and whose parent stretches it to a neighbour's height
// (Spec 48 FR-48-8). The draft's rows share that height; the block draws the box as an outer box holding the grid on an
// inner content band, so the band takes the height only where the block's `bandFillsBox` setting is on. Written where, at
// any read width, the parent stretches the box (lib/fill-height-floor.mjs::layoutHold) and a sibling shares its row, or
// the parent is a column the box grows in. Returns { writes, notes }.
import { layoutAt, WIDTHS } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { holderTarget, layoutHold } from './fill-height-floor.mjs';
import { blockSchema } from './resolve.mjs';

const BAND_ATTR = 'bandFillsBox';
const OWN_LAYOUT = /(^|-)(grid|flex)$/;
const SAME_ROW_PX = 1;

export function bandStretchWrites( { nodes, flat, refOf, reads } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const target = ( rec.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) );
		if ( ! target || ! Object.hasOwn( blockSchema( rec.name ) || {}, BAND_ATTR ) ) {
			continue;
		}
		const holder = holderTarget( nodes, rec, target );
		if ( ! holder ) {
			continue;
		}
		const siblings = ( nodes[ rec.parent ]?.children || [] ).filter( ( i ) => nodes[ i ] !== rec ).map( ( i ) => ( nodes[ i ]?.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) ) ).filter( Boolean );
		const at = WIDTHS.filter( ( w ) => {
			const own = reads.widths?.[ w ]?.[ target.id ];
			const held = reads.widths?.[ w ]?.[ holder.id ];
			if ( ! own || own.missing || ! held || held.missing || ! OWN_LAYOUT.test( String( own.layoutDisplay || own.styles?.display || '' ).trim() ) || ! layoutHold( held, own.styles || {} ) ) {
				return false;
			}
			const column = /(^|-)flex$/.test( String( held.layoutDisplay || held.styles?.display || '' ).trim() ) && /^column/.test( String( held.styles?.[ 'flex-direction' ] ?? 'row' ) );
			const top = layoutAt( reads, target, w )?.y;
			return column || siblings.some( ( s ) => false !== reads.widths[ w ]?.[ s.id ]?.inFlow && Math.abs( ( layoutAt( reads, s, w )?.y ?? NaN ) - top ) <= SAME_ROW_PX );
		} );
		if ( at.length && true !== flat[ rec.index ].attributes?.[ BAND_ATTR ] ) {
			const ref = refOf( flat[ rec.index ] );
			const { before, after } = setAttr( flat[ rec.index ], { attr: BAND_ATTR, value: true } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'align-self', attr: BAND_ATTR, before, after, widths: at, how: 'attribute' } );
			out.notes.push( `${ ref } ${ rec.name } ${ BAND_ATTR }: the draft's own grid or flex box is stretched by its parent at ${ at.join( ', ' ) }, so its content band takes the height (lib/fill-band-stretch.mjs)` );
		}
	}
	return out;
}
