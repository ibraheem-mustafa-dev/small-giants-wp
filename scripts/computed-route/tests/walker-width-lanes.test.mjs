// How the parity walker goes through its widths (scripts/parity/lib/width-lanes.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLanes } from '../../parity/lib/width-lanes.mjs';

const WIDTHS = [ 1440, 768, 375 ];
// A walk that takes longest at the first width, with the most walks seen running at once.
const counter = () => {
	const seen = { now: 0, most: 0, ended: [] };
	seen.walk = async ( width ) => {
		seen.most = Math.max( seen.most, ++seen.now );
		await new Promise( ( done ) => setTimeout( done, width / 20 ) );
		seen.now--;
		seen.ended.push( width );
		return `w${ width }`;
	};
	return seen;
};

test( 'MUST FAIL: a local site is walked at every width at once, and the results keep the width order', async () => {
	for ( const origin of [ 'http://localhost:8142', 'http://127.0.0.1:9000' ] ) {
		const seen = counter();
		assert.deepEqual( await widthLanes( WIDTHS, origin, seen.walk ), [ 'w1440', 'w768', 'w375' ] );
		assert.equal( seen.most, 3, origin );
	}
} );

test( 'MUST FAIL: a hosted site is walked one width after another', async () => {
	for ( const origin of [ 'https://example.com', 'https://localhost.example.com' ] ) {
		const seen = counter();
		assert.deepEqual( await widthLanes( WIDTHS, origin, seen.walk ), [ 'w1440', 'w768', 'w375' ] );
		assert.equal( seen.most, 1, origin );
	}
} );

test( 'MUST FAIL: a width that fails fails the walk, after the other widths have ended', async () => {
	const seen = counter();
	await assert.rejects( widthLanes( WIDTHS, 'http://localhost:1', async ( w ) => {
		if ( 375 === w ) {
			throw new Error( 'no page' );
		}
		return seen.walk( w );
	} ), /no page/ );
	assert.deepEqual( seen.ended, [ 768, 1440 ] );
} );
