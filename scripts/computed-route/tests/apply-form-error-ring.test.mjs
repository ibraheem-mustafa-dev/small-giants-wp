import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorLook } from '../lib/apply-family-form.mjs';

const db = { prepare: () => ( { get: () => ( { name: 'x' } ), all: () => [] } ) };
const RING = 'rgb(200, 65, 43) 0px 0px 0px 1px';
const ring = ( d, l, saved = {} ) => errorLook( { db, block: 'sgs/demo', saved, d: { error: d }, l: { error: l }, snapshot: null } ).filter( ( i ) => 'errorRing' === i.prop );

test( 'MUST FAIL: a draft marking a wrong field by its border alone turns the live ring off', () => {
	const [ item ] = ring( { 'border-top-color': 'rgb(200, 65, 43)' }, { 'box-shadow': RING } );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes, [ { attr: 'errorRing', value: false } ] );
} );

test( 'negative control: a draft ring, no draft error look, or no live ring writes nothing', () => {
	assert.deepEqual( ring( { 'border-top-color': 'rgb(200, 65, 43)', 'box-shadow': RING }, { 'box-shadow': RING } ), [] );
	assert.deepEqual( ring( undefined, { 'box-shadow': RING } ), [] );
	assert.deepEqual( ring( { 'border-top-color': 'rgb(200, 65, 43)' }, { 'box-shadow': 'none' } ), [] );
} );
