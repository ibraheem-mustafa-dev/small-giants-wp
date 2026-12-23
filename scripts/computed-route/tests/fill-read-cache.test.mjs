// Fill takes its saved browser reads again only while nothing they depend on changed (lib/fill-read-cache.mjs, Spec 48 FR-48-120): Mama's header Fill
// read 57 targets at five widths, swept 101 widths and read the Basket page again on every rebuild, 334 s of which 329 s was the browser, though the
// draft had not changed. Each test MUST FAIL when its rule breaks (tests/fill-read-cache.mutations.json). No browser: `read` is a stand-in that counts its calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openReadCache, readCacheDir, sharedReadsDir, mainCheckout, readDraftCached, sampleMotionCached, TOKEN, addressOf, mirrorKey, isLocalOrigin } from '../lib/fill-read-cache.mjs';
import { READ_WIDTHS } from '../lib/fill-read.mjs';
import { SAMPLE_WIDTHS } from '../lib/fill-entrance.mjs';
import { readParts } from '../lib/part-look-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const LIB = path.join( HERE, '..', 'lib' );
const tmp = ( p ) => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), p ) );
const put = ( root, rel, text ) => {
	fs.mkdirSync( path.dirname( path.join( root, rel ) ), { recursive: true } );
	fs.writeFileSync( path.join( root, rel ), text );
};

// A client's build folder, a draft folder and a route folder whose reading module imports a constants module.
function world() {
	const build = tmp( 'frc-build-' );
	const draft = tmp( 'frc-draft-' );
	const route = tmp( 'frc-route-' );
	put( draft, 'Home.dc.html', '<h1>Home</h1>' );
	put( route, 'lib/fill-read.mjs', "import { WIDTHS } from './widths.mjs';\nexport async function readDraft() {\n\treturn WIDTHS;\n}\n" );
	put( route, 'lib/widths.mjs', 'export const WIDTHS = [ 375, 768, 1440 ];\n' );
	put( route, 'node_modules/playwright/package.json', '{"name":"playwright","version":"1.50.0"}' );
	return { build, draft, route, dir: readCacheDir( build, 'header' ) };
}
const open = ( w, extra = {} ) => {
	const lines = [];
	const cache = openReadCache( { dir: w.dir, folder: w.draft, origin: 'http://127.0.0.1:5001', route: w.route, log: ( l ) => lines.push( l ), ...extra } );
	return { cache, lines };
};
// The saved files of a surface's folder, and their text.
const saved = ( w ) => ( fs.existsSync( w.dir ) ? fs.readdirSync( w.dir ).filter( ( f ) => f.endsWith( '.json' ) ).map( ( f ) => path.join( w.dir, f ) ) : [] );
const savedText = ( w ) => saved( w ).map( ( f ) => fs.readFileSync( f, 'utf8' ) ).join( '' );
const INPUTS = { url: '/', widths: [ 375, 768, 1440 ], jobs: [ { id: '0:', finder: { tpl: 'a' } } ] };
// A read that counts its calls and returns what it was asked at this port.
const reader = ( result = { widths: { 375: { '0:': { href: 'http://127.0.0.1:5001/x.html', w: 10 } } }, origin: 'http://127.0.0.1:5001' } ) => {
	const r = async () => {
		r.calls++;
		return structuredClone( result );
	};
	r.calls = 0;
	return r;
};

test( 'a read is saved after a clean read and reused by the next run: read once, the same result, and the log says which', async () => {
	const w = world();
	const read = reader();
	const first = open( w );
	const a = await first.cache.run( 'draft read', { inputs: INPUTS, read } );
	const second = open( w );
	const b = await second.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 1, 'the second run did not read the draft' );
	assert.deepEqual( b, a, 'the reused read equals the fresh one' );
	assert.match( first.lines.join( '\n' ), /draft read: read fresh \(no saved read\) and saved/ );
	assert.match( second.lines.join( '\n' ), /draft read: reused the read saved \d{4}-\d\d-\d\dT/ );
	assert.equal( saved( w ).length, 1, 'the surface has one saved file for the read' );
} );

test( 'a changed draft file forces a fresh read, and the log names the draft', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.draft, 'Home.dc.html', '<h1>Home, edited</h1>' );
	const next = open( w );
	await next.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
	assert.match( next.lines.join( '\n' ), /read fresh \(the draft files changed since the saved read\)/ );
} );

