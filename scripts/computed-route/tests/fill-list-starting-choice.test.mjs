// The choice a draft draws chosen at load is a picker's starting choice (lib/fill-list-content.mjs::startingChoice).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startingChoice, startingTile } from '../lib/fill-list-content.mjs';

const keys = [ { key: 'label', type: 'string', role: 'text-content' }, { key: 'key', type: 'string', role: 'technical' } ];
const items = [ { label: 'Baby shower', key: 'baby-shower' }, { label: 'Just had a baby', key: 'just-had-a-baby' }, { label: 'Any', key: 'any' } ];
const chips = ( ...on ) => items.map( ( i ) => ( { label: i.label, on: on.includes( i.label ) } ) );

test( 'the pressed pill names the starting choice, first or not', () => {
	assert.equal( startingChoice( { items, keys, chips: chips( 'Just had a baby' ) } ), 'just-had-a-baby' );
	assert.equal( startingChoice( { items, keys, chips: chips( 'Any' ) } ), 'any' );
} );

test( 'nothing pressed, several pressed, or no identity key: no starting choice', () => {
	assert.equal( startingChoice( { items, keys, chips: chips() } ), null );
	assert.equal( startingChoice( { items, keys, chips: chips( 'Any', 'Baby shower' ) } ), null );
	assert.equal( startingChoice( { items, keys, chips: null } ), null );
	assert.equal( startingChoice( { items, keys: keys.slice( 0, 1 ), chips: chips( 'Any' ) } ), null );
} );

test( 'the state the chips set starts on a tile named by its label or value', () => {
	const tiles = [ { label: 'Email', value: 'email' }, { label: 'Phone', value: 'phone' } ];
	assert.equal( startingTile( tiles, 'Phone' ), 'phone' );
	assert.equal( startingTile( tiles, 'email' ), 'email' );
	assert.equal( startingTile( tiles, 'Post' ), null );
	assert.equal( startingTile( undefined, 'Email' ), null );
} );
