// R104: a product page marks its own header item. The draft prints `aria-current` on the header item a product sits under (Shop, Gifts)
// though no menu link points at the product; the clone carried none of it. The route reads the label from the replayed draft
// (`intake.mjs --nav-current`, lib/nav-current-run.mjs) into build/nav-current.json, turns it into the identifier of the header menu's item
// (menu-map.json) after the site build has recorded the menus, and writes it to the page's and product's `sgs_nav_current_item` meta
// (lib/site-build-nav-current.mjs); the header and drawer menu blocks carry `markPageOwnItem`. Block half: NavCurrentItemTest.php and
// tests/playwright/nav-current-item.check.mjs. The Mama's draft's own navKey logic (Product.dc.html) is read in a real browser from the replay
// recorded once into the OS temp folder (the first run needs the network, as tests/fill-logic-state.test.mjs does).
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { NAV_CURRENT_META, currentLink, headerLinksIn, navCurrentTargets, navCurrentValue, navCurrentValues, readNavCurrent, sameAddress } from '../lib/nav-current-item.mjs';
import { navCurrentRecord, runNavCurrentRead } from '../lib/nav-current-run.mjs';
import { navCurrentPhp, navCurrentWork, runNavCurrent } from '../lib/site-build-nav-current.mjs';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { rowKey } from '../lib/site-build-map.mjs';
import { loadCatalogue } from '../lib/catalogue-read.mjs';
import { openSandbox, recheckManifest } from '../lib/intake-sandbox.mjs';
import { recordExport } from '../lib/intake-record.mjs';
import { buildSteps, commands, STEP_IDS } from '../lib/foundation-plan.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const CLIENT = 'mamas-munches-redesign';
const FOLDER = path.join( REPO, 'sites', CLIENT, 'handoff' );
const ITEMS = { Home: 'id:10', Shop: 'id:11', Gifts: 'id:12', 'Subscribe & save': 'label:Subscribe & save' };
const row = ( o ) => ( { route: null, parent: null, template: null, menus: [], collection: 'static', flags: [], id: null, ...o } );

test( 'the meta key is the one the block half reads and registers', () => {
	const php = fs.readFileSync( path.resolve( HERE, '../../../plugins/sgs-blocks/includes/nav-current-item.php' ), 'utf8' );
	assert.ok( php.includes( `return '${ NAV_CURRENT_META }';` ), 'sgs_nav_current_item_meta_key must return the route\'s meta key' );
	assert.ok( fs.readFileSync( path.resolve( HERE, '../lib/site-build-nav-current.mjs' ), 'utf8' ).includes( '${ NAV_CURRENT_META }' ), 'the writer must use the same meta key' );
} );

const link = ( text, href, o = {} ) => ( { text, href, current: true, visible: true, ...o } );

test( 'currentLink names the one item the header marks: the bar and the drawer\'s copy of it are one item, two addresses are none', () => {
	assert.deepEqual( currentLink( [ link( ' Shop ', 'Shop.dc.html' ), link( 'Shop all→', 'Shop.dc.html' ), link( 'Home', 'Home.dc.html', { current: false } ) ] ), { text: 'Shop', href: 'Shop.dc.html' }, 'the first of the links to one address names it' );
	assert.equal( currentLink( [ link( 'Shop', 'Shop.dc.html', { current: false } ) ] ), null, 'no item marked' );
	assert.equal( currentLink( [ link( 'Shop', 'Shop.dc.html' ), link( 'Gifts', 'Gifts.dc.html' ) ] ), null, 'two items marked' );
	assert.equal( currentLink( [ link( 'Shop', 'Shop.dc.html', { visible: false } ), link( 'Gifts', 'Gifts.dc.html' ) ] ).text, 'Gifts', 'a hidden link does not count' );
} );

test( 'a draft address is the same address whatever the order of its query', () => {
	assert.equal( sameAddress( 'Product.dc.html?id=zookies&sub=1', './Product.dc.html?sub=1&id=zookies' ), true );
	assert.equal( sameAddress( 'Product.dc.html?id=zookies', 'Product.dc.html?id=zookies&sub=1' ), false );
	assert.equal( sameAddress( 'Shop.dc.html', 'Gifts.dc.html' ), false );
} );

