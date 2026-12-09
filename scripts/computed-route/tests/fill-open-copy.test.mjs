// A unit the draft shows open at rest takes its closed sibling copies' resting look where the block above holds the open look
// (lib/fill-open-copy.mjs::openCopyRest). Real case, Mama's Home and Contact FAQ 2026-12-09: the first item is open when the page
// loads, so the item block read its yellow ground and 4px shadow as its resting look, and the clone drew it yellow while closed;
// the accordion already holds that look as itemBackgroundOpen and itemShadowOpen. Each case has a negative control.
// Run: node tools/run-tests.mjs tests/fill-open-copy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openCopyRest } from '../lib/fill-open-copy.mjs';

const YELLOW = 'mm-yellow-soft';
const PAPER = 'mm-paper';
const ref = ( i ) => `cr-ref-oc-${ i }`;
// Node 0 the accordion (its part `.one` read open at copy 0's element), nodes 1-3 the items (copies of template T).
function state( { partState = 'open', copyBg = [ PAPER, PAPER ], finders = [ 'T#0', 'T#1', 'T#2' ], parentProps = [ 'background-color' ], names = [ 'sgs/accordion-item', 'sgs/accordion-item', 'sgs/accordion-item' ] } = {} ) {
	const nodes = [
		{ index: 0, name: 'sgs/accordion', parent: null, children: [ 1, 2, 3 ], targets: [ { id: '0:', slot: '', finder: 'L' }, { id: '0:.one', slot: '.one', finder: finders[ 0 ], state: partState } ] },
		...finders.map( ( f, i ) => ( { index: i + 1, name: names[ i ], parent: 0, children: [], targets: [ { id: `${ i + 1 }:`, slot: '', finder: f } ] } ) ),
	];
	const flat = [ { attributes: { className: ref( 0 ), itemBackgroundOpen: YELLOW } }, { attributes: { className: ref( 1 ), backgroundColour: YELLOW, backgroundColourHover: YELLOW } }, ...copyBg.map( ( bg, i ) => ( { attributes: { className: ref( i + 2 ), ...( undefined === bg ? {} : { backgroundColour: bg } ) } } ) ) ];
	const writes = [
		...parentProps.map( ( p ) => ( { node: ref( 0 ), index: 0, block: 'sgs/accordion', slot: '.one', prop: p, attr: 'itemBackgroundOpen', before: null, after: YELLOW, state: 'open' } ) ),
		{ node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'background-color', attr: 'backgroundColour', before: null, after: YELLOW, widths: [ 1440 ] },
		{ node: ref( 1 ), index: 1, block: 'sgs/accordion-item', slot: '', prop: 'font-size', attr: 'fontSize', before: null, after: '16px', widths: [ 1440 ] },
	];
	flat[ 1 ].attributes.fontSize = '16px';
	return { nodes, flat, out: { writes, unmapped: [], settled: [] } };
}

test( 'MUST FAIL: the copy open at rest takes its closed siblings\' resting ground, and the open read is settled parent-held', () => {
	const st = state();
	assert.equal( openCopyRest( st ), 1 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, PAPER );
	const row = st.out.writes.find( ( w ) => w.node === ref( 1 ) && 'backgroundColour' === w.attr );
	assert.equal( row.after, PAPER );
	assert.equal( row.how, 'open-copy-rest' );
	const held = st.out.settled.find( ( s ) => s.node === ref( 1 ) && 'background-color' === s.property );
	assert.equal( held.reason, 'parent-held' );
	assert.match( held.detail, /itemBackgroundOpen/ );
	assert.equal( st.flat[ 1 ].attributes.fontSize, '16px', 'a property the block above does not hold stays the copy\'s own read' );
	assert.equal( st.flat[ 1 ].attributes.backgroundColourHover, YELLOW, 'a setting the copy never wrote this run is left alone' );
} );

test( 'siblings that never set the setting leave it unset on the open copy too', () => {
	const st = state( { copyBg: [ undefined, undefined ] } );
	openCopyRest( st );
	assert.equal( 'backgroundColour' in st.flat[ 1 ].attributes, false );
	assert.equal( st.out.writes.some( ( w ) => w.node === ref( 1 ) && 'backgroundColour' === w.attr ), false );
} );

test( 'negative control: siblings disagreeing leave the copy its own read', () => {
	const st = state( { copyBg: [ PAPER, 'mm-pink' ] } );
	assert.equal( openCopyRest( st ), 0 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, YELLOW );
} );

test( 'negative control: a part read at rest (no state) is not an open look', () => {
	const st = state( { partState: null } );
	assert.equal( openCopyRest( st ), 0 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, YELLOW );
} );

