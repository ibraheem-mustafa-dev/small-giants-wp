// The buy box's stock line (lib/template-piece-buybox-stock.mjs, lib/template-piece-buybox.mjs::takeColumn; EC-115, EC-118): the words
// the draft's code computes right after the price row are the stock status sgs/buybox draws itself, so the block holding them is
// dropped (it printed twice, and above the price where the draft draws it beneath) and the buy box is set to show it, above its
// pickers where the draft draws the line before its controls. Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-buybox.mjs';
import { stockLineOf, stockPosition } from '../lib/template-piece-buybox-stock.mjs';
import { inventoryIndex } from '../lib/template-piece-draft.mjs';

const PIECE = { id: 'buy-box', block: 'sgs/buybox', required: true, kind: 'buybox', find: { surface: 'buybox' } };
const SIDE = { 1440: { x: 100, y: 200, w: 600, h: 600 }, 768: { x: 32, y: 200, w: 704, h: 700 }, 375: { x: 20, y: 150, w: 335, h: 335 } };
const COL = { 1440: { x: 760, y: 200, w: 500, h: 900 }, 768: { x: 32, y: 930, w: 704, h: 900 }, 375: { x: 20, y: 500, w: 335, h: 900 } };
const el = ( tpl, parent, tag, own = '', extra = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: parent ? `Root/${ parent }#0` : 'Root/0#0', tag, template: 'Root', tpl, srcOwnText: own, words: extra.words ?? own, allText: extra.allText ?? extra.words ?? own, snippet: `<${ tag }>`, visible: extra.visible ?? { 375: true, 768: true, 1440: true }, membership: [], position: { 1440: 'static' }, ...( extra.box ? { box: extra.box } : {} ) } );
const SOURCE = `<x-dc><div></div></x-dc>
<script type="text/x-dc" data-dc-script>
class Product {
  renderVals() {
    const cur = window.EC.product( 'aviator' );
    const inStock = cur.id % 4 !== 0;
    const stockLabel = inStock ? 'In stock, dispatched tomorrow' : 'Ordered in from the brand';
    return { cur, stockLabel, note: cur.description };
  }
}
</script>`;
// main > grid > [ gallery [ picture ], column [ h1, price row [ price ], STOCK LINE [ dot, words ], options [ label, picker > choice ], add row > button, note ] ];
// `pricesFirst: false` draws the price row and the stock line after the add row.
const ELEMENTS = ( { stock = el( 22, 5, 'div', '{{ stockLabel }}', { words: 'In stock, dispatched tomorrow' } ), pricesFirst = true, extra = [] } = {} ) => [
	el( 1, null, 'main' ), el( 2, 1, 'div' ), el( 3, 2, 'div', '', { box: SIDE } ), el( 4, 3, 'div' ),
	el( 5, 2, 'div', '', { box: COL } ), el( 6, 5, 'h1', '{{ cur.name }}', { words: 'Aviator' } ),
	...( pricesFirst ? [ el( 20, 5, 'div', '', { allText: '£139 RRP £171' } ), el( 21, 20, 'span', '{{ cur.priceLabel }}', { words: '£139' } ), stock ] : [] ),
	el( 8, 5, 'div' ), el( 9, 8, 'span', 'Size' ), el( 10, 8, 'div' ), el( 11, 10, 'button', '{{ o.name }}', { words: 'Small' } ),
	el( 12, 5, 'div' ), el( 13, 12, 'button', '{{ addLabel }}', { words: 'Add to bag' } ),
	...( pricesFirst ? [] : [ el( 20, 5, 'div', '', { allText: '£139 RRP £171' } ), el( 21, 20, 'span', '{{ cur.priceLabel }}', { words: '£139' } ), stock ] ),
	el( 14, 5, 'div', 'Free delivery' ), ...extra,
	el( 23, 22, 'span' ),
];
const n = ( name, tpl, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks, ...( tpl ? { draftRef: { tpl: `Root/${ tpl }#0` } } : {} ) } );
const TREE = ( pricesFirst = true ) => [ n( 'sgs/container', 1, {}, [
	n( 'sgs/media', 4 ), n( 'sgs/heading', 6, { content: 'Aviator' } ), ...( pricesFirst ? [ n( 'sgs/text', 21, { text: '£139' } ), n( 'sgs/label', 22, { text: 'In stock, dispatched tomorrow', dot: true } ) ] : [] ),
	n( 'sgs/label', 9, { text: 'Size' } ), n( 'sgs/option-picker', 10, {}, [ n( 'sgs/button', 11, { label: 'Small' } ) ] ),
	n( 'sgs/button', 13, { label: 'Add to bag' } ),
	...( pricesFirst ? [] : [ n( 'sgs/text', 21, { text: '£139' } ), n( 'sgs/label', 22, { text: 'In stock, dispatched tomorrow', dot: true } ) ] ),
	n( 'sgs/text', 14, { text: 'Free delivery' } ),
] ) ];
const part = ( id, home, locators, sample ) => ( { id, label: id, home, write: null, locators, sample } );
const RECORD = () => ( { surfaces: [ { kind: 'buybox', file: 'Product.dc.html', parts: [
	part( 'buybox-price', { type: 'built-in', block: 'sgs/buybox' }, [ 'Product/21' ], [ '{{ cur.priceLabel }}' ] ),
	part( 'buybox-option-picker', { type: 'setting', block: 'sgs/buybox', settings: [ 'pickerStyle' ] }, [ 'Product/11' ], [ '{{ o.name }}' ] ),
	part( 'buybox-add-to-basket', { type: 'setting', block: 'sgs/buybox', settings: [ 'addToCartLabel' ] }, [ 'Product/13' ], [ '{{ addLabel }}' ] ),
] } ] } );
const FIELDS = { name: [ 'name' ], description: [ 'description' ], price: [ 'price' ] };
const ctx = ( over = {} ) => ( { key: 'single-product', tree: TREE(), inventory: { elements: ELEMENTS() }, shopParts: RECORD(), draftFile: 'Product.dc.html', draftSource: SOURCE, productFields: FIELDS, ...over } );
const names = ( list ) => list.map( ( x ) => `${ x.name } ${ x.draftRef?.tpl || '' }`.trim() );
const box = ( got ) => got.tree[ 0 ].innerBlocks.find( ( b ) => 'sgs/buybox' === b.name );

