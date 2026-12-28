// The two name fields' errors follow the pair where the draft draws the first name's error after the last-name box (lib/part-look-signed-out-modes.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { signedOutModes } from '../lib/part-look-signed-out-modes.mjs';
import { partCssWrites } from '../lib/fill-part-css.mjs';
import { OWN_RULE } from '../lib/part-look-beyond.mjs';

const field = ( token, label, x, y ) => ( { token, label, placeholder: null, x, y, w: 200 } );
const form = ( under, words = 'Enter your first name' ) => ( {
	fields: [ { token: 'given-name', label: 'First name' }, { token: 'family-name', label: 'Last name' }, { token: 'email', label: 'Email' } ],
	lines: [ { words, field: under } ],
} );
const views = ( errors, pair = { 1440: true, 768: true, 375: false } ) => ( {
	register: Object.fromEntries( Object.entries( pair ).map( ( [ w, side ] ) => [ w, { notes: [], fields: [ field( 'given-name', 'First name', 0, 0 ), field( 'family-name', 'Last name', side ? 220 : 0, side ? 0 : 92 ) ] } ] ) ),
	errors,
} );
const run = ( words, formGap = null ) => signedOutModes( { words, formGap } ).looks;

test( 'a stacked pair whose error follows both boxes is reordered on the widths that stack it, with the gap the route writes', () => {
	const [ look ] = run( views( [ form( 1 ) ] ), { desktop: 14 } );
	assert.equal( look.property, OWN_RULE );
	const rule = look.draft[ 1440 ];
	assert.match( rule, /^@media \(max-width: 767px\)/ );
	assert.equal( rule.match( /@media/g ).length, 1 );
	assert.match( rule, /:is\(#reg_first_name-error, #reg_last_name-error\) \{ order: 1; margin-top: calc\(0\.5rem - 14px\); \}/ );
	assert.match( rule, /p:has\(> #reg_last_name\) ~ \* \{ order: 2; \}/ );
} );

test( 'a draft that stacks the names at every width reorders every tier', () => {
	const [ look ] = run( views( [ form( 1 ) ], { 1440: false, 768: false, 375: false } ) );
	assert.equal( look.draft[ 1440 ].match( /@media/g ).length, 3 );
	assert.match( look.draft[ 1440 ], /margin-top: calc\(-1 \* 1rem\)/ );
} );

test( 'an error drawn between the boxes, one that names another field, a pair side by side and a form without errors are left alone', () => {
	assert.deepEqual( run( views( [ form( 0 ) ] ) ), [] );
	assert.deepEqual( run( views( [ form( 1, 'Enter your last name' ) ] ) ), [] );
	assert.deepEqual( run( views( [ form( 1 ) ], { 1440: true, 768: true, 375: true } ) ), [] );
	assert.deepEqual( run( views( [] ) ), [] );
} );

test( 'the rule is written as the account block\'s Custom CSS', () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, css_property TEXT, css_state TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT)' );
	db.exec( "INSERT INTO block_attributes (block_slug, attr_name) VALUES ('sgs/account', 'sgsCustomCss')" );
	const nodes = [ { index: 0, name: 'sgs/account', parent: null, targets: [] } ];
	const flat = [ { name: 'sgs/account', attributes: {} } ];
	const r = partCssWrites( { looks: run( views( [ form( 1 ) ] ) ), nodes, flat, refOf: () => 'r', reads: { widths: {} }, db, unmapped: [], sheet: () => [] } );
	const css = r.writes.find( ( w ) => 'sgsCustomCss' === w.attr ).after;
	assert.match( css, /display: contents/ );
	assert.match( css, /order: 2/ );
} );
