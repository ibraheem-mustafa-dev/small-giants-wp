// A width the config calls not applicable (`notApplicable: { 375: why }`, written by Fill where no visitor to the draft can open the surface) is
// one run naming the reason with no pair: neither side is opened there, and the report says why (GAP-CHECKLIST.md section 42).
// One headless walk of a small page.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

const WALKER = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'draft-live-walk.mjs' );
let dir;
let server;
let report;
let said;
const opened = new Set(); // the widths the page was opened at
before( async () => {
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'w23-' ) );
	server = http.createServer( ( q, s ) => ( opened.add( q.url.split( '/at-' )[ 1 ] ), s ).setHeader( 'content-type', 'text/html' ).end( '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><main><h1>Now</h1><a href="/x">Go</a></main><script>fetch( "/at-" + innerWidth )</script></body></html>' ) );
	await new Promise( ( r ) => server.listen( 0, r ) );
	const url = `http://127.0.0.1:${ server.address().port }/`;
	const live = url.replace( '127.0.0.1', 'localhost' );
	fs.writeFileSync( path.join( dir, 'w23.mjs' ), `export default { name: 'w23', header: false, links: { Gone: '/gone/' }, draft: { url: '${ url }' }, live: { url: '${ live }' }, states: [ { name: 'open' } ], notApplicable: { 375: 'no control there' }, pairs: [ { name: 'title', draft: 'main h1', live: 'main h1', box: [], structure: false } ] };\n` );
	const r = await promisify( execFile )( process.execPath, [ WALKER, path.join( dir, 'w23.mjs' ), '--headless', '--no-review', '--widths', '800,375', '--out', path.join( dir, 'out' ) ], { encoding: 'utf8', timeout: 170000, maxBuffer: 64 * 1024 * 1024 } ).catch( ( e ) => e );
	said = `${ r.stdout }\n${ r.stderr }`;
	report = JSON.parse( fs.readFileSync( path.join( dir, 'out', 'report.json' ), 'utf8' ) );
} );
after( () => {
	server.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a width not applicable is one run with its reason and no pair; the other width is walked', () => {
	const at = ( w ) => report.runs.filter( ( r ) => w === r.width );
	assert.deepEqual( at( 375 ), [ { state: 'open', width: 375, shot: null, pairs: {}, notApplicable: 'no control there' } ], said );
	assert.ok( at( 800 ).length && at( 800 )[ 0 ].pairs.title && ! at( 800 )[ 0 ].notApplicable );
	assert.ok( at( 800 ).at( -1 ).pairs[ '(links)' ].diffs.some( ( d ) => 'table "Gone"' === d.key ), 'a promised link no page shows is put on a run that was read' );
	assert.match( said, /w23 375px: not applicable: no control there/ );
	assert.deepEqual( [ opened.has( '800' ), opened.has( '375' ) ], [ true, false ], 'neither side is opened at that width' );
	const md = fs.readFileSync( path.join( dir, 'out', 'report.md' ), 'utf8' );
	assert.match( md, /## open @ 375 {2}\(null\)\n\nNot applicable: no control there\./ );
} );