test( 'MUST FAIL: the stock line the draft draws after the price is the buy box\'s own: its block is dropped, the buy box shows it above its pickers', () => {
	const got = place( ctx(), PIECE );
	assert.equal( got.problems, undefined );
	const b = box( got );
	assert.deepEqual( names( b.innerBlocks ), [ 'sgs/heading Root/6#0', 'sgs/text Root/14#0' ] );
	assert.deepEqual( b.attributes, { showQuantity: true, stackBelow: 'tablet', extrasBeforeCount: 1, showStockStatus: true, stockLinePosition: 'above' } );
	assert.ok( ! JSON.stringify( got.tree ).includes( 'Root/22#0' ), 'the stock label is not kept beside the buy box' );
	assert.ok( got.placed[ 0 ].run.includes( 'Root/22#0' ), 'the line is listed with the elements the buy box draws' );
	assert.match( got.notes.join( '\n' ), /the draft's stock line Root\/22#0 is the stock status sgs\/buybox draws itself.*showStockStatus, stockLinePosition above/ );
} );

test( 'MUST FAIL: a stock line the draft draws after the controls keeps the block\'s own position (below), still dropped as the block\'s own', () => {
	const got = place( ctx( { tree: TREE( false ), inventory: { elements: ELEMENTS( { pricesFirst: false } ) } } ), PIECE );
	const b = box( got );
	assert.equal( b.attributes.showStockStatus, true );
	assert.equal( b.attributes.stockLinePosition, undefined );
	assert.ok( ! JSON.stringify( got.tree ).includes( 'Root/22#0' ) );
} );

test( 'negative controls: authored words, a product field, a control, an amount, a hidden line or no draft code keep the block beside the buy box', () => {
	const kept = ( c ) => {
		const got = place( c, PIECE );
		assert.equal( box( got ).attributes.showStockStatus, undefined );
		assert.ok( JSON.stringify( got.tree ).includes( 'Root/22#0' ), 'the block stays' );
		return got;
	};
	// The words are authored, not computed.
	kept( ctx( { inventory: { elements: ELEMENTS( { stock: el( 22, 5, 'div', 'Free returns', { words: 'Free returns' } ) } ) } } ) );
	// The words are a field of the product record (its description).
	kept( ctx( { inventory: { elements: ELEMENTS( { stock: el( 22, 5, 'div', '{{ cur.description }}', { words: 'Soft cookies' } ) } ) } } ) );
	// The element holds a control.
	kept( ctx( { inventory: { elements: ELEMENTS( { stock: el( 22, 5, 'button', '{{ stockLabel }}', { words: 'In stock' } ) } ) } } ) );
	// The words hold an amount.
	kept( ctx( { inventory: { elements: ELEMENTS( { stock: el( 22, 5, 'div', '{{ stockLabel }}', { words: 'From £9' } ) } ) } } ) );
	// The line is hidden at every width.
	kept( ctx( { inventory: { elements: ELEMENTS( { stock: el( 22, 5, 'div', '{{ stockLabel }}', { words: 'In stock', visible: { 375: false, 768: false, 1440: false } } ) } ) } } ) );
	// No source of the draft's code to prove the words are computed.
	kept( ctx( { draftSource: null } ) );
} );

test( 'MUST FAIL: the line is read after the price row only: words elsewhere, or before the price, are no stock line; the position is read from the run', () => {
	const index = inventoryIndex( { elements: ELEMENTS() } );
	assert.equal( stockLineOf( { index, price: [ 'Root/21#0' ], column: 'Root/5#0' } ), 'Root/22#0' );
	// No price the block draws, no row to follow.
	assert.equal( stockLineOf( { index, price: [], column: 'Root/5#0' } ), null );
	// A price that holds no amount is no price row: a heading in a wrapper, followed by words, has no stock line after it.
	const other = inventoryIndex( { elements: [ el( 5, null, 'div' ), el( 30, 5, 'div' ), el( 31, 30, 'span', '{{ cur.name }}', { words: 'Aviator' } ), el( 32, 5, 'div', '{{ stockLabel }}', { words: 'In stock' } ) ] } );
	assert.equal( stockLineOf( { index: other, price: [ 'Root/31#0' ], column: 'Root/5#0' } ), null );
	assert.equal( stockLineOf( { index: other, price: [ 'Root/31#0' ], column: 'Root/5#0', status: () => true } ), null );
	// A column that does not hold the line.
	assert.equal( stockLineOf( { index, price: [ 'Root/21#0' ], column: 'Root/3#0' } ), null );
	// The status predicate decides.
	assert.equal( stockLineOf( { index, price: [ 'Root/21#0' ], column: 'Root/5#0', status: () => false } ), null );
	assert.equal( stockPosition( index, 'Root/22#0', [ 'Root/8#0', 'Root/12#0' ] ), 'above' );
	assert.equal( stockPosition( index, 'Root/22#0', [ 'Root/1#0' ] ), 'below' );
} );
