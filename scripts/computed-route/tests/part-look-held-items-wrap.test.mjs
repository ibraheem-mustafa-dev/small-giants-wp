// The checkout's items box is held by the summary card (MM-187): where the draft draws the lines' parent and the summary card as one
// element, the card's padding is written once, on the summary, not again on the items box inside it (the clone stacked the card's 24px
// and the items box's 24px, so the pictures sat 41px lower). The locator's `insideOf` names the holder (lib/fill-part-look.mjs::buildLook,
// unpadded). Planted reads on the shipped locator.
// Run: SGS_NO_SITE=1 node --test tests/part-look-held-items-wrap.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const el = ( key ) => ( { key, tag: 'div', text: 'x', styles: { ...BASE, ...Object.fromEntries( SIDES.flatMap( ( s ) => [ [ `padding-${ s }`, '24px' ], [ `decl:padding-${ s }`, '24px' ] ] ) ) } } );
const all = ( key ) => ( { 1440: [ el( key ) ], 768: [ el( key ) ], 375: [ el( key ) ] } );
const row = ( attr, part ) => ( { attr_name: attr, attr_type: 'object', css_property: 'padding', css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' } );
const WC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc.parts;
const ROWS = [ row( 'sgsSummaryPadding', 'summary' ), row( 'sgsCartItemsWrapPadding', 'cart-items-wrap' ) ];
const run = ( reads ) => buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: ROWS.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: { summary: { from: 'page', match: {} }, 'cart-items-wrap': WC[ 'cart-items-wrap' ] } }, reads } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'the shipped items box is held by the summary card', () => {
	assert.equal( WC[ 'cart-items-wrap' ].insideOf, 'summary' );
} );

test( 'MUST FAIL: the draft draws the card and the items box as one element, so the summary writes the padding and the items box writes 0', () => {
	const out = run( { summary: all( 'b:0>c:1' ), 'cart-items-wrap': all( 'b:0>c:1' ) } );
	assert.ok( writeOf( out, 'sgsSummaryPadding' ), 'the card writes its padding' );
	assert.deepEqual( writeOf( out, 'sgsCartItemsWrapPadding' ).value, { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } }, 'no second padding, WooCommerce\'s own side padding included' );
} );

test( 'negative control: an items box the draft draws inside the card as its own element keeps its padding', () => {
	const out = run( { summary: all( 'b:0>c:1' ), 'cart-items-wrap': all( 'b:0>c:1>d:0' ) } );
	assert.equal( writeOf( out, 'sgsCartItemsWrapPadding' )?.value.desktop.left, '24px' );
} );

// The box looks no setting of the items box holds: they leave as Custom CSS rows (`noSetting`).
const LOOK = { 'box-shadow': 'rgb(58, 42, 34) 8px 8px 0px 0px', 'background-color': 'rgb(255, 250, 240)', opacity: '0.9' };
const styled = ( key ) => Object.fromEntries( Object.entries( all( key ) ).map( ( [ w, list ] ) => [ w, list.map( ( i ) => ( { ...i, styles: { ...i.styles, ...LOOK } } ) ) ] ) );
const loose = ( out, part ) => out.noSetting.filter( ( n ) => n.part === part ).map( ( n ) => n.property );

test( 'MUST FAIL: the one element\'s shadow and ground are the summary card\'s, so the items box leaves no Custom CSS row for them', () => {
	const out = run( { summary: styled( 'b:0>c:1' ), 'cart-items-wrap': styled( 'b:0>c:1' ) } );
	const mine = loose( out, 'cart-items-wrap' );
	assert.ok( ! mine.includes( 'box-shadow' ) && ! mine.includes( 'background-color' ), mine.join() );
	assert.ok( loose( out, 'summary' ).includes( 'box-shadow' ), 'the card, with no setting for it here, keeps its own row' );
} );

test( 'negative control: an items box of its own keeps its shadow, and so does one drawn as the card at some widths only', () => {
	const own = run( { summary: styled( 'b:0>c:1' ), 'cart-items-wrap': styled( 'b:0>c:1>d:0' ) } );
	assert.ok( loose( own, 'cart-items-wrap' ).includes( 'box-shadow' ) );
	const phone = { ...styled( 'b:0>c:1' ), 375: styled( 'b:0>c:1>d:0' )[ 375 ] };
	assert.ok( loose( run( { summary: styled( 'b:0>c:1' ), 'cart-items-wrap': phone } ), 'cart-items-wrap' ).includes( 'box-shadow' ) );
} );
