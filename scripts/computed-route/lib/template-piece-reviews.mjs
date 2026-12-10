// The product page's reviews section (EC-128; Spec 48 FR-48-96): a section the draft shows only when the shown product has
// reviews, holding a loop of review tiles (each a run of stars and a quote), is the product's own reviews area, never a
// fixed set of sample reviews. It becomes the framework's reviews block reading the shown product's own approved reviews
// (`sgs/trustpilot-reviews` with `dataSource: woocommerce`, no source logo), and the section's container keeps its draft
// look and is shown only on a product that has reviews (`sgsConditionProductReviews: has`), so a product with none shows
// no empty section.
//
// Found by structure, never by the section's words or class: an element of the surface's own markup, outside any header,
// footer or fixed panel, inside an `sc-if` whose condition reads the record the page's h1 shows
// (any field of it: `hasPdpReviews = cur.revs > 0`), and that holds a loop of two or more shown tiles, at least half of
// them holding an element whose words open with a run of three or more star glyphs and an element of at least
// `find.minQuoteWords` words. A condition on the product that holds no review tiles (a section of the same brand's
// products), review tiles under no condition on the product (a shop-wide testimonial band) and tiles without stars stay as
// drawn. The section's own heading is kept; the rest of its draft elements are the piece's run, whose figures (the average,
// the count, a bar per star) are the block's own header or a missing feature of it.
import { countBlocks } from './template-pieces.mjs';
import { draftLogic, holeReads, holesOf, inventoryIndex, nodesWithin, refKey, treeNodes } from './template-piece-draft.mjs';
import { recordRoots } from './template-piece-product-field.mjs';

const STARS = /^[★☆⭐✩✭]{3,}/;
const HEADING = /^h[1-6]$/;
const shown = ( e ) => Object.values( e?.visible || {} ).some( Boolean );
const count = ( s ) => String( s ?? '' ).split( /\s+/ ).filter( ( w ) => /[\p{L}\p{N}]/u.test( w ) ).length;
const ifsOf = ( e ) => ( e?.membership || [] ).filter( ( m ) => 'sc-if' === m.kind );
const loopOf = ( e ) => ( e?.membership || [] ).filter( ( m ) => 'sc-for' === m.kind ).at( -1 ) || null;

// The sections of the surface that are the shown product's reviews: [ { key, hole, tiles } ] (`tiles`: the keys of the
// outermost element of each shown tile).
export function reviewSections( { index, L, roots, minQuoteWords, minTiles } ) {
	const outside = ( k ) => ! index.chain( k ).some( ( a ) => { const e = index.byKey.get( a ); return [ 'header', 'footer' ].includes( e?.tag ) || Object.values( e?.position || {} ).includes( 'fixed' ); } );
	const own = index.elements.filter( ( e ) => 'Root' === e.template && shown( e ) && outside( e.key ) );
	const below = ( key ) => own.filter( ( e ) => e.key !== key && index.within( e.key, key ) );
	const out = [];
	for ( const e of own ) {
		const cond = ifsOf( e ).at( -1 );
		if ( ! cond ) {
			continue;
		}
		const hole = holesOf( cond.value )[ 0 ];
		if ( ! hole || ! holeReads( L, hole, roots, null ) ) {
			continue;
		}
		const inside = below( e.key );
		// The tiles of a loop: its copies whose parent is not another copy of the same loop (the outermost element of each).
		const byLoop = new Map();
		for ( const c of inside.filter( ( x ) => loopOf( x ) ) ) {
			if ( loopOf( index.byKey.get( c.parentKey ) )?.tpl !== loopOf( c ).tpl ) {
				byLoop.set( loopOf( c ).tpl, [ ...( byLoop.get( loopOf( c ).tpl ) || [] ), c ] );
			}
		}
		for ( const tiles of byLoop.values() ) {
			const holds = ( tile, test ) => [ tile, ...below( tile.key ) ].some( test );
			const worded = tiles.filter( ( t ) => holds( t, ( d ) => count( d.words ) >= minQuoteWords ) );
			const starred = tiles.filter( ( t ) => holds( t, ( d ) => STARS.test( String( d.words ?? '' ).trim() ) ) );
			if ( tiles.length >= minTiles && worded.length * 2 >= tiles.length && starred.length * 2 >= tiles.length ) {
				out.push( { key: e.key, hole, tiles: tiles.map( ( t ) => t.key ) } );
				break;
			}
		}
	}
	// An element inside a gated section that holds the tiles is part of that section, never a section of its own.
	return out.filter( ( s ) => ! out.some( ( o ) => o !== s && index.within( s.key, o.key ) ) );
}

export function place( ctx, piece ) {
	const { key, tree } = ctx;
	const note = ( why ) => ( { notes: [ `${ key }: piece "${ piece.id }": ${ why }` ] } );
	if ( countBlocks( tree, piece.block ) ) {
		return note( `the tree already holds ${ piece.block }` );
	}
	const index = inventoryIndex( ctx.inventory );
	const L = draftLogic( ctx.draftSource );
	const roots = L && index.elements.length ? recordRoots( L, index, ctx.productFields || {} ) : null;
	if ( ! roots ) {
		return note( 'the page\'s h1 reads no product record, so no section is the product\'s own reviews' );
	}
	const { minQuoteWords = 8, minTiles = 2, attributes = {}, condition = 'has' } = piece.find || {};
	const found = reviewSections( { index, L, roots, minQuoteWords, minTiles } );
	if ( 1 !== found.length ) {
		return note( found.length ? `${ found.length } sections show review tiles only for products that have reviews (${ found.map( ( s ) => s.key ).join( ', ' ) })` : 'no section shows a loop of review tiles only for a product that has reviews' );
	}
	const [ section ] = found;
	const at = treeNodes( tree ).find( ( r ) => refKey( r.node ) === section.key );
	if ( ! at ) {
		return note( `the section ${ section.key } has no node of its own, so it stays as drawn` );
	}
	// The section's heading: the first heading element of the section's own markup outside the tiles, kept as built.
	const heading = index.elements.filter( ( e ) => HEADING.test( e.tag ) && index.within( e.key, section.key ) && ! section.tiles.some( ( t ) => index.within( e.key, t ) ) && shown( e ) )[ 0 ];
	const kept = heading ? nodesWithin( tree, index, [ heading.key ] ).find( ( r ) => refKey( r.node ) === heading.key )?.node : null;
	const nodes = [ ...( at.node.innerBlocks || [] ) ];
	at.node.attributes = { ...( at.node.attributes || {} ), sgsConditionProductReviews: condition };
	at.node.innerBlocks = [ ...( kept ? [ kept ] : [] ), { name: piece.block, attributes: { ...attributes }, innerBlocks: [] } ];
	const run = index.children( section.key );
	return {
		tree,
		placed: [ { id: piece.id, block: piece.block, at: `${ section.key }, in place of ${ nodes.map( refKey ).filter( Boolean ).join( ', ' ) }`, run, condition, tiles: section.tiles.length } ],
		notes: [ `${ key }: piece "${ piece.id }": ${ section.key } is shown only when the shown product has reviews (${ section.hole }) and draws ${ section.tiles.length } review tiles, so ${ piece.block } shows the product's own approved reviews and the section is shown only on a product that has them (sgsConditionProductReviews ${ condition })` ],
	};
}
