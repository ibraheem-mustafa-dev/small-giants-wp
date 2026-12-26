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

test( 'the draft\'s perspective is written on a pointer-tilting node below, through a wrapper', () => {
	const w = world();
	const r = tiltPerspective( { row: row(), ...w } );
	assert.deepEqual( r, { value: 1100, tilts: [ { index: 2, kept: null } ] } );
	assert.equal( w.flat[ 2 ].attributes.sgsMotion.elements.root.hover.state.values.perspective, 1100 );
} );

test( 'a perspective the tilt already holds is kept and reported, not overwritten', () => {
	const w = world( tiltAttrs( { followPointer: true, perspective: 900 } ) );
	assert.deepEqual( tiltPerspective( { row: row(), ...w } ), { value: 1100, tilts: [ { index: 2, kept: 900 } ] } );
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

test( 'a wrapper over three tilting cards writes the perspective on every card, at any depth, and keeps the one a card already holds', () => {
	// wrapper (0) > cards 1 and 2 (tilt), row (3, no tilt) > card 4 (tilts, holds 900); card 5 sits outside the wrapper and tilts.
	const flat = [ { attributes: {} }, { attributes: tiltAttrs() }, { attributes: tiltAttrs() }, { attributes: {} }, { attributes: tiltAttrs( { followPointer: true, perspective: 900 } ) }, { attributes: tiltAttrs() } ];
	const nodes = [ { index: 0, children: [ 1, 2, 3 ] }, { index: 1, children: [] }, { index: 2, children: [] }, { index: 3, children: [ 4 ] }, { index: 4, children: [] }, { index: 5, children: [] } ];
	const r = tiltPerspective( { row: row(), flat, nodes, rec: nodes[ 0 ] } );
	assert.deepEqual( r, { value: 1100, tilts: [ { index: 1, kept: null }, { index: 2, kept: null }, { index: 4, kept: 900 } ] } );
	const at = ( i ) => flat[ i ].attributes.sgsMotion.elements.root.hover.state.values.perspective;
	assert.deepEqual( [ 1, 2, 4, 5 ].map( at ), [ 1100, 1100, 900, undefined ], 'the card outside the wrapper is not written' );
} );

const drawn = ( name, parentTags ) => ( { name, node: { draftFingerprint: { parentTags } } } );
// row (0, sgs/container) > cards 1 and 2: card 1 directly inside it in the draft, card 2 behind a draft wrapper the tree dropped.
const rowWorld = ( cardAttrs = tiltAttrs(), rowName = 'sgs/container' ) => {
	const flat = [ { attributes: {} }, { attributes: cardAttrs }, { attributes: tiltAttrs() } ];
	const nodes = [ { index: 0, children: [ 1, 2 ], ...drawn( rowName, [ 'main' ] ) }, { index: 1, children: [], ...drawn( 'sgs/container', [ 'main', 'div' ] ) }, { index: 2, children: [], ...drawn( 'sgs/container', [ 'main', 'div', 'div' ] ) } ];
	return { flat, nodes, rec: nodes[ 0 ] };
};
const values = ( w, i ) => w.flat[ i ].attributes.sgsMotion.elements.root.hover.state.values;

test( 'MUST FAIL: a card directly inside the draft\'s perspective element, in the draft and in the tree, shares it on the parent', () => {
	const w = rowWorld();
	const r = tiltPerspective( { row: row(), ...w } );
	assert.deepEqual( r.tilts, [ { index: 1, kept: null, shared: true }, { index: 2, kept: null } ] );
	assert.deepEqual( [ values( w, 1 ).perspective, values( w, 1 ).perspectiveOn ], [ 1100, 'parent' ] );
	assert.deepEqual( [ values( w, 2 ).perspective, values( w, 2 ).perspectiveOn ], [ 1100, undefined ] );
} );

test( 'a card holding another perspective, or a parent that prints no SGS block, keeps its own viewpoint', () => {
	const own = rowWorld( tiltAttrs( { followPointer: true, perspective: 900 } ) );
	tiltPerspective( { row: row(), ...own } );
	assert.deepEqual( [ values( own, 1 ).perspective, values( own, 1 ).perspectiveOn ], [ 900, undefined ] );
	const core = rowWorld( tiltAttrs(), 'core/group' );
	tiltPerspective( { row: row(), ...core } );
	assert.equal( values( core, 1 ).perspectiveOn, undefined );
} );
