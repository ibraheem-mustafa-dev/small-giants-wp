// draft-live-walk.mjs with no lane count set takes its extra pages from the shared pool (lib/page-pool.mjs): a state each,
// the draft and the live side at once. The report is the one a walk of one page per side, in turn, writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const page = ( colour ) => `<!doctype html><style>a:hover{color:${ colour }}nav{background:${ colour }}</style><main><nav><a href="#a">About</a></nav><button class="more" onclick="document.querySelector('nav').insertAdjacentHTML('beforeend','<a href=&quot;#c&quot;>More</a>')">Open</button></main>`;

test( 'MUST FAIL: the report of a walk with pages from the pool is the report of one page per side, in turn', async () => {
	const server = http.createServer( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( page( req.url.startsWith( '/draft' ) ? '#c00' : '#00c' ) ) );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'page-pool-walk-' ) );
	try {
		const click = `async ( h ) => h.click( '.more' )`;
		fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'pooled', widths: [ 1440 ], links: false, entrances: false, draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' },
			states: [ { name: 'default' }, { name: 'opened', from: 'rest', draft: ${ click }, live: ${ click } } ], pairs: [ { name: 'nav', draft: 'nav', live: 'nav' }, { name: 'main', draft: 'main', live: 'main', states: [ 'opened' ] } ] };` );
		const walk = async ( name, lanes ) => {
			const out = path.join( dir, name );
			const log = [];
			const env = { ...process.env, SGS_LIVE_ORIGIN: '', SGS_WALK_LANES: lanes };
			lanes || delete env.SGS_WALK_LANES;
			await new Promise( ( done ) => {
				const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--out', out ], { env } );
				child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
				child.stdout.on( 'data', ( d ) => log.push( String( d ) ) );
				child.on( 'close', done );
			} );
			assert.ok( fs.existsSync( path.join( out, 'report.json' ) ), log.join( '' ) );
			const report = JSON.parse( fs.readFileSync( path.join( out, 'report.json' ), 'utf8' ) );
			delete report.when;
			return report;
		};
		const turn = await walk( 'turn', '1' );
		assert.ok( turn.runs.some( ( r ) => r.pairs.nav?.diffs.length ), 'the planted colour difference is reported' );
		assert.deepEqual( await walk( 'pooled', '' ), turn );
	} finally {
		server.closeAllConnections();
		server.close();
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
