// draft-live-walk.mjs refuses a walk whose block-by-block pairs match nothing in the draft (lib/draft-guard.mjs): at the
// file's own address the draft runtime names the root component after the file, and every such pair reads as missing.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
// What the draft runtime stamps: a root host named after its component, and each element's own number.
const PAGE = ( name ) => `<!doctype html><div class="sc-host" data-sc-name="${ name }"><p data-dc-tpl="2">Words</p></div>`;

let server;
let origin;
let dir;
// '/late/' answers its first request with a page that mounts nothing, as a load under a full machine did.
let late = 0;
const answer = ( url ) => {
	if ( url.startsWith( '/never/' ) || ( url.startsWith( '/late/' ) && ! late++ ) ) {
		return '<!doctype html><p>Not mounted</p>';
	}
	return PAGE( url.startsWith( '/Home' ) ? 'Home' : 'Root' );
};
before( async () => {
	server = http.createServer( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( answer( req.url ) ) );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'draft-blocks-' ) );
} );
after( () => {
	server.closeAllConnections();
	server.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

const walk = async ( name, address, tpl ) => {
	const config = path.join( dir, `${ name }.mjs` );
	fs.writeFileSync( config, `export default { name: '${ name }', widths: [ 1440 ], links: false, draft: { url: '${ origin }${ address }' }, live: { url: '${ origin }/live' }, states: [ { name: 'default' } ], pairs: [ { name: 'words', draft: { tpl: '${ tpl }' }, live: 'p' } ] };` );
	const out = path.join( dir, `out-${ name }` );
	const log = [];
	await new Promise( ( done ) => {
		const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), config, '--headless', '--no-review', '--lean', '--out', out ], { env: { ...process.env, SGS_LIVE_ORIGIN: '' } } );
		child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
		child.on( 'close', done );
	} );
	return { log: log.join( '' ), reported: fs.existsSync( path.join( out, 'report.json' ) ) };
};

test( 'a draft served with its index file at the root is walked', async () => {
	const run = await walk( 'served', '/', 'Root/2#0' );
	assert.ok( run.reported, run.log );
} );

test( 'MUST FAIL: a draft walked at its file\'s own address is refused', async () => {
	const run = await walk( 'by-file', '/Home.dc.html', 'Root/2#0' );
	assert.match( run.log, /blocks of Root and the page mounts Home: the draft is not served as the site run serves it/ );
	assert.equal( run.reported, false );
} );

test( 'MUST FAIL: a walk that finds none of its blocks is refused', async () => {
	const run = await walk( 'none', '/', 'Root/9#0' );
	assert.match( run.log, /none of the 1 block-by-block draft elements/ );
	assert.equal( run.reported, false );
} );

test( 'a draft page that mounted nothing is loaded again on a fresh page, not refused as wrongly served', async () => {
	const run = await walk( 'late', '/late/', 'Root/2#0' );
	assert.match( run.log, /mounts no component[^\n]*; walking from state default on a fresh page/ );
	assert.ok( run.reported, run.log );
} );

test( 'MUST FAIL: a draft page that mounts nothing twice refuses the walk', async () => {
	const run = await walk( 'never', '/never/', 'Root/2#0' );
	assert.match( run.log, /walking from state default on a fresh page/ );
	assert.match( run.log, /DraftLoadError[\s\S]*mounts no component|mounts no component[\s\S]*name: 'DraftLoadError'/ );
	assert.equal( run.reported, false );
} );
