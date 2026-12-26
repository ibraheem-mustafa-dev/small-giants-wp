// `intake.mjs --nav-current` opens each page row at the address the sandbox can open (lib/nav-current-run.mjs::routeAddresses): a
// hash or state-page draft's route key is no URL, so a page opened by its bare key waited out the 60-second timeout of the page
// runtime that never mounted (Indus 29 pages, 1,742 s; Eye Care 7 pages, 420 s, none read). Each test MUST FAIL when its rule breaks
// (tests/nav-current-routes.mutations.json). The sandbox is a stub that records the addresses it is asked to open.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recheckManifest } from '../lib/intake-sandbox.mjs';
import { readRouting } from '../lib/intake-routing.mjs';
import { routeAddresses, runNavCurrentRead, visitAddress } from '../lib/nav-current-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = ( ...n ) => path.join( HERE, 'fixtures', ...n );
// The fixture folder with a MANIFEST.json that lists its files (the fixtures of the routing adapters carry none); returns the entry.
function manifest( folder, entry ) {
	const files = fs.readdirSync( folder ).filter( ( f ) => 'MANIFEST.json' !== f ).map( ( f ) => {
		const buf = fs.readFileSync( path.join( folder, f ) );
		return { path: f, bytes: buf.length, sha256: crypto.createHash( 'sha256' ).update( buf ).digest( 'hex' ) };
	} );
	const support = files.find( ( f ) => 'support.js' === f.path );
	fs.writeFileSync( path.join( folder, 'MANIFEST.json' ), JSON.stringify( { schema_version: '1.0', entry_drafts: [ entry ], ...( support ? { runtime_sha256: support.sha256 } : {} ), files } ) );
	return entry;
}

// A client folder holding a copy of `fixture` as its handoff, a page map with one page row per route, the saved intake's routing
// and an empty replay file under the manifest hash (the stub sandbox reads none).
function client( fixture, entry ) {
	const repo = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'nav-routes-' ) );
	const folder = path.join( repo, 'sites', 'c', 'handoff' );
	fs.cpSync( fixture, folder, { recursive: true } );
	manifest( folder, entry );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( path.join( build, 'intake', 'replay' ), { recursive: true } );
	const routing = readRouting( { folder } );
	fs.writeFileSync( path.join( build, 'intake', 'replay', `${ recheckManifest( folder ).manifestHash }.har` ), '' );
	fs.writeFileSync( path.join( build, 'intake', 'intake.json' ), JSON.stringify( { routing: { adapter: routing.adapter, routes: routing.routes, links: routing.links } } ) );
	fs.writeFileSync( path.join( build, 'page-map.json' ), JSON.stringify( routing.routes.map( ( r ) => ( { route: r.key, slug: r.key, postType: 'page' } ) ) ) );
	return { repo, folder, build, routing, entry };
}

// The addresses opened for a run, and the exit code.
async function opened( { repo } ) {
	const seen = [];
	const sandbox = async () => ( { visit: async ( a ) => ( seen.push( a ), { evaluate: async () => [], close: async () => {} } ), close: async () => {} } );
	const code = await runNavCurrentRead( { repo, client: 'c' }, { log: () => {}, sandbox } );
	return { code, seen };
}

