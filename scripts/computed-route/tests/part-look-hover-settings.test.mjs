// R230 (EC-241). The cart drawer's Checkout button lightens on hover in the draft (`style-hover="background:#2a2a2a"`: rgb(20,20,20) to rgb(42,42,42)),
// and the hovered look of any located part with a hover-state setting (cart panel-checkout: checkoutBgHover) is read from the pointer on that
// part (lib/part-look-hover.mjs, which gives each instance `hover`) and written by lib/fill-part-look.mjs::buildLook. A part whose hover another
// reader owns (a built-in button's preset match) is left to it (`hoverSkip`). Planted rows and reads, no browser.
// Run: node tools/run-tests.mjs tests/part-look-hover-settings.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook, hoverRowsOf, lookRowsOf } from '../lib/fill-part-look.mjs';
import { hoverPartsOf } from '../lib/part-look-hover.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
Object.assign( BASE, { color: 'rgb(58, 42, 34)', 'background-color': 'rgba(0, 0, 0, 0)', 'font-family': '"Young Serif", serif', 'font-size': '19px', 'font-weight': '400', 'font-style': 'normal', 'line-height': '22.8px', 'letter-spacing': 'normal', 'text-transform': 'none', 'text-decoration-line': 'none', 'text-align': 'start', 'box-shadow': 'none', display: 'block', 'flex-direction': 'row', 'border-top-style': 'none', 'border-right-style': 'none', 'border-bottom-style': 'none', 'border-left-style': 'none', 'border-top-color': 'rgb(0, 0, 0)', 'border-right-color': 'rgb(0, 0, 0)', 'border-bottom-color': 'rgb(0, 0, 0)', 'border-left-color': 'rgb(0, 0, 0)' } );
const el = ( styles = {}, text = 'x', key = 'k' ) => ( { key, tag: 'div', text, styles: { ...BASE, ...styles } } );
const sameAt = ( styles, widths = [ 1440, 768, 375 ] ) => Object.fromEntries( widths.map( ( w ) => [ w, [ el( 'function' === typeof styles ? styles( w ) : styles ) ] ] ) );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'string', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, ...extra } );
const SNAP = { palette: [ { slug: 'mm-cocoa', colour: { r: 58, g: 42, b: 34, a: 1 } } ], fontFamilies: [ { slug: 'heading', family: 'young serif' } ], spacing: [], fontSizes: [] };
const LOC = ( parts ) => ( { anchors: {}, parts: Object.fromEntries( parts.map( ( p ) => [ p, { from: 'page', match: {} } ] ) ) } );
const run = ( rows, reads, extra = {} ) => buildLook( { block: 'woocommerce/cart', rows, names: rows.map( ( r ) => r.attr_name ), locators: LOC( [ ...new Set( rows.map( ( r ) => r.css_element ) ) ] ), reads, snapshot: SNAP, ...extra } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

const hovered = ( rest, hover ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { ...el( rest, 'Checkout', 'k' ), hover: { 'background-color': hover } } ] ] ) );

test( 'MUST FAIL: a located part whose instance was read hovered writes its hover-state setting (checkoutBgHover) with the hovered colour', () => {
	const rows = [ row( 'checkoutBg', 'background-color', 'panel-checkout' ), row( 'checkoutBgHover', 'background-color', 'panel-checkout', { css_state: 'hover' } ) ];
	const out = run( rows, { 'panel-checkout': hovered( { 'background-color': 'rgb(20, 20, 20)' }, 'rgb(42, 42, 42)' ) } );
	assert.equal( writeOf( out, 'checkoutBg' ).value !== undefined, true, 'control: the resting colour is written' );
	assert.notEqual( writeOf( out, 'checkoutBgHover' ), undefined, 'the hover colour is written' );
	assert.equal( writeOf( out, 'checkoutBgHover' )?.value, '#2A2A2A', 'rgb(42, 42, 42)' );
} );

