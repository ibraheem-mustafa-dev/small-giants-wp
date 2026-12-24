// draft-live-walk.mjs walkSide `pass`: the inner parts of a ref-traced walk are hovered on a page of their own while another
// reads everything else (lib/parts.mjs::withParts), and the report is the one a walk on one page writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { withParts } from '../lib/parts.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const page = ( colour ) => `<!doctype html><style>a:hover{color:${ colour }}</style><main><nav><a href="#a">About</a> <a href="#b">Shop</a></nav><button class="more" onclick="document.querySelector('nav').insertAdjacentHTML('beforeend','<a href=&quot;#c&quot;>More</a>')">Open</button></main>`;

test( 'MUST FAIL: the report with the parts on their own page is the report of one page, its part rows included', async () => {
	const server = http.createServer( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( page( req.url.startsWith( '/draft' ) ? '#c00' : '#00c' ) ) );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const origin = `http://127.0.0.1:${ server.address().port }`;
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'parts-page-' ) );
	try {
		const click = `async ( h ) => h.click( '.more' )`;
		fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'split', widths: [ 1440, 375 ], links: false, refPrefix: 'sgs-ref-', draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' },
			states: [ { name: 'default' }, { name: 'opened', from: 'previous', draft: ${ click }, live: ${ click } } ], pairs: [ { name: 'nav', draft: 'nav', live: 'nav' }, { name: 'main', draft: 'main', live: 'main', states: [ 'opened' ] } ] };` );
		const walk = async ( name, env ) => {
			const out = path.join( dir, name );
			const log = [];
			await new Promise( ( done ) => {
				const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--out', out ], { env: { ...process.env, SGS_LIVE_ORIGIN: '', ...env } } );
				child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
				child.stdout.on( 'data', ( d ) => log.push( String( d ) ) );
				child.on( 'close', done );
			} );
			assert.ok( fs.existsSync( path.join( out, 'report.json' ) ), log.join( '' ) );
			const report = JSON.parse( fs.readFileSync( path.join( out, 'report.json' ), 'utf8' ) );
			return report.runs.map( ( r ) => ( { width: r.width, state: r.state, pairs: Object.fromEntries( Object.entries( r.pairs ).map( ( [ k, v ] ) => [ k, { diffs: v.diffs, draft: v.draft?.parts, live: v.live?.parts } ] ) ) } ) );
		};
		const one = await walk( 'one', { SGS_WALK_SPLIT: '0' } );
		// Two lanes: the parts always take a page of their own, whatever the memory free.
		const two = await walk( 'two', { SGS_WALK_LANES: '2' } );
		const rows = two.filter( ( r ) => 1440 === r.width && 'opened' === r.state ).flatMap( ( r ) => r.pairs.nav.diffs.filter( ( d ) => 'part' === d.kind ).map( ( d ) => d.key ) );
		assert.ok( rows.includes( 'more hover:color' ), JSON.stringify( rows ) );
		assert.deepEqual( two, one );
	} finally {
		server.closeAllConnections();
		server.close();
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

test( 'MUST FAIL: a pair the parts page did not reach fails the walk', () => {
	const rest = { states: { default: { snap: { nav: {} } } }, errors: [] };
	assert.throws( () => withParts( rest, { states: { default: { snap: { nav: { missing: true } } } }, errors: [] }, 'x' ), /did not reach nav in state default/ );
	assert.throws( () => withParts( rest, { states: {}, errors: [] }, 'x' ), /did not reach nav/ );
} );
