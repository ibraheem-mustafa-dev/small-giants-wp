// A transition the draft binds to a script value (`transform:{{ navX }}; transition: transform .32s`) is the opening part's own movement,
// from the value at rest to the one the open state gives, with the draft's time and easing; closing plays it back (lib/fill-motion-bound.mjs).
// An element the draft mounts under a condition when the surface opens closes at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { elementMotion } from '../lib/fill-motion-element.mjs';
import { boundTransition } from '../lib/fill-motion-bound.mjs';
import { siteTiming } from '../lib/fill-timing.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [] } ) ) );
const ctx = { css: [], records: [], template: null, types: {}, tokens: {}, palette: [] };
const hole = { id: 'style:transform#1', where: 'style:transform', expr: 'navX' };
const at = ( v ) => ( { 375: { v: [ { t: 'string', v } ] }, 768: { v: [ { t: 'string', v } ] }, 1440: { v: [ { t: 'string', v } ] } } );
const element = ( over = 'translateX(0)', rest = 'translateX(-105%)' ) => ( { template: { holes: [ hole ] }, logic: { holes: { [ hole.id ]: at( rest ) }, holesByState: { 'S-02:open': { [ hole.id ]: at( over ) } } } } );
const record = ( o = {} ) => ( { id: 'TR-1', mechanism: 'css-transition', status: 'active', trigger: { type: 'state', detail: 'state-bound inline value ({{ }})' }, properties: [ { property: 'transform', from: '{{ navX }}', to: null } ], duration_ms: 320, delay_ms: 0, easing: 'cubic-bezier(.2,.8,.2,1)', iterations: 1, ...o } );

test( 'MUST FAIL: the poses are the hole\'s value at rest and in the state that changes it', () => {
	const r = boundTransition( record(), { element: element() } );
	assert.deepEqual( r.properties, [ { property: 'transform', from: 'translateX(-105%)', to: 'translateX(0)' } ] );
	assert.equal( r.boundState, 'S-02:open' );
} );

test( 'negative control: a value no state changes, two different state values, another mechanism and a plain transition are left as they are', () => {
	const same = record();
	assert.equal( boundTransition( same, { element: element( 'translateX(-105%)' ) } ), same );
	const two = element();
	two.logic.holesByState.other = { [ hole.id ]: at( 'translateX(50%)' ) };
	assert.equal( boundTransition( same, { element: two } ), same );
	const anim = record( { mechanism: 'css-animation' } );
	assert.equal( boundTransition( anim, { element: element() } ), anim );
	const plain = record( { properties: [ { property: 'transform', from: 'none', to: 'scale(1.1)' } ] } );
	assert.equal( boundTransition( plain, { element: element() } ), plain );
	assert.equal( boundTransition( same, { element: null } ), same );
	const two2 = record( { properties: [ { property: 'transform', from: '{{ navX }}', to: null }, { property: 'opacity', from: '{{ navX }}', to: null } ] } );
	assert.equal( boundTransition( two2, { element: element() } ), two2, 'a transition on several properties is not read as one' );
	const other = { ...element(), template: { holes: [ { ...hole, where: 'style:opacity' } ] } };
	assert.equal( boundTransition( same, { element: other } ), same, 'a hole in another property is not this one\'s' );
} );

const offers = { names: [], opens: [ 'root' ], openWords: new Set() };

test( 'MUST FAIL: a bound transition on a part the block opens is its open entrance with the draft\'s slide, time and easing, and the same back on close', () => {
	const r = boundTransition( record(), { element: element() } );
	const m = elementMotion( [ r ], { mdb, ctx, sampled: null, offers, target: 'root' } );
	const base = m.element.entrance?.base;
	assert.equal( base?.trigger, 'open' );
	assert.deepEqual( base.values.from, { translateX: '-105%' } );
	assert.deepEqual( base.values.to, { translateX: 0 } );
	assert.equal( base.values.duration, 320 );
	assert.deepEqual( base.close, { to: { translateX: '-105%' }, closeDuration: 320, closeEasing: 'cubic-bezier(.2,.8,.2,1)' } );
} );

test( 'negative control: the same transition on a part the block does not open writes no entrance', () => {
	const r = boundTransition( record(), { element: element() } );
	assert.equal( elementMotion( [ r ], { mdb, ctx, sampled: null, offers: { ...offers, opens: [] }, target: 'root' } ).element.entrance, undefined );
} );

test( 'MUST FAIL: an element the draft mounts under a condition when the surface opens closes at once', () => {
	const fade = { id: 'K-64', mechanism: 'css-animation', status: 'active', trigger: { type: 'state', detail: 'menuOpen changes from false to true (the element mounts under the sc-if on {{ menuOpen }})', state_keys: [ 'menuOpen' ] }, properties: [ { property: 'opacity', from: 0, to: 1 } ], duration_ms: 300, delay_ms: 0, easing: 'ease', iterations: 1 };
	const open = { names: [], opens: [ 'root' ], openWords: new Set( [ 'open' ] ) };
	const m = elementMotion( [ fade ], { mdb, ctx, sampled: null, offers: open, target: 'root' } );
	assert.deepEqual( m.element.entrance?.base?.close, { closeDuration: 0 } );
	const kept = elementMotion( [ { ...fade, trigger: { ...fade.trigger, detail: 'menuOpen changes from false to true' } } ], { mdb, ctx, sampled: null, offers: open, target: 'root' } );
	assert.equal( kept.element.entrance?.base?.close, undefined, 'an element that stays mounted keeps the block\'s own closing' );
} );

test( 'a closing movement the record gave stays when the element is also mounted under a condition', () => {
	const r = { ...boundTransition( record(), { element: element() } ), trigger: { type: 'state', detail: 'the element mounts under the sc-if on {{ nav }}' } };
	const m = elementMotion( [ r ], { mdb, ctx, sampled: null, offers, target: 'root' } );
	assert.equal( m.element.entrance?.base?.close?.closeDuration, 320 );
} );

test( 'MUST FAIL: a width hover whose draft states no time takes the site\'s normal hover time; a stated time is kept', () => {
	const grow = ( o = {} ) => ( { id: 'TR-W', mechanism: 'css-transition', status: 'active', element: { template_tpl_id: 1 }, trigger: { type: 'hover', detail: ':hover' }, properties: [ { property: 'width', from: '10px', to: '18px' } ], ...o } );
	const values = ( r, tokens = {} ) => elementMotion( [ r ], { mdb, ctx: { ...ctx, tokens }, sampled: {} } ).element.hover.state.values;
	assert.equal( values( grow(), { 'transition.fast': '180ms ease', 'duration.fast': '180ms' } ).duration, siteTiming( { 'transition.fast': '180ms ease', 'duration.fast': '180ms' } ).durationRef );
	assert.equal( values( grow( { duration_ms: 250 } ) ).duration, 250 );
} );