test( 'control: a hovered read that equals the resting colour writes nothing for the hover setting', () => {
	const rows = [ row( 'checkoutBgHover', 'background-color', 'panel-checkout', { css_state: 'hover' } ) ];
	const out = run( rows, { 'panel-checkout': hovered( { 'background-color': 'rgb(20, 20, 20)' }, 'rgb(20, 20, 20)' ) } );
	assert.equal( writeOf( out, 'checkoutBgHover' ), undefined );
} );

test( 'a hover read of a colour in the site palette writes the palette name, and a text colour hover writes its own setting', () => {
	const rows = [ row( 'checkoutColourHover', 'color', 'panel-checkout', { css_state: 'hover' } ) ];
	const reads = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { ...el( { color: 'rgb(255, 255, 255)' }, 'Checkout' ), hover: { color: 'rgb(58, 42, 34)' } } ] ] ) );
	const out = run( rows, { 'panel-checkout': reads } );
	assert.match( JSON.stringify( writeOf( out, 'checkoutColourHover' )?.value ), /mm-cocoa/ );
} );

test( 'control: an instance the pointer was never put on writes nothing, and says so', () => {
	const rows = [ row( 'checkoutBgHover', 'background-color', 'panel-checkout', { css_state: 'hover' } ) ];
	const out = run( rows, { 'panel-checkout': sameAt( { 'background-color': 'rgb(20, 20, 20)' } ) } );
	assert.equal( writeOf( out, 'checkoutBgHover' ), undefined );
	assert.equal( out.settings.checkoutBgHover.code, 'state', 'a hover setting is never written from the resting read' );
} );

test( 'control: a part whose hover another reader owns (hoverSkip) writes no hover setting, and no hover row is a look row of the rest read', () => {
	const rows = [ row( 'checkoutBg', 'background-color', 'panel-checkout' ), row( 'checkoutBgHover', 'background-color', 'panel-checkout', { css_state: 'hover' } ) ];
	const reads = { 'panel-checkout': hovered( { 'background-color': 'rgb(20, 20, 20)' }, 'rgb(42, 42, 42)' ) };
	const out = run( rows, reads, { hoverSkip: [ 'panel-checkout' ] } );
	assert.equal( writeOf( out, 'checkoutBgHover' ), undefined );
	assert.equal( out.settings.checkoutBgHover.code, 'state', 'it stays a state setting the rest read does not take' );
	assert.deepEqual( lookRowsOf( rows, LOC( [ 'panel-checkout' ] ) ).map( ( r ) => r.attr_name ), [ 'checkoutBg' ], 'the verify compares rest looks only' );
	assert.deepEqual( hoverRowsOf( rows ).map( ( r ) => r.attr_name ), [ 'checkoutBgHover' ] );
} );

test( 'control: a hover row for a property the pointer read does not carry (a width) is not a hover look row', () => {
	assert.deepEqual( hoverRowsOf( [ row( 'checkoutWidthHover', 'width', 'panel-checkout', { css_state: 'hover' } ), row( 'flag', 'background-color', 'panel-checkout', { css_state: 'hover', attr_type: 'boolean' } ) ] ), [] );
} );

test( 'the pointer is put on each built-in button part and each part a hover setting paints, once', () => {
	const rows = [ row( 'checkoutBgHover', 'background-color', 'panel-checkout', { css_state: 'hover' } ), row( 'checkoutBg', 'background-color', 'panel-checkout' ), row( 'x', 'color', 'link', { css_state: 'hover' } ) ];
	assert.deepEqual( hoverPartsOf( rows, [ { part: 'primary-button' }, { part: 'link' } ] ).sort(), [ 'link', 'panel-checkout', 'primary-button' ] );
	assert.deepEqual( hoverPartsOf( [ rows[ 1 ] ], [] ), [], 'a part with rest settings only is not hovered' );
} );