test( 'a changed file anywhere in the draft folder counts, an added asset too', async () => {
	const w = world();
	const read = reader();
	put( w.draft, 'assets/site.css', 'h1{color:red}' );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.draft, 'assets/site.css', 'h1{color:blue}' );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.draft, 'assets/new.png', 'x' );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 3 );
} );

test( 'a changed reading module, or a module it imports (where the read widths live), forces a fresh read', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.route, 'lib/widths.mjs', 'export const WIDTHS = [ 375, 768, 1024, 1440 ];\n' );
	const next = open( w );
	await next.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2, 'a changed imported module is a fresh read' );
	assert.match( next.lines.join( '\n' ), /the reading code changed/ );
	put( w.route, 'lib/fill-read.mjs', "import { WIDTHS } from './widths.mjs';\nexport async function readDraft() {\n\treturn WIDTHS.slice();\n}\n" );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 3, 'a changed reading module is a fresh read' );
} );

test( 'a code change that no read imports does not force a fresh read (resolve logic changes reuse the read)', async () => {
	const w = world();
	const read = reader();
	put( w.route, 'lib/fill-resolve.mjs', 'export const resolve = 1;\n' );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.route, 'lib/fill-resolve.mjs', 'export const resolve = 2;\n' );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 1 );
} );

test( 'different widths, targets, states or opener are a different request: fresh read, and the log says what is asked changed', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	const variants = [
		{ ...INPUTS, widths: [ 375, 1440 ] },
		{ ...INPUTS, jobs: [ ...INPUTS.jobs, { id: '1:', finder: { tpl: 'b' } } ] },
		{ ...INPUTS, states: [ { name: 'hover' } ] },
		{ ...INPUTS, opener: { state: 'open', keys: { nav: true } } },
		{ ...INPUTS, url: '/#/basket' },
	];
	let calls = 1;
	for ( const inputs of variants ) {
		const next = open( w );
		await next.cache.run( 'draft read', { inputs, read } );
		assert.equal( read.calls, ++calls, `${ JSON.stringify( inputs ).slice( 0, 60 ) } is read again` );
		assert.match( next.lines.join( '\n' ), /what the read is asked for/ );
	}
} );

test( 'the same read at another port is the same read: reused, with the new port in place of the old one', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: { ...INPUTS, url: addressOf( 'http://127.0.0.1:5001/' ) }, read } );
	const there = open( w, { origin: 'http://127.0.0.1:6002' } );
	const got = await there.cache.run( 'draft read', { inputs: { ...INPUTS, url: addressOf( 'http://127.0.0.1:6002/' ) }, read } );
	assert.equal( read.calls, 1 );
	assert.equal( got.origin, 'http://127.0.0.1:6002' );
	assert.equal( got.widths[ 375 ][ '0:' ].href, 'http://127.0.0.1:6002/x.html' );
	assert.ok( ! JSON.stringify( got ).includes( TOKEN ) && ! JSON.stringify( got ).includes( ':5001' ), 'no token and no old port is left' );
	assert.ok( savedText( w ).includes( TOKEN ) && ! savedText( w ).includes( ':5001' ), 'the saved file holds the token, not a port' );
} );

test( 'a read that ended in trouble is not saved, and the next run reads again', async () => {
	const w = world();
	const read = reader();
	const troubled = async ( trouble ) => {
		trouble.push( 'declared read of 3: at 375px failed' );
		return read();
	};
	const first = open( w );
	await first.cache.run( 'draft read', { inputs: INPUTS, read: troubled } );
	assert.equal( saved( w ).length, 0, 'nothing was saved' );
	assert.match( first.lines.join( '\n' ), /not saved, because it did not complete: declared read of 3/ );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
} );

test( 'a read that threw (a timeout) leaves nothing saved and the error reaches the caller', async () => {
	const w = world();
	await assert.rejects( open( w ).cache.run( 'draft read', { inputs: INPUTS, read: async () => {
		throw new Error( 'page.goto: Timeout 60000ms exceeded' );
	} } ), /Timeout 60000ms/ );
	assert.equal( saved( w ).length, 0, 'no file' );
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 1 );
} );

