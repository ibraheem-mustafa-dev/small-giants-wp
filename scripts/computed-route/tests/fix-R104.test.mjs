// R104: a product page marks its own header item. The draft prints `aria-current` on the header item a product sits under (Shop,
// Gifts) though no menu link points at the product; the clone carried none of it. The route reads the label from the draft, turns it
// into the item identifier the menu blocks key by (`id:<object id>` / `label:<text>`), writes it to the page's and the product's
// `sgs_nav_current_item` meta, and sets `markPageOwnItem` on the header and drawer menu blocks. Block half: NavCurrentItemTest.php and
// tests/playwright/nav-current-item.check.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { NAV_CURRENT_META, currentLabel, headerLinksIn, navCurrentForSite, navCurrentValue, navCurrentValues, readNavCurrent } from '../lib/nav-current-item.mjs';
import { planBuild } from '../lib/site-build-plan.mjs';
import { applyPhase } from '../lib/site-build-apply.mjs';
import { catalogueProducts, planCatalogue } from '../lib/site-build-catalogue.mjs';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { catalogueStatePhp, catalogueApplyPhp } from '../lib/site-build-catalogue-php.mjs';
import { statePhp } from '../lib/site-build-state.mjs';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { repoWith } from './fixtures/catalogue/repo.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const row = ( o ) => ( { route: null, parent: null, template: null, menus: [], collection: 'static', flags: [], id: null, ...o } );
const ITEMS = { Home: 'id:10', Shop: 'id:11', 'Gift ideas': 'label:Gift ideas' };

test( 'the meta key is the one the block half reads and registers', () => {
	const php = fs.readFileSync( path.resolve( HERE, '../../../plugins/sgs-blocks/includes/nav-current-item.php' ), 'utf8' );
	assert.ok( php.includes( `return '${ NAV_CURRENT_META }';` ), 'sgs_nav_current_item_meta_key must return the route\'s meta key' );
	const catalogue = fs.readFileSync( path.resolve( HERE, '../lib/site-build-catalogue-php.mjs' ), 'utf8' );
	assert.ok( catalogue.includes( `'${ NAV_CURRENT_META }'` ), 'the catalogue writer must use the same meta key' );
} );

test( 'currentLabel takes the one header link the draft marks current, none when it marks none or two', () => {
	assert.equal( currentLabel( [ { text: ' Shop ', current: true }, { text: 'Home', current: false } ] ), 'Shop' );
	assert.equal( currentLabel( [ { text: 'Shop', current: false } ] ), null );
	assert.equal( currentLabel( [ { text: 'Shop', current: true }, { text: 'Home', current: true } ] ), null );
	assert.equal( currentLabel( [ { text: 'Shop', current: true }, { text: 'Shop', current: true } ] ), 'Shop', 'the same item drawn twice (header and drawer copy) is one item' );
} );

test( 'a label becomes the identifier of the header item that shows it; a label the menu lacks is reported, not guessed', () => {
	assert.deepEqual( navCurrentValue( { label: 'shop', items: ITEMS } ), { value: 'id:11' } );
	assert.deepEqual( navCurrentValue( { label: 'Gift ideas', items: ITEMS } ), { value: 'label:Gift ideas' } );
	assert.match( navCurrentValue( { label: 'Gifts', items: ITEMS } ).reason, /holds no item "Gifts"/ );
	const v = navCurrentValues( { file: { pages: { 'page:shop': 'Shop' }, products: { zookies: 'Shop', ghost: 'Nope' } }, items: ITEMS } );
	assert.deepEqual( [ v.pages, v.products ], [ { 'page:shop': 'id:11' }, { zookies: 'id:11' } ] );
	assert.equal( v.missing.length, 1 );
} );

test( 'readNavCurrent opens each address and records the marked header label under its key', async () => {
	const opened = [];
	const pages = {
		'Product.dc.html?id=zookies': [ { text: 'Shop', current: true }, { text: 'Home', current: false } ],
		'About.dc.html': [ { text: 'Home', current: false } ],
	};
	const open = async ( address ) => {
		opened.push( address );
		return { evaluate: async ( src ) => ( src.includes( 'querySelectorAll' ) ? pages[ address ] : [] ) };
	};
	const got = await readNavCurrent( { targets: [ { kind: 'products', key: 'zookies', address: 'Product.dc.html?id=zookies' }, { kind: 'pages', key: 'page:about', address: 'About.dc.html' } ], open } );
	assert.deepEqual( got, { pages: {}, products: { zookies: 'Shop' } } );
	assert.equal( opened.length, 2 );
} );

