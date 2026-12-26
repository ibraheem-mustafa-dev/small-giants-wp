// A parent's write of a preset at an element a block inside it reads as its own root, where that block wrote the property
// itself, is undone (lib/fill-child-held.mjs::childHeldWrites). Real case, Mama's Contact and Home FAQ 2026-12-09: the
// accordion wrote accordionStyle card for the closed row's ground, which each item already wrote as its backgroundColour, and
// the card preset added an 8px gap between the items and its own shadow. Each case has a negative control.
// Run: node tools/run-tests.mjs tests/fill-child-held-writes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { childHeldWrites } from '../lib/fill-child-held.mjs';

const ref = ( i ) => `cr-ref-ch-${ i }`;
const ROW = '.row:nth-of-type(2)';
const EFFECTS = [ `${ ROW }|box-shadow`, `${ ROW }|margin`, `${ ROW }|background-color` ];
// Node 0 the accordion (part ROW read at the item's element), node 1 the item.
function state( { childWrites = true, effects = EFFECTS, finder = 'T#1', extra = null } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/accordion', parent: null, children: [ 1 ], targets: [ { id: '0:', slot: '', finder: 'L' }, { id: `0:${ ROW }`, slot: ROW, finder: 'T#1' } ] }, { index: 1, name: 'sgs/accordion-item', parent: 0, children: [], targets: [ { id: '1:', slot: '', finder } ] } ];
	const flat = [ { attributes: { className: ref( 0 ), accordionStyle: 'card' } }, { attributes: { className: ref( 1 ), backgroundColour: 'paper' } } ];
	const writes = [ { node: ref( 0 ), index: 0, block: 'sgs/accordion', slot: ROW, prop: 'background-color', attr: 'accordionStyle', before: null, after: 'card', widths: [ 1440 ] } ];
	extra && writes.push( extra );
	childWrites && writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'background-color', attr: 'backgroundColour', before: null, after: 'paper', widths: [ 1440 ] } );
	return { st: { nodes, flat, out: { writes, unmapped: [], settled: [] } }, effectsOf: () => effects };
}

test( 'MUST FAIL: the preset written for a property the item writes itself is undone and settled child-held', () => {
	const { st, effectsOf } = state();
	assert.equal( childHeldWrites( st, effectsOf ), 1 );
	assert.equal( 'accordionStyle' in st.flat[ 0 ].attributes, false );
	assert.equal( st.out.writes.some( ( w ) => 'accordionStyle' === w.attr ), false );
	const row = st.out.settled.find( ( s ) => 'background-color' === s.property );
	assert.equal( row.reason, 'child-held' );
	assert.match( row.detail, /sgs\/accordion-item/ );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, 'paper', 'the item keeps its own write' );
} );

test( 'negative control: a setting that paints nothing else stays', () => {
	const { st, effectsOf } = state( { effects: [ `${ ROW }|background-color` ] } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'card' );
} );

test( 'negative control: an item that did not write the property leaves the preset', () => {
	const { st, effectsOf } = state( { childWrites: false } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'card' );
} );

test( 'negative control: an item reading another element leaves the preset', () => {
	const { st, effectsOf } = state( { finder: 'T#2' } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
} );

test( 'negative control: a write of the same setting at an element no item holds keeps the preset', () => {
	const { st, effectsOf } = state( { extra: { node: ref( 0 ), index: 0, block: 'sgs/accordion', slot: '', prop: 'margin-top', attr: 'accordionStyle', before: null, after: 'card', widths: [ 1440 ] } } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'card' );
} );

test( 'negative control: an item write in another state is no match', () => {
	const { st, effectsOf } = state( { childWrites: false } );
	st.out.writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'background-color', attr: 'backgroundColourHover', before: null, after: 'paper', state: 'hover', widths: [ 1440 ] } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
} );

test( 'a setting with a value before Fill goes back to it', () => {
	const { st, effectsOf } = state();
	st.out.writes[ 0 ].before = 'flush';
	childHeldWrites( st, effectsOf );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'flush' );
} );

test( 'negative control: an item write of another property is no match', () => {
	const { st, effectsOf } = state( { childWrites: false } );
	st.out.writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'color', attr: 'textColour', before: null, after: 'cocoa', widths: [ 1440 ] } );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
} );

