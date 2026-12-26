// A sentence round a site detail ("Call the clinic on {{ phone }}, or ...") is written to the block's words before and after the
// value (lib/skeleton-write-content.mjs::wordsRound). MUST FAIL: without it only a handover names the sentence and the page prints
// the number alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wordsRound } from '../lib/skeleton-write-content.mjs';

test( 'one hole with words round it splits into before and after', () => {
	assert.deepEqual( wordsRound( "Call the clinic on {{ phone }}, or send me a message and I'll get back to you." ), { textBefore: 'Call the clinic on ', textAfter: ", or send me a message and I'll get back to you." } );
	assert.deepEqual( wordsRound( 'Write to {{ email }}' ), { textBefore: 'Write to ' } );
} );

test( 'negative control: a bare value, punctuation only, two values or a broken sentence is left to the handover', () => {
	for ( const t of [ '{{ phone }}', '({{ phone }})', '{{ phone }} or {{ email }} us', 'Find us<br>{{ address }}', 'Call 0121 000 0000 today' ] ) {
		assert.equal( wordsRound( t ), null, t );
	}
} );