test( 'the targets are the page and post rows that have a draft route, and each product the review kept at its plain address', () => {
	const rows = [ row( { route: 'Gifts.dc.html', slug: 'gifts', postType: 'page' } ), row( { route: 'Product.dc.html', slug: 'product', postType: 'product' } ), row( { slug: 'header', postType: 'sgs_header' } ), row( { route: 'Confirmation.dc.html', slug: 'confirm', postType: 'template' } ), row( { route: 'a.dc.html', slug: 'a', postType: 'post' } ) ];
	const catalogue = { source: { productPage: 'Product.dc.html', idKey: 'id' }, dropped: [ 'giftbox' ], products: [ { draftId: 'zookies' }, { draftId: 'giftbox' }, { draftId: 'a b' } ] };
	assert.deepEqual( navCurrentTargets( { rows, catalogue, rowKey } ).map( ( t ) => [ t.kind, t.key, t.address ] ), [
		[ 'pages', 'page:gifts', 'Gifts.dc.html' ], [ 'pages', 'post:a', 'a.dc.html' ],
		[ 'products', 'zookies', 'Product.dc.html?id=zookies' ], [ 'products', 'a b', 'Product.dc.html?id=a%20b' ],
	] );
	assert.deepEqual( navCurrentTargets( { rows, catalogue: null, rowKey } ).map( ( t ) => t.kind ), [ 'pages', 'pages' ], 'no catalogue: no product page to read' );
} );

test( 'the in-page reader records each header link\'s address, whether it is marked and whether it is on screen', () => {
	const a = ( text, current, shown ) => ( { textContent: text, getAttribute: ( n ) => ( 'aria-current' === n ? current : 'href' === n ? 'Shop.dc.html' : null ), getClientRects: () => ( shown ? [ {} ] : [] ) } );
	const doc = { querySelectorAll: () => [ a( 'Shop', 'page', true ), a( 'Gifts', 'true', true ), a( 'Home', 'false', true ), a( 'About', null, true ), a( 'Hidden', 'page', false ) ] };
	assert.deepEqual( headerLinksIn( doc ).map( ( l ) => [ l.text, l.current, l.visible ] ), [ [ 'Shop', true, true ], [ 'Gifts', true, true ], [ 'Home', false, true ], [ 'About', false, true ], [ 'Hidden', true, false ] ] );
} );

test( 'readNavCurrent keeps a label whose link points elsewhere, drops one that is the page\'s own link, records an unreadable page as a gap', async () => {
	const pages = {
		'Product.dc.html?id=zookies': [ link( 'Shop', 'Shop.dc.html' ) ],
		'Product.dc.html?id=zookies&sub=1': [ link( 'Subscribe & save', 'Product.dc.html?id=zookies&sub=1' ) ],
		'Gifts.dc.html': [ link( 'Gifts', 'Gifts.dc.html' ) ],
	};
	const closed = [];
	const open = async ( address ) => {
		if ( ! pages[ address ] ) {
			throw new Error( 'did not open' );
		}
		return { evaluate: async ( src ) => ( src.includes( 'querySelectorAll' ) ? pages[ address ] : [] ), close: async () => closed.push( address ) };
	};
	const got = await readNavCurrent( { targets: [
		{ kind: 'products', key: 'zookies', address: 'Product.dc.html?id=zookies' }, { kind: 'products', key: 'zookies-sub', address: 'Product.dc.html?id=zookies&sub=1' },
		{ kind: 'pages', key: 'page:gifts', address: 'Gifts.dc.html' }, { kind: 'pages', key: 'page:gone', address: 'Gone.dc.html' },
	], open } );
	assert.deepEqual( [ got.pages, got.products ], [ {}, { zookies: 'Shop' } ], 'the sub-page and the Gifts page carry their own link, which the block matches by address' );
	assert.deepEqual( got.gaps, [ { kind: 'pages', address: 'Gone.dc.html', error: 'did not open' } ] );
	assert.equal( closed.length, 3, 'each opened page is closed' );
} );

