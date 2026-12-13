// R175: the Indus brand slider's hover slow-down (J-38, waapi-control, `updatePlaybackRate(0.15)` on the strip's marquee animation) is recognised as the
// marquee's hover rate. The real intake record names no "(of X)" loop: its lane is the one at the same nearest_tpl_id (222). Rate-1 controls (J-36, J-37) are not a hover.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';

const C = JSON.parse( readFileSync( new URL( './fixtures/fix-R175/indus-marquee-controls.json', import.meta.url ), 'utf8' ) );

test( 'the real hover control J-38 (playback-rate 0.15 on hover) is a marquee hover rate of 0.15', () => {
	const b = recogniseBehaviour( C[ 'J-38' ], { records: Object.values( C ) } );
	assert.equal( b?.kind, 'control', `expected kind control, got ${ JSON.stringify( b ) }` );
	assert.equal( b.effect, 'marquee' );
	assert.deepEqual( b.values, { hoverRate: 0.15 } );
} );

test( 'a playback-rate of 1 set on mount or on a state change (J-36, J-37) is not a hover rate', () => {
	for ( const id of [ 'J-36', 'J-37' ] ) {
		const b = recogniseBehaviour( C[ id ], { records: Object.values( C ) } );
		assert.notEqual( b?.kind, 'control', id );
	}
} );
