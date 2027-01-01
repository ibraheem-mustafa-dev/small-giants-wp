// A product's own description on a basket line, which WooCommerce prints on its Cart and Checkout blocks (a chosen size's description, or a
// simple product's short one), is left out unless the draft's lines draw prose (lib/site-build-checkout-fold.mjs::plainLines).
import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_LINE_TEXT, plainLines, summarySets } from '../lib/site-build-checkout-fold.mjs';
import { CART, cartDraft, planCartContent } from '../lib/site-build-cart-content.mjs';

const line = ( words ) => ( { key: 'Root/1#0', tag: 'div', words, membership: [ { kind: 'sc-for', value: '{{ items }}' } ] } );
const PROSE = 'A light frame for round faces, with soft pads that sit well all day long.';
const css = ( sets, block ) => sets.find( ( s ) => block === s.block && s.attrs.sgsCustomCss )?.attrs.sgsCustomCss ?? '';
const fold = ( extra ) => summarySets( { deliveryNameless: false, fold: null, ...extra } );

test( 'MUST FAIL: lines of a name, choices and a price leave the description out of the checkout summary and of the basket', () => {
	const inventory = { elements: [ line( 'EA4033' ), line( 'Frame only · Colour Black · Size S' ), line( '£115' ) ] };
	assert.equal( plainLines( inventory ), true );
	assert.match( css( fold( { plainLines: true } ), 'woocommerce/checkout' ), /product-metadata__description \{ display: none; \}/ );
	assert.equal( css( planCartContent( cartDraft( { inventory } ) ).sets, CART.cart ), NO_LINE_TEXT );
} );

test( 'a draft whose line draws prose keeps it on both', () => {
	const inventory = { elements: [ line( 'EA4033' ), line( PROSE ) ] };
	assert.equal( plainLines( inventory ), false );
	assert.equal( css( fold( { plainLines: false } ), 'woocommerce/checkout' ), '' );
	assert.equal( css( planCartContent( cartDraft( { inventory } ) ).sets, CART.cart ), '' );
} );

test( 'prose outside the repeated lines says nothing about them, and a basket read empty leaves the description out', () => {
	assert.equal( plainLines( { elements: [ line( 'EA4033' ), { key: 'Root/2#0', tag: 'p', words: PROSE, membership: [] } ] } ), true );
	assert.equal( plainLines( { elements: [] } ), true );
} );
