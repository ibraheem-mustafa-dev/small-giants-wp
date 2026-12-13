// Part-look reads the side margins of a part (lib/fill-part-look.mjs FAMILY): a length setting painting `margin-right` (the cart's close
// button end margin, panelCloseOffset, whose stylesheet default is -10px) takes the margin the draft's element states at each width,
// 0px included (the draft's close box ends on the header's padding edge), and `margin-left` is read the same way. A margin the draft
// does not state in px is no length the setting reads, and a part with no row for the side reads nothing for it.
// Planted rows and readings: no site, no draft. Real input: the Eye Care draft's close button box (margin 0, right edge on the padding edge).
// Run: SGS_NO_SITE=1 node --test tests/part-look-end-margin.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const el = ( styles = {} ) => ( { key: 'k', tag: 'button', text: '', styles: { ...BASE, ...styles } } );
const at = ( byWidth ) => Object.fromEntries( Object.entries( byWidth ).map( ( [ w, styles ] ) => [ w, [ el( styles ) ] ] ) );
const all = ( styles ) => at( { 1440: styles, 768: styles, 375: styles } );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null, ...extra } );
const run = ( rows, reads ) => buildLook( { block: 'sgs/cart', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: Object.fromEntries( rows.map( ( r ) => [ r.css_element, { from: 'page', match: {} } ] ) ) }, reads } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'MUST FAIL: a margin-right setting takes the draft close button\'s margin, 0px included (Eye Care: the box ends on the padding edge)', () => {
	const out = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: all( { 'margin-right': '0px' } ) } );
	assert.deepEqual( writeOf( out, 'panelCloseOffset' )?.value, { desktop: '0px' } );
} );

test( 'MUST FAIL: a draft margin of 8px at every width is written, and one that differs at 375 is written per device', () => {
	const same = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: all( { 'margin-right': '8px' } ) } );
	assert.deepEqual( writeOf( same, 'panelCloseOffset' )?.value, { desktop: '8px' } );
	const split = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: at( { 1440: { 'margin-right': '8px' }, 768: { 'margin-right': '8px' }, 375: { 'margin-right': '4px' } } ) } );
	assert.deepEqual( writeOf( split, 'panelCloseOffset' )?.value, { desktop: '8px', mobile: '4px' } );
} );

test( 'MUST FAIL: a margin-left setting reads the draft\'s left margin the same way, and a negative margin keeps its sign', () => {
	const left = run( [ row( 'aStartOffset', 'margin-left', 'close' ) ], { close: all( { 'margin-left': '12px' } ) } );
	assert.deepEqual( writeOf( left, 'aStartOffset' )?.value, { desktop: '12px' } );
	const neg = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: all( { 'margin-right': '-10px' } ) } );
	assert.deepEqual( writeOf( neg, 'panelCloseOffset' )?.value, { desktop: '-10px' } );
} );

test( 'negative control: the other side\'s margin is not read into a margin-right setting, and a margin that is not a px length writes nothing', () => {
	const other = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: all( { 'margin-left': '12px', 'margin-bottom': '9px' } ) } );
	assert.deepEqual( writeOf( other, 'panelCloseOffset' )?.value, { desktop: '0px' } );
	const auto = run( [ row( 'panelCloseOffset', 'margin-right', 'close' ) ], { close: all( { 'margin-right': 'auto' } ) } );
	assert.equal( writeOf( auto, 'panelCloseOffset' ), undefined );
} );
