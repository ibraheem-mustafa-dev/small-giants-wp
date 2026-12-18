// The label look every tile field of a form shares is the form's own setting (`sgs/form` `tileLabel*`, painted on every
// `.sgs-form-tile__label` inside the form), not a copy on each `sgs/form-field-tiles` node: fewer settings, and the look of a new tile
// field the client adds follows the form. Fill's width ladder resolves a chip's text look per tile field (lib/fill-text-home.mjs::
// textPartHome); once every node holds its value this pass moves each `tileLabel*` setting that EVERY tile field of the form holds with
// the same value up to the form, and takes it off the tile fields. A setting the fields do not all hold equally stays per field, as does
// one the form already holds with another value or the block does not offer.
import { setAttr } from './tree.mjs';

const TILES = 'sgs/form-field-tiles';
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// nodes: Fill's node records; flat: the tree nodes by index; has( block, attr ): whether the block holds the attribute (framework DB).
export function formTileLookWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	const byIndex = new Map( nodes.map( ( r ) => [ r.index, r ] ) );
	const formOf = ( rec ) => {
		for ( let r = byIndex.get( rec.parent ); r; r = byIndex.get( r.parent ) ) {
			if ( 'sgs/form' === r.name ) {
				return r;
			}
		}
		return null;
	};
	const forms = new Map();
	for ( const rec of nodes.filter( ( r ) => TILES === r.name ) ) {
		const form = formOf( rec );
		form && forms.set( form, [ ...( forms.get( form ) || [] ), rec ] );
	}
	for ( const [ form, tiles ] of forms ) {
		const node = flat[ form.index ];
		const attrs = [ ...new Set( tiles.flatMap( ( r ) => Object.keys( flat[ r.index ].attributes || {} ) ) ) ].filter( ( a ) => /^tileLabel/.test( a ) );
		const moved = [];
		for ( const attr of attrs ) {
			const value = flat[ tiles[ 0 ].index ].attributes?.[ attr ];
			if ( ! has( 'sgs/form', attr ) || ! tiles.every( ( r ) => same( flat[ r.index ].attributes?.[ attr ], value ) ) || ( undefined !== node.attributes?.[ attr ] && ! same( node.attributes[ attr ], value ) ) ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: form.index, block: form.name, slot: '', prop: attr, attr, before, after, widths: [], how: 'form-tile-look' } );
			for ( const r of tiles ) {
				const tile = flat[ r.index ];
				delete tile.attributes[ attr ];
				out.writes.push( { node: refOf( tile ), index: r.index, block: r.name, slot: '', prop: attr, attr, before: value, after: null, widths: [], how: 'form-tile-look' } );
			}
			moved.push( attr );
		}
		moved.length && out.notes.push( `${ refOf( node ) } sgs/form: ${ moved.join( ', ' ) } held by all ${ tiles.length } tile field(s) with one value, so the form holds it (lib/fill-form-tile-look.mjs)` );
	}
	return out;
}
