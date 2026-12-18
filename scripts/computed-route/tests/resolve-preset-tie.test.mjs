// A button preset choice (database role `button-preset`, a `<prefix>Style` setting that picks one of the site's button presets)
// lists every property its presets paint, so it ties with the part's own value setting on each of them. lib/fill-preset.mjs
// picks the preset; the resolver never writes a property's value into it, alone or in a tie (lib/resolve.mjs::resolve). Eye
// Care's lens flow Back button (R150): backBorderWidth and backStyle both paint border-width on the Back part, so the draft's
// 1px border was refused as ambiguous and the block's 2px default stayed; and where backStyle was the only candidate (font
// weight, letter spacing) Fill wrote '400' and then '1.25px' into it as a preset name. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const BACK = '.sgs-choice-flow__footer > .sgs-choice-flow__footer-row > .sgs-choice-flow__nav-back';
const setting = { slot: BACK, slots: [ BACK ], properties: [ 'border-width' ] };
const calibration = { settings: { backBorderWidth: setting, backStyle: { ...setting, properties: [ 'border-width', 'border-color', 'border-radius' ] } }, elements: { [ BACK ]: { 375: {}, 768: {}, 1440: {} } } };
const sides = Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `border-${ s }-width`, every( '1px' ) ] ) );
const draw = ( cal = calibration ) => resolve( { block: 'sgs/choice-flow', slot: BACK, prop: 'border-top-width', perWidth: every( '1px' ), siblings: sides, current: {} }, { db, snapshot, calibration: cal } );

test( 'the framework row still marks backStyle a button preset (the rule reads the role, never the name)', () => {
	const row = db.prepare( "SELECT role FROM block_attributes WHERE block_slug = 'sgs/choice-flow' AND attr_name = 'backStyle'" ).get();
	assert.equal( row?.role, 'button-preset' );
} );

test( 'MUST FAIL: the Back border width goes to the part\'s own width setting, not refused as a tie with the preset choice', () => {
	const r = draw();
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'backBorderWidth' ] );
} );

test( 'MUST FAIL: the preset choice alone takes no property value (the draft\'s 1.25px letter spacing is never a preset name)', () => {
	const spacing = { slot: BACK, slots: [ BACK ], properties: [ 'letter-spacing', 'font-weight' ] };
	const r = resolve( { block: 'sgs/choice-flow', slot: BACK, prop: 'letter-spacing', perWidth: every( '1.25px' ), siblings: {}, current: {} }, { db, snapshot, calibration: { settings: { backStyle: spacing }, elements: calibration.elements } } );
	assert.ok( ! ( r.writes || [] ).some( ( w ) => 'backStyle' === w.attr ), JSON.stringify( r.writes ) );
} );

test( 'negative control: a value setting alone on the part still takes the value', () => {
	const r = draw( { ...calibration, settings: { backBorderWidth: setting } } );
	assert.deepEqual( ( r.writes || [] ).map( ( w ) => w.attr ), [ 'backBorderWidth' ] );
} );
