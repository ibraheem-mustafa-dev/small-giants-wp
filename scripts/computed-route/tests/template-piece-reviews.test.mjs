// The product page's reviews section (EC-128; lib/template-piece-reviews.mjs): a section the draft shows only when the shown
// product has reviews, holding a loop of review tiles (stars and a quote each), becomes the framework's reviews block reading
// the product's own reviews, shown only on a product that has some. Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { place, reviewSections } from '../lib/template-piece-reviews.mjs';
import { draftLogic, holeReads, inventoryIndex } from '../lib/template-piece-draft.mjs';
import { recordRoots } from '../lib/template-piece-product-field.mjs';
import { placedLint, productFieldsOf } from '../lib/template-pieces-context.mjs';
import { loadPieces, piecesFor } from '../lib/template-pieces.mjs';
import { openDb } from '../lib/db.mjs';

const SOURCE = `<x-dc><div></div></x-dc>
<script type="text/x-dc" data-dc-script>
class Product {
  renderVals() {
    const p = window.EC.product( 'aviator' );
    const cur = { ...p, ratingLabel: p.rating.toFixed( 1 ) };
    const hasReviews = ( cur.revs || 0 ) > 0;
    const shopHasReviews = window.SHOP.count > 0;
    const hasSameBrand = cur.brand.length > 0;
    const reviews = C.REVIEWS.map( r => ( { text: r[ 0 ], who: r[ 1 ] } ) );
    return { cur, hasReviews, shopHasReviews, hasSameBrand, reviews };
  }
}
</script>`;
const FIELDS = { name: [ 'name' ], price: [ 'price' ], description: [], image: [], brand: [ 'brand' ], code: [], rating: [ 'rating' ] };
const QUOTE = 'Lovely light frames that sit well and the lenses are perfectly clear all day';
const el = ( tpl, parent, tag, extra = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: parent ? `Root/${ parent }#0` : 'Root/0#0', tag, template: 'Root', tpl, srcOwnText: extra.own ?? '', words: extra.words ?? extra.own ?? '', snippet: `<${ tag }>`, visible: { 1440: true }, membership: extra.membership || [], position: { 1440: extra.position || 'static' } } );
const IF = ( value, tpl ) => ( { kind: 'sc-if', value: `{{ ${ value } }}`, tpl: String( tpl ) } );
const FOR = ( list, tpl ) => ( { kind: 'sc-for', list: `{{ ${ list } }}`, tpl: String( tpl ) } );
// main > [ h1, section (if gate) [ div [ h2 Reviews, big rating ], tiles loop x3 [ stars, quote ] ] ].
const make = ( { gate = 'hasReviews', stars = '★★★★★', quote = QUOTE, tiles = 3, tag = 'section', parent = 1 } = {} ) => {
	const m = [ IF( gate, 50 ) ];
	const tileEls = Array.from( { length: tiles }, ( _, i ) => {
		const t = 60 + i * 10;
		const mem = [ ...m, FOR( 'reviews', 59 ) ];
		return [ el( t, 52, 'figure', { membership: mem } ), el( t + 1, t, 'span', { words: stars, membership: mem } ), el( t + 2, t, 'blockquote', { own: '{{ r.text }}', words: quote, membership: mem } ) ];
	} ).flat();
	return [
		el( 1, null, 'main' ), el( 2, 1, 'h1', { own: '{{ cur.name }}', words: 'Aviator' } ),
		el( 51, parent, tag, { membership: m } ), el( 53, 51, 'div', { membership: m } ), el( 54, 53, 'h2', { words: 'Reviews', membership: m } ), el( 55, 53, 'span', { own: '{{ cur.ratingLabel }}', words: '4.9', membership: m } ),
		el( 52, 51, 'div', { membership: m } ), ...tileEls,
	];
};
const n = ( name, tpl, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks, draftRef: { tpl: `Root/${ tpl }#0` } } );
const TREE = () => [ n( 'sgs/container', 1, {}, [ n( 'sgs/heading', 2, { content: 'Aviator' } ), n( 'sgs/container', 51, { tagName: 'section' }, [
	n( 'sgs/container', 53, {}, [ n( 'sgs/heading', 54, { content: 'Reviews' } ), n( 'sgs/text', 55, { text: '4.9' } ) ] ),
	n( 'sgs/container', 52, {}, [ n( 'sgs/container', 60 ), n( 'sgs/container', 70 ), n( 'sgs/container', 80 ) ] ),
] ) ] ) ];
const ctx = ( over = {} ) => ( { key: 'single-product', tree: TREE(), inventory: { elements: make() }, draftSource: SOURCE, productFields: FIELDS, ...over } );
// The committed map's own piece, so a setting the skeleton lint refuses (a style value) in the map fails here.
const PIECE = piecesFor( 'single-product', loadPieces() ).find( ( p ) => 'reviews' === p.id );
const section = ( got ) => got.tree[ 0 ].innerBlocks[ 1 ];