test( '--rerun-reads forces a fresh read and the fresh read is saved over the old one', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	const forced = open( w, { force: true } );
	await forced.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
	assert.match( forced.lines.join( '\n' ), /read fresh \(forced \(--rerun-reads\)\) and saved/ );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2, 'the run after it reuses what the forced read saved' );
} );

test( 'a draft that is not read from a local folder is never reused or saved: nothing says its files are unchanged', async () => {
	const w = world();
	const read = reader();
	const remote = open( w, { folder: null, origin: 'https://draft.example' } );
	await remote.cache.run( 'draft read', { inputs: INPUTS, read } );
	await open( w, { folder: null, origin: 'https://draft.example' } ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
	assert.equal( saved( w ).length, 0 );
	assert.match( remote.lines.join( '\n' ), /not from a local folder/ );
	assert.ok( isLocalOrigin( 'http://127.0.0.1:8123' ) && isLocalOrigin( 'http://localhost:3000' ) && ! isLocalOrigin( 'https://draft.example' ) );
} );

test( 'a new browser library version forces a fresh read', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	put( w.route, 'node_modules/playwright/package.json', '{"name":"playwright","version":"1.51.0"}' );
	const next = open( w );
	await next.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
	assert.match( next.lines.join( '\n' ), /the browser library changed/ );
} );

test( 'each kind of read is saved on its own: a changed motion request leaves the draft read reusable', async () => {
	const w = world();
	const draftRead = reader( { a: 1 } );
	const motion = reader( { b: 2 } );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read: draftRead } );
	await open( w ).cache.run( 'motion sample', { inputs: INPUTS, read: motion } );
	await open( w ).cache.run( 'motion sample', { inputs: { ...INPUTS, url: '/other' }, read: motion } );
	assert.deepEqual( await open( w ).cache.run( 'draft read', { inputs: INPUTS, read: draftRead } ), { a: 1 } );
	assert.equal( draftRead.calls, 1 );
	assert.equal( motion.calls, 2 );
} );

test( 'the part-look read is judged by the draft folder it is given, not the run\'s', async () => {
	const w = world();
	const other = tmp( 'frc-other-' );
	put( other, 'Basket.dc.html', '<p>basket</p>' );
	const read = reader();
	await open( w ).cache.run( 'part-look read', { inputs: INPUTS, folder: other, read } );
	await open( w ).cache.run( 'part-look read', { inputs: INPUTS, folder: other, read } );
	assert.equal( read.calls, 1 );
	put( other, 'Basket.dc.html', '<p>basket edited</p>' );
	await open( w ).cache.run( 'part-look read', { inputs: INPUTS, folder: other, read } );
	assert.equal( read.calls, 2 );
} );

test( 'a mirrored file is part of the request: its content decides', () => {
	const dir = tmp( 'frc-mirror-' );
	put( dir, 'react.js', 'one' );
	const a = mirrorKey( { 'https://cdn.example/react.js': path.join( dir, 'react.js' ) } );
	put( dir, 'react.js', 'two' );
	const b = mirrorKey( { 'https://cdn.example/react.js': path.join( dir, 'react.js' ) } );
	assert.notDeepEqual( a, b );
	assert.deepEqual( mirrorKey( { u: path.join( dir, 'gone.js' ) } ), { u: 'missing' } );
} );

// readDraftCached asks the cache with the request it was given, so a change to any part of it is a different read.
const NODE = ( over = {} ) => ( { index: 0, name: 'sgs/nav-bar-menu', targets: [ { id: '0:', slot: '', finder: { tpl: 'a/1' }, scoped: false }, { id: '0:.item', slot: '.item', finder: { tpl: 'a/2' }, scoped: false } ], children: [], node: {}, ...over } );
const asked = async ( args ) => {
	let got = null;
	await readDraftCached( { run: async ( kind, o ) => {
		got = { kind, inputs: o.inputs };
		return {};
	} }, { url: 'http://127.0.0.1:7001/Home.dc.html#/', nodes: [ NODE() ], ...args } );
	return got;
};