test( 'a label becomes the identifier of the header item that shows it; a label the menu lacks is reported, not guessed', () => {
	assert.deepEqual( navCurrentValue( { label: 'shop', items: ITEMS } ), { value: 'id:11' } );
	assert.deepEqual( navCurrentValue( { label: 'Subscribe & save', items: ITEMS } ), { value: 'label:Subscribe & save' } );
	assert.match( navCurrentValue( { label: 'Help', items: ITEMS } ).reason, /holds no item "Help"/ );
	const v = navCurrentValues( { file: { pages: { 'page:x': 'Shop' }, products: { zookies: 'Shop', ghost: 'Nope' } }, items: ITEMS } );
	assert.deepEqual( [ v.pages, v.products ], [ { 'page:x': 'id:11' }, { zookies: 'id:11' } ] );
	assert.equal( v.missing.length, 1 );
	assert.equal( navCurrentValues( { file: { pages: {}, products: { zookies: 'Shop' } }, items: null } ).missing.length, 1, 'no recorded header items: every label is reported' );
} );

// A WordPress that runs the writer's real PHP under the php binary: the few WordPress functions it calls are stubbed over a JSON store
// (posts, product draft ids, meta), so the dry-run, same-value and read-back branches are the PHP's own.
const PHP_STUBS = `<?php
$store = json_decode( file_get_contents( getenv( 'R104_STORE' ) ), true );
function save() { global $store; file_put_contents( getenv( 'R104_STORE' ), json_encode( $store ) ); }
function get_posts( $a ) { global $store; foreach ( $store['products'] as $id => $d ) { if ( '_sgs_draft_product' === $a['meta_key'] && $d === $a['meta_value'] ) { return array( (int) $id ); } } return array(); }
function get_post( $id ) { global $store; return isset( $store['posts'][ (string) $id ] ) ? (object) array( 'ID' => $id ) : false; }
function get_post_meta( $id, $k, $single ) { global $store; return $store['meta'][ (string) $id ][ $k ] ?? ''; }
function update_post_meta( $id, $k, $v ) { global $store; if ( getenv( 'R104_STUCK' ) ) { return; } $store['meta'][ (string) $id ][ $k ] = $v; save(); }
function sanitize_text_field( $s ) { return trim( strip_tags( $s ) ); }
function wp_json_encode( $x ) { return json_encode( $x ); }
`;
function fakeWp( { products = { zookies: 51, trial: 52 }, posts = [ 7 ], stuck = false } = {} ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-php-' ) );
	const file = path.join( dir, 'store.json' );
	const write = ( store ) => fs.writeFileSync( file, JSON.stringify( store ) );
	write( { posts: Object.fromEntries( [ ...posts, ...Object.values( products ) ].map( ( id ) => [ String( id ), 1 ] ) ), products: Object.fromEntries( Object.entries( products ).map( ( [ d, id ] ) => [ String( id ), d ] ) ), meta: {} } );
	const runs = [];
	const runPhp = ( code ) => {
		const script = path.join( dir, `run-${ runs.length }.php` );
		fs.writeFileSync( script, `${ PHP_STUBS }${ code }\n` );
		const r = spawnSync( 'php', [ script ], { encoding: 'utf8', env: { ...process.env, R104_STORE: file, ...( stuck ? { R104_STUCK: '1' } : {} ) } } );
		assert.equal( r.status, 0, `${ r.stderr }${ r.stdout }` );
		runs.push( code );
		return r.stdout;
	};
	return { runs, runPhp, get meta() {
		const store = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		return Object.fromEntries( Object.entries( store.meta ).map( ( [ id, m ] ) => [ id, m[ NAV_CURRENT_META ] ] ) );
	} };
}
function tmpRepo( { file, items } ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	file && fs.writeFileSync( path.join( build, 'nav-current.json' ), JSON.stringify( file ) );
	items && fs.writeFileSync( path.join( build, 'menu-map.json' ), JSON.stringify( { sites: { s: { menus: { header: 3 }, items: { header: items } } } } ) );
	return repo;
}
const quiet = () => {
	const lines = [];
	return { lines, log: ( l ) => lines.push( l ), error: ( l ) => lines.push( `ERR ${ l }` ) };
};

