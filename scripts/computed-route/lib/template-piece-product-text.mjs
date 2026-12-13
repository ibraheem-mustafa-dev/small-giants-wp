// The product page's texts that differ product to product (Spec 48 FR-48-116): a text the inventory read at every catalogue product
// (lib/skeleton-product-texts.mjs, `inventory.productTexts.rows`) and found different is bound, not left as the one product's words
// the draft showed. A text a catalogue field prints at every product (the brand, the code, a facet's terms) binds to that field; a
// text no field prints binds to the product meta the site build writes per product (catalogue.json `texts`,
// lib/catalogue-texts.mjs). The node is the one built from the draft element, bound on its own words setting; a node another piece
// already bound is that piece's, and a text with no node of its own, or drawn at some products only, is a note.
import { bindNode } from './template-piece-product-field.mjs';
import { refKey, treeNodes } from './template-piece-draft.mjs';

export function place( ctx, piece ) {
	const rows = ctx.inventory?.productTexts?.rows || [];
	if ( ! rows.length ) {
		return {};
	}
	const { key, tree } = ctx;
	// A nested state (the size picked inside a tab) reads the same element again with its own words: the first record of a key is the one the skeleton was built from.
	const elements = new Map();
	[ ...( ctx.inventory.elements || [] ), ...( ctx.inventory.revealed || [] ) ].forEach( ( e ) => elements.has( e.key ) || elements.set( e.key, e ) );
	const nodes = treeNodes( tree );
	const placed = [];
	const notes = [];
	for ( const row of rows ) {
		const at = nodes.find( ( r ) => refKey( r.node ) === row.key );
		const element = elements.get( row.key );
		if ( row.option ) {
			continue;
		}
		if ( 'partial' === row.kind ) {
			notes.push( `${ key }: the text at ${ row.key } is drawn at some products only, so it is left as the draft draws it` );
			continue;
		}
		if ( ! at || ! element ) {
			notes.push( `${ key }: the text at ${ row.key } differs by product, and no block of this tree holds it alone, so it stays the opening product's` );
			continue;
		}
		if ( Object.keys( at.node.attributes?.metadata?.bindings || {} ).length ) {
			continue;
		}
		const bind = { source: 'sgs-product/field', key: 'bound' === row.kind ? row.field : `meta.${ row.meta }` };
		const attr = bindNode( at.node, element, bind );
		attr ? placed.push( { id: piece.id, block: at.node.name, at: row.key, bind: `${ attr } <- ${ bind.source } ${ bind.key }` } ) : notes.push( `${ key }: ${ at.node.name } at ${ row.key } holds no single setting with the element's words, so its product text is not bound` );
	}
	return { tree, placed, notes };
}
