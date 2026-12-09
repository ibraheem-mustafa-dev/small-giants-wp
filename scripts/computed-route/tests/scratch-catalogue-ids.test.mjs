// A scratch copy of a mirror (calibration-targets `scratchOf`) holds its source's posts and ids, so the ids the site build
// recorded on that source (catalogue.json `sites.<source>.products` and `.attributes`, menu-map.json `sites.<source>`) are
// valid on the copy. The propose (lib/skeleton-carried.mjs::carriedIds) and the flow's product (lib/site-build-flow-product.mjs::
// flowProductIds) read them through lib/site-targets.mjs::recordSites: the site's own record, then each site it copies, then
// the test site a mirror copies. Before it, a site run on a scratch copy of a mirror read only the copy's own record and the
// test site's, missed the mirror's, and wrote every product card with no product (a card reading "This product is currently
// unavailable.", 2026-12-09).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { recordSites } from '../lib/site-targets.mjs';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { flowProductIds } from '../lib/site-build-flow-product.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const TARGETS = {
	'shop-test': {},
	'local-shop': { mirrorOf: 'shop-test' },
	'local-mediatest-a': { mirrorOf: 'shop-test', scratchOf: 'local-shop' },
	'local-mediatest-b': { mirrorOf: 'shop-test', scratchOf: 'local-mediatest-a' },
	'other-test': {},
};

function repoWith( catalogueSites, menuSites = {} ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'scratch-catalogue-' ) );
	const build = path.join( repo, 'sites', 'acme', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	fs.writeFileSync( path.join( build, 'catalogue.json' ), JSON.stringify( { products: [], sites: catalogueSites } ) );
	fs.writeFileSync( path.join( build, 'menu-map.json' ), JSON.stringify( { sites: menuSites } ) );
	return repo;
}

test( 'MUST FAIL: recordSites lists the site, each site it is a scratch copy of, then the test site a mirror copies', () => {
	assert.deepEqual( recordSites( 'local-mediatest-a', TARGETS ), [ 'local-mediatest-a', 'local-shop', 'shop-test' ] );
	assert.deepEqual( recordSites( 'local-mediatest-b', TARGETS ), [ 'local-mediatest-b', 'local-mediatest-a', 'local-shop', 'shop-test' ] );
	assert.deepEqual( recordSites( 'local-shop', TARGETS ), [ 'local-shop', 'shop-test' ] );
} );

test( 'negative control: a test site, an unknown site and a scratchOf loop', () => {
	assert.deepEqual( recordSites( 'shop-test', TARGETS ), [ 'shop-test' ] );
	assert.deepEqual( recordSites( 'no-such-site', TARGETS ), [ 'no-such-site' ] );
	assert.deepEqual( recordSites( 'x', { x: { scratchOf: 'y' }, y: { scratchOf: 'x' } } ), [ 'x', 'y' ] );
	assert.deepEqual( recordSites( null, TARGETS ), [] );
} );

test( 'MUST FAIL: a scratch copy of a mirror carries the product and attribute ids the catalogue step recorded on the mirror', () => {
	const repo = repoWith( { 'local-shop': { products: { box: { id: 283 } }, attributes: { moment: 31 } } } );
	const c = carriedIds( { repo, client: 'acme', site: 'local-mediatest-a', targets: TARGETS } );
	assert.deepEqual( c.product( 'box' ), { id: 283 } );
	assert.deepEqual( c.attribute( 'moment' ), { id: 31 } );
	assert.deepEqual( carriedIds( { repo, client: 'acme', site: 'local-mediatest-b', targets: TARGETS } ).product( 'box' ), { id: 283 }, 'a copy of a copy' );
} );

test( 'MUST FAIL: the nearest record wins: the copy\'s own, then its source\'s, then the test site\'s', () => {
	const repo = repoWith(
		{ 'local-mediatest-a': { products: { box: { id: 900 } } }, 'local-shop': { products: { box: { id: 283 }, trio: { id: 282 } } }, 'shop-test': { products: { box: { id: 7 }, trio: { id: 8 }, care: { id: 9 } } } },
		{ 'local-mediatest-a': { menus: { header: 70 } }, 'local-shop': { menus: { header: 50, footer: 51 } }, 'shop-test': { menus: { header: 10, footer: 11 } } }
	);
	const c = carriedIds( { repo, client: 'acme', site: 'local-mediatest-a', targets: TARGETS } );
	assert.deepEqual( [ c.product( 'box' ), c.product( 'trio' ), c.product( 'care' ) ], [ { id: 900 }, { id: 282 }, { id: 9 } ] );
	assert.deepEqual( [ c.menu( 'header' ), c.menu( 'footer' ) ], [ 70, 51 ] );
} );

test( 'negative control: a site that copies nothing reads no other site\'s record, and an unmade product says why', () => {
	const repo = repoWith( { 'local-shop': { products: { box: { id: 283 } } } } );
	const other = carriedIds( { repo, client: 'acme', site: 'other-test', targets: TARGETS } ).product( 'box' );
	assert.match( other.reason, /records no products for other-test \(run site-build\.mjs --catalogue --apply on it\)/ );
	const missing = carriedIds( { repo, client: 'acme', site: 'local-mediatest-a', targets: TARGETS } ).product( 'gift' );
	assert.match( missing.reason, /records no product for draft product gift on local-mediatest-a or local-shop or shop-test/ );
	assert.equal( carriedIds( { repo, client: 'acme', site: null, targets: TARGETS } ).product( 'box' ), null );
} );

test( 'MUST FAIL: a flow built on a scratch copy of a mirror takes the product id recorded on the mirror; a site that copies nothing does not', () => {
	const folder = path.join( HERE, 'fixtures', 'flow-product', 'handoff' );
	const rows = [ { slug: 'choice-flow-build-your-box', title: 'Build your box', postType: 'sgs_choice_flow', draftId: 'surfaces.json S-08', collection: 'static', parent: null, template: null, menus: [], flags: [], id: null } ];
	const catalogue = { products: [ { draftId: 'box' }, { draftId: 'trio' } ], sites: { 'local-shop': { products: { box: { id: 257 } } } } };
	assert.deepEqual( flowProductIds( { rows, folder, catalogue, site: 'local-mediatest-a', targets: TARGETS } ).ids, { 'choice-flow-build-your-box': 257 } );
	const away = flowProductIds( { rows, folder, catalogue, site: 'other-test', targets: TARGETS } );
	assert.deepEqual( away.ids, {} );
	assert.match( away.notes[ 0 ], /records on no product of other-test/ );
} );