// Real case, the clones' help and product accordions 2026-12-25: the flush preset was undone for the item's own divider,
// after the headers' side padding of 0 had been judged equal to what flush paints, so the header kept the block's 20px.
const HEAD = `${ ROW } > .head`;
const needed = ( over = {} ) => ( { node: ref( 0 ), block: 'sgs/accordion', slot: HEAD, property: 'padding-left', value: '0px', reason: 'equal', baseline: 'held-setting', ...over } );

test( 'MUST FAIL: a preset another draft value was judged equal to stays', () => {
	const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	st.out.settled.push( needed() );
	assert.equal( childHeldWrites( st, effectsOf ), 0 );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'card' );
} );

test( 'negative control: a value equal to the block default, or one the preset does not paint, does not keep the preset', () => {
	for ( const row of [ needed( { baseline: 'calibrated-default' } ), needed( { property: 'color' } ), needed( { node: ref( 1 ) } ) ] ) {
		const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
		st.out.settled.push( row );
		assert.equal( childHeldWrites( st, effectsOf ), 1 );
	}
} );

test( 'negative control: a needed preset that paints a gap the draft shows none of is still undone', () => {
	const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	st.out.settled.push( needed(), needed( { slot: ROW, property: 'margin-top', baseline: 'calibrated-default', widths: [ 1440 ] } ) );
	const reads = () => [ { slot: ROW, prop: 'margin-top', read: { 1440: '8px' } } ];
	assert.equal( childHeldWrites( st, effectsOf, reads ), 1 );
	const two = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	two.st.out.settled.push( needed() );
	two.st.out.unmapped.push( { node: ref( 0 ), slot: ROW, property: 'margin-top', value: '0px', widths: [ 1440 ], reason: 'no-setting' } );
	assert.equal( childHeldWrites( two.st, two.effectsOf, reads ), 1 );
	const three = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	three.st.out.settled.push( needed(), needed( { slot: ROW, property: 'margin-top', reason: 'child-held', widths: [ 1440 ] } ) );
	assert.equal( childHeldWrites( three.st, three.effectsOf, reads ), 1 );
} );

// Real case, the clones' help and product accordions 2026-12-26: flush ends the list with no bottom line, the draft's last row has
// one, and the item writes that line itself. Its own write shows it whatever the preset holds.
const line = ( out ) => out.unmapped.push( { node: ref( 0 ), slot: ROW, property: 'border-bottom-width', value: '1px', reason: 'no-setting' } );
const noLine = () => [ { slot: ROW, prop: 'border-bottom-width', read: { 1440: '0px' } } ];

test( 'MUST FAIL: a needed preset stays where the only length it paints otherwise is one the item writes itself', () => {
	const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	st.out.settled.push( needed() );
	line( st.out );
	st.out.writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'border-bottom-width', attr: 'borderWidth', before: null, after: { bottom: '1px' } } );
	assert.equal( childHeldWrites( st, effectsOf, noLine ), 0 );
	assert.equal( st.flat[ 0 ].attributes.accordionStyle, 'card' );
} );

test( 'negative control: the same line no item writes still undoes the preset', () => {
	const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	st.out.settled.push( needed() );
	line( st.out );
	assert.equal( childHeldWrites( st, effectsOf, noLine ), 1 );
} );

test( 'MUST FAIL: the item writing another side of the box that saves this one counts; a box without this side does not', () => {
	for ( const [ box, want ] of [ [ { desktop: { top: '0px', bottom: '1px' } }, 0 ], [ { top: '0px', bottom: '1px' }, 0 ], [ { desktop: { top: '0px' } }, 1 ] ] ) {
		const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
		st.out.settled.push( needed() );
		line( st.out );
		st.flat[ 1 ].attributes.borderWidth = box;
		st.out.writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'border-top-width', attr: 'borderWidth', before: null, after: box } );
		assert.equal( childHeldWrites( st, effectsOf, noLine ), want );
	}
} );

test( 'negative control: an item write of another box that saves a bottom side is no match', () => {
	const { st, effectsOf } = state( { effects: [ ...EFFECTS, `${ HEAD }|padding` ] } );
	st.out.settled.push( needed() );
	line( st.out );
	st.flat[ 1 ].attributes.padding = { top: '4px', bottom: '4px' };
	st.out.writes.push( { node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'padding-top', attr: 'padding', before: null, after: { top: '4px', bottom: '4px' } } );
	assert.equal( childHeldWrites( st, effectsOf, noLine ), 1 );
} );