test( 'the draft read is asked with its targets, its states and the marked-row properties the setting records give (no port in the request)', async () => {
	const base = await asked( {} );
	assert.equal( base.kind, 'draft read' );
	assert.equal( base.inputs.url, '/Home.dc.html#/', 'the page without its port' );
	assert.deepEqual( base.inputs.jobs.map( ( j ) => j.id ), [ '0:', '0:.item' ] );
	const states = await asked( { states: [ { name: 'hover' } ] } );
	assert.notDeepEqual( states.inputs, base.inputs, 'the state vocabulary is part of the request' );
	const marked = await asked( { marksOf: () => [ 'border-bottom-color' ] } );
	assert.deepEqual( marked.inputs.marks, [ [ '0:.item', [ 'border-bottom-color' ], [ 'border-bottom-color' ] ] ] );
	assert.notDeepEqual( marked.inputs.marks, base.inputs.marks, 'a block whose record can hold a marked row look reads differently' );
	const more = await asked( { nodes: [ NODE(), NODE( { index: 1, targets: [ { id: '1:', slot: '', finder: { tpl: 'b/1' }, scoped: false } ] } ) ] } );
	assert.equal( more.inputs.jobs.length, 3 );
	const sweepless = await asked( { sweep: false } );
	assert.equal( sweepless.inputs.sweep, false );
	const opener = await asked( { opener: { state: 'open', keys: { nav: true } } } );
	assert.deepEqual( opener.inputs.opener, { state: 'open', keys: { nav: true } } );
	assert.deepEqual( ( await asked( { url: 'http://127.0.0.1:9999/Home.dc.html#/' } ) ).inputs, base.inputs, 'another port is the same request' );
} );

test( 'without a cache the read runs as before, and a motion sample is asked with its targets and opener', async () => {
	let seen = null;
	await sampleMotionCached( { run: async ( kind, o ) => {
		seen = { kind, inputs: o.inputs };
		return {};
	} }, { url: 'http://127.0.0.1:7001/Home.dc.html', jobs: [ { id: '0:', finder: { tpl: 'a' } } ], open: null, opener: { state: 'open', keys: { nav: true } } } );
	assert.equal( seen.kind, 'motion sample' );
	assert.deepEqual( seen.inputs.opener, { state: 'open', keys: { nav: true } } );
	assert.deepEqual( seen.inputs.jobs, [ { id: '0:', finder: { tpl: 'a' } } ] );
	assert.equal( seen.inputs.url, '/Home.dc.html' );
} );

test( 'the read, sweep and sample widths are declarations the readers use, so the key hashes them (tests/fill-read-reach.test.mjs proves it against the real route)', () => {
	assert.deepEqual( READ_WIDTHS, [ 375, 768, 1440 ] );
	assert.deepEqual( SAMPLE_WIDTHS, [ 375, 768, 1440 ] );
} );

