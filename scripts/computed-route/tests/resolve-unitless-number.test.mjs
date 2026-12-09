// A unitless number the draft paints (opacity 0.6) is written as that number to a setting typed number
// (lib/resolve.mjs::formatValue). Real case: the Indus header, 2026-12-09: the nav caret's resting opacity 0.6 was refused as
// "shape: 0.6 cannot be held", because only a length, a keyword or a colour was formatted, so the caret rendered fully opaque.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/resolve-unitless-number.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const cal = ( settings ) => ( { settings } );
const NAV = cal( { itemOpacity: { slot: '.sgs-nav-bar-menu__link', property: 'opacity' } } );
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );

test( 'MUST FAIL: a unitless opacity is written as its number to a number setting', () => {
	const r = resolve( { block: 'sgs/nav-bar-menu', slot: '.sgs-nav-bar-menu__link', prop: 'opacity', perWidth: at( '0.6' ) }, { db, snapshot, calibration: NAV } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'itemOpacity', 0.6 ] ] );
} );

test( 'negative controls: a percentage or a word is no unitless number', () => {
	const pct = resolve( { block: 'sgs/nav-bar-menu', slot: '.sgs-nav-bar-menu__link', prop: 'opacity', perWidth: at( '60%' ) }, { db, snapshot, calibration: NAV } );
	assert.notDeepEqual( pct.writes?.map( ( w ) => w.value ), [ 60 ], 'a percentage is not the number 60' );
	const word = resolve( { block: 'sgs/nav-bar-menu', slot: '.sgs-nav-bar-menu__link', prop: 'opacity', perWidth: at( 'inherit' ) }, { db, snapshot, calibration: NAV } );
	assert.equal( word.gap, 'shape', 'a keyword a number setting cannot hold stays a shape gap' );
} );
