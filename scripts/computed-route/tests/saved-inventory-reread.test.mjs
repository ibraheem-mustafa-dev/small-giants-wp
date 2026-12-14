// A saved intake inventory read before the inventory reader last changed is read again for that surface alone, never cloned from and
// never a reason to read the whole site again (lib/saved-inventory-reread.mjs, site-run.mjs's inventory stage; Bean, board card R129:
// "one stale part to be cause for that part being refreshed, not a full reset"). The read is intake.mjs's own `--surfaces`, through
// lib/intake-run.mjs::runIntake; here a stand-in writes the files it would, so the rule is proved with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staleSavedInventories, staleSavedReason, rereadStale } from '../lib/saved-inventory-reread.mjs';
import { readsSavedInventory, draftReadKeys } from '../site-run.mjs';

const OLD = 'a21fb9ead5f7574640c65b8790b18fec1e1b6f49';
const NEW = '0123456789abcdef0123456789abcdef01234567';
// Git stands in: a commit read at OLD has an inventory writer change after it; one read at NEW has none.
const changesSince = ( from ) => ( from === OLD ? [ 'c529bbd84 fix(intake skeletons): a menu the header opens is rooted at its shell' ] : [] );

function scratch( saved ) {
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-reread-' ) );
	fs.mkdirSync( path.join( build, 'intake', 'inventories' ), { recursive: true } );
	for ( const [ slug, commit ] of Object.entries( saved ) ) {
		fs.writeFileSync( path.join( build, 'intake', 'inventories', `${ slug }.json` ), JSON.stringify( { sources: { route: { commit } }, elements: [], read: commit } ) );
	}
	return build;
}
const readOf = ( build, slug ) => JSON.parse( fs.readFileSync( path.join( build, 'intake', 'inventories', `${ slug }.json` ), 'utf8' ) ).read;
const surfaces = Object.fromEntries( [ 'a', 'b', 'c', 'd' ].map( ( k ) => [ k, { intakeSurface: `slug-${ k }` } ] ) );
const all = ( k ) => true;

test( 'MUST FAIL: only the stale surfaces are listed; a current one, one with no saved file and a repeated slug are not', () => {
	const build = scratch( { 'slug-a': OLD, 'slug-b': NEW, 'slug-c': OLD } );
	const stale = staleSavedInventories( { keys: [ 'a', 'b', 'c', 'd', 'a' ], surfaces, build, reads: all, changesSince, repo: '.' } );
	assert.deepEqual( stale.map( ( s ) => s.slug ), [ 'slug-a', 'slug-c' ] );
	assert.match( stale[ 0 ].reason, /slug-a was read at a21fb9ead and the inventory reader changed since/ );
	assert.doesNotMatch( stale[ 0 ].reason, /run intake again/ );
	assert.equal( staleSavedReason( { build, slug: 'slug-b', repo: '.', changesSince } ), null );
	assert.equal( staleSavedReason( { build, slug: 'slug-d', repo: '.', changesSince } ), null );
	// A surface that does not take its inventory from the saved file is never asked about.
	assert.deepEqual( staleSavedInventories( { keys: [ 'a', 'c' ], surfaces, build, reads: ( k ) => 'c' === k, changesSince, repo: '.' } ).map( ( s ) => s.slug ), [ 'slug-c' ] );
} );

test( 'MUST FAIL: the stale surfaces are read again in one intake run, and a current surface is neither asked for nor touched', async () => {
	const build = scratch( { 'slug-a': OLD, 'slug-b': NEW, 'slug-c': OLD } );
	const asked = [];
	const read = async ( { slugs } ) => {
		asked.push( slugs );
		slugs.forEach( ( s ) => fs.writeFileSync( path.join( build, 'intake', 'inventories', `${ s }.json` ), JSON.stringify( { sources: { route: { commit: NEW } }, elements: [], read: 'again' } ) ) );
		return 0;
	};
	const stale = staleSavedInventories( { keys: [ 'a', 'b', 'c' ], surfaces, build, reads: all, changesSince, repo: '.' } );
	const r = await rereadStale( { client: 'x', repo: '.', build, stale, read, changesSince } );
	assert.deepEqual( asked, [ [ 'slug-a', 'slug-c' ] ] );
	assert.deepEqual( r, { reread: [ 'slug-a', 'slug-c' ], failed: [], ran: true } );
	assert.equal( readOf( build, 'slug-a' ), 'again' );
	assert.equal( readOf( build, 'slug-c' ), 'again' );
	assert.equal( readOf( build, 'slug-b' ), NEW );
	// Control: with nothing stale intake is never started.
	asked.length = 0;
	assert.deepEqual( await rereadStale( { client: 'x', repo: '.', build, stale: [], read, changesSince } ), { reread: [], failed: [], ran: false } );
	assert.deepEqual( asked, [] );
} );

