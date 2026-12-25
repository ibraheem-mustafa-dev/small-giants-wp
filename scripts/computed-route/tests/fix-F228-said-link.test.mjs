// A `#` link whose click only opens a panel takes the destination the draft itself names with the link's words
// (lib/draft-link.mjs::saidDestination): a handler elsewhere opens the shop filtered by exactly those words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkContext, siteLinkResolver } from '../lib/draft-link.mjs';

const link = ( handler, route, value, control = false ) => ( { from: 'Store.dc.html:1', call: `onClick="{{ ${ handler } }}"`, route, control, ...( value ? { filter: [ { set: [ { key: 'shopCat', value } ] } ] } : {} ) } );
const ctx = ( links ) => linkContext( { rows: [ { route: 'shop', slug: 'shop', postType: 'shop' }, { route: 'sale', slug: 'sale', postType: 'page' } ], routing: { adapter: 'state', links }, shop: { heading: { key: 'shopCat', names: [ 'All brands', 'Sunglasses' ] } } } );
const el = ( words, handler, hover = '' ) => ( { tag: 'a', template: 'Store', words, allText: words, attrs: { href: '#' }, snippet: `<a href="#" sc-camel-on-click="{{ ${ handler } }}"${ hover }>${ words }</a>` } );
const byBrand = { from: 'Store.dc.html:2', call: 'onClick="{{ goOther }}"', route: 'shop', filter: [ { set: [ { key: 'brands', value: 'All brands' } ] } ] };
const base = [ link( 'goBrands', 'shop', 'All brands' ), link( 'goSun', 'shop', 'Sunglasses' ), link( 'toggleMega', null, null, true ) ];
const resolve = ( e, links = base ) => siteLinkResolver( ctx( links ) )( '#', e );

test( 'a panel toggle whose words the draft hands the shop filter takes that address', () => {
	assert.equal( resolve( el( 'All brands', 'toggleMega' ) ).value, '/shop/' );
	assert.equal( resolve( el( 'Sunglasses', 'toggleMega' ) ).value, '/shop/' );
} );

test( 'MUST FAIL: a trigger that opens on hover, other words, or two destinations stay empty', () => {
	assert.equal( resolve( el( 'Sunglasses', 'toggleMega', ' sc-camel-on-mouse-enter="{{ openMega }}"' ) ).kind, 'none' );
	assert.equal( resolve( el( 'Brands', 'toggleMega' ) ).kind, 'none' );
	assert.equal( resolve( el( 'All brands', 'toggleMega' ), [ ...base, byBrand ] ).kind, 'none' );
} );
