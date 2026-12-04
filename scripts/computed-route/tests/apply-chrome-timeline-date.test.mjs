// The timeline's date hover (sgs/timeline dateHoverTrigger, dateRingBackgroundColourHover): the draft's hover that sits on the date
// circle becomes the date-only trigger and the ring's hover ground, written in place of leftover CSS. Run: SGS_NO_SITE=1 node --test tests/apply-chrome-timeline-date.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { stateRule } from '../lib/apply-chrome-state.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const ENLARGE = { property: 'transform', from: null, to: 'scale(1.1)', duration_ms: 250 };
const GROUND = { property: 'background-color', from: 'rgb(255, 255, 255)', to: 'rgb(11, 61, 79)', duration_ms: 250 };
const rec = ( id, tpl, props, detail = ':hover rule (style-hover), applied with !important' ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ) }, trigger: { type: 'hover', detail }, duration_ms: 250, easing: 'ease', properties: props } );
const ctx = ( records, saved = {} ) => ( {
	block: 'sgs/timeline',
	saved,
	draft: {},
	aux: {},
	snapshot: { palette: [] },
	target: { ref: 'cr-ref-x-1', key: 'cr-ref-x-1', tpl: 'Root/10#0', owns: [], reach: [ 10, 11, 12, 13 ] },
	recordsIndex: recordIndex( records, 'D' ),
} );
const writeOf = ( items, attr ) => items.flatMap( ( i ) => i.writes ?? [] ).find( ( w ) => attr === w.attr );

test( 'a hover that sits on the date circle writes the date as the trigger and the circle ground into the ring hover setting', () => {
	const items = stateRule( ctx( [ rec( 'TR-070', 11, [ ENLARGE, GROUND ] ) ] ) );
	assert.equal( writeOf( items, 'dateHoverTrigger' )?.value, 'date' );
	assert.equal( writeOf( items, 'dateRingBackgroundColourHover' )?.value, '#0B3D4F' );
	assert.ok( items.filter( ( i ) => 'op' === i.status ).every( ( i ) => 'hover' === i.state ) );
} );

test( 'negative control: a hover driven by a parent (a custom property set on the whole timeline) leaves the trigger at the block', () => {
	const items = stateRule( ctx( [ rec( 'TR-071', 11, [ ENLARGE, GROUND ], ':hover - parent-driven: --x set by :hover on tpl 10' ) ] ) );
	assert.equal( writeOf( items, 'dateHoverTrigger' ), undefined );
});

test( 'negative control: an own hover on one element beside a parent-driven hover on another is not the circle alone', () => {
	const items = stateRule( ctx( [ rec( 'TR-076', 11, [ ENLARGE, GROUND ] ), rec( 'TR-077', 12, [ ENLARGE ], ':hover - parent-driven: --x set by :hover on tpl 10' ) ] ) );
	assert.equal( writeOf( items, 'dateHoverTrigger' ), undefined );
	assert.equal( writeOf( items, 'dateRingBackgroundColourHover' ), undefined );
} );

test( 'negative control: no hover record writes neither setting', () => {
	assert.deepEqual( stateRule( ctx( [] ) ), [] );
} );

test( 'the trigger alone is written when the circle has no ground colour change, and the ground is not invented', () => {
	const items = stateRule( ctx( [ rec( 'TR-072', 12, [ ENLARGE ] ) ] ) );
	assert.equal( writeOf( items, 'dateHoverTrigger' )?.value, 'date' );
	assert.equal( writeOf( items, 'dateRingBackgroundColourHover' ), undefined );
} );

test( 'a ground that is not a colour (a gradient) is not written as the ring hover colour', () => {
	const gradient = { ...GROUND, to: 'linear-gradient(90deg, rgb(1, 2, 3), rgb(4, 5, 6))' };
	const items = stateRule( ctx( [ rec( 'TR-073', 11, [ ENLARGE, gradient ] ) ] ) );
	assert.equal( writeOf( items, 'dateRingBackgroundColourHover' ), undefined );
	assert.equal( writeOf( items, 'dateHoverTrigger' )?.value, 'date' );
} );

test( 'settings already saved at the same values give no op', () => {
	const saved = { dateHoverTrigger: 'date', dateRingBackgroundColourHover: '#0B3D4F' };
	const items = stateRule( ctx( [ rec( 'TR-074', 11, [ ENLARGE, GROUND ] ) ], saved ) );
	assert.ok( items.every( ( i ) => 'op' !== i.status ) );
} );

test( 'another block is not touched by the rule', () => {
	const c = ctx( [ rec( 'TR-075', 11, [ ENLARGE, GROUND ] ) ] );
	c.block = 'sgs/container';
	assert.equal( writeOf( stateRule( c ), 'dateHoverTrigger' ), undefined );
} );
