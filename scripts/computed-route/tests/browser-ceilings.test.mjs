// tools/browser-ceilings.mjs: the preload every route test process starts with (tools/run-tests.mjs::CEILINGS_ARGS) puts generous navigation
// and action ceilings on each Chromium page, so a page load on a busy machine is not failed by Playwright's 30 s default. Proved here with
// small ceilings against a server that never answers: the page's own default ends the wait, an explicit `{ timeout }` still wins, and the
// preload patches the Playwright a test imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyCeilings, NAVIGATION_MS, ACTION_MS } from '../tools/browser-ceilings.mjs';
import { CEILINGS_ARGS } from '../tools/run-tests.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const { chromium } = await import( 'playwright' );

// A server that takes the request and never answers.
const silent = () => new Promise( ( resolve ) => {
	const sockets = new Set();
	const server = http.createServer( () => {} );
	server.on( 'connection', ( s ) => sockets.add( s ) );
	server.listen( 0, '127.0.0.1', () => resolve( { url: `http://127.0.0.1:${ server.address().port }/`, close: () => { sockets.forEach( ( s ) => s.destroy() ); server.close(); } } ) );
} );

test( 'the ceilings are generous: 180 s to navigate and 120 s per action', () => {
	assert.equal( NAVIGATION_MS, 180000 );
	assert.equal( ACTION_MS, 120000 );
} );

test( 'MUST FAIL: a page opened after applyCeilings takes the navigation ceiling by default, from newPage and from a context, and an explicit timeout still wins', async () => {
	applyCeilings( chromium, { navigationMs: 700, actionMs: 900 } );
	const server = await silent();
	const browser = await chromium.launch();
	try {
		const a = await browser.newPage();
		const b = await ( await browser.newContext() ).newPage();
		for ( const page of [ a, b ] ) {
			const t0 = Date.now();
			await assert.rejects( page.goto( server.url ), /Timeout 700ms/ );
			assert.ok( Date.now() - t0 < 20000 );
		}
		await assert.rejects( a.goto( server.url, { timeout: 1500 } ), /Timeout 1500ms/, 'an explicit timeout wins' );
		await assert.rejects( a.waitForSelector( '#never' ), /Timeout 900ms/, 'the action ceiling covers a wait for an element' );
	} finally {
		await browser.close();
		server.close();
	}
} );

test( 'the preload patches the Playwright a test process imports, and run-tests passes it to every test process', () => {
	assert.equal( CEILINGS_ARGS[ 0 ], '--import' );
	const r = spawnSync( process.execPath, [ ...CEILINGS_ARGS, '--input-type=module', '-e', "const { chromium } = await import( 'playwright' ); console.log( String( !! chromium[ Symbol.for( 'sgs.browserCeilings' ) ] ) );" ], { cwd: ROUTE, encoding: 'utf8' } );
	assert.equal( r.stdout.trim(), 'true', r.stderr );
	const bare = spawnSync( process.execPath, [ '--input-type=module', '-e', "const { chromium } = await import( 'playwright' ); console.log( String( !! chromium[ Symbol.for( 'sgs.browserCeilings' ) ] ) );" ], { cwd: ROUTE, encoding: 'utf8' } );
	assert.equal( bare.stdout.trim(), 'false', 'negative control: without the preload nothing is patched' );
} );

test( 'MUST FAIL: the preload loads no Playwright by itself, and each way of loading either install afterwards is patched', () => {
	const script = [
		"const mark = Symbol.for( 'sgs.browserCeilings' );",
		"const loaded = () => Object.keys( require.cache ).filter( ( f ) => /playwright/.test( f ) ).length;",
		'const before = loaded();',
		"const plugin = require( 'node:module' ).createRequire( require( 'node:path' ).resolve( '../../plugins/sgs-blocks/package.json' ) );",
		"Promise.all( [ import( 'playwright' ), import( 'playwright-core' ) ] ).then( ( [ a, b ] ) => console.log( JSON.stringify( [ before, !! a.chromium[ mark ], !! b.chromium[ mark ], !! plugin( 'playwright' ).chromium[ mark ] ] ) ) );",
	].join( '\n' );
	const r = spawnSync( process.execPath, [ ...CEILINGS_ARGS, '-e', script ], { cwd: ROUTE, encoding: 'utf8' } );
	assert.equal( r.stdout.trim(), '[0,true,true,true]', r.stderr );
} );

test( 'MUST FAIL: importing a route module that can open a browser loads no Playwright, and a browser it then opens takes the ceilings', () => {
	const script = `
		const loaded = () => Object.keys( require.cache ).some( ( f ) => /playwright-core/.test( f ) );
		( async () => {
			for ( const m of [ './lib/draft-add-press.mjs', './apply.mjs', './apply-options.mjs', './confirm-canvas.mjs', './toast-read.mjs' ] ) await import( m );
			require( require( 'node:path' ).resolve( '../wp-build-page.js' ) );
			const atImport = loaded();
			const { applyCeilings } = await import( './tools/browser-ceilings.mjs' );
			const { addPressStep } = await import( './lib/draft-add-press.mjs' );
			applyCeilings( ( await import( 'playwright' ) ).chromium, { navigationMs: 700, actionMs: 900 } );
			const press = async ( { browser } ) => {
				const page = await browser.newPage();
				const waited = await page.waitForSelector( '#never' ).then( () => 'found', ( e ) => /Timeout (\\d+)ms/.exec( e.message )?.[ 1 ] );
				console.log( JSON.stringify( [ atImport, waited ] ) );
				return { found: false, why: 'test', tried: [] };
			};
			await addPressStep( { buildDir: require( 'node:fs' ).mkdtempSync( require( 'node:path' ).join( require( 'node:os' ).tmpdir(), 'ceil-' ) ), pages: [], press } );
		} )();
	`;
	const r = spawnSync( process.execPath, [ ...CEILINGS_ARGS, '-e', script ], { cwd: ROUTE, encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	assert.equal( r.stdout.trim(), '[false,"900"]', r.stderr );
} );
