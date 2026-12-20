// The drawer's top row holding the logo, a run of icon links and the close (the close one wrapper down, beside the icons) is the
// drawer block's own top row (rules.drawerTopRow, lib/skeleton-rules.mjs::drawerTopRow). Indus's row (76px: the logo link on the
// left, a plain wrapper on the right holding the phone and mail icon links and the close) stayed a container, its logo a second
// sgs/responsive-logo in the drawer body beside the block's own empty top row, so the clone's close sat alone at the left of a
// 64px strip (IN-009). Inputs: the saved Indus drawer inventory and the slice of the fact record that reads it (the record is
// gitignored; tests/fixtures/skeleton-drawer-top-row/), proposed offline with the real facts, framework database and the
// committed draft. Controls are the other two clients' drawers, whose rows hold the logo and the close and match as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'skeleton-drawer-top-row' );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const CLIENT = {
	indus: { client: 'indus-foods', files: 'indus-drawer', surface: 'drawer-site-menu', component: 'Indus Foods Website v2' },
	mamas: { client: 'mamas-munches-redesign', files: 'mamas-drawer', surface: 'drawer-menu', component: 'Home' },
	eye: { client: 'eye-care-ward-end', files: 'eye-drawer', surface: 'drawer-eye-care-birmingham', component: 'Eye Care Birmingham' },
};

function propose( which = 'indus', mutate = null ) {
	const c = CLIENT[ which ];
	const inventory = read( `${ c.files }.inventory.json` );
	mutate?.( inventory );
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: c.client, repo: REPO } );
		return proposeSkeleton( { inventory, facts, surface: c.surface, surfaceKind: 'drawer', surfaceName: 'Drawer', db, factRecord: read( `${ c.files }.record.json` ), motion: new Set(), openers: {}, rootComponent: c.component } );
	} finally {
		console.log = log;
	}
}
const rowAt = ( r, key ) => r.proposal.rows.find( ( x ) => x.key === key );
const topRows = ( r ) => r.proposal.rows.filter( ( x ) => 'drawerTopRow' === x.rule );

test( 'harness: the close button is the drawer\'s own close part (rules.drawerClose reads its handler from the record)', () => {
	assert.equal( rowAt( propose(), 'Root/118#0' ).rule, 'drawerClose' );
} );

test( 'MUST FAIL: the 76px top row (logo, phone and mail icons, close) is the drawer block\'s own top row, its logo the chromeLogo part', () => {
	const r = propose();
	const row = rowAt( r, 'Root/112#0' );
	assert.equal( row.rule, 'drawerTopRow', `Root/112#0 (the top row) stayed ${ row.block } by rule ${ row.rule }` );
	assert.equal( row.action, 'absorbed' );
	assert.equal( rowAt( r, 'Root/114#0' ).rule, 'drawerTopRow', 'the logo is absorbed as the chromeLogo part' );
	const logos = nodes( r.skeleton ).filter( ( n ) => 'sgs/responsive-logo' === n.name );
	assert.equal( logos.length, 0, `a second logo block stays in the drawer body: ${ logos.length }` );
} );

test( 'the row names its three parts: the row is the chrome, the close one wrapper down the close, the white link round the logo the chromeLogo, each read once', () => {
	const notes = ( rowAt( propose(), 'Root/108#0' ).slotNotes || [] ).filter( ( n ) => /^the calibration has no slot for the (chrome|close|chromeLogo) part/.test( n ) );
	assert.deepEqual( notes.map( ( n ) => /for the (\w+) part of sgs\/nav-drawer, so the (\S+) slot/.exec( n ).slice( 1 ) ), [ [ 'chrome', 'Root/112#0' ], [ 'close', 'Root/118#0' ], [ 'chromeLogo', 'Root/113#0' ] ] );
} );

test( 'the icon links survive: one social icons group is the first block of the drawer body, the run\'s wrapper is unwrapped, nothing is lost', () => {
	const r = propose();
	const body = r.skeleton[ 0 ].innerBlocks.filter( ( n ) => 'sgs/decorative-image' !== n.name );
	assert.equal( body[ 0 ].name, 'sgs/social-icons', `the first body block is ${ body[ 0 ].name }` );
	assert.deepEqual( body[ 0 ].siteInfoRow, [ 'phone', 'email' ] );
	assert.equal( rowAt( r, 'Root/115#0' ).action, 'unwrap' );
	assert.equal( rowAt( r, 'Root/116#0' ).rule, 'drawerIconRun' );
	assert.equal( rowAt( r, 'Root/118#0' ).rule, 'drawerClose' );
	assert.deepEqual( r.problems, [] );
} );

