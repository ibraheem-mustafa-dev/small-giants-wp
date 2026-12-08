// A surface's saved inventory records which version of the draft it was read from (lib/freshness.mjs::inventorySources), and a proposal
// refuses one read from another version (assertInventoryCurrent), because an element's key is its position in the draft. A temp repo; the
// inventory reader is a fake. No browser, no network.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertInventoryCurrent, inventorySources } from '../lib/freshness.mjs';
import { main, proposeSurface } from '../skeleton.mjs';

const CLIENT = 'acme';
const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );

function world( { handoff = true } = {} ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'inv-fresh-' ) );
	made.push( repo );
	const site = path.join( repo, 'sites', CLIENT );
	const draft = path.join( site, 'handoff', 'Home.dc.html' );
	fs.mkdirSync( path.join( site, 'build', 'skeleton' ), { recursive: true } );
	fs.writeFileSync( path.join( site, 'build', 'surfaces.json' ), JSON.stringify( { home: { site: 'x', draftUrl: 'http://draft.invalid/' } } ) );
	handoff && ( fs.mkdirSync( path.dirname( draft ), { recursive: true } ), fs.writeFileSync( draft, '<p>one</p>' ) );
	const file = path.join( site, 'build', 'skeleton', 'home.inventory.json' );
	const read = async () => ( { elements: [], checks: { duplicateKeys: 0 } } );
	return { repo, draft, file, read, take: ( r = read ) => main( [ 'inventory', '--client', CLIENT, '--surface', 'home', '--root', 'main' ], { repo, read: r } ), saved: () => JSON.parse( fs.readFileSync( file, 'utf8' ) ) };
}

test( 'MUST FAIL: the inventory command records the draft files the inventory was read from, as they were before the read', async () => {
	const w = world();
	const before = inventorySources( w.repo, CLIENT ).sources.files;
	assert.deepEqual( Object.keys( before ), [ 'Home.dc.html' ] );
	await w.take( async () => ( fs.writeFileSync( w.draft, '<p>edited during the read</p>' ), w.read() ) );
	assert.deepEqual( w.saved().sources.files, before );
	assert.throws( () => assertInventoryCurrent( w.saved(), { repo: w.repo, client: CLIENT, surface: 'home' } ), /Home\.dc\.html changed/ );
} );

test( 'MUST FAIL: a proposal refuses an inventory read before the draft changed, naming the surface and the file', async () => {
	const w = world();
	await w.take();
	fs.writeFileSync( w.draft, '<p>two</p>' );
	assert.throws( () => proposeSurface( { client: CLIENT, surface: 'home', repo: w.repo, db: null } ), /acme home\.inventory\.json is stale.*Home\.dc\.html changed/s );
} );

test( 'negative controls: an unchanged draft passes; an inventory with no sources passes with one warning; a checkout with no handoff folder is not checked', async () => {
	const w = world();
	await w.take();
	const at = { repo: w.repo, client: CLIENT, surface: 'home' };
	assert.deepEqual( assertInventoryCurrent( w.saved(), at ), { checked: true } );
	const warned = [];
	assert.deepEqual( assertInventoryCurrent( { elements: [] }, { ...at, warn: ( l ) => warned.push( l ) } ), { checked: false } );
	assert.equal( warned.length, 1 );
	const bare = world( { handoff: false } );
	assert.deepEqual( inventorySources( bare.repo, CLIENT ), {} );
	assert.deepEqual( assertInventoryCurrent( w.saved(), { ...at, repo: bare.repo } ), { checked: false } );
} );
