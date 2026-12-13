// The draft's time format (lib/skeleton-hours-layout.mjs::hoursTimeFormatOf): hours the draft prints on the twelve-hour clock with am or
// pm ("9:30am – 5pm", the Indus footer) set the business-info block's `hoursTimeFormat` to '12h', which prints the saved 24-hour times
// that way; a draft that prints 24-hour times, or words only, writes nothing. Pure function: no site. Mutation list:
// tests/skeleton-hours-time-format.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hoursTimeFormatOf } from '../lib/skeleton-hours-layout.mjs';

test( 'MUST FAIL: rows that print am or pm times write the twelve-hour format, whichever row carries it', () => {
	const indus = [ { day: 'Monday – Thursday', time: '9:30am – 5pm' }, { day: 'Friday', time: '9:30am – 12pm, 2:30pm – 5pm' }, { day: 'Sunday', time: 'Closed' } ];
	assert.deepEqual( hoursTimeFormatOf( indus ), { hoursTimeFormat: '12h' } );
	assert.deepEqual( hoursTimeFormatOf( [ { day: 'Sunday', time: 'Closed' }, { day: 'Mon', time: '9AM - 5PM' } ] ), { hoursTimeFormat: '12h' }, 'a later row, upper case' );
	assert.deepEqual( hoursTimeFormatOf( [], 'Mon–Sat 9am–5pm' ), { hoursTimeFormat: '12h' }, 'the week on one line' );
} );

test( 'negative controls: 24-hour times, words only, a word that ends in am or pm, and no rows write nothing', () => {
	assert.deepEqual( hoursTimeFormatOf( [ { day: 'Monday', time: '09:30–17:00' }, { day: 'Friday', time: '09:30–12:00, 14:30–17:00' } ] ), {} );
	assert.deepEqual( hoursTimeFormatOf( [ { day: 'Sunday', time: 'Closed' }, { day: 'Monday', time: 'By appointment' } ] ), {} );
	assert.deepEqual( hoursTimeFormatOf( [ { day: 'Mon', time: '9 – 5 Spam' } ] ), {}, 'no digit before the letters' );
	assert.deepEqual( hoursTimeFormatOf( [] ), {} );
	assert.deepEqual( hoursTimeFormatOf( undefined, undefined ), {} );
} );
