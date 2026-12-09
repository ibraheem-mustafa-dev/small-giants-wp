// The tie between settings that paint one element in different ways of drawing it (a basket's trigger drawn as an icon or as a pill),
// Spec 48 FR-48-81: the setting of the way the block is drawn takes the value (lib/resolve-mode-part.mjs, lib/resolve.mjs). Planted
// database and look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { inMode } from '../lib/resolve-mode-part.mjs';
import { resolve } from '../lib/resolve.mjs';

const BLOCK = 'sgs/bag';
const attr = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', ...extra } );
const ROWS = [
	attr( 'look', { enum_values: '["icon","pill"]', default_value: '"icon"', role: 'behaviour' } ),
	attr( 'lookTablet', { enum_values: '["","icon","pill"]', default_value: '""', role: 'behaviour' } ),
	attr( 'lookMobile', { enum_values: '["","icon","pill"]', default_value: '""', role: 'behaviour' } ),
	attr( 'iconBgHover', { css_property: 'background-color', css_element: 'icon', css_state: 'hover', role: 'color' } ),
	attr( 'pillBgHover', { css_property: 'background-color', css_element: 'pill', css_state: 'hover', role: 'color' } ),
	attr( 'pillTextHover', { css_property: 'color', css_element: 'pill', css_state: 'hover', role: 'color' } ),
	...[ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => attr( a, { source: 'sgs-ext' } ) ),
];
const db = openDb( fixtureDb( { blocks: [ { slug: BLOCK, title: 'Bag', category: 'sgs', type: 'dynamic' } ], block_attributes: ROWS, states: [ { state: 'hover', family: 'pointer-keyboard', kind: 'pseudo-class', token: ':hover', reach: 'force-pseudo', note: 'hover' } ] } ) );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const TRIGGER = '.bag__trigger';
const LABEL = `${ TRIGGER } > .bag__label`;
const setting = ( slot, property, effects = [] ) => ( { slot, slots: [ slot ], property, state: 'hover', forms: [ 'hex' ], reachedAt: W, effects } );
const cal = {
	elements: Object.fromEntries( [ '', TRIGGER, LABEL ].map( ( p ) => [ p, every( { display: 'block', color: 'rgb(0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)' } ) ] ) ),
	settings: {
		iconBgHover: setting( TRIGGER, 'background-color' ),
		pillBgHover: setting( TRIGGER, 'background-color' ),
		// The block turns the label's words on hover by itself (its site look in that state).
		pillTextHover: { ...setting( LABEL, 'color' ), look: { [ LABEL ]: { color: every( 'rgb(9, 9, 9)' ) } } },
	},
};
const tie = ( current, perWidth = every( 'rgb(20, 20, 20)' ) ) => resolve( { block: BLOCK, slot: TRIGGER, prop: 'background-color', state: 'hover', perWidth, current }, { db, snapshot, calibration: cal, log: [] } );

test( 'MUST FAIL: of two settings that paint one element in different ways of drawing it, the way the block is drawn in takes the value', () => {
	assert.deepEqual( tie( { look: 'pill' } ).writes?.map( ( w ) => w.attr ), [ 'pillBgHover' ] );
	assert.deepEqual( tie( {} ).writes?.map( ( w ) => w.attr ), [ 'iconBgHover' ], 'an unset choice is its default' );
} );

test( 'a trigger drawn one way on the desktop and another on a phone keeps the tie (negative control)', () => {
	assert.equal( tie( { look: 'pill', lookMobile: 'icon' } ).gap, 'ambiguous' );
} );

test( 'settings whose parts no choice of the block lists, and a choice holding neither, are left as they were (negative control)', () => {
	const rows = [ { attr_name: 'a', css_element: 'icon' }, { attr_name: 'b', css_element: 'badge' } ];
	assert.equal( inMode( rows, { db, block: BLOCK, current: { look: 'icon' } } ), rows );
	const two = [ { attr_name: 'a', css_element: 'icon' }, { attr_name: 'b', css_element: 'pill' } ];
	assert.equal( inMode( two, { db, block: BLOCK, current: { look: 'text' } } ), two );
	assert.deepEqual( inMode( [ ...two, { attr_name: 'c', css_element: null } ], { db, block: BLOCK, current: { look: 'pill' } } ).map( ( r ) => r.attr_name ), [ 'b', 'c' ] );
} );

test( 'MUST FAIL before the read widths: a trigger drawn as a pill on a desktop and an icon on a phone, read only at 1440, is the pill; read only at 375, the icon', () => {
	const current = { look: 'pill', lookMobile: 'icon' };
	assert.deepEqual( tie( current, { 1440: 'rgb(20, 20, 20)' } ).writes?.map( ( w ) => w.attr ), [ 'pillBgHover' ] );
	assert.deepEqual( tie( current, { 375: 'rgb(20, 20, 20)' } ).writes?.map( ( w ) => w.attr ), [ 'iconBgHover' ] );
	assert.deepEqual( tie( { look: 'pill' }, { 375: 'rgb(20, 20, 20)' } ).writes?.map( ( w ) => w.attr ), [ 'pillBgHover' ], 'an empty phone choice takes the desktop way' );
	assert.deepEqual( tie( { look: 'pill', lookTablet: 'icon' }, { 375: 'rgb(20, 20, 20)' } ).writes?.map( ( w ) => w.attr ), [ 'iconBgHover' ], 'an empty phone choice takes the tablet way first' );
	const two = [ { attr_name: 'a', css_element: 'icon' }, { attr_name: 'b', css_element: 'pill' } ];
	assert.deepEqual( inMode( two, { db, block: BLOCK, current: { look: 'icon', lookMobile: 'pill' }, widths: [ '768' ] } ).map( ( r ) => r.attr_name ), [ 'a' ], 'a tablet with no choice of its own takes the desktop way' );
	assert.deepEqual( inMode( two, { db, block: BLOCK, current: current, widths: [ '1920' ] } ), two, 'a width no device stands for leaves the tie' );
} );
