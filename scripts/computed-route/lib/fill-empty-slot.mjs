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
// A slot of context `item` belongs to a repeated item set (gallery items, brand logos, cards): its `{prefix}EmptyState` is one block-level
// setting, and each item names its own tile by its `alt` text (the renderer's label for an item). The draft's empty placeholders of one
// node arrive in draft order, and the items that hold no picture are in the same order, so each such item without an alt takes its
// placeholder's name; the names are written only where exactly one item list has as many pictureless items as the node has placeholders.
// Returns { writes, notes } (commit()'s write records, `how: 'empty-slot'`).
import { commit } from './fill-regap.mjs';
import { emptyPictureRows } from './fill-report.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { BLOCKS_DIR } from './resolve.mjs';

export const HOW = 'empty-slot';
const TILE = 'tile';

// The context (`content`, `item`, ...) of the block's media slot with `prefix`, from block.json's `supports.sgs.mediaElements`; '' when it declares none.
// An item slot keeps its source in each item, so lib/media/slots.mjs (slots with a Source attribute) does not list it.
const contexts = new Map();
function slotContext( slug, prefix ) {
	if ( ! contexts.has( slug ) ) {
		const file = path.join( BLOCKS_DIR, slug.replace( /^sgs\//, '' ), 'block.json' );
		contexts.set( slug, fs.existsSync( file ) ? ( JSON.parse( fs.readFileSync( file, 'utf8' ) ).supports?.sgs?.mediaElements || [] ) : [] );
	}
	return contexts.get( slug ).find( ( m ) => ( m.prefix ?? '' ) === prefix )?.context ?? '';
}

const hasPicture = ( item ) => Object.values( item?.source && 'object' === typeof item.source ? item.source : {} ).some( ( d ) => d && ( d.id || d.url ) );

// The one list of items on the node whose pictureless entries match the node's placeholders one for one, with the names put on them.
function nameItems( node, names ) {
	const lists = Object.entries( node.attributes || {} ).filter( ( [ , v ] ) => Array.isArray( v ) && v.length && v.every( ( i ) => i && 'object' === typeof i && ! Array.isArray( i ) ) );
	const fits = lists.filter( ( [ , v ] ) => v.filter( ( i ) => ! hasPicture( i ) ).length === names.length );
	if ( 1 !== fits.length ) {
		return { attr: null, lists: fits.length };
	}
	let n = 0;
	const value = fits[ 0 ][ 1 ].map( ( item ) => {
		if ( hasPicture( item ) ) {
			return item;
		}
		const name = String( names[ n++ ] ?? '' ).trim();
		return name && ! String( item.alt ?? '' ).trim() ? { ...item, alt: name } : item;
	} );
	return { attr: fits[ 0 ][ 0 ], value, lists: 1 };
}

export function emptySlotWrites( { reads, nodes, flat, refOf, db } ) {
	const out = { writes: [], notes: [] };
	const rows = emptyPictureRows( { reads, nodes, flat, refOf } );
	for ( const row of rows ) {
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
		if ( 'item' === slotContext( row.block, prefix ) ) {
			const mine = rows.filter( ( r ) => r.node === row.node );
			const named = nameItems( node, mine.map( ( r ) => r.placeholder ) );
			const writes = [ { attr: states[ 0 ], value: TILE }, ...( named.attr ? [ { attr: named.attr, value: named.value } ] : [] ) ];
			const done = commit( out, { rec, node, row: { node: row.node, slot: '' }, prop: 'empty-state', res: { writes, included: {} }, how: HOW, note: `the draft draws ${ mine.length } empty image placeholder${ 1 === mine.length ? '' : 's' } in this block's items: each item without a picture draws the no-photo tile, named by its alt text` } );
			done && say( `so each of its items without a picture draws the shared no-photo tile${ named.attr ? `, named by the placeholder's caption in \`${ named.attr }\`` : ` (the items were not named: ${ named.lists } item lists hold as many pictureless items as the ${ mine.length } placeholders)` }` );
			continue;
		}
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