test( 'negative control: the block above holding another property leaves the ground alone', () => {
	const st = state( { parentProps: [ 'box-shadow' ] } );
	assert.equal( openCopyRest( st ), 0 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, YELLOW );
} );

test( 'negative control: siblings of another template or another block are no copies', () => {
	const tpl = state( { finders: [ 'T#0', 'U#1', 'V#2' ] } );
	assert.equal( openCopyRest( tpl ), 0 );
	assert.equal( tpl.flat[ 1 ].attributes.backgroundColour, YELLOW );
	const block = state( { names: [ 'sgs/accordion-item', 'sgs/container', 'sgs/container' ] } );
	assert.equal( openCopyRest( block ), 0 );
	assert.equal( block.flat[ 1 ].attributes.backgroundColour, YELLOW );
} );

test( 'finder objects compare by template', () => {
	const st = state( { finders: [ { tpl: 'T#0' }, { tpl: 'T#1' }, { tpl: 'T#2' } ] } );
	assert.equal( openCopyRest( st ), 1 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, PAPER );
} );

test( 'negative control: finder objects of other templates are no copies', () => {
	const st = state( { finders: [ { tpl: 'T#0' }, { tpl: 'U#1' }, { tpl: 'V#2' } ] } );
	assert.equal( openCopyRest( st ), 0 );
	assert.equal( st.flat[ 1 ].attributes.backgroundColour, YELLOW );
} );

// The open copy's shadow has no setting of its own: an UNMAPPED row, which would become Custom CSS drawing it at rest.
const withShadow = ( copyRow = false ) => {
	const st = state( { parentProps: [ 'background-color', 'box-shadow' ] } );
	st.out.unmapped.push( { node: ref( 1 ), block: 'sgs/accordion-item', slot: '', property: 'box-shadow', value: '4px 4px 0px 0px', reason: 'no-setting: no box-shadow setting' } );
	copyRow && st.out.unmapped.push( { node: ref( 2 ), block: 'sgs/accordion-item', slot: '', property: 'box-shadow', value: '0px 0px 0px 0px', reason: 'no-setting: no box-shadow setting' } );
	return st;
};

test( 'MUST FAIL: the open copy\'s unmapped open-look row is settled parent-held when no copy reports one', () => {
	const st = withShadow();
	openCopyRest( st );
	assert.equal( st.out.unmapped.filter( ( u ) => u.node === ref( 1 ) ).length, 0 );
	const held = st.out.settled.find( ( s ) => s.node === ref( 1 ) && 'box-shadow' === s.property );
	assert.equal( held?.reason, 'parent-held' );
	assert.match( held.detail, /itemBackgroundOpen/ );
} );

test( 'the open copy\'s row is settled when every copy reports one resting value', () => {
	const st = withShadow( true );
	st.out.unmapped.push( { node: ref( 3 ), block: 'sgs/accordion-item', slot: '', property: 'box-shadow', value: '0px 0px 0px 0px', reason: 'no-setting' } );
	openCopyRest( st );
	assert.equal( st.out.unmapped.filter( ( u ) => u.node === ref( 1 ) ).length, 0 );
	assert.match( st.out.settled.find( ( s ) => s.node === ref( 1 ) && 'box-shadow' === s.property ).detail, /copies report 0px 0px 0px 0px/ );
} );

test( 'negative control: copies disagreeing, or only some reporting, keep the open copy\'s row', () => {
	const some = withShadow( true );
	openCopyRest( some );
	assert.equal( some.out.unmapped.filter( ( u ) => u.node === ref( 1 ) ).length, 1, 'one copy of two reports it' );
	const differ = withShadow( true );
	differ.out.unmapped.push( { node: ref( 3 ), block: 'sgs/accordion-item', slot: '', property: 'box-shadow', value: '2px 2px 0px 0px', reason: 'no-setting' } );
	openCopyRest( differ );
	assert.equal( differ.out.unmapped.filter( ( u ) => u.node === ref( 1 ) ).length, 1, 'the copies disagree' );
} );

test( 'negative control: an unmapped row of a property the block above does not hold stays', () => {
	const st = state();
	st.out.unmapped.push( { node: ref( 1 ), block: 'sgs/accordion-item', slot: '', property: 'box-shadow', value: '4px', reason: 'no-setting' } );
	st.out.unmapped.push( { node: ref( 1 ), block: 'sgs/accordion-item', slot: '.x', property: 'background-color', value: 'x', reason: 'no-setting' } );
	openCopyRest( st );
	assert.equal( st.out.unmapped.length, 2 );
} );
