// Spec 48 FR-48-116: the product page's texts that differ product to product are bound (lib/template-piece-product-text.mjs).
// A text a catalogue field prints at every product binds to the field, one no field prints binds to the product meta the site build
// writes (catalogue.json `texts`), one drawn at some products only is a note, and a node another piece bound is left alone.
// Tests marked MUST FAIL fail without the builder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

// A bullet of a list and a sentence with its numbers in a <strong>: neither is a block's whole words.
const list = { name: 'sgs/icon-list', attributes: { items: [ { text: 'Pilot shape in Gold' }, { text: 'Free delivery' } ] }, draftRef: { tpl: 'Root/422#0' }, draftSlots: { '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)': { tpl: 'Root/423#0' }, '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(2)': { tpl: 'Root/425#0' } }, innerBlocks: [] };
const SIZES = 'Written as 58 ▫ 14 135, lens first. Lens height ( 43 mm here) matters.';
const mixed = () => ( {
	elements: [ el( 'Root/423#0', 'Pilot shape in Gold' ) ],
	revealed: [ el( 'Root/488#0', 'Written as , lens first. Lens height ( 43 mm here) matters.' ), { ...el( 'Root/489#0', '58 ▫ 14 135' ), parentKey: 'Root/488#0' } ],
	productTexts: { rows: [
		{ key: 'Root/423#0', kind: 'meta', meta: '_sgs_pt_423_0', values: { 1: 'Pilot shape in Gold', 2: 'Round shape in Black' } },
		{ key: 'Root/488#0', kind: 'meta', meta: '_sgs_pt_488_0', values: {}, part: { meta: '_sgs_pt_488_0_part', before: [ 'Lens', 'height', '(' ], after: [ 'mm', 'here)', 'matters.' ], values: { 1: '43', 2: '39' } } },
		{ key: 'Root/489#0', kind: 'meta', meta: '_sgs_pt_489_0', values: { 1: '58 ▫ 14 135', 2: '49 ▫ 21 140' } },
	] },
} );

// The opening product's words are what the draft showed: `values` above is keyed by product, and product 1 is the opening one.
const opening = ( inv ) => {
	inv.productTexts.rows[ 1 ].values = { 1: inv.revealed[ 0 ].words, 2: inv.revealed[ 0 ].words.replace( '43', '39' ) };
	return inv;
};

test( 'MUST FAIL: a list item takes its own product field, and a sentence keeps its words and takes each changing run', () => {
	const tree = [ structuredClone( list ), text( 'Root/488#0', SIZES ) ];
	const got = place( { key: 'single-product', tree, inventory: opening( mixed() ) }, piece );
	assert.deepEqual( got.tree[ 0 ].attributes.items.map( ( i ) => i.text ), [ '{product:meta._sgs_pt_423_0}', 'Free delivery' ] );
	assert.equal( got.tree[ 1 ].attributes.text, 'Written as {product:meta._sgs_pt_489_0}, lens first. Lens height ( {product:meta._sgs_pt_488_0_part} mm here) matters.' );
	assert.deepEqual( got.placed.map( ( p ) => p.at ), [ 'Root/423#0', 'Root/488#0', 'Root/489#0' ] );
	assert.deepEqual( got.notes, [] );
} );

test( 'negative control: a sentence missing one of its runs is left whole, and a list whose item holds other words is left alone', () => {
	const tree = [ { ...structuredClone( list ), attributes: { items: [ { text: 'Typed by hand' } ] } }, text( 'Root/488#0', 'Written as 58 ▫ 14 135. No height here.' ) ];
	const got = place( { key: 'single-product', tree, inventory: opening( mixed() ) }, piece );
	assert.equal( got.tree[ 0 ].attributes.items[ 0 ].text, 'Typed by hand' );
	assert.equal( got.tree[ 1 ].attributes.text, 'Written as 58 ▫ 14 135. No height here.' );
	assert.deepEqual( got.placed, [] );
	assert.equal( got.notes.length, 3 );
} );

// The blocks the piece writes tokens into are the blocks that fill them.
test( 'MUST FAIL: the piece writes tokens only into blocks the server fills', () => {
	const php = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/includes/class-product-bindings.php', import.meta.url ), 'utf8' );
	const filled = [ .../TOKEN_BLOCKS = array\(([^)]*)\)/.exec( php )[ 1 ].matchAll( /'([^']+)'/g ) ].map( ( m ) => m[ 1 ] );
	assert.deepEqual( piece.tokens.text, filled );
	assert.deepEqual( piece.tokens.items, [ 'sgs/icon-list' ] );
} );

// A part only some products draw, inside the purchase block's slot: the slot's box takes the column's gap, so it goes too.
const drawnAtSome = ( parentName ) => {
	const part = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/700#0' }, innerBlocks: [ { name: 'sgs/icon-list', attributes: { items: [ { text: '{product:meta._sgs_pt_1}' } ] }, innerBlocks: [] } ] };
	const tree = [ { name: parentName, attributes: {}, innerBlocks: [ part ] } ];
	const inv = { elements: [ { ...el( 'Root/700#0', '' ), branch: { record: 'p.inside' } } ], revealed: [], productTexts: { rows: ROWS.slice( 2, 3 ) } };
	return place( { key: 'single-product', tree, inventory: inv, ctx: { inventory: inv } }, piece ).tree[ 0 ].innerBlocks[ 0 ].attributes.sgsCustomCss;
};

test( 'MUST FAIL: a hidden part that is all its purchase block slot holds takes the slot with it, and only then', () => {
	const css = drawnAtSome( 'sgs/buybox' );
	assert.equal( css, '&:not(:has(li)){display:none} .sgs-buybox__extras:has(> &):not(:has(li)):not(:has(> :not(&,style))){display:none}' );
	assert.equal( drawnAtSome( 'sgs/container' ), '&:not(:has(li)){display:none}' );
} );
