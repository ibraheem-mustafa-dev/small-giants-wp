// a three-frame Element.animate call (the hero sticker float: translate 0 0, 0 -10px, 0 0) loses its middle
// frame in lib/apply-motion-calls.mjs::propertiesOf (only from = first and to = last survive: 0 0 to 0 0, so travel 0). The record
// must carry all frames as `keyframes` in the {offset, value} form lib/motion-channels.mjs::keyframeStops reads.
// Run: node tools/run-tests.mjs tests/fix-R185.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { elementMotion } from '../lib/fill-motion-element.mjs';
import { callRecord, propertiesOf } from '../lib/apply-motion-calls.mjs';
import { keyframeStops } from '../lib/motion-channels.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { validateMotionWrite } from '../lib/motion-validate.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [] } ) ) );
const ctxOf = ( records ) => ( { css: [], records, template: null, types: {}, tokens: {}, palette: [] } );
// The hero sticker float (Mama's draft): translate 0 0, 0 -10px, 0 0.
const call = { frames: [ { translate: '0 0' }, { translate: '0 -10px' }, { translate: '0 0' } ], options: { duration: 1600, iterations: null, direction: 'alternate', easing: 'ease-in-out' } };
// The order-confirmation tick pop (Eye Care's draft): scale 0.6, 1.128 at 70%, 1, each step eased with `ease`.
const POP = { frames: [ { opacity: 0, transform: 'scale(0.6)', easing: 'ease' }, { opacity: 1, transform: 'scale(1.128)', offset: 0.7, easing: 'ease' }, { opacity: 1, transform: 'scale(1)' } ], options: { duration: 600, easing: 'ease', fill: 'both' } };

test( 'a three-frame call keeps all three frames so keyframeStops sees the 0 -10px peak at the middle', () => {
	const rec = callRecord( call, { type: 'load' }, 'W-1' );
	const stops = keyframeStops( rec.properties );
	assert.ok( stops, `expected keyframeStops to read ${ call.frames.length } stops from the record, got ${ JSON.stringify( rec.properties ) }` );
	assert.deepEqual( stops.stops.map( ( s ) => [ s.offset, s.channels ] ), [ [ 0, { translateY: 0, translateX: 0 } ], [ 50, { translateY: -10, translateX: 0 } ], [ 100, { translateY: 0, translateX: 0 } ] ] );
} );

test( 'a frame carries its own offset where it states one, else its even place in the call', () => {
	const p = propertiesOf( POP.frames ).find( ( x ) => 'transform' === x.property );
	assert.deepEqual( p.keyframes.map( ( k ) => [ k.offset, k.value ] ), [ [ 0, 'scale(0.6)' ], [ 0.7, 'scale(1.128)' ], [ 1, 'scale(1)' ] ] );
} );

test( 'a frame\'s own curve is kept on that frame; a frame with none (or linear) carries none', () => {
	const p = propertiesOf( [ { opacity: 0, easing: 'ease-in' }, { opacity: 0.5, easing: 'linear' }, { opacity: 1 } ] )[ 0 ];
	assert.deepEqual( p.keyframes.map( ( k ) => k.easing ), [ 'ease-in', undefined, undefined ] );
} );

test( 'a property only some frames set keeps those frames at their places in the call', () => {
	const p = propertiesOf( [ { opacity: 0 }, { opacity: 1, transform: 'scale(2)' }, { opacity: 1, transform: 'scale(1)' } ] ).find( ( x ) => 'transform' === x.property );
	assert.deepEqual( p.keyframes.map( ( k ) => k.offset ), [ 0.5, 1 ] );
} );

test( 'the entrance a three-frame call makes holds the middle frame (the pop\'s 1.128 peak at 70)', () => {
	const rec = callRecord( POP, { type: 'load' }, 'W-2' );
	const kf = elementMotion( [ rec ], { mdb, ctx: ctxOf( [ rec ] ), sampled: null } ).element.entrance?.base?.values?.keyframes;
	assert.deepEqual( kf?.map( ( f ) => [ f.offset, f.scale ] ), [ [ 0, 0.6 ], [ 70, 1.128 ], [ 100, 1 ] ], `entrance keyframes: ${ JSON.stringify( kf ) }` );
} );

