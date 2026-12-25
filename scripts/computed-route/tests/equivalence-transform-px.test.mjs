// lib/css-equivalence/values.mjs::sameCanonical: a transform that moves two pixels is not "no move", and a sub-pixel
// difference in the computed matrix is the same move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sameCanonical } from '../lib/css-equivalence/values.mjs';

test( 'MUST FAIL: a two pixel move is not no move', () => {
	assert.equal( sameCanonical( 'transform', 'matrix(1, 0, 0, 1, 0, -2)', 'none' ), false );
	assert.equal( sameCanonical( 'transform', 'translate(-2px, -2px)', 'matrix(1, 0, 0, 1, 0, 0)' ), false );
} );

test( 'negative control: sub-pixel rounding is the same move', () => {
	assert.equal( sameCanonical( 'transform', 'matrix(1.04, 0, 0, 1.04, 0, -2.08)', 'matrix(1.04, 0, 0, 1.04, 0, -2)' ), true );
	assert.equal( sameCanonical( 'transform', 'matrix(1, 0, 0, 1, 0, -0.3)', 'none' ), true );
} );
