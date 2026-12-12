// A row holding a painted tick circle and words takes the wrapper path (lib/skeleton-inline-flow.mjs::makeInlineFlow, piece). Indus's
// Apply page "Have these ready" list draws each item as a flex row of a wordless painted tick circle (22px, a fill and a round
// border radius, an svg set in at run time) and the item's words. The classifier counted only worded children as pieces, so the row
// became sgs/text and the circle was absorbed: the clone showed the list with no ticks (R087).
// Inputs: tests/fixtures/trade-ready-tick/*.inventory.json, subtrees of the clones' saved skeleton inventories (Indus Apply, Mama's
// Home heading, Eye Care Product price line).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodeAt, rowAt, nodes } from './fix-skeleton-helper.mjs';

const DIR = 'trade-ready-tick';
const ROOT = 'Root>TradeApplication@466#0';
const WORDS = [ 'Your trading and registered business name', 'Companies House and VAT numbers (if you have them)', 'Business and delivery address', 'Owner or director details', 'Two trade references for a credit account' ];
const indus = ( mutate ) => {
	const inv = fixture( DIR, 'indus-apply-ready.inventory.json' );
	mutate?.( inv.elements );
	return propose( inv, { client: 'indus', surface: 'apply' } );
};
const el = ( list, key ) => list.find( ( e ) => key === e.key );

test( 'R087: each Have-these-ready row is a flex container holding the tick circle as an icon and the item\'s own words as one text', () => {
	const r = indus();
	WORDS.forEach( ( words, i ) => {
		const row = `${ ROOT }/95#${ i }`;
		const tick = `${ ROOT }/96#${ i }`;
		assert.equal( rowAt( r, row )?.block, 'sgs/container', `expected the row ${ row } as sgs/container (wrapper path), got ${ rowAt( r, row )?.block }` );
		assert.notEqual( rowAt( r, tick )?.action, 'absorbed', `expected the tick circle ${ tick } kept as a block of its own, got ${ rowAt( r, tick )?.action } (${ rowAt( r, tick )?.reason })` );
		assert.equal( rowAt( r, tick )?.block, 'sgs/icon' );
		const node = nodeAt( r, row );
		assert.equal( node.attributes.layout, 'flex', 'the draft\'s row is a flex row' );
		assert.deepEqual( node.innerBlocks.map( ( k ) => k.name ), [ 'sgs/icon', 'sgs/text' ], 'the circle first, then the words, as the draft orders them' );
		assert.equal( node.innerBlocks[ 0 ].draftRef.tpl, tick );
		assert.equal( node.innerBlocks[ 1 ].attributes.text, words );
	} );
} );

