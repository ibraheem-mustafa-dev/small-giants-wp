// An applier's widths and its two sides are read side by side (lib/apply-read.mjs::byWidth, ::bothSides): every read starts before any of them answers, and the
// facts stay keyed by width whatever order they answer in.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { positionTargets } from '../lib/apply-position.mjs';
import { bothSides, byWidth } from '../lib/apply-read.mjs';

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

// The draft read and the live read of the same things are side by side too (lib/apply-read.mjs::bothSides).
const both = () => {
	const started = [];
	const answer = {};
	return { started, answer, read: ( side ) => new Promise( ( done ) => {
		started.push( side );
		answer[ side ] = done;
	} ) };
};
const turn = () => new Promise( ( r ) => setImmediate( r ) );

test( 'MUST FAIL: the live read starts before the draft read answers, and each answer keeps its place', async () => {
	const { started, answer, read } = both();
	const reads = bothSides( () => read( 'draft' ), () => read( 'live' ) );
	await turn();
	assert.deepEqual( started, [ 'draft', 'live' ] );
	answer.live( 'L' );
	answer.draft( 'D' );
	assert.deepEqual( await reads, [ 'D', 'L' ] );
} );

test( 'MUST FAIL: position matching reads the draft and the live page side by side', async () => {
	const { started, answer, read } = both();
	const added = positionTargets( { surface: { pairs: [] }, saved: {}, recordsIndex: new Map( [ [ 'Root/7', {} ] ] ), readFacts: read } );
	await turn();
	assert.deepEqual( started, [ 'draft', 'live' ] );
	answer.draft( { 'pos~7': { box: { x: 0, y: 0, w: 10, h: 10 } } } );
	answer.live( {} );
	assert.deepEqual( await added, [] );
} );

test( 'the applier\'s main, second and closed-clock reads each go through bothSides', () => {
	const src = fs.readFileSync( new URL( '../apply.mjs', import.meta.url ), 'utf8' );
	for ( const names of [ 'drafts, lives', 'd2, l2', 'draft, live' ] ) {
		assert.match( src, new RegExp( `const \\[ ${ names } \\] = await bothSides\\(` ) );
	}
} );
