// Fix card R154 (MM-017): the drawer's menu id is checked against the live site's menus. lib/skeleton-carried.mjs::carriedIds reads only sites/<client>/build/menu-map.json
// (the ids the site build recorded when it made the menus), so a site whose menus have other ids today (Mama's clone: the map says header 30, drawer 31; those menus
// do not exist there, so the drawer shows the five header labels) is handed a dead id and every menu block saves it. Reversible calls (the card names no interface):
// the live menu list, which the site state read already holds ({ id, slug, owner } per menu, the shape lib/site-build-map.mjs::writeMenuMap takes), enters
// carriedIds as `liveMenus`; a recorded id the site still holds is kept, a recorded name whose id is gone is answered by the live menu with that slug, and a name
// with neither is answered null (the "no menu" answer every caller already handles), never the dead id.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { writeMenuMap } from '../lib/site-build-map.mjs';
import { liveMenusOf } from '../lib/skeleton-live-menus.mjs';
import { menusPhp, statePhp } from '../lib/site-build-state.mjs';

function repoWith( menus ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r154-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	writeMenuMap( path.join( repo, 'sites', 'c', 'build', 'menu-map.json' ), 't', menus );
	return repo;
}
// What the site build recorded on the test site: header 30, drawer-1 31, footer-help 29.
const RECORDED = [ { slug: 'header', owner: 'header', id: 30 }, { slug: 'drawer-1', owner: 'drawer-1', id: 31 }, { slug: 'footer-help', owner: 'footer-help', id: 29 } ];

test( 'MUST FAIL (R154): a recorded menu id the site no longer holds is answered by the live menu with the same slug', () => {
	const c = carriedIds( { repo: repoWith( RECORDED ), client: 'c', site: 't', liveMenus: [ { id: 12, slug: 'header' }, { id: 15, slug: 'drawer-1' }, { id: 29, slug: 'footer-help' } ] } );
	assert.deepEqual( [ c.menu( 'header' ), c.menu( 'drawer' ) ], [ 12, 15 ], 'the dead ids 30 and 31 are not handed on' );
} );

test( 'MUST FAIL (R154): a recorded name that no live menu holds is answered null, not the dead id', () => {
	const c = carriedIds( { repo: repoWith( RECORDED ), client: 'c', site: 't', liveMenus: [ { id: 12, slug: 'header' } ] } );
	assert.equal( c.menu( 'drawer' ), null, 'drawer-1 recorded as 31, live site holds no such menu' );
} );

test( 'control: a recorded id the site still holds is kept, and with no live list given the record is used as before', () => {
	const live = carriedIds( { repo: repoWith( RECORDED ), client: 'c', site: 't', liveMenus: [ { id: 30, slug: 'header' }, { id: 31, slug: 'drawer-1' } ] } );
	assert.deepEqual( [ live.menu( 'header' ), live.menu( 'drawer' ) ], [ 30, 31 ] );
	const none = carriedIds( { repo: repoWith( RECORDED ), client: 'c', site: 't' } );
	assert.deepEqual( [ none.menu( 'header' ), none.menu( 'drawer' ) ], [ 30, 31 ] );
} );

test( 'a dead menu\'s item identifiers are not handed on either; a live recorded menu keeps them', () => {
	const repo = repoWith( RECORDED );
	const file = path.join( repo, 'sites', 'c', 'build', 'menu-map.json' );
	const map = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	map.sites.t.items = { header: { Home: 'a', 'Help &#038; FAQs': 'h' }, 'drawer-1': { Shop: 'b' } };
	fs.writeFileSync( file, JSON.stringify( map ) );
	const c = carriedIds( { repo, client: 'c', site: 't', liveMenus: [ { id: 30, slug: 'header' }, { id: 99, slug: 'drawer-1' } ] } );
	assert.deepEqual( c.items( 'header' ), { Home: 'a', 'Help & FAQs': 'h' }, 'the recorded id is live: identifiers kept, each under the label as a visitor reads it' );
	assert.deepEqual( c.items( 'drawer' ), {}, 'the recorded id is dead: identifiers belong to the dead menu' );
	assert.equal( c.menu( 'drawer' ), 99 );
	assert.deepEqual( carriedIds( { repo, client: 'c', site: 't' } ).items( 'drawer' ), { Shop: 'b' }, 'no live list: the record as before' );
} );

test( 'liveMenusOf reads the site\'s menus through the runner, and is null when the site cannot be read', () => {
	const ok = liveMenusOf( { repo: 'r', site: 's', runPhp: () => 'notice\n[{"id":12,"slug":"header"}]' } );
	assert.deepEqual( ok, [ { id: 12, slug: 'header' } ] );
	assert.equal( liveMenusOf( { repo: 'r', site: null, runPhp: () => '[]' } ), null, 'no site named' );
	assert.equal( liveMenusOf( { repo: 'r', site: 's', runPhp: () => { throw new Error( 'refused' ); } } ), null, 'a refused or failed read' );
	assert.equal( liveMenusOf( { repo: 'r', site: 's', runPhp: () => 'no json here' } ), null, 'no JSON' );
	assert.equal( liveMenusOf( { repo: 'r', site: 's', runPhp: () => '[{"id":"x"}]' } ), null, 'a malformed entry' );
	assert.equal( liveMenusOf( { repo: 'r', site: 'not-a-target', targets: {} } ), null, 'a site that is no target' );
} );

test( 'the live menu read is the site state read\'s own menu read, without the item lookups (one wp_get_nav_menus read, not a third)', () => {
	let sent = '';
	liveMenusOf( { repo: 'r', site: 's', runPhp: ( php ) => ( sent = php, '[{"id":12,"slug":"header"}]' ) } );
	assert.ok( sent.includes( menusPhp( { items: false } ) ), 'the runner is handed the shared menu read' );
	assert.ok( ! sent.includes( 'wp_get_nav_menu_items' ), 'the id-and-slug read looks up no menu items' );
	assert.ok( statePhp( [] ).includes( menusPhp() ), 'the site state read prints the same menu read with its items' );
	assert.ok( menusPhp().includes( 'wp_get_nav_menu_items' ), 'control: the full read does look the items up' );
	assert.equal( ( fs.readFileSync( new URL( '../lib/skeleton-live-menus.mjs', import.meta.url ), 'utf8' ).match( /wp_get_nav_menus\(/g ) ?? [] ).length, 0, 'the module holds no menu read of its own' );
} );
