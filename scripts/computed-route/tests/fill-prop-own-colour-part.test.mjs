// A colour the element already shows is not pushed down to a part the block colours on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProperty } from '../lib/fill-prop.mjs';

const NOTE = '.note';
const SUB = '.note > .note-sub';
const INK = 'rgb(20, 20, 20)';
const MUTED = 'rgb(94, 88, 79)';
const shared = { property: 'color', slots: [ NOTE, SUB ] };

const ask = ( settings, draft = INK, state = null ) => resolveProperty( {
	node: { attributes: {} },
	block: 'sgs/none',
	db: { prepare: () => ( { all: () => [], get: () => undefined } ) },
	prop: 'color',
	state,
	draft: { 1440: draft },
	baseline: ( slot ) => ( SUB === slot ? MUTED : INK ),
	slots: [ NOTE, SUB ],
	calibration: { elements: {}, settings },
} );

test( 'a part with its own colour setting keeps its colour', () => {
	const r = ask( { noteColour: shared, noteSubColour: { property: 'color', slots: [ SUB ] } } );
	assert.equal( r.status, 'equal' );
	assert.equal( r.slot, NOTE );
} );

test( 'a part only the shared setting paints is still asked for the colour', () => {
	assert.notEqual( ask( { noteColour: shared } ).status, 'equal' );
} );

test( "another state's setting does not make a part separate", () => {
	const r = ask( { noteColour: shared, noteSubColourHover: { property: 'color', state: 'hover', slots: [ SUB ] } } );
	assert.notEqual( r.status, 'equal' );
} );

// The part read is the one with its own setting: the shared setting on the part above paints it too.
const askSub = ( settings, draft ) => resolveProperty( {
	node: { attributes: {} },
	block: 'sgs/none',
	db: { prepare: () => ( { all: () => [], get: () => undefined } ) },
	prop: 'color',
	draft: { 1440: draft },
	baseline: ( slot ) => ( SUB === slot ? MUTED : INK ),
	slots: [ SUB, NOTE ],
	calibration: { elements: {}, settings },
} );

test( 'MUST FAIL: a part with its own colour setting, painted by a setting above, is asked about itself though it equals its default', () => {
	const r = askSub( { noteColour: shared, noteSubColour: { property: 'color', slots: [ SUB ] } }, MUTED );
	assert.equal( r.slot, SUB );
	assert.notEqual( r.status, 'equal' );
} );

test( 'NEGATIVE CONTROL: with no setting of its own, a part that equals its default passes to the part above', () => {
	const r = askSub( { noteColour: shared }, MUTED );
	assert.equal( r.slot, NOTE );
} );
