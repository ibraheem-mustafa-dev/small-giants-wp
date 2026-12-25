// R161: the related-products row keeps the draft's count and gap at each width (MM-164). The draft (Product.dc.html) draws
// `.slice( 0, m ? 2 : 3 )` cards: three at 1440 and 768 with gaps 28px and 22px, two at 375 with a 14px gap and no sideways scroll.
// lib/template-piece-related.mjs::countOf takes the largest count (3), and the per-device counts and gaps are lost. Fixture: the grid-test
// layout of tests/template-piece-related-grid.test.mjs with Mama's counts and gaps. The test asserts the outcome (per-device gaps
// 14/22/28 written on the collection; a width-scoped hiding or per-device count for the third card at 375), not the setting names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-related.mjs';
import { gridKind, minWidthAt, gridOf } from '../lib/grid-track.mjs';
import { inventoryIndex } from '../lib/template-piece-draft.mjs';

const PIECE = { id: 'related', block: 'woocommerce/product-collection', required: false, once: false, kind: 'related' };
const SRC = ( decl = 'const m = window.innerWidth < 768;', slice = '0, m ? 2 : 3' ) => `<x-dc><div></div></x-dc>
<script type="text/x-dc" data-dc-script>
class Product {
  renderVals() {
    const products = window.EC.products;
    const p = products[ 0 ];
    ${ decl }
    const related = products.filter( ( x ) => x.id !== p.id ).slice( ${ slice } );
    return { p, related };
  }
}
</script>`;
const SOURCE = SRC();
const FILL = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 18px;';
const FIXED = ( n ) => `display: grid; grid-template-columns: repeat(${ n }, 1fr); gap: 18px;`;
const VIS = { 375: true, 768: true, 1440: true };
const el = ( tpl, parent, tag, extra = {} ) => ( { key: `Root/${ tpl }#${ extra.copy ?? 0 }`, parentKey: parent ? `Root/${ parent }#0` : 'Root/0#0', tag, template: 'Root', tpl, srcOwnText: extra.own ?? '', words: extra.own ?? '', snippet: `<${ tag }>`, attrs: extra.style ? { style: extra.style } : {}, visible: VIS, membership: extra.membership || [], position: { 1440: 'static' }, ...( extra.box ? { box: extra.box } : {} ) } );
const LOOP = [ { kind: 'sc-for', list: '{{ related }}', as: 'rp', tpl: '9' } ];

// A row of cards measured at the three widths: per width { W, w (card width), gap, per (cards a row), top }.
const LAYOUT = {
	1440: { W: 1336, w: 426.7, gap: 28, per: 3 },
	768: { W: 664, w: 206.7, gap: 22, per: 3 },
	375: { W: 335, w: 160.5, gap: 14, per: 2 },
};
// The rendered draft shows two of its three cards on a phone.
const TWO_ON_A_PHONE = { 1440: 3, 768: 3, 375: 2 };
const X0 = { 1440: 52, 768: 52, 375: 20 };
const cardBox = ( i, layout ) => Object.fromEntries( Object.entries( layout ).map( ( [ width, l ] ) => {
	const row = Math.floor( i / l.per );
	return [ width, { x: X0[ width ] + ( i % l.per ) * ( l.w + l.gap ), y: 900 + row * 420, w: l.w, h: 400 } ];
} ) );
const holderBox = ( layout ) => Object.fromEntries( Object.entries( layout ).map( ( [ width, l ] ) => [ width, { x: X0[ width ], y: 900, w: l.W, h: 400 } ] ) );

// section > [ heading, grid > N copies of a card ]. `drawn`: how many copies the rendered draft shows at each width (every one unless given).
const elements = ( { style, cards, layout = LAYOUT, drawn = null } ) => [
	el( 1, null, 'section' ), el( 2, 1, 'h2', { own: 'Similar shapes' } ), el( 3, 1, 'div', { style, box: holderBox( layout ) } ),
	...Array.from( { length: cards }, ( _, c ) => ( { ...el( 4, 3, 'div', { copy: c, membership: LOOP, box: cardBox( c, layout ) } ), ...( drawn ? { visible: Object.fromEntries( Object.entries( drawn ).map( ( [ w, k ] ) => [ w, c < k ] ) ) } : {} ) } ) ),
];
const n = ( name, key, innerBlocks = [] ) => ( { name, attributes: {}, innerBlocks, draftRef: { tpl: key } } );
const tree = ( cards ) => [ n( 'sgs/container', 'Root/1#0', [ n( 'sgs/heading', 'Root/2#0' ), n( 'sgs/container', 'Root/3#0', Array.from( { length: cards }, ( _, c ) => n( 'sgs/container', `Root/4#${ c }` ) ) ) ] ) ];
const run = ( { style = FILL, cards = 4, layout = LAYOUT, source = SOURCE, drawn = null } = {} ) => place( { key: 'single-product', tree: tree( cards ), inventory: { elements: elements( { style, cards, layout, drawn } ) }, draftSource: source, catalogue: { source: { idKey: 'id' }, products: [] } }, PIECE );
// The collection's settings: what it carries and what the builder decided (the painting ones travel as `decided`).
const collection = ( got ) => ( { ...got.tree[ 0 ].innerBlocks[ 1 ].attributes, ...got.tree[ 0 ].innerBlocks[ 1 ].decided } );
const text = ( got ) => JSON.stringify( [ collection( got ), got.placed?.[ 0 ] ] );
const has = ( s, n ) => new RegExp( `(?<![\\d.])${ n }(?:px)?(?![\\d.])` ).test( s );