test( 'MUST FAIL: a hash draft\'s pages open at the entry with the route\'s hash, not at the bare route key', async () => {
	const c = client( FIX( 'intake-routing', 'hash' ), 'Site.dc.html' );
	const { code, seen } = await opened( c );
	assert.equal( code, 0 );
	assert.ok( seen.length > 1 );
	assert.deepEqual( seen, c.routing.routes.map( ( r ) => `${ c.entry }?#${ ( c.routing.links.find( ( l ) => l.route === r.key && /^#/.test( l.href || '' ) )?.href || `#/${ r.key }` ).replace( /^#/, '' ) }` ) );
	assert.ok( seen.every( ( a ) => a.startsWith( `${ c.entry }?#/` ) ), seen.join( ', ' ) );
} );

test( 'MUST FAIL: a state-page draft\'s pages open the entry and carry the route as a state route', async () => {
	const c = client( FIX( 'state-route' ), 'Home.dc.html' );
	const { seen } = await opened( c );
	const named = seen.filter( ( a ) => a.includes( '@state/' ) );
	assert.ok( named.length >= 2, seen.join( ', ' ) );
	assert.ok( named.every( ( a ) => a.startsWith( `${ c.entry }?#@state/page=` ) ) );
	assert.ok( ! seen.some( ( a ) => c.routing.routes.some( ( r ) => r.key === a && r.key !== c.entry ) ), 'no bare route key is opened' );
} );

test( 'a page-file draft opens each page file exactly as before (its route key is the file)', async () => {
	const c = client( FIX( 'intake-routing', 'files' ), 'Home.dc.html' );
	const { seen } = await opened( c );
	assert.deepEqual( seen, c.routing.routes.map( ( r ) => r.key ) );
} );

test( 'MUST FAIL: no saved intake routing, an unreadable one, or one that is not the export\'s leaves every address as it was', () => {
	const c = client( FIX( 'intake-routing', 'hash' ), 'Site.dc.html' );
	const file = path.join( c.build, 'intake', 'intake.json' );
	assert.ok( routeAddresses( file, c.entry ).size > 0 );
	assert.equal( routeAddresses( path.join( c.build, 'intake', 'none.json' ), c.entry ).size, 0 );
	fs.writeFileSync( file, '{ not json' );
	assert.equal( routeAddresses( file, c.entry ).size, 0 );
	fs.writeFileSync( file, JSON.stringify( { routing: { adapter: 'hash', error: 'x', routes: [ { key: 'a' }, { key: 'b' } ], links: [] } } ) );
	assert.equal( routeAddresses( file, c.entry ).size, 0, 'a routing that visits only the entry maps no route to a page' );
	assert.equal( visitAddress( new Map(), 'about' ), 'about' );
	assert.equal( visitAddress( new Map( [ [ 'about', 'E.dc.html?#/about' ] ] ), 'Product.dc.html?id=a' ), 'Product.dc.html?id=a', 'a product address is not a route' );
} );

test( 'MUST FAIL: a row whose address names no file of a page-file draft is a gap at once, never a visit that waits out the timeout', async () => {
	const c = client( FIX( 'intake-routing', 'files' ), 'Home.dc.html' );
	const map = path.join( c.build, 'page-map.json' );
	fs.writeFileSync( map, JSON.stringify( [ ...JSON.parse( fs.readFileSync( map, 'utf8' ) ), { route: 'post-post-1', slug: 'a-post', postType: 'post' } ] ) );
	const { code, seen } = await opened( c );
	assert.equal( code, 0 );
	assert.equal( seen.length, c.routing.routes.length, seen.join( ', ' ) );
	assert.ok( ! seen.includes( 'post-post-1' ) );
	const { gaps } = JSON.parse( fs.readFileSync( path.join( c.build, 'nav-current.json' ), 'utf8' ) );
	assert.deepEqual( gaps.map( ( g ) => [ g.address, g.error ] ), [ [ 'post-post-1', 'the draft has no file post-post-1, so there is no page to read' ] ] );
} );

test( 'MUST FAIL: a hash draft\'s data row (a blog post) is opened at its own hash and read', async () => {
	const c = client( FIX( 'intake-routing', 'hash' ), 'Site.dc.html' );
	const map = path.join( c.build, 'page-map.json' );
	fs.writeFileSync( map, JSON.stringify( [ ...JSON.parse( fs.readFileSync( map, 'utf8' ) ), { route: 'post-post-1', slug: 'a-post', postType: 'post' } ] ) );
	const { seen } = await opened( c );
	assert.ok( seen.includes( `${ c.entry }?#/post-post-1` ), seen.join( ', ' ) );
	assert.deepEqual( JSON.parse( fs.readFileSync( path.join( c.build, 'nav-current.json' ), 'utf8' ) ).gaps, [] );
} );
