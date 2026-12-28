// A related list's columns come from the draft's grid, not from how many cards it drew (lib/template-piece-related.mjs, lib/grid-track.mjs):
// an auto-fill grid is the collection's minimum card width per device (sgsCardMinWidth), a fixed grid its column count. The fixtures carry
// the measured boxes of Eye Care's product page (a "More from" row of 2 cards and a "Similar" row of 4 on a grid of minmax(250px, 1fr) with
// an 18px gap, 150px and 10px on the phone). Tests marked MUST FAIL fail without the grid reading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-related.mjs';
import { gridKind, minWidthAt, gridOf } from '../lib/grid-track.mjs';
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

test( 'MUST FAIL: an auto-fill grid of 4 cards is the collection\'s minimum card width per device, not a column count of the cards drawn', () => {
	const a = collection( run() );
	assert.deepEqual( a.sgsCardMinWidth, { desktop: '250px', mobile: '150px' }, 'tablet holds the desktop minimum, so it is left blank and inherits' );
	assert.equal( a.displayLayout.columns, 4, 'the column count is the list\'s own count, never the cards a row happens to draw' );
} );

test( 'MUST FAIL: an auto-fill grid drawing only 2 cards reads its track count from the card\'s width, so the minimum is the same as the 4-card grid\'s', () => {
	const got = run( { cards: 2 } );
	assert.deepEqual( collection( got ).sgsCardMinWidth, { desktop: '250px', mobile: '150px' } );
	assert.match( got.notes.join( '\n' ), /minimum card width/ );
	assert.deepEqual( got.placed[ 0 ].cardMinWidth, { desktop: '250px', mobile: '150px' } );
} );

test( 'MUST FAIL: a fixed grid of 4 columns drawing 2 cards is 4 columns, with no minimum card width', () => {
	const layout = { 1440: { W: 1336, w: 319, gap: 20, per: 4 }, 768: { W: 664, w: 319, gap: 20, per: 4 }, 375: { W: 335, w: 319, gap: 20, per: 4 } };
	const a = collection( run( { style: FIXED( 4 ), layout, cards: 2 } ) );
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

// A fixed grid of 3 columns at 1440 (in a capped, centred 1240px box inside 40px page padding), 2 below.
test( 'MUST FAIL: a fixed grid\'s desktop minimum holds its count down to 1024, not only at 1440', () => {
	const layout = { 1440: { W: 1240, w: 394, gap: 28, per: 3 }, 768: { W: 704, w: 338, gap: 28, per: 2 }, 375: { W: 335, w: 153.5, gap: 28, per: 2 } };
	const inventory = { elements: elements( { style: FIXED( 3 ), cards: 3, layout } ) };
	const shell = ( key, parentKey, box, pad ) => ( { key, parentKey, tag: 'div', template: 'Root', tpl: key, attrs: {}, visible: VIS, membership: [], box, resolved: { 1440: { 'padding-left': pad, 'padding-right': pad } } } );
	inventory.elements[ 0 ].parentKey = 'Root/0#0';
	inventory.elements[ 0 ].box = { 375: { x: 20, w: 335 }, 768: { x: 32, w: 704 }, 1440: { x: 100, w: 1240 } };
	inventory.elements[ 2 ].box = { 375: { x: 20, w: 335 }, 768: { x: 32, w: 704 }, 1440: { x: 100, w: 1240 } };
	inventory.elements.push( shell( 'Root/0#0', null, { 375: { x: 0, w: 375 }, 768: { x: 0, w: 768 }, 1440: { x: 0, w: 1440 } }, '40px' ) );
	inventory.elements.filter( ( e ) => 'Root/4' === e.key.split( '#' )[ 0 ] ).forEach( ( e, i ) => {
		e.box = { 375: { x: 20 + ( i % 2 ) * 181.5, y: 900 + Math.floor( i / 2 ) * 420, w: 153.5, h: 400 }, 768: { x: 32 + ( i % 2 ) * 366, y: 900 + Math.floor( i / 2 ) * 420, w: 338, h: 400 }, 1440: { x: 100 + i * 422, y: 900, w: 394.7, h: 400 } };
	} );
	const got = place( { key: 'single-product', tree: tree( 3 ), inventory, draftSource: SOURCE, catalogue: { source: { idKey: 'id' }, products: [] } }, PIECE );
	const min = parseFloat( collection( got ).sgsCardMinWidth.desktop );
	assert.ok( min <= 296 && min >= 290, `3 columns in 944px and in 1240px, got ${ min }` );
} );
