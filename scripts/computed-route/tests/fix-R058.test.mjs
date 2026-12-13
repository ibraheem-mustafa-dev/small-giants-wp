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