test( 'G40 (IN-009): the run of icon links in the top row is the drawer\'s icons slot, placed beside the close (MUST FAIL when the top row\'s own icon group is not counted)', () => {
	const r = propose();
	assert.deepEqual( r.skeleton[ 0 ].attributes, { chromeSlotType: 'icons', chromeSlotPlacement: 'end' }, 'the slot and where the draft\'s icons sit' );
	const none = propose( 'indus', ( inv ) => {
		inv.elements = inv.elements.filter( ( e ) => ! [ 'Root/116#0', 'Root/117#0' ].includes( e.key ) );
	} );
	assert.equal( none.skeleton[ 0 ].attributes?.chromeSlotType, undefined, 'control: no icon links, no slot' );
} );

test( 'control: a top row holding something else beside the close (a heading) is not the block\'s top row', () => {
	const r = propose( 'indus', ( inv ) => {
		const run = inv.elements.find( ( e ) => 'Root/115#0' === e.key );
		inv.elements.push( { ...run, key: 'Root/115#9', tag: 'h2', parentKey: 'Root/115#0', words: 'Menu', allText: 'Menu', display: 'block' } );
	} );
	assert.notEqual( rowAt( r, 'Root/112#0' ).rule, 'drawerTopRow' );
} );

test( 'control: a top row holding a heading of its own beside the logo and the run is not the block\'s top row', () => {
	const r = propose( 'indus', ( inv ) => {
		const run = inv.elements.find( ( e ) => 'Root/115#0' === e.key );
		inv.elements.push( { ...run, key: 'Root/112#9', tag: 'h2', parentKey: 'Root/112#0', words: 'Menu', allText: 'Menu', display: 'block' } );
	} );
	assert.notEqual( rowAt( r, 'Root/112#0' ).rule, 'drawerTopRow' );
} );

test( 'control: a run wrapper that paints a box of its own (a background) is not looked through', () => {
	const r = propose( 'indus', ( inv ) => {
		const run = inv.elements.find( ( e ) => 'Root/115#0' === e.key );
		run.attrs = { ...run.attrs, style: `${ run.attrs.style }; background: rgb(10, 126, 168); border-radius: 12px; padding: 6px` };
		Object.values( run.resolved ?? {} ).filter( Boolean ).forEach( ( s ) => Object.assign( s, { 'background-color': 'rgb(10, 126, 168)' } ) );
	} );
	assert.notEqual( rowAt( r, 'Root/112#0' ).rule, 'drawerTopRow' );
} );

test( 'control: a top row with the close inside the wrapper but no other close (the wrapper holds two closes) is not matched', () => {
	const r = propose( 'indus', ( inv ) => {
		const close = inv.elements.find( ( e ) => 'Root/118#0' === e.key );
		inv.elements.push( { ...close, key: 'Root/118#9', parentKey: 'Root/115#0' } );
	} );
	assert.notEqual( rowAt( r, 'Root/112#0' ).rule, 'drawerTopRow' );
} );

test( 'control (Mama\'s drawer): the row of the logo and the close still matches with no wrapper to unwrap', () => {
	const r = propose( 'mamas' );
	assert.deepEqual( topRows( r ).map( ( x ) => [ x.key, x.action ] ), [ [ 'Root>SiteHeader@7#0/57#0', 'absorbed' ], [ 'Root>SiteHeader@7#0/58#0', 'absorbed' ], [ 'Root>SiteHeader@7#0/59#0', 'absorbed' ] ] );
	assert.equal( r.proposal.rows.filter( ( x ) => 'unwrap' === x.action && 'drawerTopRow' === x.rule ).length, 0 );
} );

test( 'control (Eye Care drawer): the row of the logo and the close still matches with no wrapper to unwrap', () => {
	const r = propose( 'eye' );
	assert.deepEqual( topRows( r ).map( ( x ) => [ x.key, x.action ] ), [ [ 'Root/1163#0', 'absorbed' ], [ 'Root/1164#0', 'absorbed' ], [ 'Root/1165#0', 'absorbed' ] ] );
	assert.equal( r.proposal.rows.filter( ( x ) => 'unwrap' === x.action && 'drawerTopRow' === x.rule ).length, 0 );
} );