test( 'MUST FAIL: the largest count is the collection\'s page size, and each width keeps the draft\'s gap (28px, 22px, 14px)', () => {
	const got = run( { style: FIXED( 3 ), cards: 3 } );
	assert.equal( collection( got ).query.perPage, 3, 'control: the largest count is the page size' );
	const s = text( got );
	assert.ok( [ 14, 22, 28 ].every( ( g ) => has( s, g ) ), `the per-width gaps 14, 22 and 28 are not written: ${ s.slice( 0, 500 ) }` );
} );

test( 'MUST FAIL: the third card is hidden at 375 where the draft draws two (a width-scoped rule or a per-device count)', () => {
	const s = text( run( { style: FIXED( 3 ), cards: 3, drawn: TWO_ON_A_PHONE } ) );
	assert.ok( /nth-child\(\s*n\s*\+\s*3\s*\)|mobile[^}]{0,60}[^\d.]2(?![\d.])/i.test( s ), `nothing limits the row to 2 cards at 375: ${ s.slice( 0, 500 ) }` );
} );

// Two cards a row at every width (a third wraps), each card half its row less the gap.
const EVENLY = ( gap ) => Object.fromEntries( Object.entries( LAYOUT ).map( ( [ w, l ] ) => [ w, { ...l, gap, per: 2, w: ( l.W + gap ) / 2 - gap } ] ) );
const EVEN = EVENLY( 18 );

test( 'the settings carry the draft\'s gap per device, the count its code gives per device, and the card width that gives each width\'s row', () => {
	const c = collection( run( { style: FIXED( 3 ), cards: 3, drawn: TWO_ON_A_PHONE } ) );
	assert.deepEqual( c.sgsCardGap, { desktop: '28px', tablet: '22px', mobile: '14px' } );
	assert.deepEqual( c.sgsVisibleCards, { mobile: 2 }, 'two cards at 375 (m ? 2 : 3 with m = window.innerWidth < 768), the page size elsewhere' );
	assert.equal( c.query.perPage, 3 );
	// The minimum card width gives 3, 3 and 2 cards a row in 1336, 664 and 335px with those gaps.
	for ( const [ tier, cols ] of [ [ 'desktop', 3 ], [ 'tablet', 3 ], [ 'mobile', 2 ] ] ) {
		const w = parseFloat( c.sgsCardMinWidth?.[ tier ] ?? c.sgsCardMinWidth?.desktop );
		const { W, gap } = { desktop: { W: 1336, gap: 28 }, tablet: { W: 664, gap: 22 }, mobile: { W: 335, gap: 14 } }[ tier ];
		assert.equal( Math.floor( ( W + gap ) / ( w + gap ) ), cols, `${ tier }: ${ JSON.stringify( c.sgsCardMinWidth ) }` );
	}
} );

// The shown product has two others, fewer than the three its list is cut to, so the rendered page tells no cut and the code is read.
test( 'a condition written the other way round, or kept inline, gives the same counts', () => {
	for ( const source of [ SRC( 'const m = 768 > window.innerWidth;' ), SRC( 'const d = window.innerWidth >= 768;', '0, d ? 3 : 2' ), SRC( '', '0, window.innerWidth < 768 ? 2 : 3' ), SRC( 'const m = window.innerWidth < 768;', '0, !m ? 3 : 2' ) ] ) {
		assert.deepEqual( collection( run( { style: FIXED( 3 ), cards: 2, source } ) ).sgsVisibleCards, { mobile: 2 }, source.split( '\n' )[ 5 ] );
	}
} );

test( 'negative control: the same count at every width writes no per-device count, no minimum card width, and one gap', () => {
	const c = collection( run( { style: FIXED( 3 ), cards: 3, layout: EVEN, source: SRC( 'const m = false;', '0, 3' ) } ) );
	assert.equal( c.sgsVisibleCards, undefined );
	assert.equal( c.sgsCardMinWidth, undefined );
	assert.deepEqual( c.sgsCardGap, { desktop: '18px' }, 'the gap is the same at every width, so only the first tier is written' );
	assert.equal( c.displayLayout.columns, 3 );
} );

test( 'negative control: a count that depends on something other than the window\'s width is not read per device', () => {
	const got = run( { style: FIXED( 3 ), cards: 2, source: SRC( 'const m = this.state.compact;' ) } );
	assert.equal( collection( got ).sgsVisibleCards, undefined, 'no count is invented where the code does not say' );
	assert.equal( collection( got ).query.perPage, 3 );
	assert.ok( got.notes.some( ( x ) => /not decided at each width/.test( x ) ), 'and the note says so' );
} );

test( 'negative control: a gap beyond the theme\'s range (64px) is not written', () => {
	assert.equal( collection( run( { style: FIXED( 3 ), cards: 3, layout: EVENLY( 100 ), source: SRC( 'const m = false;', '0, 3' ) } ) ).sgsCardGap, undefined );
} );