test( 'the writer sets each product\'s and page\'s own header item once the menu items are recorded, reads it back, and a second run writes nothing', () => {
	const repo = tmpRepo( { file: { pages: { 'page:help': 'Gifts' }, products: { zookies: 'Shop', trial: 'Gifts' } }, items: ITEMS } );
	const wp = fakeWp( { posts: [ 7 ] } );
	const rows = [ row( { route: 'Help.dc.html', slug: 'help', postType: 'page', id: 7 } ) ];
	const say = quiet();
	assert.equal( runNavCurrent( { repo, client: 'c', site: 's', rows, runPhp: wp.runPhp, apply: false, ...say } ), 0 );
	assert.deepEqual( wp.meta, {}, 'a dry run writes nothing' );
	assert.ok( say.lines.some( ( l ) => /dry run/.test( l ) ) );
	assert.equal( runNavCurrent( { repo, client: 'c', site: 's', rows, runPhp: wp.runPhp, apply: true, ...say } ), 0 );
	assert.deepEqual( wp.meta, { 7: 'id:12', 51: 'id:11', 52: 'id:12' }, 'zookies is under Shop, the taster trio under Gifts' );
	const again = quiet();
	assert.equal( runNavCurrent( { repo, client: 'c', site: 's', rows, runPhp: wp.runPhp, apply: true, ...again } ), 0 );
	assert.ok( again.lines.some( ( l ) => /already hold/.test( l ) ), again.lines.join( '\n' ) );
	assert.equal( again.lines.filter( ( l ) => /->/.test( l ) ).length, 0, 'nothing is rewritten' );
} );

test( 'the writer names what it cannot write: a label with no header item, a page with no post, a product not made, and writes nothing for them', () => {
	const repo = tmpRepo( { file: { pages: { 'page:help': 'Gifts', 'page:new': 'Shop' }, products: { zookies: 'Shop', ghost: 'Shop', trial: 'Nowhere' } }, items: ITEMS } );
	const wp = fakeWp( { products: { zookies: 51 }, posts: [ 7 ] } );
	const rows = [ row( { route: 'Help.dc.html', slug: 'help', postType: 'page', id: 7 } ), row( { route: 'New.dc.html', slug: 'new', postType: 'page' } ) ];
	const say = quiet();
	assert.equal( runNavCurrent( { repo, client: 'c', site: 's', rows, runPhp: wp.runPhp, apply: true, ...say } ), 0 );
	const text = say.lines.join( '\n' );
	assert.match( text, /product trial: the header menu holds no item "Nowhere"/ );
	assert.match( text, /page page:new has no post on this site yet/ );
	assert.match( text, /product ghost has no post on this site yet/ );
	assert.deepEqual( wp.meta, { 7: 'id:12', 51: 'id:11' } );
	assert.deepEqual( navCurrentWork( { rows, values: { pages: { 'page:help': 'id:12', 'page:new': 'id:11' }, products: {} } } ).map( ( w ) => [ w.key, w.id ] ), [ [ 'page:help', 7 ], [ 'page:new', null ] ] );
} );

test( 'a draft that marks nothing, or a site with no recorded header items, writes nothing and says why', () => {
	const none = quiet();
	assert.equal( runNavCurrent( { repo: tmpRepo( {} ), client: 'c', site: 's', rows: [], runPhp: () => assert.fail( 'the site is not asked' ), apply: true, ...none } ), 0 );
	assert.match( none.lines.join( '\n' ), /marks no header item/ );
	const bare = quiet();
	assert.equal( runNavCurrent( { repo: tmpRepo( { file: { pages: {}, products: { zookies: 'Shop' } } } ), client: 'c', site: 's', rows: [], runPhp: () => assert.fail( 'nothing to ask' ), apply: true, ...bare } ), 0 );
	assert.match( bare.lines.join( '\n' ), /holds no item "Shop"/ );
} );

