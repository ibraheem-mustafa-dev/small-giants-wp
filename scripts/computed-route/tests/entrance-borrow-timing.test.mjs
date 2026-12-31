// A run-time entrance borrowed by its from-pose is checked against the times of the element's own animation where the
// render read them, so late frames never drop it, and frames too far apart to tell say so (lib/motion-check.mjs::timingDisagreements).
// Run: node --test scripts/computed-route/tests/entrance-borrow-timing.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timingDisagreements, entranceCheck } from '../lib/motion-check.mjs';
import { shapeEntrance } from '../lib/fill-entrance.mjs';

const record = { trigger: { type: 'mount' }, duration_ms: 900, delay_ms: 0 };
const pose = ( opacity ) => ( { opacity, transform: 'none', translate: 'none', scale: 'none', rotate: 'none', filter: 'none', clipPath: 'none' } );
// What the render check is given for one probe reading: a load fade first seen at 0 that moves from `delay` for `frames` ms.
const shown = ( { frames = 900, delay = 0, playDuration = 900, playDelay = 0, gap = 33 } = {} ) => shapeEntrance( { seenAt: 0, visibleAt: 0, first: pose( 0 ), firstChange: pose( 0.1 ), start: delay, secondAt: delay + 16, end: delay + frames, frameGapMs: gap, playDuration, playDelay, loop: false } );
const none = { playDuration: null, playDelay: null };

test( 'late frames do not refuse an animation whose own times are the record\'s', () => {
	assert.deepEqual( timingDisagreements( record, shown( { frames: 946 } ) ), [] );
	assert.deepEqual( timingDisagreements( record, shown( { delay: 47 } ) ), [] );
	assert.deepEqual( timingDisagreements( record, shown( { frames: 1400, gap: 500 } ) ), [] );
} );

test( 'another animation is refused by its own times, even where the frames happen to agree', () => {
	assert.equal( timingDisagreements( record, shown( { playDuration: 800, frames: 800 } ) ).length, 1 );
	assert.equal( timingDisagreements( record, shown( { playDuration: 1600, gap: 500 } ) ).length, 1 );
	assert.equal( timingDisagreements( record, shown( { playDelay: 200 } ) ).length, 1 );
} );

test( 'with no animation to read, such as a transition, the frames are compared', () => {
	assert.equal( timingDisagreements( record, shown( { ...none, frames: 960 } ) ).length, 1 );
	assert.deepEqual( timingDisagreements( record, shown( { ...none, frames: 930 } ) ), [] );
} );

// A reveal the draft steps with a script or a CSS transition has no Animation object to read, so only the frames time it.
test( 'frames too far apart to tell two timings a step apart never agree silently and are never called another animation', () => {
	const said = ( over ) => timingDisagreements( record, shown( { ...none, ...over } ) );
	for ( const over of [ { frames: 960, gap: 80 }, { frames: 450, gap: 500 }, { frames: 1800, gap: 900 }, { frames: 900, gap: 80 } ] ) {
		assert.match( said( over ).join( ' ' ), /too far apart to tell/, JSON.stringify( over ) );
	}
	assert.match( timingDisagreements( { ...record, delay_ms: 0 }, shown( { ...none, delay: 200, gap: 250 } ) ).join( ' ' ), /starts it after 200ms read between frames 250ms apart, too far apart to tell/ );
} );

test( 'MUST FAIL: a half length, a double length and a late start are refused on a stalled machine', () => {
	assert.equal( timingDisagreements( record, shown( { ...none, frames: 450, gap: 250 } ) ).length >= 1, true );
	assert.equal( timingDisagreements( record, shown( { ...none, frames: 1800, gap: 500 } ) ).length >= 1, true );
	assert.equal( timingDisagreements( record, shown( { ...none, delay: 200, gap: 220 } ) ).length >= 1, true );
	assert.match( timingDisagreements( record, shown( { ...none, frames: 6083, gap: 80 } ) ).join( ' ' ), /the render plays it for 6083ms, the record says 900ms/, 'far out is another animation however busy' );
} );

test( 'MUST FAIL: a time read between frames too far apart is named and never set as a tablet or mobile value', () => {
	const layer = { trigger: 'load', values: { duration: 900 } };
	const at = ( gap ) => entranceCheck( layer, record, { 768: shown( { ...none, frames: 1400, gap } ) } );
	assert.deepEqual( at( 33 ).devices, { tablet: { duration: 1400 } }, 'the control: a fine reading that differs is set' );
	assert.deepEqual( at( 140 ).devices, {} );
	assert.match( at( 140 ).differences.join( ' ' ), /duration measured 1400ms, the layer has 900ms, read between frames 140ms apart so not set/ );
} );
