// Fill reads its widths side by side and shares the width sweep between pages (lib/fill-read.mjs), with the same records as
// one page at a time. MUST FAIL: a read that opens one page after another never has two draft loads waiting at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { inWidthOrder, readDraft, READ_WIDTHS } from '../lib/fill-read.mjs';
import { SWEEP_WIDTHS } from '../lib/fill-values.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const later = ( ms ) => new Promise( ( done ) => setTimeout( done, ms ) );

test( 'what each width logs and records is merged in width order, whichever ends first', async () => {
	const seen = [];
	await inWidthOrder( [ 1, 2, 3 ], async ( w, own ) => {
		await later( 40 - w * 10 );
		own.log( `w${ w }` );
		own.failures.push( w );
	}, ( own ) => seen.push( ...own.lines, ...own.failures ) );
	assert.deepEqual( seen, [ 'w1', 1, 'w2', 2, 'w3', 3 ] );
} );

test( 'the first width in order that threw is thrown, and no later width is merged', async () => {
	const seen = [];
	await assert.rejects( inWidthOrder( [ 1, 2, 3 ], async ( w, own ) => {
		own.log( `w${ w }` );
		await later( 30 - w * 10 );
		if ( w > 1 ) {
			throw new Error( `width ${ w }` );
		}
	}, ( own ) => seen.push( ...own.lines ) ), /width 2/ );
	assert.deepEqual( seen, [ 'w1', 'w2' ] );
} );

test( 'MUST FAIL: the widths and the sweep are read on pages that are open at once, and every width is read', async () => {
	let waiting = 0;
	let peak = 0;
	let loads = 0;
	const server = http.createServer( async ( req, res ) => {
		if ( '/' !== req.url ) {
			res.writeHead( 404 ).end();
			return;
		}
		loads++;
		peak = Math.max( peak, ++waiting );
		await later( 600 );
		waiting--;
		res.writeHead( 200, { 'content-type': 'text/html' } ).end( '<!doctype html><html><head><meta charset="utf-8"><style>.card{display:block;width:50%}</style></head><body><a class="card" href="#">card</a></body></html>' );
	} );
	await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
	try {
		const nodes = skeletonNodes( [ { name: 'sgs/container', draftRef: '.card', attributes: {} } ] );
		const lines = [];
		const read = await readDraft( { url: `http://127.0.0.1:${ server.address().port }/`, nodes, sweep: true, log: ( l ) => lines.push( l ) } );
		assert.ok( peak >= 3, `at most ${ peak } draft loads at once over ${ loads }` );
		assert.deepEqual( lines.filter( ( l ) => /^read \d+px/.test( l ) ).map( ( l ) => Number( l.match( /\d+/ )[ 0 ] ) ), [ 375, 768, 1440, 1024, 1920 ] );
		assert.deepEqual( Object.keys( read.declared ).map( Number ), READ_WIDTHS );
		assert.deepEqual( read.sweep[ '0:' ].width.map( ( x ) => x.width ), SWEEP_WIDTHS );
	} finally {
		server.close();
	}
} );
