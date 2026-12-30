// A part of a block (a form's actions row) is not filled by the node's child blocks, so the width ladder
// (lib/fill-width-ladder.mjs::effectOf) never reads `space-between` on a part as the start value from the count of those blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites, visibleChildren } from '../lib/fill-width-ladder.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const tier = { attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1, role: 'styling', css_element: 'actions' };
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/panel', title: 'Panel', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ { block_slug: 'sgs/panel', attr_name: 'rowJustify', css_property: 'justify-content', default_value: '{}', ...tier } ],
} ) );

function world( slot ) {
	const flat = [ { name: 'sgs/panel', attributes: {}, ref: 'n0' }, { name: 'sgs/panel', attributes: {}, ref: 'n1' } ];
	const at = ( index, s ) => ( { id: `${ index }:${ s }`, index, slot: s, finder: `f${ index }${ s }` } );
	const nodes = [
		{ index: 0, name: 'sgs/panel', parent: null, node: flat[ 0 ], children: [ 1 ], targets: [ at( 0, '' ), ...( slot ? [ at( 0, slot ) ] : [] ) ] },
		{ index: 1, name: 'sgs/panel', parent: 0, node: flat[ 1 ], children: [], targets: [ at( 1, '' ) ] },
	];
	const snap = { rect: { x: 0, y: 0, w: 200, h: 40 }, layoutDisplay: 'flex', styles: { display: 'flex', 'justify-content': 'space-between' } };
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': snap, [ `0:${ slot }` ]: snap, '1:': snap } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const cal = { settings: { rowJustify: { slot: '.row' } }, elements: {} };
const asked = ( slot ) => {
	const w = world( slot );
	const drafts = [];
	const resolver = ( { draft } ) => {
		drafts.push( ...Object.values( draft ) );
		return { status: 'gap', gap: 'shape', detail: 'not held' };
	};
	const value = JSON.stringify( { 375: 'space-between', 768: 'space-between', 1440: 'space-between' } );
	widthLadderWrites( { earlier: [], nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ { node: 'n0', block: 'sgs/panel', slot, property: 'justify-content', value, reason: 'shape: space-between cannot be held' } ], calFor: () => cal, scope: 'home', resolver, date: '2026-12-25' } );
	return drafts;
};

test( 'MUST FAIL: a part row keeps space-between, whatever the node has for child blocks', () => {
	const drafts = asked( '.row' );
	assert.ok( drafts.length > 0 );
	assert.deepEqual( drafts.filter( ( v ) => 'flex-start' === v ), [] );
} );

test( 'negative control: on the node\'s own element one visible child still makes space-between the start value', () => {
	assert.ok( asked( '' ).includes( 'flex-start' ) );
	const w = world( '' );
	assert.equal( visibleChildren( w, w.nodes[ 0 ], 1440 ), 1 );
	assert.equal( visibleChildren( w, w.nodes[ 0 ], 1440, '.row' ), null );
} );
