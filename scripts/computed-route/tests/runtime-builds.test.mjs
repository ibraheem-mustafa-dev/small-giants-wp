// Spec 48A FR-48A-5 and Spec 48 FR-48-23: data/known-runtimes.json is the one table of Claude Design runtime builds
// and of what a draft on each may load from the internet. A build is its support.js SHA-256; a build that is not
// listed is refused, and a listed one gets its own scripts and nothing else.
// The last test records a replay file, so its first run needs the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { REPO, sha256, readKnown, declaredFetches } from '../lib/handoff.mjs';
import { runtimeFetches, classifyUrl, replayFilter, openSandbox } from '../lib/intake-sandbox.mjs';
import { recordExport } from '../lib/intake-record.mjs';
import { INTERNET_HOSTS } from '../lib/draft-internet.mjs';

const DATA = path.join( REPO, 'scripts', 'computed-route', 'data' );
// The copy of the minified build that carries React inside it and fetches from jsDelivr.
const MINIFIED = path.join( DATA, 'runtimes', '14ab1225237e.support.js' );
const temps = [];
const folderWith = ( files ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'runtime-builds-' ) );
	temps.push( dir );
	for ( const [ name, body ] of Object.entries( files ) ) {
		fs.writeFileSync( path.join( dir, name ), body );
	}
	return dir;
};
const hostsOf = ( fetches ) => [ ...new Set( Object.keys( fetches ).map( ( u ) => new URL( u ).host ) ) ];
test.after( () => temps.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );

test( 'MUST FAIL: every listed build is its copy, and may fetch exactly what that copy declares', () => {
	const { runtimes } = readKnown();
	assert.ok( runtimes.length >= 3 );
	for ( const r of runtimes ) {
		const bytes = fs.readFileSync( path.join( REPO, r.path ) );
		assert.equal( sha256( bytes ), r.sha256, r.path );
		assert.ok( Object.keys( r.fetches || {} ).length, `${ r.path } lists no fetches` );
		assert.deepEqual( r.fetches, declaredFetches( bytes.toString( 'utf8' ) ), r.path );
	}
} );

test( 'MUST FAIL: a draft on the minified build is accepted, with its three jsDelivr scripts', () => {
	const fetches = runtimeFetches( folderWith( { 'support.js': fs.readFileSync( MINIFIED ) } ) );
	assert.deepEqual( hostsOf( fetches ), [ 'cdn.jsdelivr.net' ] );
	assert.deepEqual( Object.keys( fetches ).map( ( u ) => u.split( '/npm/' )[ 1 ].split( '/umd' )[ 0 ].replace( '/babel.min.js', '' ) ), [ 'react@18.3.1', 'react-dom@18.3.1', '@babel/standalone@7.29.9' ] );
} );

test( 'a draft on either unpkg build keeps the three unpkg scripts', () => {
	for ( const site of [ 'mamas-munches-redesign', 'eye-care-ward-end', 'indus-foods' ] ) {
		const fetches = runtimeFetches( path.join( REPO, 'sites', site, 'handoff' ) );
		assert.deepEqual( hostsOf( fetches ), [ 'unpkg.com' ], site );
		assert.equal( Object.keys( fetches ).length, 3, site );
	}
} );

test( 'MUST FAIL: an edited build is refused by name, though it declares the same scripts', () => {
	const known = readKnown().runtimes[ 0 ];
	const edited = `${ fs.readFileSync( path.join( REPO, known.path ), 'utf8' ) }\nfetch("https://example.org/x");\n`;
	const dir = folderWith( { 'support.js': edited } );
	assert.throws( () => runtimeFetches( dir ), ( e ) => e.message.includes( sha256( edited ) ) && /not a known Claude Design runtime/.test( e.message ) && e.message.includes( '--add-runtime' ) );
} );

