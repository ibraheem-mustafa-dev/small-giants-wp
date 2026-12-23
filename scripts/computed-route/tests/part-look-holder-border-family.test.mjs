// A part the draft draws as its holder's own element writes none of the holder's border: not its colour, and not its width or
// style either, which with no colour of their own draw in the text colour (currentColor) as a second, dark line (R131: the Eye
// Care drawer's free-delivery band and footer are one draft element; the footer's panelFooterBorderColour paints the draft's one
// hairline, and the band's freeDeliveryBandBorderWidth + Style printed a 1px solid line in rgb(20, 20, 20) under Subtotal, which
// turned white while the dialog counted as hovered). The border's colour, width and style are one family (lib/fill-part-look.mjs::
// BOX_FAMILY); every other box property keeps its own guard (tests/part-look-held-by-outer.test.mjs). Planted reads, as there.
// Run: SGS_NO_SITE=1 node --test tests/part-look-holder-border-family.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const HAIRLINE = { 'border-top-width': '1px', 'border-top-style': 'solid', 'border-top-color': 'rgb(220, 214, 205)', 'decl:border-top-width': '1px', 'decl:border-top-style': 'solid', color: 'rgb(20, 20, 20)' };
const el = ( key, styles = HAIRLINE ) => ( { key, tag: 'div', text: 'Subtotal Free delivery Checkout', styles: { ...BASE, ...styles } } );
const all = ( key, styles ) => ( { 1440: [ el( key, styles ) ], 768: [ el( key, styles ) ], 375: [ el( key, styles ) ] } );
const row = ( attr, property, part ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' } );
const SPECS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const SPEC = SPECS.groups.drawer.parts;
const FOOTER_COLOUR = row( 'panelFooterBorderColour', 'border-color', 'panelFooter' );
const BAND = [ row( 'freeDeliveryBandBorderWidth', 'border-width', 'freeDeliveryBand' ), row( 'freeDeliveryBandBorderStyle', 'border-style', 'freeDeliveryBand' ), row( 'freeDeliveryBandBorderColour', 'border-color', 'freeDeliveryBand' ) ];
const locs = { panelFooter: { from: 'page', match: {} }, freeDeliveryBand: { ...SPEC.freeDeliveryBand, from: 'page', match: {} } };
const run = ( rows, reads, locators = locs ) => buildLook( { block: 'sgs/cart', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: locators }, reads } );
const written = ( out ) => out.writes.map( ( w ) => w.attr );
const SAME = { panelFooter: all( 'b:0>f:0' ), freeDeliveryBand: all( 'b:0>f:0' ) };
const SEPARATE = { panelFooter: all( 'b:0>f:0' ), freeDeliveryBand: all( 'b:0>f:0>d:2' ) };

test( 'the shipped locators give exactly six parts a holder, the free-delivery band inside the drawer footer, a gift tile\'s words inside the tile, a basket line\'s cell inside the line, and the items box, the lines and the rows inside the summary card (the reach of the family guard)', () => {
	const held = Object.entries( SPECS.groups ).flatMap( ( [ g, v ] ) => Object.entries( v.parts || {} ).filter( ( [ , p ] ) => p.insideOf ).map( ( [ n, p ] ) => `${ g }.${ n }->${ p.insideOf }` ) );
	assert.deepEqual( held.sort(), [ 'drawer.freeDeliveryBand->panelFooter', 'giftstep.tileText->tile', 'wc.cart-items-wrap->summary', 'wc.line-item-cell->line-item', 'wc.summary-inner->summary', 'wc.summary-rows->summary' ] );
} );

test( 'MUST FAIL: a band the draft draws as the footer\'s own element writes none of the footer\'s border (width, style or colour); the footer writes the hairline\'s colour', () => {
	const out = run( [ FOOTER_COLOUR, ...BAND ], SAME );
	assert.deepEqual( written( out ).filter( ( a ) => /^freeDeliveryBand/.test( a ) ), [], `the band wrote ${ JSON.stringify( written( out ) ) }` );
	for ( const r of BAND ) {
		assert.equal( out.settings[ r.attr_name ].code, 'heldByOuter', `${ r.attr_name }: ${ JSON.stringify( out.settings[ r.attr_name ] ) }` );
	}
	const w = out.writes.find( ( x ) => 'panelFooterBorderColour' === x.attr );
	assert.ok( w, 'the holder paints the line' );
	assert.match( JSON.stringify( w ), /220, 214, 205|dcd6cd|DCD6CD/i, `the draft's hairline colour: ${ JSON.stringify( w ) }` );
} );

