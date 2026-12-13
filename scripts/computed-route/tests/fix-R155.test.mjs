// R155 (EC-015): menu item titles and modal links come from the draft. (1) Eye Care's nav calls its shop page "Sunglasses", the page-map row
// holds that title, but the live post is still WooCommerce's "Shop": a draft text equal to the row's title stored no item title, so the
// menu showed "Shop". The item title is stored whenever the draft text differs from the live post's title (site state). (2) A nav
// button whose handler opens a known modal (the drawer's "Size guide") is a menu item whose address is '#<modal slug>'; the page map's
// drawer menu holds none today (real Eye Care handoff, read-only). Clone side unverified.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { planBuild } from '../lib/site-build-plan.mjs';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { readRouting } from '../lib/intake-routing.mjs';

const row = ( o ) => ( { route: null, parent: null, template: null, menus: [], collection: 'static', flags: [], id: null, ...o } );
const at = ( menu, position ) => ( { menu, position, parentItem: null } );

test( 'a menu item whose draft text equals the row title but differs from the live post title stores the draft text as its title', () => {
	const rows = [ row( { route: 'shop', slug: 'shop', title: 'Sunglasses', postType: 'page', id: 11, menus: [ at( 'header', 1 ) ] } ) ];
	const state = {
		holders: {}, posts: { 11: { id: 11, type: 'page', slug: 'shop', title: 'Shop', status: 'publish', parent: 0, template: '', rowKey: 'page:shop', treeHash: '', sectionPage: 0 } },
		marked: { 'page:shop': [ 11 ] }, menus: [], pointerKeys: {}, locations: {}, registeredLocations: [], options: { show_on_front: 'posts', page_on_front: '0', page_for_posts: '0', permalink_structure: '' }, templates: {},
	};
	const menuLinks = { links: {}, pending: [], labels: [], slots: {} };
	const plan = planBuild( { rows, state, repo: 'none', client: 'none', linkText: { header: { shop: 'Sunglasses' } }, menuLinks, menuItems: [] } );
	const add = plan.actions.find( ( a ) => 'item-add' === a.type && 11 === a.object );
	assert.ok( add, `no item-add for the shop page; menu actions: ${ JSON.stringify( plan.actions.filter( ( a ) => 'menus' === a.phase ).map( ( a ) => [ a.type, a.title ] ) ) }; problems: ${ JSON.stringify( plan.problems ) }` );
	assert.equal( add.title, 'Sunglasses', `item title stored as ${ JSON.stringify( add.title ) }` );
} );

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const folder = path.resolve( HERE, '../../../sites/eye-care-ward-end/handoff' );
test( 'the drawer\'s Size guide button, which opens a known modal, is a drawer menu item addressed #<modal slug>', { skip: ! fs.existsSync( folder ) && 'no Eye Care export' }, () => {
	const pm = proposePageMap( { folder, routing: readRouting( { folder } ) } );
	const items = pm.menuItems.filter( ( m ) => /^drawer/.test( m.menu ) ).flatMap( ( m ) => m.items );
	const size = items.find( ( it ) => /size guide/i.test( it.label ) );
	assert.ok( size, `drawer items: ${ JSON.stringify( items.map( ( it ) => it.label ) ) }` );
	assert.ok( size.targets.some( ( t ) => /^#.*size/i.test( t ) ), `Size guide targets ${ JSON.stringify( size.targets ) }` );
} );

test( 'a control that opens a modal sits at its own place in the drawer menu and moves the items after it; a control opening nothing is no item', () => {
	const pm = proposePageMap( { folder, routing: readRouting( { folder } ) } );
	const drawer = pm.menuItems.find( ( m ) => 'drawer-2' === m.menu );
	assert.deepEqual( drawer.items.map( ( it ) => [ it.position, it.label ] ), [ [ 1, 'About Eye Care' ], [ 2, 'Delivery, returns & FAQs' ], [ 3, 'Size guide' ], [ 4, 'Contact' ] ] );
	assert.equal( pm.rows.find( ( r ) => 'contact' === r.slug ).menus.find( ( m ) => 'drawer-2' === m.menu ).position, 4, 'the Contact row follows the Size guide item' );
	assert.ok( ! pm.gaps.some( ( g ) => /modal-size-guide/.test( g.error ) && /no page-map row holds/.test( g.error ) && /menu item|links to/.test( g.error ) ), 'the modal address is no unresolved menu link' );
	const header = pm.menuItems.find( ( m ) => 'header' === m.menu );
	assert.deepEqual( header.items.map( ( it ) => it.label ), [ 'Sunglasses', 'Brands', 'Lenses', 'About Eye Care', 'Help' ], 'the header menu is unchanged' );
} );

test( 'a drawer button whose click opens no modal is no menu item, and the items after it keep their positions', () => {
	const copy = fs.mkdtempSync( path.join( os.tmpdir(), 'r155-' ) );
	fs.cpSync( folder, copy, { recursive: true } );
	const file = path.join( copy, 'Eye Care Birmingham.dc.html' );
	const html = fs.readFileSync( file, 'utf8' );
	const at = 'color:#141414">Size guide</button>';
	assert.equal( html.split( at ).length, 2, 'the drawer\'s Size guide button is where the fixture edit expects it, once' );
	fs.writeFileSync( file, html.replace( at, `${ at }<button onClick="{{ goHelp }}">Help centre</button>` ) );
	const pm = proposePageMap( { folder: copy, routing: readRouting( { folder: copy } ) } );
	fs.rmSync( copy, { recursive: true, force: true } );
	const drawer = pm.menuItems.find( ( m ) => 'drawer-2' === m.menu );
	assert.deepEqual( drawer.items.map( ( it ) => [ it.position, it.label ] ), [ [ 1, 'About Eye Care' ], [ 2, 'Delivery, returns & FAQs' ], [ 3, 'Size guide' ], [ 4, 'Contact' ] ] );
} );
