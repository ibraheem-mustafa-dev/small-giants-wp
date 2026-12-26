import test from 'node:test';
import assert from 'node:assert/strict';
import { buyboxTickWrites, paleTickColour } from '../lib/fill-buybox-tick.mjs';
import { parseLogic } from '../lib/intake-ast.mjs';

const logic = ( tick ) => parseLogic( `class Root extends DCLogic { renderVals() { const S = this.state; return { opts: window.STORE.opts.map( ( o ) => { const on = S.picked.includes( o.id ); return { ...o, tick: ${ tick } }; } ) }; } }`, 1 );
const TWO = "on ? ( [ 'a', 'b' ].includes( o.id ) ? '#222222' : '#FFFFFF' ) : 'transparent'";
const facts = ( words = '✓', shown = [ 'transparent', '#FFFFFF' ] ) => ( { elements: { 'P/1': {
	template: { words, holes: [ { id: 'style:color#0', where: 'style:color', path: 'o.tick' } ], membership: { scFor: [ { key: 'P/0', list: '{{ opts }}', as: 'o' } ] } },
	logic: { holes: { 'style:color#0': { 1440: { v: shown.map( ( v ) => ( { t: 'string', v } ) ) } } } },
} } } );

test( 'the colour the logic draws a tick in beyond the one on screen is the second tick colour', () => {
	assert.equal( paleTickColour( { facts: facts(), component: 'P', idx: logic( TWO ) } ), '#222222' );
} );

test( 'one tick colour, three, a span that is no tick, or two shown at rest give no second colour', () => {
	assert.equal( paleTickColour( { facts: facts(), component: 'P', idx: logic( "on ? '#FFFFFF' : 'transparent'" ) } ), null );
	assert.equal( paleTickColour( { facts: facts(), component: 'P', idx: logic( "on ? ( o.a ? '#111111' : o.b ? '#222222' : '#FFFFFF' ) : 'transparent'" ) } ), null );
	assert.equal( paleTickColour( { facts: facts( 'New' ), component: 'P', idx: logic( TWO ) } ), null );
	assert.equal( paleTickColour( { facts: facts( '✓', [ '#222222', '#FFFFFF' ] ), component: 'P', idx: logic( TWO ) } ), null );
	assert.equal( paleTickColour( { facts: facts(), component: 'Q', idx: logic( TWO ) } ), null );
} );

test( 'the colour is written on the buy box of the component that draws it, once', () => {
	const node = { name: 'sgs/buybox', draftRef: { tpl: 'P/3#0' }, attributes: {} };
	const args = { nodes: [ { index: 0, name: 'sgs/buybox' } ], flat: [ node ], refOf: () => 'r', facts: facts(), idxFor: () => logic( TWO ), attrExists: () => true };
	const out = buyboxTickWrites( args );
	assert.equal( node.attributes.pickerDotTickPaleColour, '#222222' );
	assert.equal( out.writes.length, 1 );
	assert.equal( buyboxTickWrites( args ).writes.length, 0 );
	assert.equal( buyboxTickWrites( { ...args, flat: [ { ...node, attributes: {} } ], attrExists: () => false } ).writes.length, 0 );
} );
