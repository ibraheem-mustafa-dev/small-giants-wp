// site-check.mjs names a test product a shopper can see and a picture with no file; shop-fixtures.mjs replaces such a picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listedFixtures, missingImages } from '../lib/site-check-missing.mjs';
import { ensureImage } from '../lib/shop-fixtures.mjs';

const BASE = 'https://site.test';
const product = ( id, sku, visibility ) => ( { id, name: `P${ id }`, sku, visibility } );

// The Store API: a visibility asked for filters the list, as WooCommerce does.
const store = ( products ) => ( {
	get: async ( url ) => {
		const q = new URL( url ).searchParams;
		const v = q.get( 'catalog_visibility' );
		const list = products.filter( ( p ) => p.visibility === v || 'visible' === p.visibility ).slice( 100 * ( q.get( 'page' ) - 1 ), 100 * q.get( 'page' ) );
		return { ok: () => true, status: () => 200, json: async () => list };
	},
} );

test( 'MUST FAIL: a fixture product listed in the shop or only in search is named, once', async () => {
	const listed = await listedFixtures( store( [ product( 82, 'sgs-fixture-acme-simple', 'visible' ), product( 83, 'sgs-fixture-acme-variable', 'search' ), product( 1, 'REAL-1', 'visible' ) ] ), BASE );
	assert.deepEqual( listed.sort(), [ 'P82 (82)', 'P83 (83)' ] );
} );

test( 'MUST PASS: hidden fixtures and a second page of real products', async () => {
	const many = Array.from( { length: 130 }, ( _, i ) => product( i + 100, `REAL-${ i }`, 'visible' ) );
	assert.deepEqual( await listedFixtures( store( [ ...many, product( 82, 'sgs-fixture-acme-simple', 'hidden' ) ] ), BASE ), [] );
} );

test( 'MUST FAIL: a picture whose file is gone is named; each file is asked for once', async () => {
	const asked = [];
	const request = { head: async ( url ) => ( asked.push( url ), { status: () => ( url.endsWith( 'gone.png' ) ? 404 : 200 ) } ) };
	const known = new Map();
	assert.deepEqual( await missingImages( [ `${ BASE }/a.png`, `${ BASE }/gone.png` ], request, known ), [ `${ BASE }/gone.png (404)` ] );
	assert.deepEqual( await missingImages( [ `${ BASE }/gone.png` ], request, known ), [ `${ BASE }/gone.png (404)` ] );
	assert.equal( asked.length, 2 );
} );

test( 'MUST FAIL: a fixture picture record whose file is gone is not reused', async () => {
	const title = 'sgs-fixture-acme-photo.png';
	const rows = [ { id: 1, title: { rendered: title }, source_url: `${ BASE }/gone.png` }, { id: 2, title: { rendered: title }, source_url: `${ BASE }/there.png` } ];
	const fetchImpl = async ( url ) => ( url.includes( 'wp/v2/media' ) ? { ok: true, status: 200, text: async () => JSON.stringify( rows ), json: async () => rows } : { ok: url.endsWith( 'there.png' ), status: url.endsWith( 'there.png' ) ? 200 : 404 } );
	const got = await ensureImage( { repo: '.', client: 'acme', choice: { source: 'asset', asset: 'assets/photo.png' }, creds: { url: BASE, auth: 'x' }, fetchImpl, apply: false } );
	assert.deepEqual( got, { id: 2, uploaded: false } );
} );
