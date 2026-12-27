// One font's natural line (`line-height: normal`) is drawn in whole pixels, so its share of the text size reads differently at two sizes: a price
// is 26px at 18px (1.444) and 30px at 21px (1.429). A setting that holds one line height for every width takes the widest device's where that
// draws every width's line within half a pixel (lib/resolve.mjs); line heights that really differ stay a gap. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ONE_VALUE_EVERY_WIDTH, resolve } from '../lib/resolve.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const row = ( attr, prop, extra = {} ) => ( { block_slug: 'sgs/fx', attr_name: attr, attr_type: 'number', css_property: prop, role: 'typography', source: 'sgs', ...extra } );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/fx', title: 'Fx', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		row( 'priceLineHeight', 'line-height' ),
	],
} ) );
const place = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, reachedAt: W, effects: [] } );
const calibration = {
	settings: { priceLineHeight: place( '.price', 'line-height' ) },
	elements: { '.price': perW( { 'line-height': '21px' } ) },
};
const run = ( prop, perWidth, fontPx, slot = '.price' ) => resolve( { block: 'sgs/fx', slot, prop, perWidth, fontPx, current: {} }, { db, calibration, snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [] } );
const SIZES = { 375: 18, 768: 21, 1440: 21 };

test( 'MUST FAIL WITHOUT THE RULE: one natural line rounded at two text sizes is one line height, the widest device\'s', () => {
	const r = run( 'line-height', { 375: '26px', 768: '30px', 1440: '30px' }, SIZES );
	assert.deepEqual( r.writes?.map( ( w ) => [ w.attr, w.value ] ), [ [ 'priceLineHeight', 1.429 ] ], JSON.stringify( r ) );
} );

test( 'control: a line that is a pixel taller on the phone is a difference no one value holds', () => {
	const r = run( 'line-height', { 375: '27px', 768: '30px', 1440: '30px' }, SIZES );
	assert.equal( r.code, ONE_VALUE_EVERY_WIDTH, JSON.stringify( r ) );
} );
