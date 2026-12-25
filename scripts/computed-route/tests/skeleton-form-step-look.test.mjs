// The draft's step list and progress line, which the form block draws itself, are read for their look
// (lib/skeleton-form-steps.mjs::stepLook): a step that is not the current one, its number and name, the track and the bar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepLook } from '../lib/skeleton-form-steps.mjs';

const el = ( key, parentKey, allText = '', box = null ) => ( { key, parentKey, allText, box: box ? { 1440: box } : {} } );
const model = ( barWidth ) => {
	const els = [
		el( 'head', null ),
		el( 'track', 'head' ),
		el( 'bar', 'track', '', { w: barWidth, h: 6 } ),
		el( 'list', 'head' ),
		...[ 0, 1 ].flatMap( ( i ) => [ el( `item${ i }`, 'list', `${ i + 1 } Step` ), el( `num${ i }`, `item${ i }`, `${ i + 1 }` ), el( `name${ i }`, `item${ i }`, 'Step' ) ] ),
	];
	return { els, words: ( k ) => ( k.key.startsWith( 'num' ) || k.key.startsWith( 'name' ) ? k.allText : '' ) };
};

test( 'the step is read on the second item, its number and name apart, and the line as track and bar', () => {
	const m = model( 0 );
	const look = stepLook( m, m.els.find( ( k ) => 'list' === k.key ) );
	assert.deepEqual( [ look.item.key, look.number.key, look.name.key, look.track.key, look.bar.key ], [ 'item1', 'num1', 'name1', 'track', 'bar' ] );
	assert.equal( look.empty, true );
} );

test( 'a bar already part filled at load is not empty', () => {
	const m = model( 120 );
	assert.equal( stepLook( m, m.els.find( ( k ) => 'list' === k.key ) ).empty, false );
} );