test( 'MUST FAIL: a section shown only when the product has reviews, holding review tiles, becomes the reviews block of the product', () => {
	const got = place( ctx(), PIECE );
	const s = section( got );
	assert.equal( s.attributes.sgsConditionProductReviews, 'has' );
	assert.deepEqual( s.innerBlocks.map( ( b ) => b.name ), [ 'sgs/heading', 'sgs/trustpilot-reviews' ] );
	assert.deepEqual( s.innerBlocks[ 1 ].attributes, PIECE.find.attributes );
	assert.equal( s.innerBlocks[ 0 ].draftRef.tpl, 'Root/54#0' );
	assert.equal( s.draftRef.tpl, 'Root/51#0' );
	assert.deepEqual( got.placed[ 0 ].run, [ 'Root/53#0', 'Root/52#0' ] );
	assert.equal( got.placed[ 0 ].tiles, 3 );
	assert.deepEqual( placedLint( TREE(), got.tree, openDb() ), [] );
	assert.deepEqual( PIECE.find.attributes, { dataSource: 'woocommerce', variant: 'list', emptyState: 'hide', showTrustpilotLogo: false } );
	assert.match( got.notes[ 0 ], /Root\/51#0 is shown only when the shown product has reviews \(hasReviews\)/ );
} );

test( 'MUST FAIL: the condition may read any field of the shown record, not only a named one', () => {
	const L = draftLogic( SOURCE );
	const roots = recordRoots( L, inventoryIndex( { elements: make() } ), FIELDS );
	assert.equal( holeReads( L, 'hasReviews', roots, null ), true );
	assert.equal( holeReads( L, 'hasReviews', roots, [ 'rating' ] ), false );
	assert.equal( holeReads( L, 'shopHasReviews', roots, null ), false );
	assert.equal( holeReads( L, 'cur.ratingLabel', roots, null ), true );
} );

test( 'negative controls: a gate that is not the product\'s, tiles with no stars or too few words, one tile, a footer and a tile-less section stay as drawn', () => {
	const stays = ( els, why ) => {
		const got = place( ctx( { inventory: { elements: els } } ), PIECE );
		assert.equal( got.tree, undefined, why );
		assert.match( got.notes[ 0 ], /no section shows a loop of review tiles only for a product that has reviews/, why );
	};
	stays( make( { gate: 'shopHasReviews' } ), 'a shop-wide gate' );
	stays( make( { stars: 'five stars' } ), 'tiles with no star run' );
	stays( make( { quote: 'Lovely frames' } ), 'tiles with no quote' );
	stays( make( { tiles: 1 } ), 'one tile' );
	stays( make( { tag: 'footer' } ), 'a footer' );
} );

test( 'negative controls: a record gate holding no review tiles, and review tiles under no gate, stay as drawn', () => {
	const noTiles = make( { gate: 'hasSameBrand', tiles: 0 } );
	assert.equal( place( ctx( { inventory: { elements: noTiles } } ), PIECE ).tree, undefined );
	const ungated = make().map( ( e ) => ( { ...e, membership: e.membership.filter( ( m ) => 'sc-if' !== m.kind ) } ) );
	assert.equal( place( ctx( { inventory: { elements: ungated } } ), PIECE ).tree, undefined );
	assert.equal( place( ctx( { productFields: { ...FIELDS, name: [] } } ), PIECE ).tree, undefined );
	assert.match( place( ctx( { productFields: { ...FIELDS, name: [] } } ), PIECE ).notes[ 0 ], /h1 reads no product record/ );
	// A tree that already holds the block is left alone.
	const held = TREE();
	held[ 0 ].innerBlocks.push( { name: 'sgs/trustpilot-reviews', attributes: {}, innerBlocks: [] } );
	assert.match( place( ctx( { tree: held } ), PIECE ).notes[ 0 ], /already holds/ );
} );

test( 'a section with no node of its own stays as drawn, and two review sections are a note, not a guess', () => {
	const noNode = TREE();
	noNode[ 0 ].innerBlocks.splice( 1, 1 );
	assert.match( place( ctx( { tree: noNode } ), PIECE ).notes[ 0 ], /has no node of its own/ );
	const a = make();
	const bump = ( k ) => k.replace( /Root\/(\d+)#0/, ( m, d ) => ( Number( d ) > 2 ? `Root/${ Number( d ) + 1000 }#0` : m ) );
	const b = make().filter( ( e ) => Number( e.tpl ) > 2 ).map( ( e ) => ( { ...e, key: bump( e.key ), parentKey: bump( e.parentKey ), tpl: e.tpl + 1000, membership: e.membership.map( ( m ) => ( { ...m, tpl: String( Number( m.tpl ) + 1000 ) } ) ) } ) );
	const index = inventoryIndex( { elements: [ ...a, ...b ] } );
	const L = draftLogic( SOURCE );
	const found = reviewSections( { index, L, roots: recordRoots( L, index, FIELDS ), minQuoteWords: 8, minTiles: 2 } );
	assert.equal( found.length, 2 );
	assert.match( place( ctx( { inventory: { elements: [ ...a, ...b ] } } ), PIECE ).notes[ 0 ], /2 sections show review tiles only for products that have reviews/ );
} );

test( 'MUST FAIL: the Eye Care product draft\'s reviews section is found, and its brand and similar-product sections are not', () => {
	const here = path.dirname( fileURLToPath( import.meta.url ) );
	const repo = path.resolve( here, '..', '..', '..' );
	const dir = path.join( repo, 'sites', 'eye-care-ward-end' );
	const inventory = JSON.parse( fs.readFileSync( path.join( dir, 'build', 'skeleton', 'product.inventory.json' ), 'utf8' ) );
	const draft = path.join( dir, 'handoff', 'Eye Care Birmingham.dc.html' );
	const source = fs.readFileSync( draft, 'utf8' );
	const index = inventoryIndex( inventory );
	const L = draftLogic( source );
	const fields = productFieldsOf( path.join( dir, 'handoff' ) );
	const roots = recordRoots( L, index, fields );
	assert.ok( roots, 'the h1 reads a record' );
	const found = reviewSections( { index, L, roots, minQuoteWords: 8, minTiles: 2 } );
	// The committed inventory is rewritten by each run, so its numbering is not asserted: one section, gated on hasPdpReviews.
	assert.deepEqual( found.map( ( s ) => s.hole ), [ 'hasPdpReviews' ] );
	assert.equal( index.byKey.get( found[ 0 ].key ).attrs.class, 'sgs-product-reviews' );
	assert.ok( found[ 0 ].tiles.length >= 2 );
} );