test( 'a write the site does not keep fails the step', () => {
	const repo = tmpRepo( { file: { pages: {}, products: { zookies: 'Shop' } }, items: ITEMS } );
	const wp = fakeWp( { stuck: true } );
	const say = quiet();
	assert.equal( runNavCurrent( { repo, client: 'c', site: 's', rows: [], runPhp: wp.runPhp, apply: true, ...say } ), 1 );
	assert.match( say.lines.join( '\n' ), /ERR FAILED: product zookies still lack the meta/ );
} );

test( 'the skeleton carries the setting only when the draft marks an item', () => {
	const repo = tmpRepo( {} );
	assert.equal( carriedIds( { repo, client: 'c', site: 's', targets: {} } ).navCurrent(), false );
	const file = path.join( repo, 'sites', 'c', 'build', 'nav-current.json' );
	fs.writeFileSync( file, JSON.stringify( { pages: {}, products: {} } ) );
	assert.equal( carriedIds( { repo, client: 'c', site: 's', targets: {} } ).navCurrent(), false, 'a file that marks nothing' );
	fs.writeFileSync( file, JSON.stringify( { pages: {}, products: { zookies: 'Shop' } } ) );
	assert.equal( carriedIds( { repo, client: 'c', site: 's', targets: {} } ).navCurrent(), true );
	assert.equal( carriedIds( { repo, client: 'c', site: null, targets: {} } ).navCurrent(), false, 'a run with no site carries nothing' );
} );

test( 'the header and drawer menu blocks carry markPageOwnItem from the carried record (skeleton-write-content wiring)', () => {
	const src = fs.readFileSync( path.resolve( HERE, '../lib/skeleton-write-content.mjs' ), 'utf8' );
	assert.match( src, /\[ 'header', 'drawer' \]\.includes\( surfaceKind \) && attrExists\( block, 'markPageOwnItem' \) && carried\.navCurrent\?\.\(\)/ );
	assert.match( src, /Object\.assign\( out\.attrs, \{ markPageOwnItem: true \} \)/ );
} );

test( 'the pipeline reads the draft before any surface is proposed and writes the posts after the site build, with no hand step', () => {
	assert.ok( STEP_IDS.indexOf( 'nav-current' ) < STEP_IDS.indexOf( 'site-build' ) && STEP_IDS.indexOf( 'nav-current-write' ) > STEP_IDS.indexOf( 'site-build' ), STEP_IDS.join( ',' ) );
	assert.deepEqual( commands.navCurrent( { client: 'acme' } ), [ 'node', [ 'scripts/computed-route/intake.mjs', '--nav-current', 'acme' ] ] );
	assert.deepEqual( commands.navCurrentWrite( { client: 'acme', site: 'local-acme' } ), [ 'node', [ 'scripts/computed-route/site-build.mjs', 'acme', '--site', 'local-acme', '--nav-current', '--apply' ] ] );
	const steps = buildSteps( { client: 'acme', site: 'local-acme', repo: fs.mkdtempSync( path.join( os.tmpdir(), 'r104-plan-' ) ), targets: { 'local-acme': { kind: 'local' } }, ports: {}, log: () => {} } );
	const deps = ( id ) => steps.find( ( s ) => s.id === id ).deps;
	assert.ok( deps( 'skeletons' ).includes( 'nav-current' ), 'the skeletons are proposed after the draft is read' );
	assert.ok( deps( 'surfaces' ).includes( 'nav-current-write' ), 'the surfaces are cloned after the posts hold their own item' );
	assert.deepEqual( deps( 'nav-current-write' ), [ 'site-build', 'nav-current' ] );
	const sb = fs.readFileSync( path.resolve( HERE, '../site-build.mjs' ), 'utf8' );
	assert.ok( sb.indexOf( 'writeMenuMap( path.join( repo' ) < sb.indexOf( 'runNavCurrent( { repo, client, site, rows, runPhp, apply: true } )' ), 'a whole build writes the posts after it records the header items' );
	assert.match( fs.readFileSync( path.resolve( HERE, '../intake.mjs' ), 'utf8' ), /'nav-current': \(\) => runNavCurrentRead\( o, \{ log \} \)/ );
} );