test( 'the in-page reader marks a link whose aria-current is page or true, and no other', () => {
	const a = ( text, current ) => ( { textContent: text, getAttribute: ( n ) => ( 'aria-current' === n ? current : null ) } );
	const doc = { querySelectorAll: () => [ a( 'Shop', 'page' ), a( 'Gifts', 'true' ), a( 'Home', 'false' ), a( 'About', null ) ] };
	assert.deepEqual( headerLinksIn( doc ).map( ( l ) => [ l.text, l.current ] ), [ [ 'Shop', true ], [ 'Gifts', true ], [ 'Home', false ], [ 'About', false ] ] );
} );

const STATE = ( navCurrent ) => ( {
	holders: {}, posts: { 11: { id: 11, type: 'page', slug: 'shop', title: 'Shop', status: 'publish', parent: 0, template: '', rowKey: 'page:shop', treeHash: '', sectionPage: 0, navCurrent } },
	marked: { 'page:shop': [ 11 ] }, menus: [], pointerKeys: {}, locations: {}, registeredLocations: [], options: { show_on_front: 'posts', page_on_front: '0', page_for_posts: '0', permalink_structure: '' },
} );
const plan = ( navCurrent, value ) => planBuild( { rows: [ row( { route: 'shop', slug: 'shop', title: 'Shop', postType: 'page', id: 11 } ) ], state: STATE( navCurrent ), repo: 'none', client: 'none', menuLinks: { links: {}, pending: [], labels: [], slots: {} }, menuItems: [], navCurrent: value } );

test( 'the plan writes a page\'s own header item where the post holds another value, and leaves it where it holds the same', () => {
	const want = { 'page:shop': 'id:11' };
	const act = plan( '', want ).actions.filter( ( a ) => 'nav-current' === a.type );
	assert.equal( act.length, 1 );
	assert.deepEqual( [ act[ 0 ].key, act[ 0 ].id, act[ 0 ].value ], [ 'page:shop', 11, 'id:11' ] );
	assert.equal( plan( 'id:99', want ).actions.filter( ( a ) => 'nav-current' === a.type ).length, 1, 'a different value is put back' );
	assert.equal( plan( 'id:11', want ).actions.filter( ( a ) => 'nav-current' === a.type ).length, 0, 'the same value is left' );
	assert.equal( plan( '', {} ).actions.filter( ( a ) => 'nav-current' === a.type ).length, 0, 'a page the draft marks nothing for is left alone' );
	assert.equal( plan( '', { 'page:ghost': 'id:11' } ).actions.filter( ( a ) => 'nav-current' === a.type ).length, 0, 'a key that is no row is not written' );
} );

test( 'the writer sets the meta on the post, resolving a post made earlier in the run', () => {
	const calls = [];
	applyPhase( [ { phase: 'posts', type: 'nav-current', key: 'page:shop', id: 11, value: 'id:11', say: '' } ], 'posts', { wp: ( a ) => calls.push( a.join( ' ' ) ), build: () => 0, onId: () => {}, refs: {} } );
	assert.deepEqual( calls, [ `post meta update 11 ${ NAV_CURRENT_META } id:11` ] );
} );

test( 'the state read returns the meta, so a rerun plans nothing', () => {
	assert.ok( statePhp( [ row( { route: 'shop', slug: 'shop', title: 'Shop', postType: 'page', id: 11 } ) ] ).includes( `'navCurrent' => (string) get_post_meta( $p->ID, '${ NAV_CURRENT_META }', true )` ) );
} );

