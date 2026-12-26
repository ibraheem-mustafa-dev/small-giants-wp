// The tie between a block's ordinary setting and the setting of a mode one of its switches turns on (a burger that scrolls off
// screen and returns as a fixed chip once `triggerDetach` is on), Spec 48 FR-48-81: the mode's setting paints nothing on a node
// whose switch is off, so the ordinary one takes the draft's value (lib/resolve-switch-gate.mjs, lib/setting-record.mjs,
// lib/resolve.mjs). Real case: Mama's and Indus's round menu button, `burgerBorderRadius` against `triggerDetachRadius`, refused
// as ambiguous so the clone kept the block's own corner. The record's rows are the framework database's; the look's undrawn part
// and the tie are planted.
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { recordRows, compounds, loadRecord } from '../lib/setting-record.mjs';
import { gatedByOf, switchOn, inSwitchedMode } from '../lib/resolve-switch-gate.mjs';
import { resolve } from '../lib/resolve.mjs';

// The look's `undrawnParts` for the block's detached-button class, as the saved looks of all three clients hold it.
const DETACH = 'sgs-nav-bar-menu__detach';
const UNDRAWN = { [ DETACH ]: [ 'collapsePoint', 'showBurger', 'triggerDetach', 'triggerDetachOffset', 'triggerDetachZIndex' ] };
const real = openDb();
const gatedOf = ( block, name, gates = UNDRAWN ) => gatedByOf( name, recordRows( real, block ).rows.filter( ( r ) => name === r.setting && ! r.unproved ), gates, compounds );

test( 'MUST FAIL: the record\'s rows gate every detached-menu-button setting by the switches that draw the detached button', () => {
	for ( const name of [ 'triggerDetachRadius', 'triggerDetachSize', 'triggerDetachBackground', 'triggerDetachBackgroundHover' ] ) {
		assert.deepEqual( gatedOf( 'sgs/nav-bar-menu', name ), [ UNDRAWN[ DETACH ] ], name );
	}
} );

test( 'negative control: the ordinary menu button settings, the switches and a block whose look has no such part are not gated', () => {
	for ( const name of [ 'burgerBorderRadius', 'burgerSize', 'burgerHoverColour', 'burgerBg', 'triggerDetach', 'showBurger' ] ) {
		assert.deepEqual( gatedOf( 'sgs/nav-bar-menu', name ), [], name );
	}
	assert.deepEqual( gatedOf( 'sgs/nav-bar-menu', 'triggerDetachRadius', {} ), [], 'a look that names no undrawn part gates nothing' );
} );

test( 'gatedByOf: the mode class must sit on an element above the part, never on the part itself', () => {
	const gates = { x__mode: [ 'modeOn' ] };
	const row = ( selector, part ) => [ { selector, part } ];
	assert.deepEqual( gatedByOf( 'a', row( '.x.x__mode .x__btn', 'x__btn' ), gates, compounds ), [ [ 'modeOn' ] ] );
	assert.deepEqual( gatedByOf( 'a', row( '.x .x__btn', 'x__btn' ), gates, compounds ), [], 'no mode class' );
	assert.deepEqual( gatedByOf( 'a', row( '.x.x__mode', 'x__mode' ), gates, compounds ), [], 'the mode\'s own element' );
	assert.deepEqual( gatedByOf( 'a', row( '.x .x__btn.x__mode', 'x__btn' ), gates, compounds ), [], 'on the part itself' );
	assert.deepEqual( gatedByOf( 'modeOn', row( '.x.x__mode .x__btn', 'x__btn' ), gates, compounds ), [], 'a switch is not gated by itself' );
	assert.deepEqual( gatedByOf( 'a', [ ...row( '.x.x__mode .x__btn', 'x__btn' ), ...row( '.x .x__btn', 'x__btn' ) ], gates, compounds ), [], 'every row must hold the class' );
	assert.deepEqual( gatedByOf( 'a', [], gates, compounds ), [], 'a setting with no rows is not gated' );
	assert.deepEqual( gatedByOf( 'a', row( '.x.x__mode:not(.x--no) .x__btn:hover', 'x__btn' ), gates, compounds ), [ [ 'modeOn' ] ], 'a pseudo-class on the part and a functional one above' );
} );

