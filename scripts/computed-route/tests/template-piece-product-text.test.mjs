// Spec 48 FR-48-116: the product page's texts that differ product to product are bound (lib/template-piece-product-text.mjs).
// A text a catalogue field prints at every product binds to the field, one no field prints binds to the product meta the site build
// writes (catalogue.json `texts`), one drawn at some products only is a note, and a node another piece bound is left alone.
// Tests marked MUST FAIL fail without the builder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-product-text.mjs';
import { BUILDERS } from '../lib/template-pieces-context.mjs';
import { loadPieces, piecesFor, placePieces } from '../lib/template-pieces.mjs';

const el = ( key, words ) => ( { key, tag: 'div', words, parentKey: null } );
const text = ( tpl, words, extra = {} ) => ( { name: 'sgs/text', attributes: { text: words, ...extra }, draftRef: { tpl }, innerBlocks: [] } );
const piece = piecesFor( 'single-product', loadPieces() ).find( ( p ) => 'product-texts' === p.id );
const inventory = ( rows ) => ( { elements: [ el( 'Root/2#0', 'Ray-Ban' ) ], revealed: [ el( 'Root/432#2', '58 mm' ), { ...el( 'Root/432#2', '61 mm' ), reveal: { component: 'Root', keys: { tab: 1, size: 'L' } } }, el( 'Root/433#0', 'Sale' ), el( 'Root/434#0', 'x' ) ], productTexts: { stateKey: 'curId', ids: [ '1', '2' ], rows } } );
const ROWS = [
	{ key: 'Root/2#0', kind: 'bound', field: 'brand', values: {} },
	{ key: 'Root/432#2', kind: 'meta', meta: '_sgs_pt_432_2', values: { 1: '58 mm', 2: '52 mm' } },
	{ key: 'Root/433#0', kind: 'partial', values: {} },
	{ key: 'Root/999#0', kind: 'meta', meta: '_sgs_pt_999_0', values: {} },
];
const bindingOf = ( n ) => n.attributes.metadata?.bindings?.text?.args?.key;

test( 'MUST FAIL: a text a field prints is bound to the field, one no field prints to its product meta, in a tab\'s node as in the page\'s', () => {
	const tree = [ text( 'Root/2#0', 'Ray-Ban' ), { name: 'sgs/tab', attributes: {}, innerBlocks: [ text( 'Root/432#2', '58 mm' ) ] } ];
	const got = place( { key: 'single-product', tree, inventory: inventory( ROWS ) }, piece );
	assert.deepEqual( [ bindingOf( got.tree[ 0 ] ), bindingOf( got.tree[ 1 ].innerBlocks[ 0 ] ) ], [ 'brand', 'meta._sgs_pt_432_2' ] );
	assert.deepEqual( got.placed.map( ( p ) => p.bind ), [ 'text <- sgs-product/field brand', 'text <- sgs-product/field meta._sgs_pt_432_2' ] );
	assert.ok( got.notes.some( ( n ) => /Root\/433#0 is drawn at some products only/.test( n ) ) );
	assert.ok( got.notes.some( ( n ) => /Root\/999#0 differs by product, and no block of this tree holds it alone/.test( n ) ) );
} );

// The inventory reads a tab's element again in a nested state (the size picked inside the tab) with that state's words under the same key; the first record is the tab's own.
test( 'negative control: a node another piece bound, a node whose words are not the element\'s, and a page with no product texts are left as they are', () => {
	const bound = text( 'Root/2#0', 'Ray-Ban', { metadata: { bindings: { text: { source: 'sgs-product/field', args: { key: 'title' } } } } } );
	const other = text( 'Root/432#2', 'something else' );
	const got = place( { key: 'single-product', tree: [ bound, other ], inventory: inventory( ROWS ) }, piece );
	assert.equal( bindingOf( got.tree[ 0 ] ), 'title' );
	assert.equal( bindingOf( got.tree[ 1 ] ), undefined );
	assert.ok( got.notes.some( ( n ) => /holds no single setting with the element's words/.test( n ) ) );
	assert.deepEqual( place( { key: 'single-product', tree: [ bound ], inventory: { elements: [], productTexts: { rows: [] } } }, piece ), {} );
} );

test( 'MUST FAIL: the committed map runs the builder, and a piece with no builder is a problem rather than a skip', () => {
	const data = loadPieces();
	assert.equal( piece.kind, 'product-text' );
	assert.equal( typeof BUILDERS[ 'product-text' ]?.place, 'function' );
	const tree = [ text( 'Root/2#0', 'Ray-Ban' ) ];
	const got = placePieces( { key: 'single-product', tree, data: { templates: { 'single-product': { pieces: [ piece ] } } }, ctx: { inventory: inventory( ROWS ) }, builders: BUILDERS } );
	assert.equal( bindingOf( got.tree[ 0 ] ), 'brand' );
	const none = placePieces( { key: 'single-product', tree, data: { templates: { 'single-product': { pieces: [ piece ] } } }, ctx: { inventory: inventory( ROWS ) }, builders: {} } );
	assert.ok( none.problems.some( ( p ) => /names kind "product-text", which has no builder/.test( p ) ) );
	assert.ok( data.templates[ 'single-product' ].pieces.some( ( p ) => 'product-texts' === p.id ) );
} );