test( 'the wiring: Fill sends every browser read through the saved reads, --rerun-reads reaches it, and a site run passes the flag to each Fill', () => {
	const read = ( ...parts ) => fs.readFileSync( path.join( HERE, '..', ...parts ), 'utf8' );
	const fill = read( 'fill.mjs' );
	assert.match( fill, /const readCache = openReadCache\( \{ dir: readCacheDir\( buildDir, o\.surface \)/ );
	assert.match( fill, /force: !! o\.rerunReads/ );
	assert.match( fill, /rerunReads: argv\.includes\( '--rerun-reads' \)/ );
	for ( const call of [ 'readDraftCached( readCache,', 'sampleMotionCached( readCache,', 'menuShowsBackdropCached( readCache,', 'discoverAppearing( { cache: readCache,', 'partLookModeWrites( { readCache,' ] ) {
		assert.ok( fill.includes( call ), `${ call } is how Fill makes this read` );
	}
	assert.ok( ! /await readDraft\(|await sampleMotion\(|await menuShowsBackdrop\(/.test( fill ), 'no read bypasses the saved reads' );
	assert.match( read( 'part-look.mjs' ), /readParts\( \{ cache: readCache,/ );
	assert.match( read( 'lib', 'fill-part-look-modes.mjs' ), /readCache: o\.readCache \?\? null/ );
	const run = read( 'site-run.mjs' );
	assert.match( run, /const rerunReads = argv\.includes\( '--rerun-reads' \);/ );
	assert.match( run, /\.\.\.\( rerunReads \? \[ '--rerun-reads' \] : \[\] \)/ );
	assert.match( run, /usage: site-run\.mjs[^']*\[--rerun-reads\]/ );
} );

test( 'part-look\'s page read goes through the cache with its own folder and the address it serves that folder at; no browser opens on a reused read', async () => {
	const dir = tmp( 'frc-parts-' );
	put( dir, 'Basket.dc.html', '<p>basket</p>' );
	let asked = null;
	const canned = { reads: { panel: { 375: [ { w: 1 } ] } }, filled: { panel: 'Basket.dc.html' }, stackBelow: {} };
	const got = await readParts( { cache: { run: async ( kind, o ) => {
		asked = { kind, folder: o.folder, origin: o.origin, inputs: o.inputs };
		return canned;
	} }, draftDir: dir, files: [ 'Basket.dc.html' ], spec: { parts: { panel: {} } }, names: [ 'panel' ], pages: {}, config: null, hover: [], states: [], stacks: [] } );
	assert.deepEqual( got, canned, 'the cached read is what readParts returns' );
	assert.equal( asked.kind, 'part-look read' );
	assert.equal( asked.folder, dir );
	assert.match( asked.origin, /^http:\/\/127\.0\.0\.1:\d+$/ );
	assert.deepEqual( asked.inputs.files, [ 'Basket.dc.html' ] );
	assert.deepEqual( asked.inputs.names, [ 'panel' ] );
} );

test( 'MUST FAIL: a read saved before reads were proved to come from a loaded page is read again', async () => {
	const w = world();
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	const [ file ] = saved( w );
	fs.writeFileSync( file, JSON.stringify( { ...JSON.parse( fs.readFileSync( file, 'utf8' ) ), schema: 1 } ) );
	const next = open( w );
	await next.cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2 );
	assert.match( next.lines.join( '\n' ), /read fresh \(no saved read\)/ );
} );

test( 'work folders share one store, kept in the main checkout; a build folder outside the repo keeps its own', () => {
	const main = tmp( 'frc-main-' );
	const linked = tmp( 'frc-linked-' );
	put( main, '.git/worktrees/linked/commondir', '../..\n' );
	put( linked, '.git', `gitdir: ${ path.join( main, '.git', 'worktrees', 'linked' ) }\n` );
	assert.equal( path.resolve( mainCheckout( linked ) ), path.resolve( main ) );
	assert.equal( path.resolve( mainCheckout( main ) ), path.resolve( main ) );
	const shared = sharedReadsDir( linked, '' );
	assert.equal( path.resolve( shared ), path.resolve( main, 'scripts', 'computed-route', '.draft-reads' ) );
	const at = ( repo ) => readCacheDir( path.join( repo, 'sites', 'a-client', 'build' ), 'header', { repo, shared } );
	assert.equal( at( linked ), at( main ) );
	assert.equal( at( linked ), path.join( shared, 'a-client', 'header' ) );
	const outside = tmp( 'frc-outside-' );
	assert.equal( readCacheDir( outside, 'header', { repo: linked, shared } ), path.join( outside, 'qa', 'fill-reads', 'header' ) );
	assert.equal( sharedReadsDir( linked, 'off' ), null );
} );

test( 'two writers on different code keep both reads, and only the newest of a kind stay', async () => {
	const w = world();
	const other = world();
	put( other.route, 'lib/widths.mjs', 'export const WIDTHS = [ 375 ];\n' );
	const read = reader();
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	await open( w, { route: other.route } ).cache.run( 'draft read', { inputs: INPUTS, read } );
	await open( w ).cache.run( 'draft read', { inputs: INPUTS, read } );
	await open( w, { route: other.route } ).cache.run( 'draft read', { inputs: INPUTS, read } );
	assert.equal( read.calls, 2, 'neither writer lost its read to the other' );
	const motion = reader();
	await open( w ).cache.run( 'motion sample', { inputs: INPUTS, read: motion } );
	for ( let i = 0; i < 6; i++ ) {
		await open( w ).cache.run( 'draft read', { inputs: { ...INPUTS, url: `/${ i }` }, read } );
	}
	assert.equal( saved( w ).length, 5, 'four of the draft read, and the other kind' );
	await open( w ).cache.run( 'motion sample', { inputs: INPUTS, read: motion } );
	assert.equal( motion.calls, 1, 'one kind never pushes another out' );
} );
