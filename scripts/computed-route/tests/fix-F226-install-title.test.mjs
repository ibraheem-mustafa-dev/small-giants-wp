// A page WooCommerce created and nobody has titled takes the page map's title (the shop page's own draft name), while a title a
// person typed, or one the site build recorded and someone then changed, stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import { planBuild } from '../lib/site-build-plan.mjs';
import { statePhp } from '../lib/site-build-state.mjs';

const ROWS = ( shopTitle = 'Sunglasses' ) => [ { slug: 'shop', title: shopTitle, postType: 'shop', template: 'archive-product', collection: 'live', route: 'shop', parent: null, menus: [], flags: [], id: 6 } ];
const post = ( o ) => ( { id: 6, type: 'page', slug: 'shop', title: 'Shop', status: 'publish', parent: 0, template: '', rowKey: 'shop:shop', treeHash: '', content: '', ...o } );
const plan = ( p, { titles = { shop: 'Shop' }, shopOption = '6', rows = ROWS(), linkText = {} } = {} ) => planBuild( {
	linkText,
	rows,
	state: { holders: {}, posts: { 6: p }, marked: {}, menus: [], locations: {}, registeredLocations: [], templates: {}, templateHashes: {}, customTemplates: [], pointers: { header: 0, footer: 0, drawer: 0 }, wooTitles: titles, options: { show_on_front: 'posts', page_on_front: '0', page_for_posts: '0', permalink_structure: '/%postname%/', woocommerce_shop_page_id: shopOption } },
	repo: os.tmpdir(), client: 'none',
} );
const titleSet = ( r ) => r.actions.map( ( a ) => a.fields?.post_title ).find( ( v ) => undefined !== v );

test( 'the install title on the shop page, with no record, takes the draft title', () => {
	assert.equal( titleSet( plan( post() ) ), 'Sunglasses' );
} );

test( 'a translated install title is recognised from the site\'s own answer', () => {
	assert.equal( titleSet( plan( post( { title: 'Siop' } ), { titles: { shop: 'Siop' } } ) ), 'Sunglasses' );
} );

test( 'a title a person typed, with no record, stays and is reported', () => {
	const r = plan( post( { title: 'Our frames' } ) );
	assert.equal( titleSet( r ), undefined );
	assert.match( r.notes.join( '\n' ), /leaves a person's change/ );
} );

test( 'a title changed after the build recorded it stays, even back to the install title', () => {
	assert.equal( titleSet( plan( post( { builtFields: { post_title: 'Sunglasses', post_name: 'shop' } } ) ) ), undefined );
} );

test( 'a page WooCommerce does not name keeps its title though it reads like the install one', () => {
	assert.equal( titleSet( plan( post(), { shopOption: '99' } ) ), undefined );
} );

test( 'a menu link worded as the old title keeps its word when the page is retitled', () => {
	const rows = [ { ...ROWS()[ 0 ], id: 6, menus: [ { menu: 'header', position: 1, parentItem: null } ] } ];
	const item = plan( post(), { rows: rows, linkText: { header: { shop: 'Shop' } } } ).actions.find( ( a ) => 'item-add' === a.type );
	assert.equal( item.title, 'Shop' );
} );

test( 'the site is asked for the install titles by role, the shop included', () => {
	const php = statePhp( ROWS() );
	assert.match( php, /'shop'\s+=> array\( 'name' => _x\( 'shop', 'Page slug', 'woocommerce' \), 'title' => _x\( 'Shop', 'Page title', 'woocommerce' \)/ );
	assert.match( php, /\$out\['wooTitles'\]\[ \$role \] = \$t;/ );
} );
