// An applier's widths are read side by side (lib/apply-read.mjs::byWidth): every read starts before any of them answers, and the
// facts stay keyed by width whatever order they answer in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { byWidth } from '../lib/apply-read.mjs';

test( 'MUST FAIL: every width\'s read starts before any read answers, and each answer is held under its own width', async () => {
	const started = [];
	const answer = {};
	const reads = byWidth( [ 1440, 768, 375 ], ( w ) => new Promise( ( done ) => {
		started.push( w );
		answer[ w ] = done;
	} ) );
	await new Promise( ( r ) => setImmediate( r ) );
	assert.deepEqual( started, [ 1440, 768, 375 ] );
	[ 375, 1440, 768 ].forEach( ( w ) => answer[ w ]( { at: w } ) );
	assert.deepEqual( await reads, { 375: { at: 375 }, 768: { at: 768 }, 1440: { at: 1440 } } );
} );

test( 'a read that fails fails the whole read', async () => {
	await assert.rejects( byWidth( [ 1440, 768 ], async ( w ) => {
		if ( 768 === w ) {
			throw new Error( 'no page' );
		}
		return w;
	} ), /no page/ );
} );
