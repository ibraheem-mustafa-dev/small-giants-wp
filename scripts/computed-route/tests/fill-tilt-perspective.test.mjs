// lib/fill-tilt-perspective.mjs::tiltPerspective: an ancestor's perspective is the pointer tilt's own perspective field.
// Run: node tools/run-tests.mjs tests/fill-tilt-perspective.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { tiltPerspective } from '../lib/fill-tilt-perspective.mjs';

const tiltAttrs = ( values = { followPointer: true, maxAngle: 8 } ) => ( { sgsMotion: { v: 1, elements: { root: { hover: { state: { values } } } } } } );
// wrapper (0) > inner (1, no tilt) > card (2, tilts); indices as children.
const world = ( cardAttrs = tiltAttrs() ) => {
	const flat = [ { attributes: {} }, { attributes: {} }, { attributes: cardAttrs } ];
	const nodes = [ { index: 0, children: [ 1 ] }, { index: 1, children: [ 2 ] }, { index: 2, children: [] } ];
	return { flat, nodes, rec: nodes[ 0 ] };
};
const row = ( o = {} ) => ( { property: 'perspective', value: '1100px', state: null, ...o } );

test( 'the draft\'s perspective is written on the nearest pointer-tilting node below, through a wrapper', () => {
	const w = world();
	const r = tiltPerspective( { row: row(), ...w } );
	assert.deepEqual( r, { index: 2, value: 1100, kept: null } );
	assert.equal( w.flat[ 2 ].attributes.sgsMotion.elements.root.hover.state.values.perspective, 1100 );
} );

test( 'a perspective the tilt already holds is kept and reported, not overwritten', () => {
	const w = world( tiltAttrs( { followPointer: true, perspective: 900 } ) );
	assert.deepEqual( tiltPerspective( { row: row(), ...w } ), { index: 2, value: 1100, kept: 900 } );
	assert.equal( w.flat[ 2 ].attributes.sgsMotion.elements.root.hover.state.values.perspective, 900 );
} );

test( 'no tilt below, another property, a state row or a value that is not px is not settled here', () => {
	const none = world( { attributes: {} } );
	assert.equal( tiltPerspective( { row: row(), ...none } ), null );
	const w = world();
	assert.equal( tiltPerspective( { row: row( { property: 'transform-style' } ), ...w } ), null );
	assert.equal( tiltPerspective( { row: row( { state: 'hover' } ), ...w } ), null );
	assert.equal( tiltPerspective( { row: row( { value: 'none' } ), ...w } ), null );
	assert.equal( w.flat[ 2 ].attributes.sgsMotion.elements.root.hover.state.values.perspective, undefined );
} );

test( 'a hover that does not follow the pointer is no tilt', () => {
	const w = world( tiltAttrs( { followPointer: false } ) );
	assert.equal( tiltPerspective( { row: row(), ...w } ), null );
} );
