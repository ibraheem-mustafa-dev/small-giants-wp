// A related list's columns come from the draft's grid, not from how many cards it drew (lib/template-piece-related.mjs, lib/grid-track.mjs):
// an auto-fill grid is the collection's minimum card width per device (sgsCardMinWidth), a fixed grid its column count. The fixtures carry
// the measured boxes of Eye Care's product page (a "More from" row of 2 cards and a "Similar" row of 4 on a grid of minmax(250px, 1fr) with
// an 18px gap, 150px and 10px on the phone). Tests marked MUST FAIL fail without the grid reading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-related.mjs';
import { columnsAt, gridKind, minWidthAt, gridOf } from '../lib/grid-track.mjs';
import { inventoryIndex } from '../lib/template-piece-draft.mjs';

const PIECE = { id: 'related', block: 'woocommerce/product-collection', required: false, once: false, kind: 'related' };
const SOURCE = `<x-dc><div></div></x-dc>
<script type="text/x-dc" data-dc-script>
class Product {
  renderVals() {
    const products = window.EC.products;
    const p = products[ 0 ];
    const related = products.filter( ( x ) => x.id !== p.id ).slice( 0, 4 );
    return { p, related };
  }
}
</script>`;
const FILL = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 18px;';
const FIXED = ( n ) => `display: grid; grid-template-columns: repeat(${ n }, 1fr); gap: 18px;`;
const VIS = { 375: true, 768: true, 1440: true };
const el = ( tpl, parent, tag, extra = {} ) => ( { key: `Root/${ tpl }#${ extra.copy ?? 0 }`, parentKey: parent ? `Root/${ parent }#0` : 'Root/0#0', tag, template: 'Root', tpl, srcOwnText: extra.own ?? '', words: extra.own ?? '', snippet: `<${ tag }>`, attrs: extra.style ? { style: extra.style } : {}, visible: VIS, membership: extra.membership || [], position: { 1440: 'static' }, ...( extra.box ? { box: extra.box } : {} ) } );
const LOOP = [ { kind: 'sc-for', list: '{{ related }}', as: 'rp', tpl: '9' } ];

// A row of cards measured at the three widths: per width { W, w (card width), gap, per (cards a row), top }.
const LAYOUT = {
	1440: { W: 1336, w: 252.8, gap: 18, per: 5 },
	768: { W: 664, w: 323, gap: 18, per: 2 },
	375: { W: 335, w: 162.5, gap: 10, per: 2 },
};
const X0 = { 1440: 52, 768: 52, 375: 20 };
const cardBox = ( i, layout ) => Object.fromEntries( Object.entries( layout ).map( ( [ width, l ] ) => {
	const row = Math.floor( i / l.per );
	return [ width, { x: X0[ width ] + ( i % l.per ) * ( l.w + l.gap ), y: 900 + row * 420, w: l.w, h: 400 } ];
} ) );
const holderBox = ( layout ) => Object.fromEntries( Object.entries( layout ).map( ( [ width, l ] ) => [ width, { x: X0[ width ], y: 900, w: l.W, h: 400 } ] ) );

// section > [ heading, grid > N copies of a card ].
const elements = ( { style, cards, layout = LAYOUT } ) => [
	el( 1, null, 'section' ), el( 2, 1, 'h2', { own: 'Similar shapes' } ), el( 3, 1, 'div', { style, box: holderBox( layout ) } ),
	...Array.from( { length: cards }, ( _, c ) => el( 4, 3, 'div', { copy: c, membership: LOOP, box: cardBox( c, layout ) } ) ),
];
const n = ( name, key, innerBlocks = [] ) => ( { name, attributes: {}, innerBlocks, draftRef: { tpl: key } } );
const tree = ( cards ) => [ n( 'sgs/container', 'Root/1#0', [ n( 'sgs/heading', 'Root/2#0' ), n( 'sgs/container', 'Root/3#0', Array.from( { length: cards }, ( _, c ) => n( 'sgs/container', `Root/4#${ c }` ) ) ) ] ) ];
const run = ( { style = FILL, cards = 4, layout = LAYOUT } = {} ) => place( { key: 'single-product', tree: tree( cards ), inventory: { elements: elements( { style, cards, layout } ) }, draftSource: SOURCE, catalogue: { source: { idKey: 'id' }, products: [] } }, PIECE );
// The collection's settings: what it carries and what the builder decided (the painting ones travel as `decided`).
const collection = ( got ) => ( { ...got.tree[ 0 ].innerBlocks[ 1 ].attributes, ...got.tree[ 0 ].innerBlocks[ 1 ].decided } );
// The column count per device of the product list inside it.
const listColumns = ( got ) => got.tree[ 0 ].innerBlocks[ 1 ].innerBlocks[ 0 ].decided?.sgsShopGridColumns;