test( 'MUST FAIL: a surface whose re-read fails fails alone, with intake\'s reason; the one read again is current', async () => {
	const build = scratch( { 'slug-a': OLD, 'slug-c': OLD } );
	fs.writeFileSync( path.join( build, 'intake', 'intake.json' ), JSON.stringify( { gaps: [ { construct: 'skeleton', error: 'slug-c: still not rendered after state lens.open (375px: no state holds)', stage: 'skeletons' } ] } ) );
	// intake exits 0 and writes slug-a only.
	const read = async () => {
		fs.writeFileSync( path.join( build, 'intake', 'inventories', 'slug-a.json' ), JSON.stringify( { sources: { route: { commit: NEW } }, elements: [] } ) );
		return 0;
	};
	const stale = staleSavedInventories( { keys: [ 'a', 'c' ], surfaces, build, reads: all, changesSince, repo: '.' } );
	const r = await rereadStale( { client: 'x', repo: '.', build, stale, read, changesSince } );
	assert.deepEqual( r.reread, [ 'slug-a' ] );
	assert.equal( r.failed.length, 1 );
	assert.equal( r.failed[ 0 ].slug, 'slug-c' );
	assert.match( r.failed[ 0 ].error, /^reading slug-c again failed \(still not rendered after state lens\.open \(375px: no state holds\)\); it was stale: intake's saved inventory for slug-c was read at a21fb9ead/ );
} );

test( 'MUST FAIL: an intake that throws, or exits with a code, fails every stale surface it was asked for and never the caller', async () => {
	const build = scratch( { 'slug-a': OLD } );
	const stale = staleSavedInventories( { keys: [ 'a' ], surfaces, build, reads: all, changesSince, repo: '.' } );
	const thrown = await rereadStale( { client: 'x', repo: '.', build, stale, read: async () => {
		throw new Error( 'the worker FAILED: spawn\nmore' );
	}, changesSince } );
	assert.deepEqual( thrown.reread, [] );
	assert.match( thrown.failed[ 0 ].error, /reading slug-a again failed \(the worker FAILED: spawn\)/ );
	const coded = await rereadStale( { client: 'x', repo: '.', build, stale, read: async () => 1, changesSince } );
	assert.match( coded.failed[ 0 ].error, /failed \(intake exited 1 \(its output is in the run's inventory-reread\.log\)\)/ );
	// Exit 0 with the file left as it was is a failure too, never "read again".
	const silent = await rereadStale( { client: 'x', repo: '.', build, stale, read: async () => 0, changesSince } );
	assert.match( silent.failed[ 0 ].error, /intake ran and wrote no inventory for it/ );
} );

test( 'which surfaces take the saved inventory: a state-driven one and a form; a surface that reads no draft is not looked at', () => {
	assert.equal( readsSavedInventory( { root: { viaState: true }, kind: 'drawer' } ), true );
	assert.equal( readsSavedInventory( { kind: 'form' } ), true );
	assert.equal( readsSavedInventory( { kind: 'page', root: { tag: 'main' } } ), false );
	assert.equal( readsSavedInventory( undefined ), false );
	const s = { a: { copy: { from: 'pages' } }, b: { noDraft: true }, c: {}, d: { copy: { from: 'other' } } };
	assert.deepEqual( draftReadKeys( { surfaces: s, keys: [ 'a', 'b', 'c', 'd' ] } ), [ 'c', 'd' ] );
} );

test( 'the re-read is intake\'s own and site-run\'s inventory stage asks it before any surface starts', () => {
	const here = ( f ) => fs.readFileSync( fileURLToPath( new URL( f, import.meta.url ) ), 'utf8' );
	assert.match( here( '../lib/saved-inventory-reread.mjs' ), /import \{ parseArgs, runIntake \} from '\.\/intake-run\.mjs'/ );
	assert.match( here( '../lib/saved-inventory-reread.mjs' ), /'--surfaces', slugs\.join\( ',' \)/ );
	const run = here( '../site-run.mjs' );
	assert.ok( run.indexOf( 'await rereadStale(' ) > 0 && run.indexOf( 'await rereadStale(' ) < run.indexOf( 'async function prepare( key )' ), 'one re-read before the surfaces start' );
	assert.match( run, /rereadFailed\.get\( entry\.intakeSurface \)/ );
	assert.match( run, /done\.reread\.length && \( intake = readJson/ );
	assert.doesNotMatch( run, /throw new Error\( `\$\{ stale \} \(node scripts\/computed-route\/intake\.mjs/ );
} );
