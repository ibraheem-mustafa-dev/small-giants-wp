// A run-time entrance borrowed by its from-pose is checked against the times of the element's own animation where the
// render read them, so late frames never drop it (lib/motion-check.mjs::timingDisagreements).
// Run: node --test scripts/computed-route/tests/entrance-borrow-timing.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timingDisagreements } from '../lib/motion-check.mjs';

const record = { trigger: { type: 'mount' }, duration_ms: 900, delay_ms: 0 };
const shown = ( over ) => ( { trigger: 'load', durationRawMs: 900, delayRawMs: 0, playDuration: 900, playDelay: 0, ...over } );

test( 'late frames do not refuse an animation whose own times are the record\'s', () => {
	assert.deepEqual( timingDisagreements( record, shown( { durationRawMs: 946 } ) ), [] );
	assert.deepEqual( timingDisagreements( record, shown( { delayRawMs: 47 } ) ), [] );
} );

test( 'another animation is refused by its own times, even where the frames happen to agree', () => {
	assert.equal( timingDisagreements( record, shown( { playDuration: 800, durationRawMs: 800 } ) ).length, 1 );
	assert.equal( timingDisagreements( record, shown( { playDuration: 1600 } ) ).length, 1 );
	assert.equal( timingDisagreements( record, shown( { playDelay: 200 } ) ).length, 1 );
} );

test( 'with no animation to read, such as a transition, the frames are compared', () => {
	const none = { playDuration: null, playDelay: null };
	assert.equal( timingDisagreements( record, shown( { ...none, durationRawMs: 946 } ) ).length, 1 );
	assert.deepEqual( timingDisagreements( record, shown( { ...none, durationRawMs: 930 } ) ), [] );
} );

// A reveal the draft steps with a script or a CSS transition has no Animation object to read, so only the frames time it.
test( 'a time only the frames give may sit as far out as the frames it was read between', () => {
	const rec = { id: 'J', duration_ms: 460, delay_ms: 0, trigger: { type: 'scroll-into-view' } };
	const seen = { durationRawMs: 397, playDuration: null, delayRawMs: 0, playDelay: null };
	assert.deepEqual( timingDisagreements( rec, { ...seen, frameGapMs: 80 } ), [], 'a busy machine: the frames came 80ms apart' );
	assert.equal( timingDisagreements( rec, { ...seen, frameGapMs: 33 } ).length, 1, 'a quiet machine: 63ms out is another animation' );
	assert.equal( timingDisagreements( rec, { ...seen, durationRawMs: 6083, frameGapMs: 80 } ).length, 1, 'far out is refused however busy' );
	assert.equal( timingDisagreements( rec, { ...seen, playDuration: 700, frameGapMs: 400 } ).length, 1, 'a stated time is never widened' );
} );