test( 'a two-frame call keeps from and to and carries no keyframes list', () => {
	const p = propertiesOf( [ { opacity: 0 }, { opacity: 1 } ] );
	assert.deepEqual( [ p[ 0 ].from, p[ 0 ].to, p[ 0 ].keyframes ], [ 0, 1, undefined ] );
} );

test( 'control: a call with no keyframe list or one frame has no rows', () => {
	assert.equal( propertiesOf( null ), null );
	assert.equal( propertiesOf( [ { opacity: 1 } ] ), null );
} );

// ---- per-step easing (EC-221): the tick pop plays with `ease` on each step in the draft's CSS animation ----
const layerOf = ( rec ) => elementMotion( [ rec ], { mdb, ctx: ctxOf( [ rec ] ), sampled: null } ).element.entrance?.base;
const POP_CSS = { id: 'K-9', mechanism: 'css-animation', status: 'active', trigger: { type: 'load' }, duration_ms: 600, delay_ms: 0, easing: 'ease', iterations: 1, direction: 'normal', fill: 'both',
	properties: [ { property: 'transform', from: 'scale(0.6)', to: 'scale(1)', keyframes: [ { offset: 0, value: 'scale(0.6)' }, { offset: 0.7, value: 'scale(1.128)' }, { offset: 1, value: 'scale(1)' } ] } ] };

test( 'a CSS animation of more than two keyframes eases each step: the entrance is written with easingScope step', () => {
	const layer = layerOf( POP_CSS );
	assert.equal( layer?.values?.easing, 'ease' );
	assert.equal( layer?.values?.easingScope, 'step', `entrance values: ${ JSON.stringify( layer?.values ) }` );
} );

test( 'a script call whose frames each name the curve eases each step with that curve', () => {
	const layer = layerOf( callRecord( { frames: [ { scale: 0.6, easing: 'ease-in' }, { scale: 1.128, offset: 0.7, easing: 'ease-in' }, { scale: 1 } ], options: { duration: 600 } }, { type: 'load' }, 'W-3' ) );
	assert.deepEqual( [ layer?.values?.easing, layer?.values?.easingScope ], [ 'ease-in', 'step' ], JSON.stringify( layer?.values ) );
} );

test( 'control: a script call with one curve on its run and none on its frames keeps the run scope (no easingScope written)', () => {
	const layer = layerOf( callRecord( { frames: [ { scale: 0.6 }, { scale: 1.128, offset: 0.7 }, { scale: 1 } ], options: { duration: 600, easing: 'ease' } }, { type: 'load' }, 'W-4' ) );
	assert.equal( layer?.values?.easing, 'ease' );
	assert.equal( layer?.values?.easingScope, undefined );
} );

test( 'control: a two-keyframe CSS animation has one interval, so the scope stays the default', () => {
	const two = { ...POP_CSS, properties: [ { property: 'transform', from: 'scale(0.6)', to: 'scale(1)' } ] };
	assert.equal( layerOf( two )?.values?.easingScope, undefined );
} );

test( 'control: a linear step curve writes no scope', () => {
	assert.equal( layerOf( { ...POP_CSS, easing: 'linear' } )?.values?.easingScope, undefined );
} );

test( 'control: frames that name different curves keep the run\'s own curve and the scope default, and say so', () => {
	const rec = callRecord( { frames: [ { scale: 0.6, easing: 'ease-in' }, { scale: 1.128, offset: 0.7, easing: 'ease-out' }, { scale: 1 } ], options: { duration: 600, easing: 'ease' } }, { type: 'load' }, 'W-5' );
	const m = elementMotion( [ rec ], { mdb, ctx: ctxOf( [ rec ] ), sampled: null } );
	assert.equal( m.element.entrance.base.values.easingScope, undefined );
	assert.equal( m.element.entrance.base.values.easing, 'ease' );
	assert.match( JSON.stringify( m ), /different curves/ );
} );

test( 'the motion schema accepts the written scope, and refuses a scope it does not offer', () => {
	const doc = ( scope ) => ( { v: 1, elements: { root: { entrance: { base: { ...layerOf( POP_CSS ), values: { ...layerOf( POP_CSS ).values, easingScope: scope } } } } } } );
	assert.deepEqual( [ validateMotionWrite( doc( 'step' ), loadMotionSchema() ).valid, validateMotionWrite( doc( 'sideways' ), loadMotionSchema() ).valid ], [ true, false ], JSON.stringify( validateMotionWrite( doc( 'step' ), loadMotionSchema() ) ).slice( 0, 300 ) );
} );
