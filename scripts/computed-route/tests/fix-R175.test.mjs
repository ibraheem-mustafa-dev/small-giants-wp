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

// EC-066: the Eye Care brand strip's hover pause (style-hover="animation-play-state:paused", PS-005, a css-pseudo record) is the marquee's hover rate 0,
// linked to the endless loop on the same template element (K-09).
const P = JSON.parse( readFileSync( new URL( './fixtures/fix-R175/eye-care-marquee-pause.json', import.meta.url ), 'utf8' ) );
const pseudo = ( over = {} ) => ( { ...P[ 'PS-005' ], ...over } );

test( 'the real hover pause PS-005 (animation-play-state paused on hover) is a marquee hover rate of 0, linked to the loop K-09', () => {
	const b = recogniseBehaviour( P[ 'PS-005' ], { records: Object.values( P ) } );
	assert.equal( b?.kind, 'control', `expected kind control, got ${ JSON.stringify( b ) }` );
	assert.deepEqual( [ b.of, b.effect, b.values ], [ 'K-09', 'marquee', { hoverRate: 0 } ] );
} );

test( 'a pause that is not on hover, that sets running, or sits on an element with no endless loop is not a hover rate', () => {
	const all = Object.values( P );
	assert.notEqual( recogniseBehaviour( pseudo( { trigger: { type: 'focus', detail: '' } } ), { records: all } )?.kind, 'control', 'focus' );
	assert.notEqual( recogniseBehaviour( pseudo( { properties: [ { property: 'animation-play-state', from: null, to: 'running' } ] } ), { records: all } )?.kind, 'control', 'running' );
	assert.notEqual( recogniseBehaviour( pseudo( { mechanism: 'js-style-write' } ), { records: all } )?.kind, 'control', 'not a hover rule' );
	assert.notEqual( recogniseBehaviour( pseudo(), { records: [ pseudo() ] } )?.kind, 'control', 'no loop record' );
	assert.notEqual( recogniseBehaviour( pseudo( { element: { ...P[ 'PS-005' ].element, template_tpl_id: '9' } } ), { records: all } )?.kind, 'control', 'another element' );
} );