test( 'the PHP writes only on apply, only where the value differs, and only on the product its draft id names', () => {
	const work = [ { kind: 'product', key: 'zookies', draftId: 'zookies', value: 'id:11' } ];
	const wp = fakeWp();
	const dry = JSON.parse( wp.runPhp( navCurrentPhp( work, false ) ) );
	assert.deepEqual( [ dry[ 0 ].state, dry[ 0 ].id ], [ 'write', 51 ] );
	assert.deepEqual( wp.meta, {}, 'a dry run writes nothing' );
	assert.equal( JSON.parse( wp.runPhp( navCurrentPhp( work, true ) ) )[ 0 ].state, 'written' );
	assert.deepEqual( wp.meta, { 51: 'id:11' }, 'the product the draft id names, not another' );
	assert.equal( JSON.parse( wp.runPhp( navCurrentPhp( work, true ) ) )[ 0 ].state, 'same', 'a value already held is left' );
	assert.equal( JSON.parse( fakeWp( { stuck: true } ).runPhp( navCurrentPhp( work, true ) ) )[ 0 ].state, 'stuck', 'a value the site does not keep is not reported as written' );
	assert.equal( JSON.parse( wp.runPhp( navCurrentPhp( [ { kind: 'product', key: 'x', draftId: 'x', value: 'id:1' } ], true ) ) )[ 0 ].state, 'no-post' );
} );

test( 'the reader command stops with no page map', async () => {
	const say = quiet();
	assert.equal( await runNavCurrentRead( { repo: fs.mkdtempSync( path.join( os.tmpdir(), 'r104-run-' ) ), client: 'c' }, { log: say.log } ), 1 );
	assert.match( say.lines.join( '\n' ), /page-map\.json is missing/ );
} );

// The Mama's draft, read by the command itself in the replayed browser. The replay is recorded once into the OS temp folder.
let replay;
before( async () => {
	const { manifestHash } = recheckManifest( FOLDER );
	replay = path.join( os.tmpdir(), 'sgs-mamas-nav-replay', `${ manifestHash }.har` );
	if ( ! fs.existsSync( replay ) ) {
		await recordExport( { folder: FOLDER, index: JSON.parse( fs.readFileSync( path.join( FOLDER, 'MANIFEST.json' ), 'utf8' ) ).entry_drafts[ 0 ], harPath: replay } );
	}
} );

function mamasRepo() {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-mamas-' ) );
	fs.cpSync( FOLDER, path.join( repo, 'sites', CLIENT, 'handoff' ), { recursive: true } );
	const build = path.join( repo, 'sites', CLIENT, 'build' );
	fs.mkdirSync( path.join( build, 'intake', 'replay' ), { recursive: true } );
	for ( const f of [ 'page-map.json', 'catalogue.json' ] ) {
		fs.copyFileSync( path.join( REPO, 'sites', CLIENT, 'build', f ), path.join( build, f ) );
	}
	fs.copyFileSync( replay, path.join( build, 'intake', 'replay', path.basename( replay ) ) );
	return { repo, build };
}

test( 'the reader fails when a product page cannot be read, but still writes the file; an unreadable page alone does not fail it', async () => {
	const { repo, build } = mamasRepo();
	const sandboxOf = ( bad ) => async () => ( { visit: async ( a ) => {
		if ( bad( a ) ) {
			throw new Error( 'did not open' );
		}
		return { evaluate: async () => [], close: async () => {} };
	}, close: async () => {} } );
	const say = quiet();
	assert.equal( await runNavCurrentRead( { repo, client: CLIENT }, { log: say.log, sandbox: sandboxOf( ( a ) => a.startsWith( 'Product.dc.html?id=zookies' ) ) } ), 1 );
	assert.match( say.lines.join( '\n' ), /gap: products Product\.dc\.html\?id=zookies could not be read: did not open/ );
	assert.ok( fs.existsSync( path.join( build, 'nav-current.json' ) ) );
	assert.equal( await runNavCurrentRead( { repo, client: CLIENT }, { log: say.log, sandbox: sandboxOf( ( a ) => a.startsWith( 'Gifts.dc.html' ) ) } ), 0 );
} );

