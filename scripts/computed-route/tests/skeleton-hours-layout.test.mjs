// The draft's hours layout (lib/skeleton-hours-layout.mjs::hoursLayoutOf): rows whose day cell names several days are the
// condensed table, with long or short day names as the draft prints them and its closed row; one day a row is the rows layout.
// Before this the hours rule always wrote the rows layout, so the Indus footer listed seven days where the draft groups four
// rows (IN-021). Pure function: no site. Mutation list: tests/skeleton-hours-layout.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hoursLayoutOf } from '../lib/skeleton-hours-layout.mjs';

test( 'MUST FAIL: a day range groups the week; whole day names are long; a row reading closed shows the closed day with its words', () => {
	assert.deepEqual( hoursLayoutOf( [ { day: 'Monday – Thursday', time: '9:30am – 5pm' }, { day: 'Friday', time: '9:30am – 12pm' }, { day: 'Sunday', time: ' Closed ' } ] ), { hoursLayout: 'condensed', hoursDayNames: 'long', hoursShowClosed: true, hoursClosedLabel: 'Closed' } );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Mon to Fri', time: '9 – 5' } ] ), { hoursLayout: 'condensed', hoursDayNames: 'short' } );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Monday – Fri', time: '9 – 5' } ] ).hoursDayNames, 'short', 'one short word makes the names short' );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Tues – Thurs', time: '9 – 5' } ] ).hoursDayNames, 'short', 'a long abbreviation is no whole name' );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Sat, Sun', time: 'closed' } ] ), { hoursLayout: 'condensed', hoursDayNames: 'short', hoursShowClosed: true, hoursClosedLabel: 'closed' } );
} );

test( 'negative controls: one day a row, no rows, and a time that only mentions closing are the rows layout or no closed row', () => {
	assert.deepEqual( hoursLayoutOf( [ { day: 'Monday', time: '9 – 5' }, { day: 'Sunday', time: 'Closed' } ] ), { hoursLayout: 'rows' } );
	assert.deepEqual( hoursLayoutOf( [] ), { hoursLayout: 'rows' } );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Mon – Fri', time: 'closed at 5pm' } ] ), { hoursLayout: 'condensed', hoursDayNames: 'short' } );
	assert.deepEqual( hoursLayoutOf( [ { day: 'Weekdays', time: '9 – 5' } ] ), { hoursLayout: 'rows' }, 'no day word' );
} );
