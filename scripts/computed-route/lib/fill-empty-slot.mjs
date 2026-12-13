// A picture slot the draft leaves empty (Spec 49 empty-state atom, R106, IN-180): an `<image-slot>` the client fills later draws the
// tool's placeholder (a frame with a picture icon and a caption) where a picture would sit, and Fill gives the block no picture
// (lib/fill-report.mjs::emptyPictureRows). A media slot with no source prints nothing, so the frame the block's own settings
// describe (ratio, radius, border, shadow, background) would have nothing to paint. Where the block's slot holds the empty-state
// atom (`{prefix}EmptyState`, `{prefix}EmptyLabel`: `splitEmptyState` on the hero's split slot, `emptyState` on sgs/media), the slot
// is written to draw the shared no-photo tile, its label the placeholder's caption:
//   - the block has the setting in the framework database (one `*EmptyState` setting, so the slot is not guessed among several);
//   - the hero's split slot only where the hero is the split variant (its media cell prints nowhere else);
//   - the slot holds no picture of its own (`{prefix}Source` empty), so a block given a picture is never turned into a tile;
//   - the slot is written once: a value already on the node is left, with no second write.
// Returns { writes, notes } (commit()'s write records, `how: 'empty-slot'`).
import { commit } from './fill-regap.mjs';
import { emptyPictureRows } from './fill-report.mjs';

export const HOW = 'empty-slot';

export function emptySlotWrites( { reads, nodes, flat, refOf, db } ) {
	const out = { writes: [], notes: [] };
	for ( const row of emptyPictureRows( { reads, nodes, flat, refOf } ) ) {
		const rec = nodes.find( ( n ) => refOf( flat[ n.index ] ) === row.node );
		if ( ! rec ) {
			continue;
		}
		const states = db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND attr_name LIKE '%EmptyState'" ).all( row.block ).map( ( r ) => r.attr_name );
		if ( 1 !== states.length ) {
			continue;
		}
		const prefix = states[ 0 ].slice( 0, -'EmptyState'.length );
		const node = flat[ rec.index ];
		const say = ( why ) => out.notes.push( `${ row.node } ${ row.block }: the draft shows an empty image placeholder${ row.placeholder ? ` ("${ row.placeholder }")` : '' } ${ why }` );
		if ( 'split' === prefix && 'split' !== ( node.attributes?.variant ?? 'standard' ) ) {
			say( 'but the block is not the split variant, whose media cell the tile would fill, so no tile is written' );
			continue;
		}
		const source = node.attributes?.[ `${ prefix }${ prefix ? 'Source' : 'source' }` ];
		if ( source && ( 'string' === typeof source ? source.trim() : Object.keys( source ).length ) ) {
			say( 'but the block holds a picture of its own there, so no tile is written' );
			continue;
		}
		const key = ( name ) => ( prefix ? `${ prefix }${ name }` : name.charAt( 0 ).toLowerCase() + name.slice( 1 ) );
		const hasLabel = !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( row.block, key( 'EmptyLabel' ) );
		const label = String( row.placeholder ?? '' ).trim();
		const writes = [ { attr: states[ 0 ], value: 'tile' }, ...( hasLabel && label ? [ { attr: key( 'EmptyLabel' ), value: label } ] : [] ) ];
		const done = commit( out, { rec, node, row: { node: row.node, slot: '' }, prop: 'empty-state', res: { writes, included: {} }, how: HOW, note: `the draft draws an empty image placeholder${ label ? ` ("${ label }")` : '' } where the picture would sit, so the slot draws the no-photo tile` } );
		done && say( 'so the block\'s slot draws the shared no-photo tile (the client supplies the picture later)' );
	}
	return out;
}