const setup = () => {
	const repo = repoWith( 'shared' );
	const { catalogue } = readCatalogue( { repo, client: 'demo', rows: [ { route: 'Shop.dc.html', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'Item.dc.html', slug: 'product', postType: 'product', collection: 'live', template: 'single-product' } ] } );
	return catalogue;
};
const site = ( products ) => ( { woocommerce: true, products, images: {}, productBase: 'product', brandTaxonomy: true, plugins: [] } );
const found = ( p, extra = {} ) => ( { draftId: p.draftId, id: 40, how: 'sku', fixture: false, type: p.type, status: 'publish', sku: p.sku, price: String( p.price ), image: 7, gallery: p.gallery.length, categories: p.categories, brand: p.brand ? [ p.brand ] : [], rrp: null === p.rrp ? '' : String( p.rrp ), draftMeta: p.draftId, attributes: Object.keys( p.facets ).map( ( k ) => `pa_${ k }` ), facets: p.facets, variations: p.variations.map( ( v ) => v.sku ), permalink: `https://x.test/product/${ p.slug }/`, ...extra } );
test( 'a catalogue product carries the identifier, and a product the route made that lacks it is completed', () => {
	const catalogue = setup();
	const id = catalogue.products[ 0 ].draftId;
	const withNav = { ...catalogue, navCurrent: { [ id ]: 'id:11' } };
	assert.equal( catalogueProducts( withNav ).find( ( p ) => id === p.draftId ).navCurrent, 'id:11' );
	assert.equal( 'navCurrent' in catalogueProducts( catalogue ).find( ( p ) => id === p.draftId ), false );
	const all = ( navCurrent ) => withNav.products.map( ( p ) => found( p, id === p.draftId ? { navCurrent } : {} ) );
	const say = ( navCurrent ) => planCatalogue( withNav, site( all( navCurrent ) ) ).actions.find( ( a ) => id === a.draftId );
	assert.match( say( '' ).say, /its current menu item/ );
	assert.equal( 'complete', say( '' ).action );
	assert.equal( 'exists', say( 'id:11' ).action );
	assert.equal( 'exists', planCatalogue( catalogue, site( all( '' ) ) ).actions.find( ( a ) => id === a.draftId ).action, 'no navCurrent asked: nothing to write' );
} );

test( 'the catalogue writer sets the meta only on a product the route made, where it differs', () => {
	const php = catalogueApplyPhp.toString();
	assert.match( php, /\$ours && '' !== \(string\) \( \$p\['navCurrent'\] \?\? '' \) && \(string\) \$p\['navCurrent'\] !== \(string\) get_post_meta\( \$id, 'sgs_nav_current_item', true \)/ );
	assert.ok( catalogueStatePhp.toString().includes( "$row['navCurrent']" ) );
} );

test( 'the site\'s identifiers come from the header items menu-map.json records, and the skeleton carries the setting only when the draft marks an item', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	const none = navCurrentForSite( { repo, client: 'c', site: 's' } );
	assert.deepEqual( [ none.pages, none.products, none.notes ], [ {}, {}, [] ] );
	assert.equal( carriedIds( { repo, client: 'c', site: 's', targets: {} } ).navCurrent(), false );
	fs.writeFileSync( path.join( build, 'nav-current.json' ), JSON.stringify( { pages: {}, products: { zookies: 'Shop' } } ) );
	fs.writeFileSync( path.join( build, 'menu-map.json' ), JSON.stringify( { sites: { s: { menus: { header: 3 }, items: { header: ITEMS } } } } ) );
	const got = navCurrentForSite( { repo, client: 'c', site: 's' } );
	assert.deepEqual( got.products, { zookies: 'id:11' } );
	assert.equal( carriedIds( { repo, client: 'c', site: 's', targets: {} } ).navCurrent(), true );
	assert.equal( carriedIds( { repo, client: 'c', site: null, targets: {} } ).navCurrent(), false, 'a run with no site carries nothing' );
	fs.writeFileSync( path.join( build, 'menu-map.json' ), JSON.stringify( { sites: { s: { menus: { header: 3 } } } } ) );
	assert.equal( navCurrentForSite( { repo, client: 'c', site: 's' } ).notes.length, 1, 'a menu with no recorded items reports the label' );
} );

test( 'the header and drawer menu blocks carry markPageOwnItem from the carried record (skeleton-write-content wiring)', () => {
	const src = fs.readFileSync( path.resolve( HERE, '../lib/skeleton-write-content.mjs' ), 'utf8' );
	assert.match( src, /\[ 'header', 'drawer' \]\.includes\( surfaceKind \) && attrExists\( block, 'markPageOwnItem' \) && carried\.navCurrent\?\.\(\)/ );
	assert.match( src, /Object\.assign\( out\.attrs, \{ markPageOwnItem: true \} \)/ );
} );
