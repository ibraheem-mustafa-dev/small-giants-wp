// Spec 48 FR-48-34, FR-48-61: a sort order of the draft's shop that neither WooCommerce nor the theme offers is a row of intake's
// missing-features list (lib/shop-sort-missing.mjs, lib/intake-missing.mjs rule 5). MUST FAIL without the rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { proposeMissingFeatures } from '../lib/intake-missing.mjs';

const select = ( options, value = ' value="{{ sort }}"' ) => `<select${ value } onChange="{{ onSort }}">${ options.map( ( [ v, w ] ) => `<option value="${ v }">${ w }</option>` ).join( '' ) }</select>`;
const ORDERS = [ [ 'featured', 'Featured' ], [ 'low', 'Price: low to high' ], [ 'light', 'Lightest first' ] ];
const draft = ( controls, more = '' ) => `<!doctype html><html><body><x-dc><main>${ controls }<sc-for list="{{ list }}" as="p"><a onClick="{{ p.open }}">{{ p.name }} {{ p.priceText }}</a></sc-for></main></x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
  state = { sort: 'featured', id: 'jar', news: 'old' };
  renderVals() {
    const { sort, news } = this.state;
    const money = n => '£' + n.toFixed( 2 );
    const PRODUCTS = [ { id: 'jar', name: 'Jar', price: 4, grams: 300 }, { id: 'box', name: 'Box', price: 12, grams: 90 } ];
    const one = PRODUCTS.find( p => p.id === this.state.id );
    let list = PRODUCTS.map( p => ( { ...p, priceText: money( p.price ) } ) );
    if ( sort === 'low' ) list = [ ...list ].sort( ( a, b ) => a.price - b.price );
    if ( sort === 'light' ) list = [ ...list ].sort( ( a, b ) => a.grams - b.grams );
    if ( sort === 'odd' ) list = [ ...list ].sort( () => Math.random() - 0.5 );
    let posts = [ { t: 'A', d: 1 }, { t: 'B', d: 2 } ];
    if ( news === 'new' ) posts = [ ...posts ].sort( ( a, b ) => b.d - a.d );
    return { list, one, posts, sort, news, onSort: e => this.setState( { sort: e.target.value } ) };
  }
}
</script></body></html>
`;
const SHOP = [ { route: 'Shop.dc.html', slug: 'shop', postType: 'shop' } ];
const rows = ( text, pageMap = SHOP, file = 'Shop.dc.html' ) => {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'shop-sort-' ) );
	fs.writeFileSync( path.join( folder, file ), text );
	return proposeMissingFeatures( { folder, pageMap } ).rows;
};

test( 'MUST FAIL: an order nothing offers is a missing-features row on its option; the orders WooCommerce offers are not', () => {
	const got = rows( draft( select( ORDERS ) ) );
	assert.deepEqual( got.map( ( r ) => [ r.construct, r.line ] ), [ [ 'sort order', 'the shop\'s sort option "Lightest first": no order WooCommerce or the theme offers' ] ] );
	assert.match( got[ 0 ].why, /"Lightest first" \(light\) orders by grams upwards/ );
	assert.match( got[ 0 ].draftId, /^Shop:\d+$/ );
	assert.equal( got[ 0 ].rowId, `missing:${ got[ 0 ].draftId }` );
	assert.match( rows( draft( select( [ ORDERS[ 0 ], [ 'odd', 'Surprise me' ] ] ) ) )[ 0 ].why, /"Surprise me" \(odd\) orders in a way the logic does not show/ );
} );

test( 'NEGATIVE: a select that sorts nothing, one bound to nothing, a client with no shop and a run with no folder list no order', () => {
	assert.deepEqual( rows( draft( select( [ [ 'a', 'Help' ], [ 'b', 'Orders' ] ] ) ) ), [] );
	assert.deepEqual( rows( draft( select( ORDERS.slice( 0, 2 ) ) ) ), [] );
	assert.deepEqual( rows( draft( select( ORDERS, '' ) ) ), [] );
	assert.deepEqual( rows( draft( select( ORDERS ) ), [ { route: 'Shop.dc.html', slug: 'shop', postType: 'page' } ] ), [] );
	assert.deepEqual( proposeMissingFeatures( { pageMap: SHOP } ).rows, [] );
} );

test( 'MUST FAIL: in a draft of one file, the shop\'s sort is the one ordering by a product\'s price; another page\'s list keeps its own', () => {
	const news = select( [ [ 'old', 'Oldest' ], [ 'new', 'Newest' ] ], ' value="{{ news }}"' );
	const got = rows( draft( news + select( ORDERS ) ), [ { route: 'shop', slug: 'shop', postType: 'shop' } ], 'Site.dc.html' );
	assert.deepEqual( got.map( ( r ) => /"([^"]+)"/.exec( r.line )[ 1 ] ), [ 'Lightest first' ] );
} );
