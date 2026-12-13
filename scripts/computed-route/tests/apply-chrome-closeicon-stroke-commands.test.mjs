// R058: apply-chrome-closeicon.mjs::strokeLengthPerUnit reads the block's own lucide plus and x glyphs, which are stored as relative h/v and m commands
// (the accordion's typed-glyph size = the draft glyph's ink length / the stroke length per unit of the block's glyph).
import test from 'node:test';
import assert from 'node:assert/strict';
import { strokeLengthPerUnit } from '../lib/apply-chrome-closeicon.mjs';

const lucide = ( paths ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ paths }</svg>`;

test( 'R058: the lucide plus (M5 12h14 and M12 5v14) has a stroke length per unit: 14 + a 2 round cap = 16 of 24', () => {
	const got = strokeLengthPerUnit( lucide( '<path d="M5 12h14"/><path d="M12 5v14"/>' ) );
	assert.ok( null !== got, 'expected 16/24, got null (strokes() rejects the relative h and v commands)' );
	assert.ok( Math.abs( got - 16 / 24 ) < 1e-9, `expected ${ 16 / 24 }, got ${ got }` );
} );

test( 'R058: the lucide x ("m6 6 12 12" and "M18 6 6 18") has a stroke length per unit: the diagonal 16.97 + a 2 round cap over 24', () => {
	const got = strokeLengthPerUnit( lucide( '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' ) );
	assert.ok( null !== got, 'expected (hypot(12,12) + 2) / 24, got null (strokes() rejects the relative m command)' );
	assert.ok( Math.abs( got - ( Math.hypot( 12, 12 ) + 2 ) / 24 ) < 1e-9, `expected ${ ( Math.hypot( 12, 12 ) + 2 ) / 24 }, got ${ got }` );
} );

// Widened: relative and absolute commands read the same strokes; anything else, or a path with no start, is not a straight stroke.
const near = ( a, b ) => Math.abs( a - b ) < 1e-9;
const per = ( d, extra = '' ) => strokeLengthPerUnit( lucide( `<path d="${ d }"/>${ extra }` ) );

test( 'absolute H and V read the same plus as the relative h and v', () => {
	assert.ok( near( per( 'M5 12H19', '<path d="M12 5V19"/>' ), 16 / 24 ) );
	assert.ok( near( per( 'M5 12h14', '<path d="M12 5v14"/>' ), per( 'M5 12H19', '<path d="M12 5V19"/>' ) ) );
} );

test( 'a relative l and implicit line after a relative m give the x\'s diagonal; the lucide x read as one path', () => {
	const diag = ( Math.hypot( 12, 12 ) + 2 ) / 24;
	assert.ok( near( per( 'm6 6 l12 12' ), diag ) );
	assert.ok( near( per( 'm6 6 12 12' ), diag ) );
	assert.ok( near( per( 'M18 6 6 18' ), diag ) );
} );

test( 'a longer stroke wins: a 3 4 5 diagonal beats the unit horizontal', () => {
	assert.ok( near( per( 'M0 0h1 l3 4' ), ( 5 + 2 ) / 24 ) );
} );

test( 'control: the old absolute M and L path still reads', () => {
	assert.ok( near( per( 'M5 12 L19 12' ), 16 / 24 ) );
} );

test( 'control: a curve, an arc or a closed shape\'s other commands are not straight strokes', () => {
	assert.equal( per( 'M5 12c1 1 2 2 3 3' ), null );
	assert.equal( per( 'M5 12a2 2 0 0 1 4 0' ), null );
} );

test( 'control: a path that starts with a relative line or h has no current point', () => {
	assert.equal( per( 'h14' ), null );
	assert.equal( per( 'l3 4' ), null );
} );

test( 'control: a malformed number or a lone move reads as nothing', () => {
	assert.equal( per( 'M5 12h' ), null );
	assert.equal( per( 'M5' ), null );
} );

test( 'control: Z closes without a stroke of its own', () => {
	assert.ok( near( per( 'M0 0h10z' ), 12 / 24 ) );
} );
