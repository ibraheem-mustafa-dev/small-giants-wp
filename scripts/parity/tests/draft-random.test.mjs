// draft-live-walk.mjs: the draft side's pages get the fixed random number the apply stage reads the draft with, so two
// walks of a draft that places things at random agree; the live side keeps its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const PAGE = '<!doctype html><main><p>x</p></main><script>document.querySelector("p").textContent = "number " + Math.random();</script>';

test( 'MUST FAIL: the draft reads 0.5 and the live side a number of its own', async () => {
	const server = http.createServer( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( PAGE ) );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'draft-random-' ) );
	try {
		fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'random', widths: [ 1440 ], links: false, draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' }, states: [ { name: 'default' } ], pairs: [ { name: 'words', draft: 'p', live: 'p' } ] };` );
		const log = [];
		await new Promise( ( done ) => {
			const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--lean', '--out', path.join( dir, 'out' ) ], { env: { ...process.env, SGS_LIVE_ORIGIN: '' } } );
			child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
			child.on( 'close', done );
		} );
		const report = JSON.parse( fs.readFileSync( path.join( dir, 'out', 'report.json' ), 'utf8' ) );
		const words = report.runs[ 0 ].pairs.words;
		assert.equal( words.draft.text, 'number 0.5', log.join( '' ) );
		assert.notEqual( words.live.text, 'number 0.5' );
	} finally {
		server.closeAllConnections();
		server.close();
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