test( 'switchOn: a tier object is on when any device is, and empty, off, inherit and false are off', () => {
	assert.equal( switchOn( { desktop: 'on', tablet: 'off' } ), true );
	assert.equal( switchOn( { tablet: 'on' } ), true );
	assert.equal( switchOn( true ), true );
	assert.equal( switchOn( [ 3 ] ), true );
	for ( const v of [ undefined, null, '', {}, [], { desktop: 'off' }, { desktop: 'inherit' }, 'off', false, 0, 'false' ] ) {
		assert.equal( switchOn( v ), false, JSON.stringify( v ) );
	}
} );

const BLOCK = 'sgs/menu';
const attr = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', ...extra } );
const db = openDb( fixtureDb( {
	blocks: [ { slug: BLOCK, title: 'Menu', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		attr( 'burgerRadius', { css_property: 'border-radius', css_element: 'burger', role: 'visual' } ),
		attr( 'chipRadius', { css_property: 'border-radius', css_element: 'chip', role: 'visual' } ),
		attr( 'chipOn', { attr_type: 'object', default_value: '{}', tier_shape: 'tier_object' } ),
		attr( 'chipDefaultOn', { attr_type: 'boolean', default_value: 'true' } ),
		...[ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => attr( a, { source: 'sgs-ext' } ) ),
	],
} ) );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const BTN = '.menu__wrap > .menu__burger';
const entry = ( extra = {} ) => ( { slot: BTN, slots: [ BTN ], property: 'border-radius', state: null, forms: [ 'px' ], reachedAt: W, effects: [], ...extra } );
const cal = ( gatedBy ) => ( {
	elements: Object.fromEntries( [ '', BTN ].map( ( p ) => [ p, every( { display: 'block', 'border-radius': '8px' } ) ] ) ),
	settings: { burgerRadius: entry(), chipRadius: entry( gatedBy ? { gatedBy } : {} ) },
} );
const tie = ( current, gatedBy = [ [ 'chipOn' ] ] ) => resolve( { block: BLOCK, slot: BTN, prop: 'border-radius', perWidth: every( '50px' ), current }, { db, snapshot, calibration: cal( gatedBy ), log: [] } );

test( 'MUST FAIL: a tie with a setting of a mode whose switch is off goes to the ordinary setting', () => {
	assert.deepEqual( tie( {} ).writes?.map( ( w ) => w.attr ), [ 'burgerRadius' ] );
	assert.deepEqual( tie( { chipOn: { desktop: 'off' } } ).writes?.map( ( w ) => w.attr ), [ 'burgerRadius' ] );
} );

test( 'a tie with a mode the node has switched on stays ambiguous (negative control)', () => {
	assert.equal( tie( { chipOn: { desktop: 'on' } } ).gap, 'ambiguous' );
} );

test( 'a setting no switch gates keeps the tie, and so does a mode whose only setting would be left (negative control)', () => {
	assert.equal( tie( {}, null ).gap, 'ambiguous' );
	const rows = [ { attr_name: 'chipRadius' } ];
	assert.equal( inSwitchedMode( rows, { settings: { chipRadius: { gatedBy: [ [ 'chipOn' ] ] } }, current: {} } ), rows );
} );

test( 'only switches that are off by default decide whether the node is in the mode', () => {
	const rows = [ { attr_name: 'a' }, { attr_name: 'b' } ];
	const names = ( out ) => out.map( ( r ) => r.attr_name );
	const one = { a: {}, b: { gatedBy: [ [ 'sw' ] ] } };
	assert.deepEqual( names( inSwitchedMode( rows, { settings: one, current: {}, defaultOf: () => undefined } ) ), [ 'a' ] );
	assert.deepEqual( names( inSwitchedMode( rows, { settings: one, current: { sw: true }, defaultOf: () => undefined } ) ), [ 'a', 'b' ] );
	// A group that also lists settings the mode's rule needs at their default (a burger shown, a collapse width of 1024).
	const many = { a: {}, b: { gatedBy: [ [ 'collapse', 'shown', 'sw' ] ] } };
	const defaults = { collapse: 1024, shown: true };
	const run = ( current ) => names( inSwitchedMode( rows, { settings: many, current, defaultOf: ( x ) => defaults[ x ] } ) );
	assert.deepEqual( run( {} ), [ 'a' ], 'the settings on by default do not turn the mode on' );
	assert.deepEqual( run( { sw: { desktop: 'on' } } ), [ 'a', 'b' ] );
	assert.deepEqual( run( { collapse: 768 } ), [ 'a' ] );
	assert.deepEqual( names( inSwitchedMode( rows, { settings: { a: {}, b: { gatedBy: [ [ 'shown' ] ] } }, current: {}, defaultOf: ( x ) => defaults[ x ] } ) ), [ 'a', 'b' ], 'a group with no off-by-default switch is on' );
} );

// A setting the record only read about (`fromAttributes`) gives way to a measured one, but never to a measured one of a mode the node has off.
const unmeasured = ( current ) => resolve( { block: BLOCK, slot: BTN, prop: 'border-radius', perWidth: every( '50px' ), current }, { db, snapshot, log: [], calibration: { ...cal(), settings: { burgerRadius: entry( { fromAttributes: true } ), chipRadius: entry( { gatedBy: [ [ 'chipOn' ] ] } ) } } } ).writes?.map( ( w ) => w.attr );

test( 'MUST FAIL: a measured setting of a mode that is off is no rival to an unmeasured one', () => {
	assert.deepEqual( unmeasured( {} ), [ 'burgerRadius' ] );
} );

test( 'a measured setting of a mode that is on still outranks the unmeasured one (negative control)', () => {
	assert.deepEqual( unmeasured( { chipOn: { desktop: 'on' } } ), [ 'chipRadius' ] );
} );

// The whole way through: the setting record of the real block, read with a look that names the detached-button class an undrawn part,
// gives the settings of that mode their gate and the ordinary ones none (lib/setting-record.mjs::loadRecord).
test( 'MUST FAIL: loadRecord stamps gatedBy on the entries of a mode the look does not draw, and on no other', () => {
	const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
	const WRAP = '.sgs-nav-bar-menu__toggle-wrap';
	const BURGER = `${ WRAP } > .sgs-nav-bar-menu__burger`;
	const look = {
		key: 'k',
		elements: { '': at( { _tag: 'nav' } ), [ WRAP ]: at( { _tag: 'div' } ), [ BURGER ]: at( { _tag: 'button' } ) },
		pathClasses: { '': [ 'sgs-nav-bar-menu' ], [ WRAP ]: [ 'sgs-nav-bar-menu__toggle-wrap' ], [ BURGER ]: [ 'sgs-nav-bar-menu__burger' ] },
		settingFacts: {},
		undrawnParts: UNDRAWN,
	};
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-switch-gate-' ) );
	fs.mkdirSync( path.join( dir, 'demo-client' ), { recursive: true } );
	fs.writeFileSync( path.join( dir, 'demo-client', 'nav-bar-menu.json' ), JSON.stringify( look ) );
	const r = loadRecord( 'sgs/nav-bar-menu', 'demo-client', { db: real, dir, build: false } );
	assert.ok( r.settings.burgerBorderRadius && r.settings.triggerDetachRadius, 'both settings are placed' );
	assert.equal( r.settings.burgerBorderRadius.gatedBy, undefined );
	assert.deepEqual( r.settings.triggerDetachRadius.gatedBy, [ UNDRAWN[ DETACH ] ] );
} );