test( 'MUST FAIL: the family holds both ways: a holder that paints only the border width still refuses the band\'s colour and style', () => {
	const out = run( [ row( 'panelFooterBorderWidth', 'border-width', 'panelFooter' ), ...BAND ], SAME );
	assert.deepEqual( written( out ).filter( ( a ) => /^freeDeliveryBand/.test( a ) ), [], `the band wrote ${ JSON.stringify( written( out ) ) }` );
} );

test( 'negative control: a band the draft draws as its own element inside the footer keeps its width and style', () => {
	const out = run( [ FOOTER_COLOUR, ...BAND ], SEPARATE );
	assert.ok( written( out ).includes( 'freeDeliveryBandBorderWidth' ) && written( out ).includes( 'freeDeliveryBandBorderStyle' ), `wrote ${ JSON.stringify( written( out ) ) }` );
	const w = out.writes.find( ( x ) => 'freeDeliveryBandBorderWidth' === x.attr );
	assert.match( JSON.stringify( w ), /1px/, `the band's own 1px: ${ JSON.stringify( w ) }` );
} );

test( 'negative control: a holder with no border setting leaves the band\'s border writes alone', () => {
	const out = run( [ row( 'panelFooterPad', 'padding', 'panelFooter' ), ...BAND ], SAME );
	assert.ok( written( out ).includes( 'freeDeliveryBandBorderWidth' ), `wrote ${ JSON.stringify( written( out ) ) }` );
} );

test( 'negative control: a holder\'s border does not hold the band\'s corners, padding or ground (other families)', () => {
	const rows = [ FOOTER_COLOUR, row( 'freeDeliveryBandRadius', 'border-radius', 'freeDeliveryBand' ), row( 'freeDeliveryBandPad', 'padding', 'freeDeliveryBand' ), row( 'freeDeliveryBandBg', 'background-color', 'freeDeliveryBand' ) ];
	const out = run( rows, { panelFooter: all( 'b:0>f:0', { ...HAIRLINE, 'border-top-left-radius': '6px', 'border-top-right-radius': '6px', 'border-bottom-left-radius': '6px', 'border-bottom-right-radius': '6px', 'padding-top': '18px', 'padding-right': '24px', 'padding-bottom': '18px', 'padding-left': '24px', 'decl:padding-top': '18px', 'decl:padding-right': '24px', 'decl:padding-bottom': '18px', 'decl:padding-left': '24px', 'background-color': 'rgb(255, 255, 255)' } ), freeDeliveryBand: all( 'b:0>f:0', { ...HAIRLINE, 'border-top-left-radius': '6px', 'border-top-right-radius': '6px', 'border-bottom-left-radius': '6px', 'border-bottom-right-radius': '6px', 'padding-top': '18px', 'padding-right': '24px', 'padding-bottom': '18px', 'padding-left': '24px', 'decl:padding-top': '18px', 'decl:padding-right': '24px', 'decl:padding-bottom': '18px', 'decl:padding-left': '24px', 'background-color': 'rgb(255, 255, 255)' } ) } );
	for ( const a of [ 'freeDeliveryBandRadius', 'freeDeliveryBandPad', 'freeDeliveryBandBg' ] ) {
		assert.ok( written( out ).includes( a ), `${ a } still written: ${ JSON.stringify( written( out ) ) }` );
	}
} );

test( 'negative control: a part with no insideOf writes its border as before', () => {
	const out = run( [ FOOTER_COLOUR, ...BAND ], SAME, { panelFooter: locs.panelFooter, freeDeliveryBand: { from: 'page', match: {} } } );
	assert.ok( written( out ).includes( 'freeDeliveryBandBorderWidth' ) );
} );
