import test from 'node:test';
import assert from 'node:assert/strict';
import { buyboxTickWrites, paleTickColour } from '../lib/fill-buybox-tick.mjs';
import { parseLogic } from '../lib/intake-ast.mjs';
import { cleanTree, skeletonNodes } from '../lib/fill-skeleton.mjs';
import { walk } from '../lib/tree.mjs';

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

// Fill's own shape: a record holds the skeleton node with its draft reference, and the tree that is written to is a copy without it.
function asFill( attributes = {}, draftRef = { tpl: 'P/3#0' } ) {
	const skeleton = [ { name: 'sgs/buybox', ...( draftRef ? { draftRef } : {} ), attributes, innerBlocks: [] } ];
	const flat = [];
	walk( cleanTree( skeleton ), ( n, i ) => {
		flat[ i ] = n;
	} );
	return { nodes: skeletonNodes( skeleton ), flat, refOf: () => 'r', facts: facts(), idxFor: () => logic( TWO ), attrExists: () => true };
}

test( 'MUST FAIL without the rule: the colour is written on the buy box of the component that draws it, once', () => {
	const args = asFill();
	assert.equal( args.flat[ 0 ].draftRef, undefined );
	const out = buyboxTickWrites( args );
	assert.equal( args.flat[ 0 ].attributes.pickerDotTickPaleColour, '#222222' );
	assert.equal( out.writes.length, 1 );
	assert.equal( buyboxTickWrites( args ).writes.length, 0 );
	assert.equal( buyboxTickWrites( { ...asFill(), attrExists: () => false } ).writes.length, 0 );
	// The page under another name, deeper in the draft: the record's reference says which.
	const nested = asFill( {}, { tpl: 'Root/1#0>Q@2/7#3' } );
	assert.equal( buyboxTickWrites( { ...nested, rootComponent: 'P' } ).writes.length, 0, 'the tick is drawn by P, the box stands on Q' );
} );

test( 'a buy box whose tick is inside the dot and which names no draft page is named in the report', () => {
	const out = buyboxTickWrites( asFill( { pickerDotTickInside: true }, null ) );
	assert.equal( out.writes.length, 0 );
	assert.match( out.notes.join( ' ' ), /names no draft page/ );
	assert.equal( buyboxTickWrites( asFill( {}, null ) ).notes.length, 0, 'no tick inside the dot, nothing to say' );
} );