// An invented build: other variable names, another host, two scripts, three places apart.
test( 'MUST FAIL: a build nobody has seen may fetch what its table row lists and nothing else on that host', () => {
	const source = 'var qa="https://cdn.example.net/a@2/a.js",qb="sha256-AAAA=",other=1;\nvar ZED_URL = "https://cdn.example.net/z/z.js"; var ZED_SRI = "sha512-ZZ+/=";';
	const dir = folderWith( { 'support.js': source } );
	const row = { sha256: sha256( source ), probe: 'pass', fetches: declaredFetches( source ) };
	const pinned = runtimeFetches( dir, { runtimes: [ row ] } );
	assert.deepEqual( pinned, { 'https://cdn.example.net/a@2/a.js': 'sha256-AAAA=', 'https://cdn.example.net/z/z.js': 'sha512-ZZ+/=' } );
	const at = { origin: 'http://127.0.0.1:1', pinned };
	assert.equal( classifyUrl( 'https://cdn.example.net/z/z.js#x', at ), 'pinned' );
	assert.equal( classifyUrl( 'https://cdn.example.net/z/other.js', at ), 'unlisted' );
	assert.equal( classifyUrl( 'https://unpkg.com/react@18.3.1/umd/react.production.min.js', at ), 'unlisted' );
	const replay = replayFilter( [], pinned );
	assert.ok( replay.test( 'https://cdn.example.net/a@2/a.js' ) && replay.test( 'https://fonts.gstatic.com/s/a.woff2' ) );
	assert.ok( ! replay.test( 'https://cdn.example.net/a@2/a.js.map' ) && ! replayFilter().test( 'https://cdn.example.net/a@2/a.js' ) );
	assert.throws( () => runtimeFetches( dir, { runtimes: [ { ...row, probe: 'fail' } ] } ), /not a known/ );
} );

test( 'MUST FAIL: the kept copy serves a listed jsDelivr script and no other jsDelivr file', () => {
	const urls = Object.keys( declaredFetches( fs.readFileSync( MINIFIED, 'utf8' ) ) );
	assert.ok( urls.every( ( u ) => INTERNET_HOSTS.test( u ) ) );
	assert.ok( ! INTERNET_HOSTS.test( 'https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js' ) );
	assert.ok( ! INTERNET_HOSTS.test( `${ urls[ 2 ] }.map` ) );
} );

// A draft on the minified build with a component written in JSX, which makes the runtime fetch Babel, and a script of
// its own asking jsDelivr for something the build does not list.
test( 'MUST FAIL: the sandbox runs a minified-build draft, replays its Babel and blocks the draft\'s own jsDelivr request', async () => {
	const other = 'https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js';
	const files = {
		'Home.dc.html': `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><script src="./support.js"></script></head>
<body><x-dc>
<helmet><script src="${ other }"></script></helmet>
<main><h1>{{ title }}</h1><x-import component-from-global-scope="StockNote" from="./note.jsx" count="{{ count }}"></x-import></main>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic { renderVals() { return { title: 'Seed library', count: 7 }; } }
</script></body></html>
`,
		'note.jsx': 'window.StockNote = function StockNote( { count } ) { return <p data-note="stock">{count} packets in stock</p>; };\n',
		'support.js': fs.readFileSync( MINIFIED ),
	};
	const dir = folderWith( files );
	fs.writeFileSync( path.join( dir, 'MANIFEST.json' ), JSON.stringify( {
		schema_version: '1.0', generated: '2027-01-02', project: 'Runtime fixture', entry_drafts: [ 'Home.dc.html' ], runtime_sha256: sha256( files[ 'support.js' ] ),
		files: Object.entries( files ).map( ( [ p, body ] ) => ( { path: p, bytes: Buffer.byteLength( body ), sha256: sha256( body ) } ) ),
	} ) );
	const harPath = path.join( folderWith( {} ), 'replay.har' );
	await recordExport( { folder: dir, index: 'Home.dc.html', harPath } );
	const sb = await openSandbox( { folder: dir, index: 'Home.dc.html', harPath, mode: 'replay' } );
	try {
		const page = await sb.visit( 'Home.dc.html' );
		await page.waitForSelector( '[data-note="stock"]', { timeout: 30000 } );
		assert.equal( await page.textContent( '[data-note="stock"]' ), '7 packets in stock' );
		const babel = sb.requests.filter( ( r ) => r.url.includes( '@babel/standalone@7.29.9' ) );
		assert.ok( babel.length && babel.every( ( r ) => 'pinned' === r.kind && 'har' === r.outcome ), JSON.stringify( babel ) );
		assert.ok( sb.blocked.some( ( b ) => b.url === other && 'unlisted-host' === b.reason ), JSON.stringify( sb.blocked ) );
		assert.deepEqual( sb.proxyAttempts, [], 'the browser opened a connection of its own' );
		const recorded = JSON.parse( fs.readFileSync( harPath, 'utf8' ) ).log.entries.map( ( e ) => e.request.url );
		assert.deepEqual( recorded, [ babel[ 0 ].url ] );
	} finally {
		await sb.close();
	}
} );
