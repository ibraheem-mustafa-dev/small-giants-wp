// A setting the record tried and saw paint nothing is placed from its database row alone (`fromAttributes`). Beside a
// setting the record measured painting the same property on the same element, lib/resolve.mjs writes the measured one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';

const db = openDb();
const placed = { slot: '', slots: [ '' ], property: 'padding' };
const ask = ( settings ) => resolve( { block: 'sgs/timeline', slot: '', prop: 'padding-top', perWidth: { 375: '0px', 768: '0px', 1440: '0px' }, siblings: {} }, { db, snapshot: null, calibration: { settings } } );
const attrs = ( r ) => [ ...new Set( ( r.writes || [] ).map( ( w ) => w.attr ) ) ];

test( 'MUST FAIL: the root padding goes to the measured setting, never to one placed from its row', () => {
	const r = ask( { panelContentGutter: { ...placed, fromAttributes: true }, padding: placed } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( attrs( r ), [ 'padding' ] );
} );

test( 'a setting placed from its row is still written where no measured setting holds the property', () => {
	assert.deepEqual( attrs( ask( { panelContentGutter: { ...placed, fromAttributes: true } } ) ), [ 'panelContentGutter' ] );
} );
