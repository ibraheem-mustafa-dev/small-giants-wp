// lib/apply-probes.mjs::tilesOf: which tile of a group rests and which is chosen, for tiles that say so (ARIA, a checked input)
// and for plain buttons that only paint it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tilesOf } from '../lib/apply-probes.mjs';
import { restingCopyIndex } from '../lib/resting-copy.mjs';

const MATCHERS = [ { attr: 'aria-pressed', value: 'true', state: 'current' } ];
const NAVY = 'rgb(44, 62, 80)';
const WHITE = 'rgb(255, 255, 255)';
globalThis.getComputedStyle = ( e ) => ( { backgroundColor: e.bg, color: e.fg, borderTopColor: e.bg } );

function plan( tiles ) {
	const group = tiles.map( ( { bg = WHITE, aria = null, checked = false } ) => ( {
		tagName: 'BUTTON', bg, fg: bg === NAVY ? WHITE : NAVY, matches: () => true,
		hasAttribute: ( a ) => 'aria-pressed' === a && null !== aria, getAttribute: () => aria, querySelector: () => ( checked ? {} : null ),
	} ) );
	group.forEach( ( e ) => ( e.parentElement = { children: group } ) );
	const t = tilesOf( group[ 0 ], MATCHERS, restingCopyIndex );
	return [ t.rest, t.picked ];
}

test( 'MUST FAIL: the plain button alone in its paint is the chosen one, and a resting one stands for the rest', () => {
	assert.deepEqual( plan( [ { bg: NAVY }, {}, {} ] ), [ 1, 0 ] );
	assert.deepEqual( plan( [ {}, {}, { bg: NAVY } ] ), [ 0, 2 ] );
} );

test( 'MUST FAIL: a tile with a checked input is chosen', () => {
	assert.deepEqual( plan( [ { checked: true }, {} ] ), [ 1, 0 ] );
} );

test( 'negative control: ARIA states decide where given, and two tiles or one shared look choose none', () => {
	assert.deepEqual( plan( [ { bg: NAVY, aria: 'false' }, { aria: 'true' }, {} ] ), [ 0, 1 ] );
	assert.deepEqual( plan( [ { bg: NAVY }, {} ] ), [ 0, null ] );
	assert.deepEqual( plan( [ {}, {}, {} ] ), [ 0, null ] );
} );
