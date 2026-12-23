// The addresses link writers take (lib/site-addresses.mjs, lib/fill-route.mjs::permalinkOf): a page built on a site is linked
// at the address that site gives it, a page not built yet is computed from the page map.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { permalinkOf, hashRoutePermalink } from '../lib/fill-route.mjs';
import { linkContext, resolveDraftLink } from '../lib/draft-link.mjs';
import { recordAddresses, addressesPhp } from '../lib/site-addresses.mjs';
import { readPageMap, rowsForSite, writePageMap } from '../lib/site-build-map.mjs';
import { carryIds } from '../lib/intake-pagemap-regen.mjs';

const page = ( route, slug, x = {} ) => ( { route, slug, title: slug, parent: null, template: 'page', postType: 'page', id: null, ...x } );
const ROWS = [
	page( 'home', 'home', { template: 'front-page', id: 1, address: '/' } ),
	// Built under a parent the map does not name.
	page( 'our-story', 'our-story', { id: 2, address: '/about/our-story/' } ),
	// Built where the map says nothing moved.
	page( 'contact', 'contact', { id: 3, address: '/contact/' } ),
	// Not built yet, under a built page that the site holds deeper than the map says.
	page( 'timeline', 'timeline', { parent: 'our-story' } ),
	// Not built yet, a child of the front page and a child of an unbuilt page.
	page( 'news', 'news', { parent: 'home' } ),
	page( 'team', 'team' ),
	page( 'jobs', 'jobs', { parent: 'team' } ),
	{ route: 'post-1', slug: 'first-post', title: 'P', postType: 'post', template: 'single', id: 9, address: '/blog/first-post/' },
];

test( 'a built page is linked at its site address; one not built is computed under the nearest built parent', () => {
	const of = ( slug ) => permalinkOf( ROWS.find( ( r ) => r.slug === slug ), ROWS );
	assert.deepEqual( [ 'home', 'our-story', 'contact', 'timeline', 'news', 'team', 'jobs' ].map( of ), [ '/', '/about/our-story/', '/contact/', '/about/our-story/timeline/', '/home/news/', '/team/', '/team/jobs/' ] );
	assert.equal( hashRoutePermalink( '#/our-story', ROWS ), '/about/our-story/' );
	const ctx = linkContext( { rows: ROWS, routing: { adapter: 'hash', links: [] } } );
	assert.equal( resolveDraftLink( '#/our-story', ctx ).value, '/about/our-story/' );
	assert.equal( resolveDraftLink( '#/post-1', ctx ).value, '/blog/first-post/' );
} );

const tempMap = ( rows ) => {
	const file = path.join( fs.mkdtempSync( path.join( os.tmpdir(), 'addr-' ) ), 'page-map.json' );
	fs.writeFileSync( file, `${ JSON.stringify( rows, null, 2 ) }\n` );
	return file;
};

test( 'the site\'s addresses are written into the rows that hold an id, and dropped where the site gives none', () => {
	const file = tempMap( [ page( 'our-story', 'our-story', { id: 2 } ), page( 'gone', 'gone', { id: 5, address: '/old/' } ), page( 'team', 'team' ) ] );
	let sent = '';
	const changed = recordAddresses( { mapFile: file, site: 'a-site', runPhp: ( php ) => {
		sent = php;
		return JSON.stringify( { 2: '/about/our-story/', 5: '' } );
	} } );
	assert.deepEqual( changed, [ 'page:our-story', 'page:gone' ] );
	assert.deepEqual( readPageMap( file ).map( ( r ) => r.address ?? null ), [ '/about/our-story/', null, null ] );
	assert.equal( sent, addressesPhp( [ 2, 5 ] ) );
	assert.deepEqual( recordAddresses( { mapFile: file, site: 'a-site', runPhp: () => JSON.stringify( { 2: '/about/our-story/', 5: '' } ) } ), [] );
} );

test( 'a page map whose ids are another site\'s is left alone, and its addresses do not travel', () => {
	const file = tempMap( [ page( 'our-story', 'our-story', { id: 2, address: '/about/our-story/' } ) ] );
	fs.writeFileSync( path.join( path.dirname( file ), 'page-map.site' ), 'first-site\n' );
	assert.deepEqual( recordAddresses( { mapFile: file, site: 'second-site', runPhp: () => assert.fail( 'nothing to read' ) } ), [] );
	const rows = rowsForSite( readPageMap( file ), 'first-site', 'second-site' );
	assert.equal( 'address' in rows[ 0 ], false );
	// The id write-back of a run on the second site accepts the map and drops the first site's address.
	writePageMap( file, rows, { 'page:our-story': 7 } );
	assert.deepEqual( readPageMap( file ), [ page( 'our-story', 'our-story', { id: 7 } ) ] );
} );

test( 'a regenerated page map keeps each row\'s address with its id', () => {
	const [ kept, fresh ] = carryIds( [ page( 'our-story', 'our-story' ), page( 'new', 'new' ) ], [ page( 'our-story', 'our-story', { id: 2, address: '/about/our-story/' } ) ] );
	assert.deepEqual( [ kept.id, kept.address, fresh.id, 'address' in fresh ], [ 2, '/about/our-story/', null, false ] );
} );
