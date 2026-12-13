// lib/fill-width-ladder.mjs::widthSpans: a fluid value (it differs at every 16px sweep step) is cut at the tier boundary the pair sits
// across, a value that changes once is cut at that step. Run: node tools/run-tests.mjs tests/fill-width-ladder-fluid.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthSpans } from '../lib/fill-width-ladder.mjs';

const steps = ( from, to, f ) => Array.from( { length: Math.floor( ( to - from ) / 16 ) + 1 }, ( _, i ) => ( { width: from + i * 16, value: f( from + i * 16 ) } ) );
const cuts = ( o ) => widthSpans( o ).ranges.map( ( r ) => r.range[ 0 ] ).slice( 1 );

test( 'a value that differs at every step, then jumps, is cut at 768 from a phone width', () => {
	const series = [ ...steps( 320, 752, ( w ) => `${ w - 16 }px` ), ...steps( 768, 1440, () => '480px' ) ];
	assert.deepEqual( cuts( { widths: [ 375, 768, 1440 ], values: { 375: '359px', 768: '480px', 1440: '480px' }, series } ), [ 768 ] );
} );

test( 'a fluid run between two wider reads is cut at 1024', () => {
	const series = [ ...steps( 704, 1008, ( w ) => `${ w }px` ), ...steps( 1024, 1440, () => '900px' ) ];
	assert.deepEqual( cuts( { widths: [ 768, 1440 ], values: { 768: '768px', 1440: '900px' }, series } ), [ 1024 ] );
} );

test( 'a value that changes once at an off-breakpoint step is cut at that step', () => {
	const series = [ ...steps( 320, 592, () => '10px' ), ...steps( 608, 1440, () => '20px' ) ];
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '10px', 1440: '20px' }, series } ), [ 608 ] );
} );

test( 'a change within a run of fewer than three steps is cut at its first step', () => {
	const series = [ { width: 368, value: '10px' }, { width: 384, value: '20px' }, { width: 400, value: '30px' } ];
	assert.deepEqual( cuts( { widths: [ 375, 400 ], values: { 375: '10px', 400: '30px' }, series } ), [ 384 ] );
} );

test( 'a value that changes at two steps and then holds is cut at its first change', () => {
	const series = [ ...steps( 320, 400, () => '10px' ), ...steps( 416, 432, ( w ) => `${ w }px` ), ...steps( 448, 1440, () => '432px' ) ];
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '10px', 1440: '432px' }, series } ), [ 416 ] );
} );

test( 'a real breakpoint at 608 followed by fluid growth is cut at 608, the first change after the flat stretch', () => {
	const series = [ ...steps( 320, 592, () => '10px' ), ...steps( 608, 1440, ( w ) => `${ w }px` ) ];
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '10px', 1440: '1440px' }, series } ), [ 608 ] );
} );

test( 'a fluid width that becomes fixed at 640 is cut at 640, where the fluid run ends, not at the tier boundary', () => {
	const series = [ ...steps( 320, 624, ( w ) => `${ w }px` ), ...steps( 640, 1440, () => '640px' ) ];
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '375px', 1440: '640px' }, series } ), [ 640 ] );
} );

test( 'a single jump at 704 is still cut at 704, and a fluid run that never ends before the upper width takes the tier boundary', () => {
	const jump = [ ...steps( 320, 688, () => '10px' ), ...steps( 704, 1440, () => '20px' ) ];
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '10px', 1440: '20px' }, series: jump } ), [ 704 ] );
	const endless = steps( 320, 1440, ( w ) => `${ w }px` );
	assert.deepEqual( cuts( { widths: [ 375, 1440 ], values: { 375: '375px', 1440: '1440px' }, series: endless } ), [ 768 ] );
} );
