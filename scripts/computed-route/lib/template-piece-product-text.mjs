// The product page's texts that differ product to product (Spec 48 FR-48-116): a text the inventory read at every catalogue product
// (lib/skeleton-product-texts.mjs, `inventory.productTexts.rows`) and found different is bound, not left as the one product's words
// the draft showed. A text a catalogue field prints at every product (the brand, the code, a facet's terms) binds to that field; a
// text no field prints binds to the product meta the site build writes per product (catalogue.json `texts`,
// lib/catalogue-texts.mjs). The node is the one built from the draft element, bound on its own words setting; a node another piece
// already bound is that piece's, and a text with no node of its own, or drawn at some products only, is a note.
// A text that is not a block's whole words is written into the words as a `{product:<field>}` token
// (plugins/sgs-blocks/includes/class-product-bindings.php::fill_tokens): an item of a list (`piece.tokens.items`, the item the
// node's draftSlots names), and each changing run of a sentence one block holds (`piece.tokens.text`: a child element's words, or
// the sentence's own `part`).
import { bindNode } from './template-piece-product-field.mjs';
import { refKey, treeNodes } from './template-piece-draft.mjs';

const plain = ( s ) => String( s ?? '' ).replace( /<[^>]*>/g, '' ).replace( /\s+/g, ' ' ).trim();
const fieldOf = ( row ) => ( 'bound' === row.kind ? row.field : `meta.${ row.meta }` );
const escaped = ( w ) => w.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
const flex = ( words ) => words.map( escaped ).join( '\\s*' );

// The list item built from the row's element: { block, item }, or null.
function itemAt( nodes, row, element, blocks ) {
	for ( const { node } of nodes.filter( ( r ) => blocks.includes( r.node.name ) ) ) {
		for ( const [ slot, ref ] of Object.entries( node.draftSlots || {} ) ) {
			const nth = /:nth-of-type\((\d+)\)$/.exec( slot )?.[ 1 ];
			const item = ref?.tpl === row.key && nth ? node.attributes?.items?.[ nth - 1 ] : null;
			if ( item && plain( item.text ) === plain( element.words ) ) {
				return { block: node.name, item };
			}
		}
	}
	return null;
}

// The one place `run` stands in `text` as whole words, with as many of the words either side as it takes: [ start, end ] or null.
function runIn( text, run, before = [], after = [] ) {
	const middle = flex( plain( run ).split( ' ' ) );
	for ( let n = Math.max( before.length, after.length ); n >= 0; n-- ) {
		const left = n && before.length ? `${ flex( before.slice( -n ) ) }\\s*` : '';
		const right = n && after.length ? `\\s*${ flex( after.slice( 0, n ) ) }` : '';
		const hits = [ ...text.matchAll( new RegExp( `(${ left })(?<![\\p{L}\\p{N}])(${ middle })(?![\\p{L}\\p{N}])(?=${ right })`, 'gu' ) ) ];
		if ( 1 === hits.length ) {
			const start = hits[ 0 ].index + hits[ 0 ][ 1 ].length;
			return [ start, start + hits[ 0 ][ 2 ].length ];
		}
	}
	return null;
}

// One member of a sentence: what it finds in the words and the token that takes its place.
function memberRun( { row, element, own }, text ) {
	if ( ! own ) {
		const at = runIn( text, element.words );
		return at && { at, token: `{product:${ fieldOf( row ) }}` };
	}
	const id = Object.keys( row.values || {} ).find( ( i ) => plain( row.values[ i ] ) === plain( element.words ) );
	const at = row.part && undefined !== id ? runIn( text, row.part.values[ id ], row.part.before, row.part.after ) : null;
	return at && { at, token: `{product:meta.${ row.part.meta }}` };
}

// Writes every member's token into the one words setting that holds them all, or changes nothing. Returns the setting or null.
function compose( node, members ) {
	const settings = Object.entries( node.attributes || {} ).filter( ( [ , v ] ) => 'string' === typeof v && v );
	const written = settings.map( ( [ name, value ] ) => {
		const runs = members.map( ( m ) => memberRun( m, value ) );
		if ( runs.some( ( r ) => ! r ) ) {
			return null;
		}
		runs.sort( ( a, b ) => b.at[ 0 ] - a.at[ 0 ] );
		const apart = runs.every( ( r, i ) => ! i || r.at[ 1 ] <= runs[ i - 1 ].at[ 0 ] );
		return apart ? [ name, runs.reduce( ( v, r ) => v.slice( 0, r.at[ 0 ] ) + r.token + v.slice( r.at[ 1 ] ), value ) ] : null;
	} ).filter( Boolean );
	if ( 1 !== written.length ) {
		return null;
	}
	node.attributes[ written[ 0 ][ 0 ] ] = written[ 0 ][ 1 ];
	return written[ 0 ][ 0 ];
}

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
	const nodeAt = ( k ) => nodes.find( ( r ) => refKey( r.node ) === k );
	const bound = ( node ) => Object.keys( node.attributes?.metadata?.bindings || {} ).length > 0;
	const textBlocks = piece.tokens?.text || [];
	const sentences = new Map();
	const alone = ( key_ ) => `${ key }: the text at ${ key_ } differs by product, and no block of this tree holds it alone, so it stays the opening product's`;
	for ( const row of rows ) {
		const at = nodeAt( row.key );
		const element = elements.get( row.key );
		if ( row.option ) {
			continue;
		}
		if ( 'partial' === row.kind ) {
			notes.push( `${ key }: the text at ${ row.key } is drawn at some products only, so it is left as the draft draws it` );
			continue;
		}
		if ( ! element ) {
			notes.push( alone( row.key ) );
			continue;
		}
		if ( at && bound( at.node ) ) {
			continue;
		}
		const bind = { source: 'sgs-product/field', key: 'bound' === row.kind ? row.field : `meta.${ row.meta }` };
		const attr = at ? bindNode( at.node, element, bind ) : null;
		if ( attr ) {
			placed.push( { id: piece.id, block: at.node.name, at: row.key, bind: `${ attr } <- ${ bind.source } ${ bind.key }` } );
			continue;
		}
		const listed = itemAt( nodes, row, element, piece.tokens?.items || [] );
		if ( listed ) {
			listed.item.text = `{product:${ fieldOf( row ) }}`;
			placed.push( { id: piece.id, block: listed.block, at: row.key, bind: `items.text <- ${ listed.item.text }` } );
			continue;
		}
		// Part of a sentence: the block at the element itself, else the one built from the element holding it.
		const host = at || nodeAt( element.parentKey );
		const why = at ? `${ key }: ${ at.node.name } at ${ row.key } holds no single setting with the element's words, so its product text is not bound` : alone( row.key );
		if ( ! host || ! textBlocks.includes( host.node.name ) || bound( host.node ) ) {
			notes.push( why );
			continue;
		}
		sentences.has( host.node ) || sentences.set( host.node, [] );
		sentences.get( host.node ).push( { row, element, own: !! at, why } );
	}
	for ( const [ node, members ] of sentences ) {
		const attr = compose( node, members );
		if ( ! attr ) {
			notes.push( ...members.map( ( m ) => m.why ) );
			continue;
		}
		members.forEach( ( m ) => placed.push( { id: piece.id, block: node.name, at: m.row.key, bind: `${ attr } <- product tokens` } ) );
	}
	return { tree, placed, notes };
}
