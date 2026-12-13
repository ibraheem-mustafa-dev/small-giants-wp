// R181: the drawer stagger is read from the delay expression. Mama's handoff record A-10 states delay_ms "80 + Math.min(index, 10) * 35" and a
// stagger object whose cap_ms (350) caps the index term only; the stagger's cap must be the formula's own total, 80 + 350 = 430.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { staggerOf } from '../lib/fill-motion-stagger.mjs';

const A10 = JSON.parse( readFileSync( new URL( './fixtures/fix-R181/A-10.json', import.meta.url ), 'utf8' ) );

test( 'a record stating both the delay expression and a stagger object takes the expression: the last items wait 430, not 350', () => {
	assert.deepEqual( staggerOf( A10 ), { offset: 80, step: 35, cap: 430 } );
} );

test( 'the object alone: cap_ms caps the step x index term, the base is added on top', () => {
	assert.deepEqual( staggerOf( { ...A10, delay_ms: 0 } ), { offset: 80, step: 35, cap: 430 } );
} );

test( 'the delay expression is the draft\'s own text: where it disagrees with the stagger object, the expression wins', () => {
	assert.deepEqual( staggerOf( { ...A10, stagger: { ms: 99, base_ms: 1, cap_ms: 5 } } ), { offset: 80, step: 35, cap: 430 } );
} );

test( 'negative control: a tween stagger whose base is 0 keeps cap_ms as its total; no cap stays uncapped', () => {
	assert.deepEqual( staggerOf( { delay_ms: 0, stagger: { ms: 70, cap_ms: 490, base_ms: 0 } } ), { offset: 0, step: 70, cap: 490 } );
	assert.deepEqual( staggerOf( { delay_ms: 0, stagger: { ms: 55, base_ms: 140, cap_ms: null } } ), { offset: 140, step: 55 } );
} );
