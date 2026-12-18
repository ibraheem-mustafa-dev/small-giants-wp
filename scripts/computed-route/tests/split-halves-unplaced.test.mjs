// A split header menu's half that names no item the split falls after draws its whole menu, so the header shows the menu
// twice. On 18 December Eye Care's header Fill read no menu record for the run copy (the copy's menu-map.json entry was lost
// before propose) and wrote both halves with no splitAfterItemId; the build went ahead. The build stage now stops on such a
// tree (lib/skeleton-split-menu.mjs::splitHalvesUnplaced, site-run.mjs::buildStage). Each MUST FAIL test turns red under a
// mutation in tests/skeleton-split-menu.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { splitHalvesUnplaced } from '../lib/skeleton-split-menu.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const half = ( side, id ) => ( { name: 'sgs/nav-bar-menu', attributes: { ref: 12, splitSide: side, ...( undefined === id ? {} : { splitAfterItemId: id } ) }, innerBlocks: [] } );
const header = ( ...halves ) => [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {}, innerBlocks: halves } ] } ];

test( 'MUST FAIL: both halves of the 18 December Eye Care header (no splitAfterItemId) are each named', () => {
	const said = splitHalvesUnplaced( header( half( 'before', null ), half( 'after' ) ) );
	assert.equal( said.length, 2 );
	assert.match( said[ 0 ], /splitSide before.*no splitAfterItemId/ );
	assert.match( said[ 1 ], /splitSide after/ );
} );

test( 'MUST FAIL: an empty identifier is no identifier', () => {
	assert.equal( splitHalvesUnplaced( header( half( 'before', '' ), half( 'after', 'menu-item-41' ) ) ).length, 1 );
} );

test( 'negative control: halves that name their item, and a menu drawn whole, pass', () => {
	assert.deepEqual( splitHalvesUnplaced( header( half( 'before', 'menu-item-41' ), half( 'after', 'menu-item-41' ) ) ), [] );
	assert.deepEqual( splitHalvesUnplaced( header( { name: 'sgs/nav-bar-menu', attributes: { ref: 12 }, innerBlocks: [] } ) ), [] );
	assert.deepEqual( splitHalvesUnplaced( null ), [] );
} );

test( 'MUST FAIL: the build stage checks the tree before it builds and fails the stage on an unplaced half', () => {
	const src = fs.readFileSync( path.join( ROUTE, 'site-run.mjs' ), 'utf8' );
	const stage = src.slice( src.indexOf( 'async function buildStage(' ) );
	const check = stage.indexOf( 'splitHalvesUnplaced(' );
	assert.ok( check > 0, 'buildStage never calls splitHalvesUnplaced' );
	assert.ok( check < stage.indexOf( 'builderArgs( entry, tree )' ), 'the check runs after the build starts' );
	assert.match( stage.slice( check, check + 400 ), /^splitHalvesUnplaced\([^\n]*\n\t\tif \( unplaced\.length \) \{\n\t\t\treturn note\( key, 'build', false/ );
} );