test( 'Mama\'s draft: the draft\'s navKey logic puts /product/zookies/ under Shop and /product/taster-trio/ under Gifts, and the Subscribe item still matches by its own address', { timeout: 300000 }, async () => {
	const { repo, build } = mamasRepo();
	const say = quiet();
	assert.equal( await runNavCurrentRead( { repo, client: CLIENT }, { log: say.log } ), 0, say.lines.join( '\n' ) );
	const file = JSON.parse( fs.readFileSync( path.join( build, 'nav-current.json' ), 'utf8' ) );
	// Product.dc.html: navKey = ?sub ? 'sub' : isZ ? 'shop' : 'gifts', handed to SiteHeader as `current`.
	assert.equal( file.products.zookies, 'Shop' );
	assert.equal( file.products.trial, 'Gifts', 'trial is the taster trio (slug taster-trio)' );
	assert.deepEqual( Object.keys( file.products ).sort(), [ 'care40', 'giftbox', 'giftcard', 'trial', 'zookies' ] );
	assert.deepEqual( file.pages, {}, 'the static pages mark the item that is their own link, which the block matches by address' );
	assert.deepEqual( file.gaps, [] );
	// The meta values the write step gives the products, from the header items a build records for this site.
	fs.writeFileSync( path.join( build, 'menu-map.json' ), JSON.stringify( { sites: { s: { menus: { header: 3 }, items: { header: { Shop: 'id:101', Gifts: 'id:102', 'Subscribe & save': 'label:Subscribe & save', Help: 'id:104' } } } } } ) );
	const catalogue = loadCatalogue( repo, CLIENT );
	const bySlug = Object.fromEntries( catalogue.products.map( ( p ) => [ p.slug, p.draftId ] ) );
	const wp = fakeWp( { products: Object.fromEntries( catalogue.products.map( ( p, i ) => [ p.draftId, 900 + i ] ) ), posts: [] } );
	assert.equal( runNavCurrent( { repo, client: CLIENT, site: 's', rows: [], runPhp: wp.runPhp, apply: true, ...say } ), 0 );
	const metaOf = ( slug ) => wp.meta[ 900 + catalogue.products.findIndex( ( p ) => p.slug === slug ) ];
	assert.equal( metaOf( 'zookies' ), 'id:101', '/product/zookies/ marks Shop' );
	assert.equal( bySlug[ 'taster-trio' ], 'trial' );
	assert.equal( metaOf( 'taster-trio' ), 'id:102', '/product/taster-trio/ marks Gifts' );
	// ?sub=1: the draft marks "Subscribe & save", whose link is the page's own address, so the page needs no setting (the block marks that link by address).
	const sb = await openSandbox( { folder: path.join( repo, 'sites', CLIENT, 'handoff' ), index: 'Home.dc.html', harPath: path.join( build, 'intake', 'replay', path.basename( replay ) ), mode: 'replay', widths: [ 1440 ] } );
	try {
		const target = { kind: 'products', key: 'zookies-sub', address: 'Product.dc.html?id=zookies&sub=1' };
		const page = await sb.visit( target.address );
		const links = await page.evaluate( `( ${ headerLinksIn } )( document )` );
		await page.close();
		assert.deepEqual( currentLink( links ), { text: 'Subscribe & save', href: 'Product.dc.html?id=zookies&sub=1' } );
		assert.deepEqual( ( await readNavCurrent( { targets: [ target ], open: ( a ) => sb.visit( a ) } ) ).products, {}, 'its link is its own address: nothing is written' );
	} finally {
		await sb.close();
	}
} );