test( 'control: the same row with the circle drawn with no fill, border or svg stays one text (an unpainted flex item is no mark)', () => {
	const r = indus( ( els ) => {
		for ( const e of els.filter( ( x ) => /\/96#\d$/.test( x.key ) ) ) {
			e.attrs.style = 'flex-shrink: 0; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; margin-top: 1px;';
			delete e.resolved[ '1440' ][ 'background-color' ];
			delete e.resolved[ '1440' ][ 'border-top-left-radius' ];
		}
	} );
	for ( const i of [ 0, 1, 4 ] ) {
		assert.equal( rowAt( r, `${ ROOT }/95#${ i }` )?.block, 'sgs/text', `row ${ i }` );
		assert.equal( rowAt( r, `${ ROOT }/96#${ i }` )?.action, 'absorbed', `circle ${ i }` );
	}
} );

test( 'control: a wordless flex item that only holds an svg stays a block of its own, painted or not', () => {
	const r = indus( ( els ) => {
		const rows = els.filter( ( x ) => /\/95#\d$/.test( x.key ) );
		for ( const e of els.filter( ( x ) => /\/96#\d$/.test( x.key ) ) ) {
			e.attrs.style = 'flex-shrink: 0; width: 22px; height: 22px; display: flex;';
			delete e.resolved[ '1440' ][ 'background-color' ];
			delete e.resolved[ '1440' ][ 'border-top-left-radius' ];
			const svg = { ...e, key: `${ e.key }/1#0`, parentKey: e.key, tag: 'svg', attrs: {}, words: '', allText: '', display: 'inline', displayAt: { 375: null, 768: null, 1440: 'inline' }, depth: e.depth + 1, resolved: { 375: null, 768: null, 1440: {} }, box: { 375: null, 768: null, 1440: { x: 0, y: 0, w: 14, h: 14 } }, snippet: '<svg></svg>' };
			els.push( svg );
		}
		assert.equal( rows.length, 5 );
	} );
	assert.equal( rowAt( r, `${ ROOT }/95#1` )?.block, 'sgs/container', 'the wrapper holding an svg is a piece' );
	assert.notEqual( rowAt( r, `${ ROOT }/96#1` )?.action, 'absorbed' );
} );

test( 'control: a wordless painted element that flows in the line (an inline-block dot among words) stays in the text', () => {
	const r = indus( ( els ) => {
		for ( const e of els.filter( ( x ) => /\/96#\d$/.test( x.key ) ) ) {
			e.attrs.style = 'display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: rgba(216, 202, 80, 0.2);';
			e.display = 'inline-block';
			e.displayAt = { 375: null, 768: null, 1440: 'inline-block' };
		}
		for ( const e of els.filter( ( x ) => /\/95#\d$/.test( x.key ) ) ) {
			e.attrs.style = 'padding: 10px 0px;';
			e.display = 'block';
			e.displayAt = { 375: null, 768: null, 1440: 'block' };
		}
	} );
	assert.equal( rowAt( r, `${ ROOT }/95#1` )?.block, 'sgs/text' );
	assert.equal( rowAt( r, `${ ROOT }/96#1` )?.action, 'absorbed' );
} );

test( 'other clients, unchanged: Mama\'s heading with its painted inline pill stays one heading, Eye Care\'s struck-through price stays in its text', () => {
	const mm = propose( fixture( DIR, 'mm-home-heading-pill.inventory.json' ), { client: 'mamas', surface: 'home' } );
	assert.equal( rowAt( mm, 'Root/14#0' )?.block, 'sgs/heading' );
	assert.equal( rowAt( mm, 'Root/15#0' )?.action, 'absorbed', 'the pill is drawn by the heading' );
	assert.equal( nodes( mm.skeleton ).filter( ( n ) => 'sgs/container' === n.name ).length, 0, 'no wrapper was made' );
	const ec = propose( fixture( DIR, 'ec-product-rrp-line.inventory.json' ), { client: 'eye', surface: 'product' } );
	assert.equal( rowAt( ec, 'Root/368#0' )?.block, 'sgs/text' );
	assert.equal( rowAt( ec, 'Root/369#0' )?.action, 'absorbed', 'the line-through span is an inline format of the RRP text' );
	assert.equal( rowAt( ec, 'Root/365#0' )?.block, 'sgs/container', 'the price block is the same wrapper as before' );
	const rule = propose( fixture( DIR, 'mm-checkout-divider.inventory.json' ), { client: 'mamas', surface: 'checkout' } );
	assert.equal( rowAt( rule, 'Root/39#0' )?.block, 'sgs/text', 'the "or pay by card" divider: a dashed rule each side is a line, not a box' );
	assert.equal( rowAt( rule, 'Root/40#0' )?.action, 'absorbed' );
} );

test( 'control: a heading holding a wordless painted element that leaves the line is still the heading (only a painted pill or a click control with words splits it)', () => {
	const inv = fixture( DIR, 'mm-home-heading-pill.inventory.json' );
	const pill = el( inv.elements, 'Root/15#0' );
	pill.display = 'flex';
	pill.displayAt = { 375: 'flex', 768: 'flex', 1440: 'flex' };
	const r = propose( inv, { client: 'mamas', surface: 'home' } );
	assert.equal( rowAt( r, 'Root/14#0' )?.block, 'sgs/heading' );
	assert.equal( rowAt( r, 'Root/15#0' )?.action, 'absorbed' );
} );
