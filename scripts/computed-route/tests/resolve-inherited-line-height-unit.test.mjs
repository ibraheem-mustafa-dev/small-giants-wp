// A line height the draft element only inherits (its own code declares none) is written unitless where the block's unit
// setting holds em (lib/resolve-declared.mjs::inheritedUnit): an em line height is fixed at the element's own font size and
// handed down whole, so a 13.5px caption inside a container written as 1.5em drew 24px against the draft's 20.25px. A form
// the element declares keeps its unit; a px unit setting is left alone, as is a caller that read no declared values. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '../lib/resolve.mjs';
import { inheritedUnit } from '../lib/resolve-declared.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const unitDb = ( def ) => openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/container', title: 'Container', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		{ block_slug: 'sgs/container', attr_name: 'lineHeight', attr_type: 'object', css_property: 'line-height', role: 'typography', source: 'sgs-ext', tier_shape: 'tier_object', is_responsive: 1 },
		{ block_slug: 'sgs/container', attr_name: 'lineHeightUnit', attr_type: 'string', role: 'typography', source: 'sgs-ext', default_value: JSON.stringify( def ) },
	],
} ) );
const calibration = { settings: { lineHeight: { slot: '', slots: [ '' ], property: 'line-height', state: null, reachedAt: W, effects: [] } }, elements: { '': perW( { 'line-height': '25.6px' } ) } };
const run = ( def, extra = {} ) => resolve( { block: 'sgs/container', slot: '', prop: 'line-height', perWidth: { 1440: '24px' }, fontPx: { 1440: 16 }, current: {}, ...extra }, { db: unitDb( def ), calibration, snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [] } );
const pairs = ( r ) => r.writes?.map( ( x ) => [ x.attr, x.value ] );

test( 'MUST FAIL WITHOUT THE INHERITED FORM: an inherited 24px on a 16px container is written as a unitless 1.5, the em unit setting switched', () => {
	const r = run( 'em', { declaredForm: {} } );
	assert.deepEqual( pairs( r ), [ [ 'lineHeight', { desktop: 1.5 } ], [ 'lineHeightUnit', '' ] ], JSON.stringify( r ) );
} );

test( 'negative control: a line height the element declares in em stays em', () => {
	const r = run( 'em', { declaredForm: { 1440: '1.5em' } } );
	assert.deepEqual( pairs( r ), [ [ 'lineHeight', { desktop: 1.5 } ] ], JSON.stringify( r ) );
} );

test( 'negative control: a px unit setting and other properties are left alone', () => {
	assert.equal( inheritedUnit( { prop: 'line-height', decl: {}, unit: 'px', read: {} } ), null );
	assert.equal( inheritedUnit( { prop: 'letter-spacing', decl: {}, unit: 'em', read: {} } ), null );
	assert.equal( inheritedUnit( { prop: 'line-height', decl: { desktop: '1.5em' }, unit: 'em', read: {} } ), null );
	assert.equal( inheritedUnit( { prop: 'line-height', decl: {}, unit: 'em', read: {} } ), '' );
} );

test( 'MUST FAIL: a caller that read no declared values (a probe read) cannot say the value is inherited, so em stays', () => {
	assert.deepEqual( pairs( run( 'em' ) ), [ [ 'lineHeight', { desktop: 1.5 } ] ] );
} );
