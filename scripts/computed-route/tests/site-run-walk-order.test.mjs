// lib/site-run-walk-order.mjs, lib/site-run-solve.mjs::runPasses and lib/worker-pool.mjs::liveList: a surface is walked as soon as
// the applies its page reads have ended, and not before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configPaths, solveNeeds, walkNeeds } from '../lib/site-run-walk-order.mjs';
import { runPasses } from '../lib/site-run-solve.mjs';
import { liveList, workerPool } from '../lib/worker-pool.mjs';

const at = ( key, address, entry = {} ) => ( { key, address: `http://localhost:8000${ address }`, entry } );
const header = at( 'header', '/' );
const template = at( 'template-shop', '/shop/', { target: { template: 'archive-product' } } );
const blog = at( 'blog', '/blog/', { shell: 'home' } );
const home = at( 'home', '/' );
const about = at( 'about', '/about/' );
const contact = at( 'contact', '/contact/' );
const items = [ header, template, blog, home, about, contact ];
const rank = ( c ) => ( c.entry.target?.template ? 0 : 'header' === c.key ? 1 : 2 );
const text = { header: '{ url: "http://localhost:8000/" }', about: 'live: { url: "http://localhost:8000/about/", prime: [{"url":"/contact/"}] }' };
const config = ( c ) => text[ c.key ] ?? `{ url: "http://localhost:8000/${ c.key }/" }`;
const keys = ( item, o = {} ) => walkNeeds( { item, items, rank, config, cssInline: true, ...o } ).map( ( c ) => c.key );

test( 'a page waits for itself, the shared posts and the pages its walker config opens', () => {
	assert.deepEqual( keys( about ), [ 'header', 'template-shop', 'blog', 'about', 'contact' ] );
	assert.deepEqual( keys( contact ), [ 'header', 'template-shop', 'blog', 'contact' ] );
} );

test( 'a shared surface walked on a page waits for that page', () => {
	assert.deepEqual( keys( header ), [ 'header', 'template-shop', 'blog', 'home' ] );
} );

test( 'a template, a page whose blocks are in a template, an unread config and file-mode CSS wait for every apply', () => {
	assert.equal( keys( template ).length, items.length );
	assert.equal( keys( blog ).length, items.length );
	assert.equal( keys( about, { config: () => '' } ).length, items.length );
	assert.equal( keys( about, { cssInline: false } ).length, items.length );
	assert.equal( configPaths( 'draft: { url: "http://127.0.0.1:5/" }' ), null );
} );

test( 'MUST FAIL: a Solve waits for the shared parts, and a page only for the templates it shows or opens', () => {
	const shop = at( 'shop', '/shop/', { target: { template: 'archive-product' }, copy: { from: 'whole' } } );
	const single = at( 'template-single', '/a-post/', { target: { template: 'single' }, copy: { from: 'fill' } } );
	const shell = at( 'template-page', '/', { target: { template: 'page' }, copy: { from: 'pages', surfaces: [ 'gifts' ] } } );
	const page = ( key, template ) => ( { ...at( key, `/${ key }/` ), row: template ? { template } : null } );
	const [ gifts, post, lost ] = [ page( 'gifts', 'custom' ), page( 'post', 'single' ), page( 'lost', null ) ];
	const basket = page( 'basket', 'page' );
	const all = [ header, shop, single, shell, gifts, post, lost, basket ];
	const text2 = { basket: '{ url: "/basket/", prime: [ { url: "/shop/" } ] }', lost: '{ url: "/lost/" }' };
	const needs = ( item, o = {} ) => solveNeeds( { item, items: all, rank, config: ( c ) => text2[ c.key ] ?? `{ url: "/${ c.key }/" }`, ...o } ).map( ( c ) => c.key );
	assert.deepEqual( needs( header ), [], 'a shared part waits for nobody' );
	assert.deepEqual( needs( shop ), [ 'header' ] );
	assert.deepEqual( needs( gifts ), [ 'header', 'template-page' ], 'the copy made from it' );
	assert.deepEqual( needs( post ), [ 'header', 'template-single' ], 'the template its row names' );
	assert.deepEqual( needs( basket ), [ 'header', 'shop', 'template-page' ], 'the shop page its config opens' );
	assert.deepEqual( needs( lost ), [ 'header', 'shop', 'template-single', 'template-page' ], 'no row: every template' );
	assert.deepEqual( needs( gifts, { config: () => '' } ), [ 'header', 'shop', 'template-single', 'template-page' ], 'an unread config: every template' );
} );

// Negative control: the header's apply is still running, so no page that shows it may be walked.
test( 'a page whose shared part is still being applied is not walked until that apply ends', async () => {
	const log = [];
	const gates = new Map( items.map( ( c ) => [ c, Promise.withResolvers() ] ) );
	const tick = () => new Promise( ( r ) => setTimeout( r, 20 ) );
	const run = runPasses( {
		ready: [ header, about, contact ], pool: ( list, fn ) => workerPool( list, fn, { jobs: 3 } ),
		build: async ( c ) => c, solve: async ( c ) => c,
		// The header writes in a later wave than the pages here, so the pages' own applies end first.
		waves: ( list ) => [ list.filter( ( c ) => c !== header ), list.filter( ( c ) => c === header ) ],
		apply: async ( c, readsDone ) => {
			await readsDone();
			await gates.get( c ).promise;
			log.push( `applied ${ c.key }` );
			return c;
		},
		walk: async ( c ) => log.push( `walk ${ c.key }` ),
		walkNeeds: ( item, all ) => walkNeeds( { item, items: all, rank, config, cssInline: true } ),
	} );
	gates.get( about ).resolve();
	gates.get( contact ).resolve();
	await tick();
	assert.deepEqual( log, [ 'applied about', 'applied contact' ] );
	gates.get( header ).resolve();
	await run;
	assert.deepEqual( log.slice( 2 ).sort(), [ 'applied header', 'walk about', 'walk contact', 'walk header' ] );
	assert.equal( log[ 2 ], 'applied header' );
} );

test( 'a page is walked while a later page is still being applied, and a failed apply is not walked', async () => {
	const log = [];
	const later = Promise.withResolvers();
	const run = runPasses( {
		ready: [ home, about, contact ], pool: ( list, fn ) => workerPool( list, fn, { jobs: 3 } ),
		build: async ( c ) => c, solve: async ( c ) => c, waves: ( list ) => [ list ],
		apply: async ( c, readsDone ) => {
			await readsDone();
			c === contact && await later.promise;
			return c === home ? null : c;
		},
		walk: async ( c ) => log.push( `walk ${ c.key }` ),
		walkNeeds: ( item ) => [ item ],
	} );
	await new Promise( ( r ) => setTimeout( r, 20 ) );
	assert.deepEqual( log, [ 'walk about' ] );
	later.resolve();
	await run;
	assert.deepEqual( log, [ 'walk about', 'walk contact' ] );
} );

test( 'a live list is run as it grows and ends when it is closed', async () => {
	const list = liveList();
	const seen = [];
	const done = workerPool( list, async ( x ) => seen.push( x ), { jobs: 2 } );
	list.push( 'a' );
	await new Promise( ( r ) => setTimeout( r, 10 ) );
	list.push( 'b' );
	list.close();
	await done;
	assert.deepEqual( seen, [ 'a', 'b' ] );
} );