test( 'MUST FAIL: an auto-fill grid of 4 cards is the collection\'s minimum card width per device, not a column count of the cards drawn', () => {
	const a = collection( run() );
	assert.deepEqual( a.sgsCardMinWidth, { desktop: '250px', mobile: '150px' }, 'tablet holds the desktop minimum, so it is left blank and inherits' );
	assert.equal( a.displayLayout.columns, 4, 'the column count is the list\'s own count, never the cards a row happens to draw' );
	assert.equal( listColumns( run() ), undefined, 'a grid stating a minimum width states no count' );
} );

test( 'MUST FAIL: an auto-fill grid drawing only 2 cards reads its track count from the card\'s width, so the minimum is the same as the 4-card grid\'s', () => {
	const got = run( { cards: 2 } );
	assert.deepEqual( collection( got ).sgsCardMinWidth, { desktop: '250px', mobile: '150px' } );
	assert.match( got.notes.join( '\n' ), /minimum card width/ );
	assert.deepEqual( got.placed[ 0 ].cardMinWidth, { desktop: '250px', mobile: '150px' } );
} );

test( 'MUST FAIL: a fixed grid of 4 columns drawing 2 cards is 4 columns, with no minimum card width', () => {
	const layout = { 1440: { W: 1336, w: 319, gap: 20, per: 4 }, 768: { W: 664, w: 151, gap: 20, per: 4 }, 375: { W: 335, w: 68.75, gap: 20, per: 4 } };
	const got = run( { style: FIXED( 4 ), layout, cards: 2 } );
	const a = collection( got );
	assert.deepEqual( listColumns( got ), { desktop: 4 }, 'the tablet and the phone inherit the same count' );
	assert.equal( a.displayLayout.columns, 4, 'the draft\'s own count, not the 2 cards it drew' );
	assert.equal( a.sgsCardMinWidth, undefined, 'a fixed grid has no minimum card width' );
	const index = inventoryIndex( { elements: elements( { style: FIXED( 4 ), cards: 2, layout } ) } );
	assert.match( minWidthAt( gridOf( { index, listing: index.byKey.get( 'Root/3#0' ) } ), 'Desktop', { sparse: true } ).why, /fixes its column count/ );
} );

test( 'NEGATIVE: a grid with no template of its own keeps the cards a row draws, and writes no minimum', () => {
	const a = collection( run( { style: 'display: flex; gap: 18px;' } ) );
	assert.equal( a.sgsCardMinWidth, undefined );
	assert.equal( a.displayLayout.columns, 4, 'the four cards of the first row at 1440' );
	const two = collection( run( { style: 'display: flex; gap: 18px;', cards: 2 } ) );
	assert.equal( two.displayLayout.columns, 2 );
} );

test( 'NEGATIVE: one card has no gap to read, and cards that cannot share the grid\'s tracks decide no minimum', () => {
	const one = collection( run( { cards: 1 } ) );
	assert.equal( one.sgsCardMinWidth, undefined );
	const index = inventoryIndex( { elements: elements( { style: FILL, cards: 2 } ) } );
	const g = gridOf( { index, listing: index.byKey.get( 'Root/3#0' ) } );
	assert.equal( g.kind, 'auto' );
	assert.equal( g.declaredMin, 250 );
	assert.equal( minWidthAt( g, 'Desktop' ).why.includes( 'every card sits in the first row' ), true, 'the shop leaves a sparse listing undecided' );
	assert.equal( minWidthAt( g, 'Desktop', { sparse: true } ).value, 250 );
	// Two cards each 1000px wide in a 1336px grid with an 18px gap: the grid has one track, not the two cards' row.
	const wide = { ...g, tiers: { ...g.tiers, Desktop: { ...g.tiers.Desktop, cardW: 1000 } } };
	assert.match( minWidthAt( wide, 'Desktop', { sparse: true } ).why, /do not share the tracks/ );
} );

test( 'a width the draft draws one card a row has no gap to read: its tier holds the tier above and says why', () => {
	const stacked = { ...LAYOUT, 375: { W: 335, w: 335, gap: 10, per: 1 } };
	const got = run( { layout: stacked } );
	assert.deepEqual( collection( got ).sgsCardMinWidth, { desktop: '250px' }, 'mobile writes nothing, so it inherits the tablet minimum' );
	assert.match( got.notes.join( '\n' ), /no minimum card width at mobile: one card a row at 375/ );
} );

