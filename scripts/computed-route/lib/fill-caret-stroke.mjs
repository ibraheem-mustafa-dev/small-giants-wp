// The width of the line a menu's caret is drawn with (sgs/nav-bar-menu and sgs/nav-drawer-menu `submenuCaretStrokeWidth`) from the
// draft's caret. The setting is in pixels as they paint on screen (the block prints `vector-effect: non-scaling-stroke` with it), and
// a draft's stroke is in its svg's own units: `stroke-width: 1.8` on a 16-unit viewBox drawn 11px wide paints 1.8 x 11 / 16 = 1.24px.
// The draft read gives each target the stroke of the one svg it is or holds (lib/fill-read-collect.mjs, `stroke`); the line's painted
// width is its width scaled by the svg's drawn size over its viewBox (the smaller of the two axes, as an svg with the default
// preserveAspectRatio fits its box), or the width as it stands where the draft's stroke is itself non-scaling.
import { setAttr } from './tree.mjs';

export const STROKE_SETTING = 'submenuCaretStrokeWidth';
const CARET = /__caret(?:\s*>\s*svg|\s+svg)?$/;
const WIDTHS = [ 1440, 768, 375 ];

// The pixel width a read stroke paints at, to two places; null when the read holds no stroke.
export function strokeRendered( stroke ) {
	if ( ! stroke || ! ( stroke.width > 0 ) ) {
		return null;
	}
	const scale = stroke.nonScaling ? 1 : Math.min( stroke.size[ 0 ] / stroke.viewBox[ 0 ], stroke.size[ 1 ] / stroke.viewBox[ 1 ] );
	return scale > 0 ? Math.round( stroke.width * scale * 100 ) / 100 : null;
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft
// reads; declares( block, attr ): whether the block has that setting. A node already carrying the setting is left as it is. The
// caret is read at the first width that draws it (the setting is one value for every device). Returns { writes, notes }.
export function caretStrokeWrites( { nodes, flat, refOf, reads, declares } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		if ( ! declares( rec.name, STROKE_SETTING ) ) {
			continue;
		}
		const node = flat[ rec.index ];
		if ( undefined !== node.attributes?.[ STROKE_SETTING ] ) {
			continue;
		}
		const targets = rec.targets.filter( ( t ) => CARET.test( String( t.slot ?? '' ) ) );
		const found = targets.flatMap( ( t ) => WIDTHS.map( ( w ) => ( { t, w, px: strokeRendered( reads.widths?.[ w ]?.[ t.id ]?.stroke ) } ) ) ).find( ( x ) => null !== x.px );
		if ( ! found ) {
			continue;
		}
		const { before, after } = setAttr( node, { attr: STROKE_SETTING, value: `${ found.px }px`, merge: 'replace' } );
		const stroke = reads.widths[ found.w ][ found.t.id ].stroke;
		out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: found.t.slot, prop: 'stroke-width', attr: STROKE_SETTING, before, after, widths: [ found.w ], how: 'caret-stroke' } );
		out.notes.push( `${ refOf( node ) } ${ rec.name }: the draft's caret line is ${ stroke.width }${ stroke.nonScaling ? '' : ` on a ${ stroke.viewBox[ 0 ] }-unit viewBox drawn ${ stroke.size[ 0 ] }px wide` }, so ${ STROKE_SETTING } is ${ after }` );
	}
	return out;
}
