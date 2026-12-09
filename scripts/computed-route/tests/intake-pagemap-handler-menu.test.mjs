// A menu item that changes page through a script helper (Spec 48 FR-48-30, lib/intake-pagemap-surfaces.mjs::codeSurfaces): Eye Care's
// header item Sunglasses runs `navSun`, which on a pointer device calls `shopWith( 'Sunglasses' )`, a helper that calls `go( 'shop' )`.
// The menu reader took only the string arguments of the handler's own calls ('sun', 'Sunglasses'), so the item reached no page and the
// clone's Sunglasses had no address (MUST FAIL). The routing reader follows the helper, so the item now targets the routes it reaches.
// Negative controls: Brands only opens its mega panel and reaches no page; Lenses keeps its place. Reads the real handoff, read-only.
// Mutation list: tests/intake-pagemap-handler-menu.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { readRouting } from '../lib/intake-routing.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const EC = path.resolve( HERE, '../../../sites/eye-care-ward-end/handoff' );
const skip = ! fs.existsSync( EC ) && 'no Eye Care export';
let proposed = null;
const pageMap = () => ( proposed ??= proposePageMap( { folder: EC, routing: readRouting( { folder: EC } ) } ) );
const inHeader = ( route ) => pageMap().rows.find( ( r ) => r.route === route )?.menus.find( ( x ) => 'header' === x.menu ) ?? null;
const headerItem = ( label ) => pageMap().menuItems.find( ( m ) => 'header' === m.menu ).items.find( ( it ) => it.label === label );

test( 'MUST FAIL: a header item whose handler reaches the shop through a helper puts the shop in the header menu at its place', { skip }, () => {
	assert.deepEqual( inHeader( 'shop' ), { menu: 'header', position: 1, parentItem: null } );
	assert.ok( headerItem( 'Sunglasses' ).targets.includes( 'shop' ) );
} );

const MM = path.resolve( HERE, '../../../sites/mamas-munches-redesign/handoff' );
test( 'negative control: an item with an address of its own keeps only its own targets, whatever its handler reaches', { skip: ! fs.existsSync( MM ) && 'no Mama’s export' }, () => {
	const own = proposePageMap( { folder: MM, routing: readRouting( { folder: MM } ) } ).menuItems.flatMap( ( m ) => m.items ).filter( ( it ) => it.targets.some( ( t ) => t.includes( '?id=' ) ) );
	assert.ok( own.length );
	assert.ok( own.every( ( it ) => 1 === it.targets.length ), JSON.stringify( own.map( ( it ) => it.targets ) ) );
} );

test( 'negative control: an item that only opens its panel reaches no page, and the other items keep their places', { skip }, () => {
	assert.deepEqual( headerItem( 'Brands' ).targets.filter( ( t ) => pageMap().rows.some( ( r ) => r.route === t ) ), [] );
	assert.ok( pageMap().menuItems.every( ( m ) => m.items.every( ( it ) => it.targets.every( ( t ) => 'string' === typeof t ) ) ), 'every target is an address or route' );
	assert.equal( inHeader( 'lenses' )?.position, 3 );
	assert.equal( inHeader( 'about' )?.position, 4 );
} );