test( 'gridKind reads a fixed count and an auto-fill minimum from the holder\'s template', () => {
	assert.deepEqual( gridKind( el( 1, null, 'div', { style: FIXED( 4 ) } ) ), { kind: 'fixed', template: 'repeat(4, 1fr)', declaredMin: null, fixedCount: 4 } );
	assert.deepEqual( gridKind( el( 1, null, 'div', { style: FILL } ) ), { kind: 'auto', template: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', declaredMin: 250, fixedCount: null } );
	assert.deepEqual( gridKind( el( 1, null, 'div', { style: 'display: flex;' } ) ), { kind: null, template: '', declaredMin: null, fixedCount: null } );
} );

const row = ( W, per, gap = 28 ) => ( { W, gap, per, w: ( W + gap ) / per - gap } );

test( 'MUST FAIL: a fixed grid the draft re-declares per device is its column count per device on the product list, with no minimum card width', () => {
	const got = run( { style: FIXED( 3 ), cards: 3, layout: { 1440: row( 1240, 3 ), 768: row( 704, 2 ), 375: row( 335, 2 ) } } );
	assert.deepEqual( listColumns( got ), { desktop: 3, tablet: 2 }, 'the phone draws the same count as the tablet, so it is left blank and inherits' );
	assert.equal( collection( got ).sgsCardMinWidth, undefined );
	assert.deepEqual( got.placed[ 0 ].gridColumns, { desktop: 3, tablet: 2 } );
	assert.match( got.notes.join( '\n' ), /writes the column count per device/ );
} );

test( 'MUST FAIL: a count no minimum card width could give is still written: one card a row, and six narrow ones', () => {
	assert.deepEqual( listColumns( run( { style: FIXED( 3 ), cards: 3, layout: { 1440: row( 1240, 3 ), 768: row( 704, 3 ), 375: row( 335, 1 ) } } ) ), { desktop: 3, mobile: 1 } );
	assert.deepEqual( listColumns( run( { style: FIXED( 6 ), cards: 6, layout: { 1440: row( 700, 6 ), 768: row( 700, 6 ), 375: row( 335, 2 ) } } ) ), { desktop: 6, mobile: 2 } );
} );

test( 'MUST FAIL: a width that does not tell its columns takes the one above, and the widths that tell theirs are still written', () => {
	const got = run( { style: FIXED( 3 ), cards: 3, layout: { 1440: row( 1240, 3 ), 768: row( 704, 2 ), 375: { W: 335, gap: 10, per: 3, w: 160 } } } );
	assert.deepEqual( listColumns( got ), { desktop: 3, tablet: 2 }, 'three 160px cards share no 335px grid, so the phone inherits the tablet count' );
	assert.match( got.notes.join( '\n' ), /no column count at mobile, which takes the one above: 3 cards of 160px/ );
} );

test( 'MUST FAIL: cards of uneven columns never count fewer columns than the row draws', () => {
	const index = inventoryIndex( { elements: elements( { style: FIXED( 3 ), cards: 3, layout: { ...LAYOUT, 1440: { W: 1240, gap: 28, per: 3, w: 600 } } } ) } );
	const g = gridOf( { index, listing: index.byKey.get( 'Root/3#0' ) } );
	assert.match( columnsAt( g, 'Desktop' ).why, /do not share the tracks/ );
	assert.equal( listColumns( run( { style: FIXED( 3 ), cards: 3, layout: { ...LAYOUT, 1440: { W: 1240, gap: 28, per: 3, w: 600 } } } ) ), undefined );
} );

test( 'one count for both kinds of grid: the columns a minimum card width is read from are the ones a fixed grid is given', () => {
	for ( const cards of [ 2, 4, 7 ] ) {
		const index = inventoryIndex( { elements: elements( { style: FILL, cards } ) } );
		const g = gridOf( { index, listing: index.byKey.get( 'Root/3#0' ) } );
		assert.equal( columnsAt( g, 'Desktop' ).columns, 5 );
		assert.equal( minWidthAt( g, 'Desktop', { sparse: true } ).columns, 5 );
		assert.equal( columnsAt( { ...g, kind: 'fixed' }, 'Desktop' ).columns, 5 );
	}
} );

test( 'NEGATIVE: a fixed grid showing one card tells no count per device: its declared columns stand and the note says why', () => {
	const got = run( { style: FIXED( 3 ), cards: 1 } );
	assert.equal( listColumns( got ), undefined );
	assert.equal( collection( got ).displayLayout.columns, 3 );
	assert.match( got.notes.join( '\n' ), /no column count per device: the draft shows too few cards/ );
} );
