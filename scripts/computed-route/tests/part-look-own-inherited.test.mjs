// An inherited property the block's own stylesheet sets on a part is recorded in the site look under `_own:<property>`
// (a basket summary heading WooCommerce draws in capitals). Part-look reads it as the block's default there, so a draft value
// equal to the CSS initial (`text-transform: none`) is still written (lib/part-look-resolve.mjs::partResolver.paintsOwn).
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLook, primitive } from '../lib/fill-part-look.mjs';
import { partResolver } from '../lib/part-look-resolve.mjs';

const SLOT = 'div > h2';
const WIDTHS = [ 1440, 768, 375 ];
const resolverFor = ( paint ) => partResolver( { block: 'b', db: {}, cal: { elements: { [ SLOT ]: Object.fromEntries( WIDTHS.map( ( w ) => [ w, paint ] ) ) }, settings: { aLook: { slot: SLOT, slots: [ SLOT ] } } } } );
const drawn = ( styles ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, [ { key: 'k', tag: 'h2', text: 'x', styles } ] ] ) );
const asks = ( property, paint, styles ) => resolverFor( paint ).paintsOwn( { attr_name: 'aLook', css_property: property }, primitive, drawn( styles ) );

test( 'MUST FAIL: capitals the block sets on a heading make the draft\'s "none" a look to write', () => {
	assert.equal( asks( 'text-transform', { '_own:text-transform': 'uppercase' }, { 'text-transform': 'none' } ), true );
} );

test( 'MUST FAIL: tracking and slant the block sets on a part are defaults too', () => {
	assert.equal( asks( 'letter-spacing', { '_own:letter-spacing': '0.5px' }, { 'letter-spacing': 'normal' } ), true );
	assert.equal( asks( 'font-style', { '_own:font-style': 'italic' }, { 'font-style': 'normal' } ), true );
} );

test( 'negative control: a part the block gives no look of its own has nothing to overturn', () => {
	assert.equal( asks( 'text-transform', { 'text-decoration-line': 'none' }, { 'text-transform': 'none' } ), false );
} );

// A computed `text-align` is inherited by a box as narrow as its words too (a price at the end of a row), where it places nothing:
// written onto the live part, a wider box, it would move the words.
test( 'MUST FAIL: the alignment the block sets on a part is not overturned by the start the draft\'s element merely inherits', () => {
	assert.equal( asks( 'text-align', { '_own:text-align': 'right' }, { 'text-align': 'start' } ), false );
} );

test( 'negative control: the block\'s own value equal to the draft\'s is nothing to write', () => {
	assert.equal( asks( 'letter-spacing', { '_own:letter-spacing': '0px' }, { 'letter-spacing': 'normal' } ), false );
	assert.equal( asks( 'text-transform', { '_own:text-transform': 'none' }, { 'text-transform': 'none' } ), false );
} );

test( 'the heading\'s case is written "none" through the pairing', () => {
	const row = { attr_name: 'aHeadingTextTransform', attr_type: 'string', css_property: 'text-transform', css_element: 'heading', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: '' };
	const resolver = { holds: () => false, paintsOwn: resolverFor( { '_own:text-transform': 'uppercase' } ).paintsOwn };
	const pairing = { ...resolver, paintsOwn: ( r, read, inst ) => resolver.paintsOwn( { ...r, attr_name: 'aLook' }, read, inst ) };
	const out = buildLook( { block: 'b', rows: [ row ], names: [ row.attr_name ], locators: { anchors: {}, parts: { heading: { from: 'page', match: {} } } }, reads: { heading: drawn( { 'text-transform': 'none' } ) }, resolver: pairing } );
	assert.equal( out.writes.find( ( w ) => w.attr === row.attr_name )?.value, 'none' );
} );
