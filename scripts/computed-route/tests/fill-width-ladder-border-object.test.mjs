// The width ladder's rung 2 (lib/fill-width-ladder.mjs) wrote a per-device border member straight into a border object setting as
// the bare keyword (`chromeRowBorder = { desktop: "solid", tablet: "solid", mobile: "solid" }`), which replaced the width and colour
// the object held and drew no border (MM-196, MM-017). A border object is written through the resolver as one member of each device's
// object, and its holdsValue refuses a bare value. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites, holdsValue } from '../lib/fill-width-ladder.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const BORDER = 'border-color,border-style,border-width';
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/ruled', title: 'Ruled', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		{ block_slug: 'sgs/ruled', attr_name: 'ruleBorder', attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1, role: 'layout', css_property: BORDER, css_element: 'wrapper' },
		{ block_slug: 'sgs/ruled', attr_name: 'ruleStyle', attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1, role: 'layout', css_property: 'border-style', css_element: 'other' },
	],
} ) );
const W = [ 375, 768, 1440 ];
const TIER = { 375: 'mobile', 768: 'tablet', 1440: 'desktop' };
const style = { 375: 'none', 768: 'solid', 1440: 'solid' };
const world = () => {
	const flat = [ { name: 'sgs/ruled', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/ruled', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 200, h: 30 }, layoutDisplay: 'block', styles: { display: 'block', 'border-bottom-style': style[ w ] } } } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
};
const cal = { settings: { ruleBorder: { slot: '' } }, elements: { '': Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ) } };
const row = { node: 'n0', block: 'sgs/ruled', slot: '', property: 'border-bottom-style', value: JSON.stringify( style ), reason: 'shape: none cannot be held' };
// The resolver as the route's: it puts a border property into its member of each device's object.
const asked = [];
const resolver = ( { draft, prop } ) => {
	asked.push( draft );
	const member = /(width|style|color)$/.exec( prop )[ 1 ].replace( 'color', 'colour' );
	return { status: 'written', writes: [ { attr: 'ruleBorder', value: Object.fromEntries( Object.entries( draft ).map( ( [ w, v ] ) => [ TIER[ w ], { [ member ]: v } ] ) ), merge: 'deep' } ], included: Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, true ] ) ) };
};
const run = ( w ) => widthLadderWrites( { earlier: [], nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ row ], calFor: () => cal, scope: 'drawer', resolver, date: '2026-12-18' } );

test( 'MUST FAIL: a per-device border style is one member of each device\'s border object, never the bare keyword per device', () => {
	const w = world();
	const r = run( w );
	assert.equal( r.unmapped.length, 0 );
	assert.deepEqual( w.flat[ 0 ].attributes.ruleBorder, { mobile: { style: 'none' }, desktop: { style: 'solid' } } );
	assert.ok( asked.length > 0, 'the resolver placed it' );
} );

test( 'MUST FAIL: the style member merges with a width member already written, never replacing the object', () => {
	const w = world();
	w.flat[ 0 ].attributes.ruleBorder = { desktop: { width: '1px', colour: '#EADBC0' }, tablet: { width: '1px' } };
	run( w );
	assert.deepEqual( w.flat[ 0 ].attributes.ruleBorder.desktop, { width: '1px', colour: '#EADBC0', style: 'solid' } );
	assert.deepEqual( w.flat[ 0 ].attributes.ruleBorder.tablet, { width: '1px' }, 'a tablet equal to the desktop is written nowhere' );
	assert.deepEqual( w.flat[ 0 ].attributes.ruleBorder.mobile, { style: 'none' } );
} );

test( 'a resolver that cannot place the member writes nothing bare into the object', () => {
	const w = world();
	const refuse = () => ( { status: 'gap', gap: 'shape', detail: 'none cannot be held' } );
	widthLadderWrites( { earlier: [], nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ row ], calFor: () => cal, scope: 'drawer', resolver: refuse, date: '2026-12-18' } );
	assert.equal( w.flat[ 0 ].attributes.ruleBorder, undefined );
} );

test( 'MUST FAIL: holdsValue refuses a bare value for a border object and accepts an object per device', () => {
	assert.equal( holdsValue( db, 'sgs/ruled', 'ruleBorder', { desktop: 'solid', tablet: 'solid' } ), false );
	assert.equal( holdsValue( db, 'sgs/ruled', 'ruleBorder', { desktop: { style: 'solid' } } ), true );
} );

test( 'negative control: a tier of one border property (border-style alone) still holds the bare keyword', () => {
	assert.equal( holdsValue( db, 'sgs/ruled', 'ruleStyle', { desktop: 'solid', tablet: 'none' } ), true );
} );
