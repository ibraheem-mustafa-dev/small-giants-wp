// A part inside the part that holds it does not write the box paint the holder writes (EC-029: the Eye Care drawer's footer and its
// free-delivery band are one draft element; the clone's band printed the footer's 18px 24px padding, border and white again inside the
// footer's own, so the delivery line was 364px wide where the draft's is 412px). A locator's `insideOf` names the holder
// (lib/fill-part-look.mjs::buildLook, code heldByOuter); the padding is the one written, as 0, since the block may pad the band itself. Planted reads.
// Run: SGS_NO_SITE=1 node --test tests/part-look-held-by-outer.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const el = ( key, styles = {} ) => ( { key, tag: 'div', text: 'x', styles: { ...BASE, 'padding-top': '18px', 'padding-right': '24px', 'padding-bottom': '18px', 'padding-left': '24px', 'decl:padding-top': '18px', 'decl:padding-right': '24px', 'decl:padding-bottom': '18px', 'decl:padding-left': '24px', color: 'rgb(119, 113, 106)', 'background-color': 'rgb(255, 255, 255)', ...styles } } );
const all = ( key, styles ) => ( { 1440: [ el( key, styles ) ], 768: [ el( key, styles ) ], 375: [ el( key, styles ) ] } );
const row = ( attr, property, part ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' } );
const SPEC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.drawer.parts;
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );
const run = ( rows, reads, locs = { footer: { from: 'page', match: {} }, band: { from: 'page', match: {}, insideOf: 'footer' } } ) => buildLook( { block: 'sgs/cart', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: locs }, reads } );
const ROWS = [ row( 'footerPad', 'padding', 'footer' ), row( 'bandPad', 'padding', 'band' ), row( 'bandColour', 'color', 'band' ), row( 'bandBg', 'background-color', 'band' ), row( 'footerBg', 'background-color', 'footer' ), row( 'footerColour', 'color', 'footer' ) ];

test( 'the shipped free-delivery band is held by the drawer footer', () => {
	assert.equal( SPEC.freeDeliveryBand.insideOf, 'panelFooter' );
	assert.ok( SPEC.panelFooter );
} );

test( 'MUST FAIL: a band read at the footer\'s own draft element writes none of the box paint the footer holds, has no padding of its own, and keeps its words', () => {
	const out = run( ROWS, { footer: all( 'b:0>f:0' ), band: all( 'b:0>f:0' ) } );
	assert.ok( writeOf( out, 'footerPad' ), 'the holder writes its padding' );
	assert.deepEqual( writeOf( out, 'bandPad' ).value, { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } } );
	assert.equal( writeOf( out, 'bandBg' ), undefined );
	assert.equal( out.settings.bandBg.code, 'heldByOuter' );
	assert.ok( writeOf( out, 'bandColour' ), 'its text colour is its own' );
} );

test( 'negative control: a band the draft draws as its own element inside the footer keeps its padding', () => {
	const out = run( ROWS, { footer: all( 'b:0>f:0' ), band: all( 'b:0>f:0>d:2' ) } );
	assert.equal( writeOf( out, 'bandPad' )?.value.desktop.left, '24px' );
	assert.ok( writeOf( out, 'bandBg' ) );
} );

test( 'negative control: a holder with no setting for the property leaves the band\'s write alone', () => {
	const out = run( ROWS.filter( ( r ) => 'footerPad' !== r.attr_name ), { footer: all( 'b:0>f:0' ), band: all( 'b:0>f:0' ) } );
	assert.equal( writeOf( out, 'bandPad' )?.value.desktop.left, '24px', 'nothing else writes the padding' );
	assert.equal( writeOf( out, 'bandBg' ), undefined, 'the footer\'s background setting still holds the background' );
} );

test( 'negative control: a part with no insideOf writes its box paint as before', () => {
	const out = run( ROWS, { footer: all( 'b:0>f:0' ), band: all( 'b:0>f:0' ) }, { footer: { from: 'page', match: {} }, band: { from: 'page', match: {} } } );
	assert.equal( writeOf( out, 'bandPad' )?.value.desktop.left, '24px' );
} );

test( 'negative control: a draft that reads the two as one element at some widths only is not one element', () => {
	const reads = { footer: all( 'b:0>f:0' ), band: { 1440: [ el( 'b:0>f:0' ) ], 768: [ el( 'b:0>f:0>d:2' ) ], 375: [ el( 'b:0>f:0' ) ] } };
	assert.equal( writeOf( run( ROWS, reads ), 'bandPad' )?.value.desktop.left, '24px' );
} );
